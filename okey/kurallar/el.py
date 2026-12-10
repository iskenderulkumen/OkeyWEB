# El: tek bir elin (dagitimdan el sonuna) durumunu ve hamle kurallarini tutar.
# Bu dosya temel kismi icerir: dagitma, ortadan cekme, tas atma ve sira.
# Ayrica acma, yandan alma, isleme ve okey alma hamleleri de burada.
# El sonu: son tas atilinca el biter, sonuc() puanlari hesaplar.
import random
from dataclasses import dataclass, field

from okey.kurallar.acis import acis_dogrula, cift_acis_dogrula
from okey.kurallar.isleme import isle_dene, islek_mi, okey_alma_dene
from okey.kurallar.per import Per
from okey.kurallar.puan import OyuncuElDurumu, el_sonu_puanla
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
    yandan_yasak: bool = False           # geri biraktiysa bu tur yandan alamaz
    cezalar: list[CezaKaydi] = field(default_factory=list)
    bitti: bool = False
    bitiren: int | None = None
    okey_atarak: bool = False
    elden: bool = False
    tur_basi_acikti: bool = False        # sirasi gelen oyuncu turuna acik mi basladi
    yere_indirdi: bool = False           # bu tur yere tas indirdi mi (geri birakamaz)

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
        el = cls(
            eller=eller, orta=orta, gosterge=gosterge,
            okey=okey_belirle(gosterge), dagitan=dagitan,
            sira=dagitan if sira is None else sira, asama=asama,
        )
        el.tur_basi_acikti = el.acti[el.sira]   # ilk turun basinda kimse acmamistir
        return el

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
        if self.yandan_alinan is not None:
            # Yandan alinan tas hala eldeyse (kullanilmadiysa) atma yapilamaz.
            raise HamleHatasi("Yandan aldığın taşı kullanmalısın")
        # Dogrulama bitti; bundan sonrasi durumu degistirir.
        self.eller[o].remove(tas)
        self.atilanlar[o].append(tas)
        # Son tasla bitirenin okey/islek cezasi yazilmaz.
        if self.eller[o]:
            if self.okey.joker_mi(tas):
                self.cezalar.append(CezaKaydi(o, 101, "okey_atma"))
            elif islek_mi(tas, self.yer_perler, self.okey):
                self.cezalar.append(CezaKaydi(o, 101, "islek"))
        self._atma_sonrasi(o, tas)     # elden bilgisi icin sira ilerlemeden once
        self.sira = self.sonraki(o)
        self.asama = "cek"
        self.yandan_yasak = False    # sira ilerledi; yasak sona erdi
        self.yere_indirdi = False
        self.tur_basi_acikti = self.acti[self.sira]

    def _atma_sonrasi(self, o: int, tas: Tas) -> None:
        # Atmadan sonraki el sonu kontrolleri tek yerde.
        if not self.eller[o]:
            # Son tas atildi: o eli bitirdi (orta da bittiyse yine bitistir).
            self.bitti = True
            self.bitiren = o
            self.okey_atarak = self.okey.joker_mi(tas)
            self.elden = not self.tur_basi_acikti
        elif not self.orta:
            self.bitti = True    # orta bitti: el berabere
            self.bitiren = None

    def sonuc(self) -> list[int]:
        # Oyuncu bazinda el sonu puani: puanlama + el icinde yazilan cezalar.
        if not self.bitti:
            raise HamleHatasi("El bitmedi")
        oyuncular = [OyuncuElDurumu(self.acti[i], self.cift_acti[i], self.eller[i])
                     for i in range(4)]
        puanlar = el_sonu_puanla(oyuncular, self.bitiren, self.okey_atarak,
                                 self.elden, self.okey)
        for ceza in self.cezalar:
            puanlar[ceza.oyuncu] += ceza.miktar
        return puanlar

    # ---- yandan alma ----
    def yandan_cek(self, o: int) -> Tas:
        self._sira_kontrol(o, "cek")
        if self.yandan_yasak:
            raise HamleHatasi("Bu tur yandan alamazsın")
        yigin = self.atilanlar[self.onceki(o)]
        if not yigin:
            raise HamleHatasi("Yanda taş yok")
        if self.okey.joker_mi(yigin[-1]):
            raise HamleHatasi("Atılan okey yandan alınamaz")
        tas = yigin.pop()
        self.eller[o].append(tas)
        self.yandan_alinan = tas
        self.asama = "at"
        return tas

    def geri_birak(self, o: int) -> None:
        self._sira_kontrol(o, "at")
        tas = self.yandan_alinan
        if tas is None:
            raise HamleHatasi("Geri bırakacak taş yok")
        if self.yere_indirdi:
            raise HamleHatasi("Yere taş indirdikten sonra geri bırakamazsın")
        self.eller[o].remove(tas)
        self.atilanlar[self.onceki(o)].append(tas)
        self.yandan_alinan = None
        self.asama = "cek"
        self.yandan_yasak = True

    # ---- acma ve isleme ----
    def _el_taslari(self, o: int, kimlikler: list[int]) -> list[Tas]:
        # Kimliklere karsilik gelen taslari elden bulur (elden cikarmaz).
        taslar = []
        for k in kimlikler:
            tas = next((t for t in self.eller[o] if t.kimlik == k), None)
            if tas is None or tas in taslar:
                raise HamleHatasi("Bu taş elinde yok")
            taslar.append(tas)
        return taslar

    def _acis_ortak(self, o: int, kullanilan: list[Tas]) -> int:
        # ac/cift_ac icin ortak kontrol. Yandan acis cezasi uygulanacaksa 1,
        # uygulanmayacaksa 0 dondurur (cagiran bunu 10 ya da 20 ile carpar).
        if len(kullanilan) >= len(self.eller[o]):
            raise HamleHatasi("Son taşı atman lazım")
        yandan = self.yandan_alinan
        if yandan is not None and yandan not in kullanilan:
            if self.acti[o]:
                raise HamleHatasi("Önce yandan aldığın taşı kullanmalısın")
            raise HamleHatasi("Yandan aldığın taşla açmalısın")
        return 1 if (yandan is not None and not self.acti[o]) else 0

    def _acis_bitir(self, o: int, kullanilan: list[Tas], yandan_ceza: int) -> None:
        # Dogrulama bitti: taslari elden cikarir, yandan cezasini yazar.
        for t in kullanilan:
            self.eller[o].remove(t)
        yandan = self.yandan_alinan
        if yandan is not None:
            if yandan_ceza:
                self.cezalar.append(CezaKaydi(
                    self.onceki(o), self.okey.ceza_degeri(yandan) * yandan_ceza,
                    "yandan_acis"))
            if yandan in kullanilan:
                self.yandan_alinan = None

    def ac(self, o: int, perler: list[list[int]]) -> None:
        self._sira_kontrol(o, "at")
        if self.cift_acti[o]:
            raise HamleHatasi("Çift açtın, sadece çift açabilirsin")
        if not perler:
            raise HamleHatasi("Per belirtmedin")
        gruplar = [self._el_taslari(o, p) for p in perler]
        kullanilan = [t for g in gruplar for t in g]
        if len({t.kimlik for t in kullanilan}) != len(kullanilan):
            raise HamleHatasi("Bu taş elinde yok")
        sonuc = acis_dogrula(gruplar, self.okey, en_az=0 if self.acti[o] else 101)
        if not sonuc.gecerli:
            raise HamleHatasi(sonuc.hata)
        ceza = self._acis_ortak(o, kullanilan) * 10
        # Dogrulama bitti; bundan sonrasi durumu degistirir.
        for per in sonuc.perler:
            per.sahip = o
            self.yer_perler.append(per)
        self.acti[o] = True
        self.yere_indirdi = True
        self._acis_bitir(o, kullanilan, ceza)

    def cift_ac(self, o: int, ciftler: list[list[int]]) -> None:
        self._sira_kontrol(o, "at")
        if self.acti[o] and not self.cift_acti[o]:
            raise HamleHatasi("Per açtın, çift açamazsın")
        if not ciftler:
            raise HamleHatasi("Çift belirtmedin")
        gruplar = [self._el_taslari(o, c) for c in ciftler]
        kullanilan = [t for g in gruplar for t in g]
        if len({t.kimlik for t in kullanilan}) != len(kullanilan):
            raise HamleHatasi("Bu taş elinde yok")
        sonuc = cift_acis_dogrula(gruplar, self.okey,
                                  en_az=1 if self.cift_acti[o] else 5)
        if not sonuc.gecerli:
            raise HamleHatasi(sonuc.hata)
        ceza = self._acis_ortak(o, kullanilan) * 20
        for g in gruplar:
            self.yer_ciftler.append((o, g))
        self.acti[o] = True
        self.cift_acti[o] = True
        self.yere_indirdi = True
        self._acis_bitir(o, kullanilan, ceza)

    def _yandan_zorunlu(self, kimlik: int) -> None:
        # Yandan alinan tas bekliyorsa ilk yere indirme hamlesi o tasla olmali;
        # yoksa oyuncu kilitlenir (atamaz, geri birakamaz).
        yandan = self.yandan_alinan
        if yandan is not None and yandan.kimlik != kimlik:
            raise HamleHatasi("Önce yandan aldığın taşı kullanmalısın")

    def isle(self, o: int, kimlik: int, per_no: int, konum: str) -> None:
        self._sira_kontrol(o, "at")
        if not self.acti[o]:
            raise HamleHatasi("Açmadan işleyemezsin")
        if self.cift_acti[o]:
            raise HamleHatasi("Çift açan işleyemez")
        tas = self._el_taslari(o, [kimlik])[0]
        self._yandan_zorunlu(kimlik)
        if not 0 <= per_no < len(self.yer_perler):
            raise HamleHatasi("Böyle bir per yok")
        per = self.yer_perler[per_no]
        if konum not in ("bas", "son"):
            raise HamleHatasi("Geçersiz konum")
        if len(self.eller[o]) <= 1:
            raise HamleHatasi("Son taşı atman lazım")
        yeni = isle_dene(per, tas, konum, self.okey)
        if yeni is None:
            raise HamleHatasi("Bu taş bu pere işlenemez")
        self.eller[o].remove(tas)
        self.yer_perler[per_no] = yeni
        self.yere_indirdi = True
        if self.yandan_alinan == tas:
            self.yandan_alinan = None

    def okey_al(self, o: int, kimlik: int, per_no: int) -> Tas:
        self._sira_kontrol(o, "at")
        if not self.acti[o]:
            raise HamleHatasi("Açmadan okey alamazsın")
        if self.cift_acti[o]:
            raise HamleHatasi("Çift açan okey alamaz")
        tas = self._el_taslari(o, [kimlik])[0]
        self._yandan_zorunlu(kimlik)
        if not 0 <= per_no < len(self.yer_perler):
            raise HamleHatasi("Böyle bir per yok")
        per = self.yer_perler[per_no]
        sonuc = okey_alma_dene(per, tas, self.okey)
        if sonuc is None:
            raise HamleHatasi("Bu taş perdeki okeyin yerine uymuyor")
        yeni, joker = sonuc
        self.eller[o].remove(tas)
        self.eller[o].append(joker)
        self.yer_perler[per_no] = yeni
        self.yere_indirdi = True
        if self.yandan_alinan == tas:
            self.yandan_alinan = None
        # Ceza sadece per açılırken içinde olan okey alınırsa, peri açana yazılır.
        if per.sahip != o and joker.kimlik in per.acilis_okeyleri:
            self.cezalar.append(CezaKaydi(per.sahip, 101, "okey_alindi"))
        return joker
