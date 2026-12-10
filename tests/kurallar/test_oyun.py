# Oyun (cok elli oyun) testleri: dagitan sirasi, el sayisi, toplamlar, kazananlar.
# Hizli bitirmek icin eli berabere (bitiren=None) isaretleriz; puan = sadece cezalar.
import pytest

from okey.kurallar.el import CezaKaydi, HamleHatasi
from okey.kurallar.oyun import Oyun


def eli_bitir(oyun, cezalar=()):
    # Simdiki eli berabere bitirir; cezalar: (oyuncu, miktar) listesi.
    el = oyun.simdiki_el
    el.bitti = True
    el.bitiren = None
    for oyuncu, miktar in cezalar:
        el.cezalar.append(CezaKaydi(oyuncu, miktar, "islek"))
    oyun.el_bitti()


def test_dagitan_sirasi():
    oyun = Oyun(tohum=1)
    dagitanlar = []
    for _ in range(5):
        dagitanlar.append(oyun.yeni_el().dagitan)
        eli_bitir(oyun)
    assert dagitanlar == [0, 1, 2, 3, 0]


def test_iki_el_sonra_bitti():
    oyun = Oyun(el_sayisi=2, tohum=1)
    for _ in range(2):
        assert not oyun.bitti
        oyun.yeni_el()
        eli_bitir(oyun)
    assert oyun.bitti
    with pytest.raises(HamleHatasi, match="Oyun bitti"):
        oyun.yeni_el()


def test_toplamlar():
    oyun = Oyun(tohum=1)
    oyun.yeni_el()
    eli_bitir(oyun, [(0, 101), (2, 20)])
    oyun.yeni_el()
    eli_bitir(oyun, [(0, 5), (3, 10)])
    assert oyun.toplamlar() == [106, 0, 20, 10]


def test_kazananlar_berabere():
    oyun = Oyun(tohum=1)
    oyun.yeni_el()
    eli_bitir(oyun, [(0, 50), (3, 50)])
    assert oyun.kazananlar() == [1, 2]
    oyun.yeni_el()
    eli_bitir(oyun, [(1, 10), (2, 10)])
    assert oyun.kazananlar() == [1, 2]


def test_kazananlar_tek():
    oyun = Oyun(tohum=1)
    oyun.yeni_el()
    eli_bitir(oyun, [(0, 5), (1, 7), (2, 9), (3, 9)])
    assert oyun.kazananlar() == [0]


def test_el_bitmeden_yeni_el():
    oyun = Oyun(tohum=1)
    oyun.yeni_el()
    with pytest.raises(HamleHatasi, match="El bitmedi"):
        oyun.yeni_el()
    # El bitti ama kaydedilmediyse de yeni el acilamaz.
    oyun.simdiki_el.bitti = True
    with pytest.raises(HamleHatasi, match="El bitmedi"):
        oyun.yeni_el()


def test_el_bitti_bitmemis_el_ve_cift_kayit():
    oyun = Oyun(tohum=1)
    oyun.yeni_el()
    with pytest.raises(HamleHatasi, match="El bitmedi"):
        oyun.el_bitti()
    eli_bitir(oyun)
    with pytest.raises(HamleHatasi, match="El zaten kaydedildi"):
        oyun.el_bitti()
    assert len(oyun.el_puanlari) == 1


def test_ayni_tohum_ayni_dagitim():
    a = Oyun(tohum=7).yeni_el()
    b = Oyun(tohum=7).yeni_el()
    assert a.gosterge == b.gosterge and a.eller == b.eller


def test_el_sayisi_en_az_bir():
    with pytest.raises(ValueError, match="El sayısı en az 1 olmalı"):
        Oyun(el_sayisi=0)
    with pytest.raises(ValueError):
        Oyun(el_sayisi=-3)
