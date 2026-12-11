# Masa: bir oda. Lobiyi (katilim, koltuklar, yonetici, bot, ayar), oyunu (hamle, el sonu),
# baglanti durumunu (baglandi/koptu), sohbet/tepkiyi ve zaman isleyisini (zaman_kontrol) yonetir.
# Her basarili degisiklik "surum"u arttirir; hata olursa hicbir sey degismez.
import secrets
from dataclasses import dataclass

from okey.kurallar.oyun import Oyun
from okey.bot.bot import bot_oyna
from okey.masa.ayarlar import (BOS_MASA_SURESI, BOT_GECIKME, DUSME_BEKLEME, EL_SONU_BEKLEME,
                               HAMLE_SURESI, ISIM_EN_AZ, ISIM_EN_COK, SOHBET_GORUNUM_SAYISI,
                               TEPKI_SURESI, VARSAYILAN_EL_SAYISI, YONETICI_DEVIR_SURESI)
from okey.masa.el_sonu import el_sonu_ozeti
from okey.masa.gorunum import el_gorunumu
from okey.masa.mesajlar import Ayar, Baslat, BotKaldir, BotKoy, Cikar, Hamle, SonrakiEl, Sohbet, TekrarOyna, Tepki


def metin_temiz_mi(metin: str) -> bool:
    # Tek basina duran vekil karakter ve NUL, gorunumun UTF-8 gonderimini bozar.
    try:
        metin.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return "\x00" not in metin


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
        self.yonetici = 0                # masayi yoneten koltuk (kopunca devredilir)
        self.oyun_no = 0                 # kacinci oyun (baslayinca artar)
        self.el_no = 0                   # oyunun kacinci eli (_yeni_el'de artar)
        self.oyun: Oyun | None = None
        self.gecmis: list[dict] = []     # biten oyunlarin ozeti
        self.asama = "lobi"          # "lobi" | "oyun" | "el_sonu" | "bitti"
        self.surum = 0
        self.sohbet: list[dict] = []
        self.tepkiler: list[dict] = []
        self.son_etkinlik = simdi
        self.tur_baslangic = simdi       # sirasi gelenin turu ne zaman basladi
        self.el_sonu_zamani: float | None = None
        self.sonraki_id = 1              # sohbet ve tepki kayitlarina verilen artan kimlik
        # Cikarilan oyuncularin anahtarlari: sunucu her islemden sonra okur, baglantilarini
        # 4001 ile kapatir ve listeyi bosaltir.
        self.cikarilanlar: list[str] = []

    def katil(self, isim: str, simdi: float) -> str:
        isim = isim.strip()
        if not ISIM_EN_AZ <= len(isim) <= ISIM_EN_COK:
            raise MasaHatasi(f"İsim {ISIM_EN_AZ}-{ISIM_EN_COK} karakter olmalı")
        if not metin_temiz_mi(isim):
            raise MasaHatasi("İsim geçersiz karakter içeriyor")
        if self.asama == "bitti":
            sira = self._devralinacak_koltuk()
        elif self.asama != "lobi":
            raise MasaHatasi("Oyun başladı")
        elif None not in self.koltuklar:
            raise MasaHatasi("Masa dolu")
        else:
            sira = self.koltuklar.index(None)
        token = secrets.token_urlsafe(16)
        eski = self.koltuklar[sira]
        if eski is not None:
            # Devralma: eski anahtar gecersiz olur (sunucu bagliysa baglantisini kapatir).
            self.cikarilanlar.append(eski.token)
        self.koltuklar[sira] = Koltuk(isim=isim, token=token, kopma_zamani=simdi)
        self.surum += 1
        self.son_etkinlik = simdi
        return token

    def _devralinacak_koltuk(self) -> int:
        # Oyun bitince anahtarini kaybeden yeniden katilabilir: koltuk sirasiyla ilk KOPUK insanin
        # koltugu verilir (puani ve gecmisi koltukta kalir). Bot koltugu hic verilmez.
        for sira, koltuk in enumerate(self.koltuklar):
            if koltuk is not None and not koltuk.bot and not koltuk.bagli:
                return sira
        raise MasaHatasi("Oyun başladı")

    def koltuk_bul(self, token: str) -> int | None:
        for sira, koltuk in enumerate(self.koltuklar):
            if koltuk is not None and koltuk.token == token:
                return sira
        return None

    def islem(self, token: str, mesaj, simdi: float) -> None:
        koltuk = self.koltuk_bul(token)
        if koltuk is None:
            raise MasaHatasi("Bu masada değilsin")
        if isinstance(mesaj, (BotKoy, BotKaldir, Cikar, Ayar, Baslat)):
            self._lobi_islemi(koltuk, mesaj, simdi)
        elif isinstance(mesaj, SonrakiEl):
            self._sonraki_el(koltuk, simdi)
        elif isinstance(mesaj, TekrarOyna):
            self._tekrar_oyna(koltuk, simdi)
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
        if koltuk != self.yonetici:
            raise MasaHatasi("Bunu sadece masayı açan yapabilir")
        # Ayar lobide ve oyun bittikten sonra (tekrar oynamadan once) yapilabilir; digerleri yalniz lobide.
        izinli = ("lobi", "bitti") if isinstance(mesaj, Ayar) else ("lobi",)
        if self.asama not in izinli:
            raise MasaHatasi("Oyun zaten başladı")
        if isinstance(mesaj, (BotKoy, BotKaldir, Cikar)) and mesaj.koltuk == self.yonetici:
            raise MasaHatasi("Kendi koltuğuna bunu yapamazsın")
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
        elif isinstance(mesaj, Cikar):
            hedef = self.koltuklar[mesaj.koltuk]
            if hedef is None or hedef.bot:
                raise MasaHatasi("Bu koltukta oyuncu yok")
            # Koltuk bosalir; anahtar artik hicbir koltukta olmadigi icin gecersiz olur.
            self.koltuklar[mesaj.koltuk] = None
            self.cikarilanlar.append(hedef.token)
        elif isinstance(mesaj, Ayar):
            self.el_sayisi = mesaj.el_sayisi
        elif isinstance(mesaj, Baslat):
            if None in self.koltuklar:
                raise MasaHatasi("4 koltuk dolmadan başlatılamaz")
            self._yeni_oyun(simdi)

    def _yeni_oyun(self, simdi: float) -> None:
        # Secili el sayisiyla temiz bir oyun baslatir (baslat ve tekrar oyna kullanir).
        self.oyun = Oyun(self.el_sayisi)
        self.oyun_no += 1
        self.el_no = 0
        self._yeni_el(simdi)

    def _tekrar_oyna(self, koltuk: int, simdi: float) -> None:
        if koltuk != self.yonetici:
            raise MasaHatasi("Bunu sadece masayı açan yapabilir")
        if self.asama != "bitti":
            raise MasaHatasi("Oyun bitmeden tekrar oynanamaz")
        self._yeni_oyun(simdi)

    def _yeni_el(self, simdi: float) -> None:
        # Yeni eli dagitir ve oyun asamasina gecer (baslat, sonraki el ve zamanlayici kullanir).
        self.oyun.yeni_el()
        self.el_no += 1
        self.asama = "oyun"
        self.tur_baslangic = simdi
        self.el_sonu_zamani = None

    def _el_kontrol(self, simdi: float) -> None:
        # El bittiyse puani kaydeder; oyun da bittiyse "bitti", yoksa "el_sonu" olur.
        el = self.oyun.simdiki_el
        if self.asama == "oyun" and el.bitti:
            self.oyun.el_bitti()
            self.asama = "bitti" if self.oyun.bitti else "el_sonu"
            if self.asama == "bitti":
                # Oyun tam bu anda bitti: ozeti gecmise bir kez yaz.
                self.gecmis.append({
                    "oyun_no": self.oyun_no,
                    "kazananlar": [self.koltuklar[k].isim for k in self.oyun.kazananlar()],
                    "toplamlar": self.oyun.toplamlar(),
                })
            self.el_sonu_zamani = simdi

    def _sonraki_el(self, koltuk: int, simdi: float) -> None:
        if koltuk != self.yonetici:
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
        self._tur_sonrasi(el, eski_sira, simdi)

    def _tur_sonrasi(self, el, eski_sira: int, simdi: float) -> None:
        # Hamleden sonra: sira degistiyse sayac sifirlanir, el bittiyse sonuc islenir.
        if el.sira != eski_sira:
            self.tur_baslangic = simdi
        self._el_kontrol(simdi)

    def _sohbet(self, koltuk: int, mesaj: Sohbet, simdi: float) -> None:
        if not metin_temiz_mi(mesaj.metin):
            raise MasaHatasi("Mesaj geçersiz karakter içeriyor")
        self.sohbet.append({"id": self._yeni_id(), "koltuk": koltuk,
                            "isim": self.koltuklar[koltuk].isim,
                            "metin": mesaj.metin, "zaman": simdi})
        del self.sohbet[:-SOHBET_GORUNUM_SAYISI]

    def _tepki(self, koltuk: int, mesaj: Tepki, simdi: float) -> None:
        # Suresi dolan tepkiler listeden atilir, liste buyumez.
        self.tepkiler = [t for t in self.tepkiler if simdi - t["zaman"] < TEPKI_SURESI]
        self.tepkiler.append({"id": self._yeni_id(), "koltuk": koltuk,
                              "metin": mesaj.metin, "zaman": simdi})

    def _yeni_id(self) -> int:
        kimlik = self.sonraki_id
        self.sonraki_id += 1
        return kimlik

    def gorunum(self, koltuk: int, simdi: float) -> dict:
        oyun = self.oyun
        return {
            "kod": self.kod,
            "asama": self.asama,
            "ben": koltuk,
            "yonetici": koltuk == self.yonetici,
            "el_sayisi": self.el_sayisi,
            "yonetici_koltuk": self.yonetici,
            "oyun_no": self.oyun_no,
            "el_no": self.el_no,
            "koltuklar": [
                None if k is None else
                {"isim": k.isim, "bot": k.bot, "bagli": k.bagli, "bot_devrede": k.bot_devrede}
                for k in self.koltuklar
            ],
            "el": el_gorunumu(oyun.simdiki_el, koltuk) if oyun and oyun.simdiki_el else None,
            "puanlar": ({"eller": oyun.el_puanlari, "toplam": oyun.toplamlar()}
                        if oyun else None),
            "gecmis": list(self.gecmis),
            "kazananlar": oyun.kazananlar() if oyun and self.asama == "bitti" else None,
            "hamle_kalan": (max(0.0, HAMLE_SURESI - (simdi - self.tur_baslangic))
                            if self.asama == "oyun" else None),
            "el_sonu_kalan": (max(0.0, EL_SONU_BEKLEME - (simdi - self.el_sonu_zamani))
                              if self.asama == "el_sonu" else None),
            "el_sonu": (el_sonu_ozeti(oyun.simdiki_el)
                        if self.asama in ("el_sonu", "bitti") else None),
            "sohbet": list(self.sohbet),
            "tepkiler": [t for t in self.tepkiler if simdi - t["zaman"] < TEPKI_SURESI],
            "surum": self.surum,
        }

    def baglandi(self, token: str, simdi: float) -> None:
        # Oyuncu (tekrar) baglandi: koltugunu geri alir, bot devri biter.
        koltuk = self._koltuk_nesnesi(token)
        koltuk.bagli = True
        koltuk.kopma_zamani = None
        koltuk.bot_devrede = False
        self.surum += 1
        self.son_etkinlik = simdi

    def koptu(self, token: str, simdi: float) -> None:
        # Baglanti dustu: DUSME_BEKLEME dolunca zaman_kontrol koltugu bota devreder.
        koltuk = self._koltuk_nesnesi(token)
        koltuk.bagli = False
        koltuk.kopma_zamani = simdi
        self.surum += 1
        self.son_etkinlik = simdi

    def _koltuk_nesnesi(self, token: str) -> Koltuk:
        sira = self.koltuk_bul(token)
        if sira is None:
            raise MasaHatasi("Bu masada değilsin")
        return self.koltuklar[sira]

    def zaman_kontrol(self, simdi: float) -> bool:
        # Saat isleyisi: dusenleri bota devreder, sure dolan turu bota oynatir,
        # el sonu beklemesi bitince yeni ele gecer. Degisiklik olduysa True doner.
        # Bir cagrida en fazla bir tur oynanir (adim 1 ve 3 ayni cagrida olabilir).
        degisti = False
        # 1) Uzun suredir kopuk insanlarin koltugu bota devredilir.
        for koltuk in self.koltuklar:
            if (koltuk is not None and not koltuk.bot and not koltuk.bagli
                    and not koltuk.bot_devrede and koltuk.kopma_zamani is not None
                    and simdi - koltuk.kopma_zamani >= DUSME_BEKLEME):
                koltuk.bot_devrede = True
                degisti = True
        # 1b) Lobide ya da oyun bittikten sonra kopuk yonetici yonetimi birakir.
        if self._yonetici_devret(simdi):
            degisti = True
        # 2) Sirasi gelen botsa kisa gecikmeyle, bagli insansa hamle suresi dolunca bot oynar.
        if self.asama == "oyun":
            el = self.oyun.simdiki_el
            sira = el.sira
            koltuk = self.koltuklar[sira]
            gecen = simdi - self.tur_baslangic
            bot_mu = koltuk.bot or koltuk.bot_devrede
            if (bot_mu and gecen >= BOT_GECIKME) or (not bot_mu and gecen >= HAMLE_SURESI):
                bot_oyna(el, sira)
                self._tur_sonrasi(el, sira, simdi)
                degisti = True
        # 3) El sonu beklemesi bitti: yeni el.
        if self.asama == "el_sonu" and simdi - self.el_sonu_zamani >= EL_SONU_BEKLEME:
            self._yeni_el(simdi)
            degisti = True
        if degisti:
            self.surum += 1
        return degisti

    def _yonetici_devret(self, simdi: float) -> bool:
        # Oyun sirasinda yonetici degismez (kimse oyunu yarida yonetmiyor zaten).
        if self.asama not in ("lobi", "bitti"):
            return False
        mevcut = self.koltuklar[self.yonetici]
        if mevcut is not None:
            kopuk_suresi_doldu = (not mevcut.bot and not mevcut.bagli
                                  and mevcut.kopma_zamani is not None
                                  and simdi - mevcut.kopma_zamani >= YONETICI_DEVIR_SURESI)
            if not kopuk_suresi_doldu:
                return False
        # Yoneticiden sonraki sirayla ilk BAGLI insana gecilir (bot yonetici olamaz).
        for fark in (1, 2, 3):
            sira = (self.yonetici + fark) % 4
            aday = self.koltuklar[sira]
            if aday is not None and not aday.bot and aday.bagli:
                self.yonetici = sira
                return True
        return False

    def bos_mu(self, simdi: float) -> bool:
        # Bagli insan yoksa ve uzun suredir etkinlik yoksa masa silinebilir.
        bagli_insan = any(k is not None and not k.bot and k.bagli for k in self.koltuklar)
        return not bagli_insan and simdi - self.son_etkinlik >= BOS_MASA_SURESI
