# El'in temel testleri: dagitma, cekme, atma, sira ve atma cezalari.
# Okey, gosterge sari 7 oldugu icin sari 8'dir.
import random

import pytest

from okey.kurallar.el import CezaKaydi, El, HamleHatasi
from okey.kurallar.per import per_cozumle
from tests.yardimci import taslar


def test_dagitim_sayilari():
    el = El.dagit(random.Random(1), dagitan=2)
    assert [len(x) for x in el.eller] == [21, 21, 22, 21]
    assert len(el.orta) == 20 and not el.gosterge.sahte
    assert el.sira == 2 and el.asama == "at" and el.toplam_tas_sayisi() == 106


def test_sira_ve_asama_hatalari():
    el = El.dagit(random.Random(1), dagitan=0)
    with pytest.raises(HamleHatasi, match="Sıra sende değil"):
        el.at(1, el.eller[1][0].kimlik)
    with pytest.raises(HamleHatasi, match="Zaten taş çektin"):
        el.ortadan_cek(0)
    el.at(0, el.eller[0][0].kimlik)
    assert el.sira == 1 and el.asama == "cek" and len(el.atilanlar[0]) == 1
    with pytest.raises(HamleHatasi, match="Önce taş çekmelisin"):
        el.at(1, el.eller[1][0].kimlik)
    once = len(el.eller[1])
    el.ortadan_cek(1)
    assert len(el.eller[1]) == once + 1
    assert el.toplam_tas_sayisi() == 106


def test_hatali_hamle_durumu_degistirmez():
    el = El.dagit(random.Random(3), dagitan=0)
    kopya = [list(x) for x in el.eller]
    with pytest.raises(HamleHatasi, match="Bu taş elinde yok"):
        el.at(0, el.eller[1][0].kimlik)
    assert el.eller == kopya and el.sira == 0
    assert el.atilanlar == [[], [], [], []] and el.cezalar == []


def test_orta_bitince_berabere():
    # Orta bos, oyuncu 1 cekmis durumda; at -> el berabere biter.
    gosterge = taslar("s7", 900)[0]
    eller = [taslar("k1 k2", 100), taslar("m1 m2", 200), taslar("si1 si2", 300),
             taslar("k3 k4", 400)]
    el = El.kur(eller, [], gosterge, dagitan=0, sira=1, asama="at")
    el.at(1, eller[1][0].kimlik)
    assert el.bitti and el.bitiren is None
    with pytest.raises(HamleHatasi, match="El bitti"):
        el.ortadan_cek(2)


def test_islek_atana_101_ceza():
    # Yerde k5 k6 k7 per (sahip 2); oyuncu 0 elindeki k8'i atinca islek.
    gosterge = taslar("s7", 900)[0]
    k8 = taslar("k8", 100)[0]
    eller = [[k8] + taslar("m1 m3", 110), taslar("m5 m9", 200),
             taslar("si1 si2", 300), taslar("k3 k4", 400)]
    el = El.kur(eller, taslar("si9 si10", 500), gosterge, dagitan=0)
    per = per_cozumle(taslar("k5 k6 k7", 600), el.okey)
    per.sahip = 2
    el.yer_perler = [per]
    el.acti[2] = True
    el.at(0, k8.kimlik)
    assert el.cezalar == [CezaKaydi(0, 101, "islek")]
    assert el.sira == 1 and el.asama == "cek"


def test_okey_atana_101_ceza():
    # Oyuncu 0 elindeki jokeri (sari 8) atinca okey_atma cezasi alir.
    gosterge = taslar("s7", 900)[0]
    joker = taslar("s8", 100)[0]
    eller = [[joker] + taslar("m1 m3", 110), taslar("m5 m9", 200),
             taslar("si1 si2", 300), taslar("k3 k4", 400)]
    el = El.kur(eller, taslar("si9 si10", 500), gosterge, dagitan=0)
    el.at(0, joker.kimlik)
    assert el.cezalar == [CezaKaydi(0, 101, "okey_atma")]
