from collections import Counter
from okey.kurallar.tas import deste_olustur, okey_belirle, Okey, Tas
from tests.yardimci import taslar

def test_deste_106_tas_ve_dagilim():
    d = deste_olustur()
    assert len(d) == 106
    assert len({t.kimlik for t in d}) == 106
    assert sum(t.sahte for t in d) == 2
    sayac = Counter((t.renk, t.sayi) for t in d if not t.sahte)
    assert len(sayac) == 52 and set(sayac.values()) == {2}

def test_okey_gostergenin_bir_ustu():
    assert okey_belirle(taslar("s7")[0]) == Okey("sari", 8)
    assert okey_belirle(taslar("m13")[0]) == Okey("mavi", 1)

def test_joker_ve_sahte_degerleri():
    ok = Okey("sari", 8)
    s8, sahte, k5 = taslar("s8 SO k5")
    assert ok.joker_mi(s8) and not ok.joker_mi(sahte) and not ok.joker_mi(k5)
    assert ok.deger(s8) is None
    assert ok.deger(sahte) == ("sari", 8)
    assert ok.deger(k5) == ("kirmizi", 5)
    assert [ok.ceza_degeri(t) for t in (s8, sahte, k5)] == [101, 8, 5]

def test_sahte_gosterge_olamaz():
    import pytest
    with pytest.raises(ValueError):
        okey_belirle(taslar("SO")[0])


def test_tas_yazisi_okunur():
    from okey.kurallar.tas import tas_yazisi
    assert tas_yazisi(Tas(1, "kirmizi", 1)) == "Kırmızı 1"
    assert tas_yazisi(Tas(2, "siyah", 13)) == "Siyah 13"
    assert tas_yazisi(Tas(3, None, 0, sahte=True)) == "Sahte okey"
