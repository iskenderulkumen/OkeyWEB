# El'in bitisi ve El.sonuc() testleri: son tasi atan eli bitirir.
# Okey sari 8'dir (gosterge sari 7). Ceza degeri: normal tas = sayisi.
import pytest

from okey.kurallar.el import CezaKaydi, El, HamleHatasi
from okey.kurallar.per import per_cozumle
from tests.yardimci import taslar

GOSTERGE = taslar("s7", 900)[0]


def kur(el0, orta="si9 si10", sira=0):
    # 1: m5 m9 (14), 2: si1 si2 (3), 3: k3 k4 (7) ceza degeri.
    eller = [el0, taslar("m5 m9", 200), taslar("si1 si2", 300), taslar("k3 k4", 400)]
    return El.kur(eller, taslar(orta, 500) if orta else [], GOSTERGE,
                  dagitan=0, sira=sira, asama="at")


def acik_yap(el, *oyuncular):
    for o in oyuncular:
        el.acti[o] = True


def test_normal_bitis_sonuc():
    # 0 acmis, son tasi k8 (islek) atar: ceza yazilmaz, bitirir.
    el = kur(taslar("k8", 100))
    per = per_cozumle(taslar("k5 k6 k7", 600), el.okey)
    per.sahip = 2
    el.yer_perler.append(per)
    acik_yap(el, 0, 1, 2, 3)
    el.tur_basi_acikti = True
    el.cezalar.append(CezaKaydi(1, 101, "islek"))   # onceden yazilmis ceza
    el.at(0, 100)
    assert el.bitti and el.bitiren == 0
    assert not el.okey_atarak and not el.elden
    assert len(el.cezalar) == 1                      # bitirene ceza yok
    # 0: 0; 1: 5+9=14 + 101 ceza = 115; 2: 1+2=3; 3: 3+4=7
    assert el.sonuc() == [0, 115, 3, 7]


def test_okey_atarak_bitis():
    el = kur(taslar("s8", 100))
    acik_yap(el, 0, 1, 2, 3)
    el.tur_basi_acikti = True
    el.at(0, 100)
    assert el.bitti and el.bitiren == 0 and el.okey_atarak
    assert el.cezalar == []                          # okey_atma yazilmaz
    # carpan 2: 1: 14*2 = 28; 2: 3*2 = 6; 3: 7*2 = 14
    assert el.sonuc() == [0, 28, 6, 14]


def test_elden_bitis():
    # Tur basinda acmamis: 107 ile acar, kalan k1'i atar.
    a = taslar("k10 k11 k12 k13", 100)
    b = taslar("m10 m11 m12 m13", 110)
    c = taslar("k5 m5 si5", 120)
    son = taslar("k1", 130)
    el = kur(a + b + c + son)
    assert el.tur_basi_acikti is False
    el.ac(0, [[t.kimlik for t in g] for g in (a, b, c)])
    el.at(0, 130)
    assert el.bitti and el.bitiren == 0 and el.elden
    assert el.sonuc() == [0, 202, 202, 202]


def test_berabere_sadece_cezalar():
    # Orta bos; 0 islek k8'i atar (2 tasi vardi): el berabere, ceza kalir.
    el = kur(taslar("k8 m1", 100), orta=None)
    per = per_cozumle(taslar("k5 k6 k7", 600), el.okey)
    per.sahip = 2
    el.yer_perler.append(per)
    acik_yap(el, 0)
    el.at(0, 100)
    assert el.bitti and el.bitiren is None
    assert el.sonuc() == [101, 0, 0, 0]


def test_son_tas_ve_orta_bos_bitis_sayilir():
    el = kur(taslar("k1", 100), orta=None)
    acik_yap(el, 0, 1, 2, 3)
    el.tur_basi_acikti = True
    el.at(0, 100)
    assert el.bitiren == 0
    assert el.sonuc() == [0, 14, 3, 7]


def test_bitmis_elde_hamle_yok():
    el = kur(taslar("k1", 100))
    acik_yap(el, 0)
    el.at(0, 100)
    with pytest.raises(HamleHatasi, match="El bitti"):
        el.ortadan_cek(1)
    with pytest.raises(HamleHatasi, match="El bitti"):
        el.at(1, 200)


def test_bitmemis_elde_sonuc_yok():
    el = kur(taslar("k1 k2", 100))
    with pytest.raises(HamleHatasi, match="El bitmedi"):
        el.sonuc()


def test_tur_basi_acikti_sira_ilerleyince_guncellenir():
    el = kur(taslar("k1 k2", 100))
    el.acti[1] = True
    assert el.tur_basi_acikti is False
    el.at(0, 100)
    assert el.sira == 1 and el.tur_basi_acikti is True
