# puan.py testleri: el sonu puanlaması (çift açış, okey atarak bitiş, elden bitiş, berabere).
from okey.kurallar.tas import Okey
from okey.kurallar.puan import OyuncuElDurumu, el_sonu_puanla
from tests.yardimci import taslar

OK = Okey("sari", 8)


def d(acti, m, cift=False):
    return OyuncuElDurumu(acti, cift, taslar(m) if m else [])


def test_normal_bitis():
    o = [d(True, ""), d(True, "k5 m7"), d(False, "k1 k2 k3"), d(True, "s8 si2")]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 12, 101, 103]


def test_cift_acan_kendi_cezasi_2_kat():
    o = [d(True, ""), d(True, "k5 m7", cift=True), d(False, "k1"), d(True, "k2")]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 24, 101, 2]


def test_okey_atarak_bitis_2_kat():
    o = [d(True, ""), d(True, "k5 m7"), d(False, "k1"), d(True, "k2")]
    assert el_sonu_puanla(o, 0, True, False, OK) == [0, 24, 202, 4]


def test_cift_acan_bitirince_2_kat_okeyle_4_kat():
    o = [d(True, "", cift=True), d(True, "k5"), d(False, "k1"), d(True, "k2", cift=True)]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 10, 202, 8]
    assert el_sonu_puanla(o, 0, True, False, OK) == [0, 20, 404, 16]


def test_elden_bitis_herkese_202():
    o = [d(True, ""), d(True, "k5"), d(False, "k1"), d(True, "s8")]
    assert el_sonu_puanla(o, 0, True, True, OK) == [0, 202, 202, 202]


def test_berabere():
    assert el_sonu_puanla([d(False, "k1")] * 4, None, False, False, OK) == [0, 0, 0, 0]
