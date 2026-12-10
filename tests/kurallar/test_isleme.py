# Islemenin testleri: yerdeki pere tas ekleme, okeyi alma ve islek kontrolu.
# Okey sari 8'dir (OK), yani "s8" joker olarak kullanilir.
from okey.kurallar.tas import Okey
from okey.kurallar.per import per_cozumle
from okey.kurallar.isleme import isle_dene, okey_alma_dene, islek_mi
from tests.yardimci import taslar

OK = Okey("sari", 8)


def per(m, sahip=0):
    p = per_cozumle(taslar(m), OK); p.sahip = sahip; return p


def test_seriye_bastan_sondan_isleme():
    p = per("k5 k6 k7")
    assert isle_dene(p, taslar("k4")[0], "bas", OK).sayilar == [4, 5, 6, 7]
    assert isle_dene(p, taslar("k8")[0], "son", OK).sayilar == [5, 6, 7, 8]
    assert isle_dene(p, taslar("k9")[0], "son", OK) is None
    assert isle_dene(per("m11 m12 m13"), taslar("m1")[0], "son", OK).sayilar == [11, 12, 13, 1]


def test_gruba_isleme():
    p = per("k9 m9 si9")
    assert len(isle_dene(p, taslar("s9")[0], "son", OK).taslar) == 4
    assert isle_dene(p, taslar("k9")[0], "son", OK) is None


def test_sahip_korunur_ve_orijinal_degismez():
    p = per("k5 k6 k7", sahip=2)
    yeni = isle_dene(p, taslar("k8")[0], "son", OK)
    assert yeni.sahip == 2 and len(p.taslar) == 3


def test_tur_korunur():
    # k9 m9 + joker grup; k9 degil ama k10 eklemek seri olurdu -> reddedilir
    g = per("k9 m9 s8")
    assert isle_dene(g, taslar("si9")[0], "son", OK).tur == "grup"
    assert isle_dene(g, taslar("k10")[0], "son", OK) is None
    # k9 s8 s8 bir seridir (iki joker); m9 eklenince taslar grup olurdu ama
    # per seri oldugu icin reddedilmeli.
    s = per("k9 s8 s8")
    assert s.tur == "seri"
    assert isle_dene(s, taslar("m9")[0], "son", OK) is None
    assert okey_alma_dene(s, taslar("m9")[0], OK) is None


def test_jokerle_isleme():
    p = per("k5 k6 k7")
    assert isle_dene(p, taslar("s8")[0], "son", OK).sayilar == [5, 6, 7, 8]


def test_okey_alma_seri_ve_grup():
    sonuc = okey_alma_dene(per("k5 s8 k7"), taslar("k6")[0], OK)
    yeni, alinan = sonuc
    assert OK.joker_mi(alinan) and yeni.joker_konumlari(OK) == []
    assert okey_alma_dene(per("k5 s8 k7"), taslar("k8")[0], OK) is None
    assert okey_alma_dene(per("k9 m9 s8"), taslar("si9")[0], OK) is not None
    assert okey_alma_dene(per("k9 m9 s8"), taslar("k9")[0], OK) is None


def test_okey_alma_jokerle_olmaz():
    assert okey_alma_dene(per("k5 s8 k7"), taslar("s8")[0], OK) is None


def test_islek():
    yer = [per("k5 k6 k7"), per("k9 m9 si9"), per("m3 s8 m5")]
    assert islek_mi(taslar("k8")[0], yer, OK)        # seri sonuna
    assert islek_mi(taslar("s9")[0], yer, OK)        # gruba
    assert islek_mi(taslar("m4")[0], yer, OK)        # okeyin yerine
    assert not islek_mi(taslar("si1")[0], yer, OK)
    assert not islek_mi(taslar("s8")[0], yer, OK)    # okey atmak islek degil
    assert not islek_mi(taslar("k8")[0], [], OK)     # yerde per yok
