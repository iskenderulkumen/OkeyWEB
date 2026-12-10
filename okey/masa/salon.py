# Salon: bütün masaları oda koduyla tutar. Masa açar, koda göre bulur,
# masaya katılmayı sağlar ve boş kalan masaları temizler.
import random

from okey.masa.ayarlar import ODA_ALFABESI, ODA_KODU_UZUNLUK
from okey.masa.masa import Masa, MasaHatasi


class Salon:
    def __init__(self, rng: random.Random | None = None):
        # Kodlar tahmin edilemesin diye varsayılan olarak SystemRandom kullanılır.
        self.rng = rng if rng is not None else random.SystemRandom()
        self.masalar: dict[str, Masa] = {}

    def _yeni_kod(self) -> str:
        while True:
            kod = "".join(self.rng.choice(ODA_ALFABESI) for _ in range(ODA_KODU_UZUNLUK))
            if kod not in self.masalar:
                return kod

    def masa_ac(self, isim: str, simdi: float) -> tuple[str, str]:
        masa = Masa(self._yeni_kod(), simdi)
        token = masa.katil(isim, simdi)   # isim hatalıysa burada patlar, masa kaydedilmez
        self.masalar[masa.kod] = masa
        return masa.kod, token

    def masa_bul(self, kod: str) -> Masa:
        masa = self.masalar.get(kod.strip().upper())
        if masa is None:
            raise MasaHatasi("Masa bulunamadı")
        return masa

    def katil(self, kod: str, isim: str, simdi: float) -> str:
        return self.masa_bul(kod).katil(isim, simdi)

    def temizle(self, simdi: float) -> list[str]:
        silinecek = [kod for kod, masa in self.masalar.items() if masa.bos_mu(simdi)]
        for kod in silinecek:
            del self.masalar[kod]
        return silinecek
