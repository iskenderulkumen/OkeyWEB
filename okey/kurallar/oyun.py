# Oyun: birden cok elden olusan oyunu (varsayilan 9 el) ve toplam puanlari tutar.
# Dagitan her elde sirayla degisir (0,1,2,3,0...). En dusuk toplam kazanir.
# Tek bir random.Random kullanilir; ayni tohum ayni oyunu uretir.
import random

from okey.kurallar.el import El, HamleHatasi


class Oyun:
    def __init__(self, el_sayisi: int = 9, tohum: int | None = None):
        if el_sayisi < 1:
            raise ValueError("El sayısı en az 1 olmalı")
        self.el_sayisi = el_sayisi
        self.rng = random.Random(tohum)
        self.el_puanlari: list[list[int]] = []   # biten her elin 4 oyuncu puani
        self.simdiki_el: El | None = None
        self._el_acilan = 0                      # simdiye kadar dagitilan el sayisi

    @property
    def bitti(self) -> bool:
        return len(self.el_puanlari) >= self.el_sayisi

    def yeni_el(self) -> El:
        if self.bitti:
            raise HamleHatasi("Oyun bitti")
        # Onceki el varsa puani kaydedilmis olmali.
        if self.simdiki_el is not None and len(self.el_puanlari) < self._el_acilan:
            raise HamleHatasi("El bitmedi")
        self.simdiki_el = El.dagit(self.rng, self._el_acilan % 4)
        self._el_acilan += 1
        return self.simdiki_el

    def el_bitti(self) -> None:
        if self.simdiki_el is None:
            raise HamleHatasi("El bitmedi")
        puanlar = self.simdiki_el.sonuc()        # bitmemisse "El bitmedi" firlatir
        if len(self.el_puanlari) >= self._el_acilan:
            raise HamleHatasi("El zaten kaydedildi")
        self.el_puanlari.append(puanlar)

    def toplamlar(self) -> list[int]:
        return [sum(el[o] for el in self.el_puanlari) for o in range(4)]

    def kazananlar(self) -> list[int]:
        toplam = self.toplamlar()
        en_az = min(toplam)
        return [o for o in range(4) if toplam[o] == en_az]
