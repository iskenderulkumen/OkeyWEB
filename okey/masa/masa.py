# Masa: bir oda. Lobiyi (katilim, koltuklar, yonetici, bot, ayar) ve oyunu yonetir.
# Her basarili degisiklik "surum"u arttirir; hata olursa hicbir sey degismez.
# Sonraki gorevler (hamle, el sonu, baglanti) bu sinifa yeni yontemler ekler.
import secrets
from dataclasses import dataclass

from okey.kurallar.oyun import Oyun
from okey.masa.ayarlar import (HAMLE_SURESI, ISIM_EN_AZ, ISIM_EN_COK, SOHBET_GORUNUM_SAYISI,
                               TEPKI_SURESI, VARSAYILAN_EL_SAYISI)
from okey.masa.gorunum import el_gorunumu
from okey.masa.mesajlar import Ayar, Baslat, BotKaldir, BotKoy, Hamle, SonrakiEl, Sohbet, Tepki


class MasaHatasi(Exception):
    """Oyuncuya gosterilecek Turkce hata mesaji tasir."""


@dataclass
class Koltuk:
    isim: str
    token: str | None            # botun anahtari yok
    bot: bool = False
    bagli: bool = False
    kopma_zamani: float | None = None
    bot_devrede: bool = False


class Masa:
    def __init__(self, kod: str, simdi: float):
        self.kod = kod
        self.koltuklar: list[Koltuk | None] = [None] * 4
        self.el_sayisi = VARSAYILAN_EL_SAYISI
        self.oyun: Oyun | None = None
        self.asama = "lobi"          # "lobi" | "oyun" | "el_sonu" | "bitti"
        self.surum = 0
        self.sohbet: list[dict] = []
        self.tepkiler: list[dict] = []
        self.son_etkinlik = simdi
        self.tur_baslangic = simdi       # sirasi gelenin turu ne zaman basladi
        self.el_sonu_zamani: float | None = None

    def katil(self, isim: str, simdi: float) -> str:
        isim = isim.strip()
        if not ISIM_EN_AZ <= len(isim) <= ISIM_EN_COK:
            raise MasaHatasi(f"İsim {ISIM_EN_AZ}-{ISIM_EN_COK} karakter olmalı")
        if self.asama != "lobi":
            raise MasaHatasi("Oyun başladı")
        if None not in self.koltuklar:
            raise MasaHatasi("Masa dolu")
        token = secrets.token_urlsafe(16)
        self.koltuklar[self.koltuklar.index(None)] = Koltuk(isim=isim, token=token)
        self.surum += 1
        self.son_etkinlik = simdi
        return token

    def koltuk_bul(self, token: str) -> int | None:
        for sira, koltuk in enumerate(self.koltuklar):
            if koltuk is not None and koltuk.token == token:
                return sira
        return None

    def islem(self, token: str, mesaj, simdi: float) -> None:
        koltuk = self.koltuk_bul(token)
        if koltuk is None:
            raise MasaHatasi("Bu masada değilsin")
        if isinstance(mesaj, (BotKoy, BotKaldir, Ayar, Baslat)):
            self._lobi_islemi(koltuk, mesaj, simdi)
        elif isinstance(mesaj, SonrakiEl):
            self._sonraki_el(koltuk, simdi)
        elif isinstance(mesaj, Hamle):
            self._hamle(koltuk, mesaj, simdi)
        elif isinstance(mesaj, Sohbet):
            self._sohbet(koltuk, mesaj, simdi)
        elif isinstance(mesaj, Tepki):
            self._tepki(koltuk, mesaj, simdi)
        else:
            raise MasaHatasi("Geçersiz mesaj")
        self.surum += 1
        self.son_etkinlik = simdi

    def _lobi_islemi(self, koltuk: int, mesaj, simdi: float) -> None:
        # Once her sey dogrulanir, durum en sonda degisir.
        if koltuk != 0:
            raise MasaHatasi("Bunu sadece masayı açan yapabilir")
        if self.asama != "lobi":
            raise MasaHatasi("Oyun zaten başladı")
        if isinstance(mesaj, BotKoy):
            if self.koltuklar[mesaj.koltuk] is not None:
                raise MasaHatasi("Koltuk dolu")
            self.koltuklar[mesaj.koltuk] = Koltuk(
                isim=f"Bot {mesaj.koltuk}", token=None, bot=True)
        elif isinstance(mesaj, BotKaldir):
            hedef = self.koltuklar[mesaj.koltuk]
            if hedef is None or not hedef.bot:
                raise MasaHatasi("Bu koltukta bot yok")
            self.koltuklar[mesaj.koltuk] = None
        elif isinstance(mesaj, Ayar):
            self.el_sayisi = mesaj.el_sayisi
        elif isinstance(mesaj, Baslat):
            if None in self.koltuklar:
                raise MasaHatasi("4 koltuk dolmadan başlatılamaz")
            self.oyun = Oyun(self.el_sayisi)
            self._yeni_el(simdi)

    def _yeni_el(self, simdi: float) -> None:
        # Yeni eli dagitir ve oyun asamasina gecer (baslat, sonraki el ve zamanlayici kullanir).
        self.oyun.yeni_el()
        self.asama = "oyun"
        self.tur_baslangic = simdi
        self.el_sonu_zamani = None

    def _el_kontrol(self, simdi: float) -> None:
        # El bittiyse puani kaydeder; oyun da bittiyse "bitti", yoksa "el_sonu" olur.
        el = self.oyun.simdiki_el
        if self.asama == "oyun" and el.bitti:
            self.oyun.el_bitti()
            self.asama = "bitti" if self.oyun.bitti else "el_sonu"
            self.el_sonu_zamani = simdi

    def _sonraki_el(self, koltuk: int, simdi: float) -> None:
        if koltuk != 0:
            raise MasaHatasi("Bunu sadece masayı açan yapabilir")
        if self.asama != "el_sonu":
            raise MasaHatasi("Şu an sonraki ele geçilemez")
        self._yeni_el(simdi)

    def _hamle(self, koltuk: int, mesaj: Hamle, simdi: float) -> None:
        if self.asama != "oyun":
            raise MasaHatasi("Şu an hamle yapılamaz")
        el = self.oyun.simdiki_el
        eski_sira = el.sira
        # El her hamleyi degistirmeden once dogrular; hata olursa hicbir sey degismez.
        if mesaj.islem == "ortadan_cek":
            el.ortadan_cek(koltuk)
        elif mesaj.islem == "yandan_cek":
            el.yandan_cek(koltuk)
        elif mesaj.islem == "geri_birak":
            el.geri_birak(koltuk)
        elif mesaj.islem == "ac":
            el.ac(koltuk, mesaj.perler)
        elif mesaj.islem == "cift_ac":
            el.cift_ac(koltuk, mesaj.ciftler)
        elif mesaj.islem == "isle":
            el.isle(koltuk, mesaj.kimlik, mesaj.per_no, mesaj.konum)
        elif mesaj.islem == "okey_al":
            el.okey_al(koltuk, mesaj.kimlik, mesaj.per_no)
        elif mesaj.islem == "at":
            el.at(koltuk, mesaj.kimlik)
        if el.sira != eski_sira:
            self.tur_baslangic = simdi
        self._el_kontrol(simdi)

    def _sohbet(self, koltuk: int, mesaj: Sohbet, simdi: float) -> None:
        try:
            mesaj.metin.encode("utf-8")    # tek basina duran vekil karakter hata verir
        except UnicodeEncodeError:
            raise MasaHatasi("Mesaj geçersiz karakter içeriyor")
        if "\x00" in mesaj.metin:
            raise MasaHatasi("Mesaj geçersiz karakter içeriyor")
        self.sohbet.append({"koltuk": koltuk, "isim": self.koltuklar[koltuk].isim,
                            "metin": mesaj.metin, "zaman": simdi})
        del self.sohbet[:-SOHBET_GORUNUM_SAYISI]

    def _tepki(self, koltuk: int, mesaj: Tepki, simdi: float) -> None:
        # Suresi dolan tepkiler listeden atilir, liste buyumez.
        self.tepkiler = [t for t in self.tepkiler if simdi - t["zaman"] < TEPKI_SURESI]
        self.tepkiler.append({"koltuk": koltuk, "metin": mesaj.metin, "zaman": simdi})

    def gorunum(self, koltuk: int, simdi: float) -> dict:
        oyun = self.oyun
        return {
            "kod": self.kod,
            "asama": self.asama,
            "ben": koltuk,
            "yonetici": koltuk == 0,
            "el_sayisi": self.el_sayisi,
            "koltuklar": [
                None if k is None else
                {"isim": k.isim, "bot": k.bot, "bagli": k.bagli, "bot_devrede": k.bot_devrede}
                for k in self.koltuklar
            ],
            "el": el_gorunumu(oyun.simdiki_el, koltuk) if oyun and oyun.simdiki_el else None,
            "puanlar": ({"eller": oyun.el_puanlari, "toplam": oyun.toplamlar()}
                        if oyun else None),
            "kazananlar": oyun.kazananlar() if oyun and self.asama == "bitti" else None,
            "hamle_kalan": (max(0.0, HAMLE_SURESI - (simdi - self.tur_baslangic))
                            if self.asama == "oyun" else None),
            "sohbet": list(self.sohbet),
            "tepkiler": [t for t in self.tepkiler if simdi - t["zaman"] < TEPKI_SURESI],
            "surum": self.surum,
        }
