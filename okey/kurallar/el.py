# El: tek bir elin (dagitimdan el sonuna) durumunu ve hamle kurallarini tutar.
# Bu dosya temel kismi icerir: dagitma, ortadan cekme, tas atma ve sira.
# Acma, isleme ve el sonu sonraki gorevlerde bu sinifa eklenecek.
import random
from dataclasses import dataclass, field

from okey.kurallar.isleme import islek_mi
from okey.kurallar.per import Per
from okey.kurallar.tas import Okey, Tas, deste_olustur, okey_belirle


class HamleHatasi(Exception):
    # Gecersiz hamlede firlatilir; mesaj oyuncuya gosterilebilir.
    pass


@dataclass
class CezaKaydi:
    oyuncu: int
    miktar: int
    sebep: str   # "islek" | "okey_atma" | "okey_alindi" | "yandan_acis"


@dataclass
class El:
    eller: list[list[Tas]]
    orta: list[Tas]                      # cekilen tas = orta.pop()
    gosterge: Tas
    okey: Okey
    dagitan: int
    sira: int
    asama: str = "at"                    # "cek" | "at"
    atilanlar: list[list[Tas]] = field(default_factory=lambda: [[], [], [], []])
    yer_perler: list[Per] = field(default_factory=list)
    yer_ciftler: list[tuple[int, list[Tas]]] = field(default_factory=list)
    acti: list[bool] = field(default_factory=lambda: [False] * 4)
    cift_acti: list[bool] = field(default_factory=lambda: [False] * 4)
    yandan_alinan: Tas | None = None
    cezalar: list[CezaKaydi] = field(default_factory=list)
    bitti: bool = False
    bitiren: int | None = None
    okey_atarak: bool = False
    elden: bool = False

    # ---- kurulum ----
    @classmethod
    def dagit(cls, rng: random.Random, dagitan: int) -> "El":
        deste = deste_olustur()
        rng.shuffle(deste)
        # Gosterge: sahte olmayan ilk tas; sahteler destede kalir.
        gosterge = next(t for t in deste if not t.sahte)
        deste.remove(gosterge)
        eller = []
        yer = 0
        for o in range(4):
            adet = 22 if o == dagitan else 21
            eller.append(deste[yer:yer + adet])
            yer += adet
        return cls.kur(eller, deste[yer:], gosterge, dagitan)

    @classmethod
    def kur(cls, eller, orta, gosterge, dagitan, sira=None, asama="at") -> "El":
        # Hazir durum kurar (testler icin de kullanilir).
        return cls(
            eller=eller, orta=orta, gosterge=gosterge,
            okey=okey_belirle(gosterge), dagitan=dagitan,
            sira=dagitan if sira is None else sira, asama=asama,
        )

    # ---- yardimcilar ----
    @staticmethod
    def onceki(o: int) -> int:
        return (o - 1) % 4

    @staticmethod
    def sonraki(o: int) -> int:
        return (o + 1) % 4

    def toplam_tas_sayisi(self) -> int:
        sayi = sum(len(e) for e in self.eller) + len(self.orta) + 1  # +1 gosterge
        sayi += sum(len(a) for a in self.atilanlar)
        sayi += sum(len(p.taslar) for p in self.yer_perler)
        sayi += sum(len(c[1]) for c in self.yer_ciftler)
        return sayi

    def _sira_kontrol(self, o: int, beklenen_asama: str) -> None:
        # Her hamlenin basinda ortak kontrol; durumu degistirmez.
        if self.bitti:
            raise HamleHatasi("El bitti")
        if o != self.sira:
            raise HamleHatasi("Sıra sende değil")
        if self.asama != beklenen_asama:
            if beklenen_asama == "at":
                raise HamleHatasi("Önce taş çekmelisin")
            raise HamleHatasi("Zaten taş çektin")

    # ---- hamleler ----
    def ortadan_cek(self, o: int) -> Tas:
        self._sira_kontrol(o, "cek")
        if not self.orta:
            raise HamleHatasi("Ortada taş kalmadı")
        tas = self.orta.pop()
        self.eller[o].append(tas)
        self.asama = "at"
        return tas

    def at(self, o: int, kimlik: int) -> None:
        self._sira_kontrol(o, "at")
        tas = next((t for t in self.eller[o] if t.kimlik == kimlik), None)
        if tas is None:
            raise HamleHatasi("Bu taş elinde yok")
        # Dogrulama bitti; bundan sonrasi durumu degistirir.
        self.eller[o].remove(tas)
        self.atilanlar[o].append(tas)
        if self.okey.joker_mi(tas):
            self.cezalar.append(CezaKaydi(o, 101, "okey_atma"))
        elif islek_mi(tas, self.yer_perler, self.okey):
            self.cezalar.append(CezaKaydi(o, 101, "islek"))
        self.sira = self.sonraki(o)
        self.asama = "cek"
        self._atma_sonrasi(o)

    def _atma_sonrasi(self, o: int) -> None:
        # Atmadan sonraki el sonu kontrolleri tek yerde (Gorev 8 buraya
        # "eli bitirme" mantigini ekleyecek).
        if not self.orta:
            self.bitti = True    # orta bitti: el berabere
            self.bitiren = None
