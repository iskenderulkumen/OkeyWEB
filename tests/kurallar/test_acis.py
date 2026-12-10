# Açış testleri: 101 toplamlı per açışı, 5 çiftlik açış ve tek çiftin geçerliliği.
from okey.kurallar.tas import Okey
from okey.kurallar.acis import acis_dogrula, cift_acis_dogrula
from okey.kurallar.cift import cift_gecerli
from tests.yardimci import taslar

OK = Okey("sari", 8)


def test_101_ustu_acis():
    s = acis_dogrula([taslar("k11 k12 k13"), taslar("m10 m11 m12 m13"), taslar("k9 m9 si9")], OK)
    assert s.gecerli and s.toplam == 36 + 46 + 27  # 109


def test_101_alti_reddedilir():
    s = acis_dogrula([taslar("k11 k12 k13")], OK)
    assert not s.gecerli and s.hata == "Toplam 101'e ulaşmıyor (şu an 36)"


def test_gecersiz_per_reddedilir():
    assert not acis_dogrula([taslar("k1 k2 m3")], OK).gecerli


def test_gecersiz_per_mesaji_okunur():
    s = acis_dogrula([taslar("k1 k2 m3")], OK)
    assert s.hata == "Geçersiz per: Kırmızı 1, Kırmızı 2, Mavi 3"


def test_cift_acis():
    ciftler = [taslar(x) for x in ("k1 k1", "m4 m4", "si7 si7", "k9 s8", "SO SO")]
    s = cift_acis_dogrula(ciftler, OK)
    assert s.gecerli and s.toplam == 5
    s4 = cift_acis_dogrula(ciftler[:4], OK)
    assert not s4.gecerli and s4.hata == "En az 5 çift gerekli (şu an 4)"
    assert not cift_acis_dogrula([taslar("k1 k2")] + ciftler[:4], OK).gecerli


def test_cift_gecerli_kurallari():
    assert cift_gecerli(*taslar("k5 k5"), OK)        # aynı taş
    assert cift_gecerli(*taslar("SO SO"), OK)        # iki sahte okey: ikisi de sari 8
    assert cift_gecerli(*taslar("m2 s8"), OK)        # s8 okey (joker) -> herhangi biriyle olur
    assert not cift_gecerli(*taslar("k5 m5"), OK)    # farklı renk
    assert not cift_gecerli(*taslar("k5 k6"), OK)    # farklı sayı
