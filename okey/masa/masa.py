# Masa: bir oda. Lobiyi (katilim, koltuklar, yonetici, bot, ayar) ve oyunu yonetir.
# Her basarili degisiklik "surum"u arttirir; hata olursa hicbir sey degismez.
# Sonraki gorevler (hamle, el sonu, baglanti) bu sinifa yeni yontemler ekler.
import secrets
from dataclasses import dataclass

from okey.kurallar.oyun import Oyun
from okey.masa.ayarlar import ISIM_EN_AZ, ISIM_EN_COK, VARSAYILAN_EL_SAYISI
from okey.masa.gorunum import el_gorunumu
from okey.masa.mesajlar import Ayar, Baslat, BotKaldir, BotKoy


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
            self._lobi_islemi(koltuk, mesaj)
        else:
            raise MasaHatasi("Şu an yapılamaz")   # Gorev 4 diger mesajlari ekler
        self.surum += 1
        self.son_etkinlik = simdi

    def _lobi_islemi(self, koltuk: int, mesaj) -> None:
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
            self.oyun.yeni_el()
            self.asama = "oyun"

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
            "hamle_kalan": None,     # Gorev 4 doldurur
            "sohbet": [],            # Gorev 4 doldurur
            "tepkiler": [],
            "surum": self.surum,
        }
