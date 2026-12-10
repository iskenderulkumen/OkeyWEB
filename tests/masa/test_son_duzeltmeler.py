# Son duzeltme dalgasi testleri: gecersiz isim, katilip hic baglanmayan oyuncu,
# tepki/sohbet kimlikleri ve el sonu geri sayimi.
import pytest

from okey.masa.ayarlar import DUSME_BEKLEME, EL_SONU_BEKLEME
from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import Baslat, BotKoy, Hamle, Sohbet, Tepki


@pytest.mark.parametrize("kotu", ["x\ud800", "a\x00b"])
def test_gecersiz_karakterli_isim_reddedilir(kotu):
    m = Masa("ABCD", 0.0)
    with pytest.raises(MasaHatasi, match="İsim geçersiz karakter içeriyor"):
        m.katil(kotu, 0.0)
    assert m.koltuklar == [None] * 4 and m.surum == 0


def test_katilip_hic_baglanmayan_oyuncu_bota_devredilir():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)          # koltuk 0 (masa acan) da kapsanir
    t1 = m.katil("Veli", 0.0)
    assert m.koltuklar[0].kopma_zamani == 0.0 and m.koltuklar[1].kopma_zamani == 0.0
    for k in (2, 3):
        m.islem(t0, BotKoy(tip="bot_koy", koltuk=k), 0.0)
    # Lobide sure dolsa da asama degismez, kimse oynamaz.
    assert m.zaman_kontrol(DUSME_BEKLEME) is True
    assert m.asama == "lobi" and m.oyun is None
    # Baglanan oyuncu bot olmaz.
    m.baglandi(t1, DUSME_BEKLEME)
    assert m.koltuklar[1].bot_devrede is False
    assert m.koltuklar[0].bot_devrede is True


def test_lobide_sure_dolmadan_bot_devri_olmaz():
    m = Masa("ABCD", 0.0)
    m.katil("Ali", 0.0)
    assert m.zaman_kontrol(DUSME_BEKLEME - 1) is False
    assert m.koltuklar[0].bot_devrede is False


def test_baglanan_oyuncu_kopma_zamani_temizlenir():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    m.baglandi(t0, 1.0)
    assert m.koltuklar[0].kopma_zamani is None


def baslamis_masa():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(4)]
    for tok in t:
        m.baglandi(tok, 0.0)
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    return m, t


def test_tepki_ve_sohbet_artan_kimlik_alir():
    m, t = baslamis_masa()
    m.islem(t[1], Sohbet(tip="sohbet", metin="a"), 1.0)
    m.islem(t[2], Sohbet(tip="sohbet", metin="b"), 1.0)
    m.islem(t[1], Tepki(tip="tepki", metin="Bravo"), 1.0)
    m.islem(t[2], Tepki(tip="tepki", metin="Bravo"), 1.5)
    g = m.gorunum(0, 2.0)
    assert [s["id"] for s in g["sohbet"]] == [1, 2]
    assert [x["id"] for x in g["tepkiler"]] == [3, 4]   # sohbet ve tepki ayni sayaci kullanir
    m.islem(t[3], Sohbet(tip="sohbet", metin="c"), 3.0)
    assert m.gorunum(0, 3.0)["sohbet"][-1]["id"] == 5


def test_el_sonu_kalan():
    m, t = baslamis_masa()
    assert m.gorunum(0, 1.0)["el_sonu_kalan"] is None
    m.asama = "el_sonu"
    m.oyun.simdiki_el.bitti = True    # el_sonu ozeti bitmis el ister
    m.el_sonu_zamani = 10.0
    assert m.gorunum(0, 15.0)["el_sonu_kalan"] == EL_SONU_BEKLEME - 5.0
    assert m.gorunum(0, 500.0)["el_sonu_kalan"] == 0.0
