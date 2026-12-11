# Oyun bitince yeniden katilma: anahtarini kaybeden oyuncu "bitti" asamasinda ayni linkten
# katilinca kopuk bir insanin koltugunu (puani ve gecmisiyle) devralir.
import pytest

from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import Ayar, Baslat, BotKoy, TekrarOyna


def bitmis_masa():
    # Koltuk 0 Ali, 1 Veli, 3 Can (insanlar, hepsi bagli); koltuk 2 bot. Tek elli oyun sonuna kadar.
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    t1 = m.katil("Veli", 0.0)
    m.islem(t0, BotKoy(tip="bot_koy", koltuk=2), 0.0)
    t3 = m.katil("Can", 0.0)
    t = {0: t0, 1: t1, 3: t3}
    m.islem(t0, Ayar(tip="ayar", el_sayisi=1), 0.0)
    m.islem(t0, Baslat(tip="baslat"), 0.0)
    simdi = 0.0
    for _ in range(2000):
        if m.asama == "bitti":
            return m, t, simdi
        simdi += 31.0
        for token in t.values():
            m.baglandi(token, simdi)   # kopuk sayilmasinlar
        m.zaman_kontrol(simdi)
    raise AssertionError("oyun bitmedi")


def test_bitti_asamasinda_kopuk_insanin_koltugu_devralinir():
    m, t, simdi = bitmis_masa()
    m.koptu(t[1], simdi)
    m.zaman_kontrol(simdi + 100.0)        # koltuk bota devredilmis olsun
    assert m.koltuklar[1].bot_devrede
    toplamlar = m.oyun.toplamlar()
    gecmis = list(m.gecmis)
    yeni = m.katil("Yeni", simdi + 101.0)
    assert m.koltuk_bul(yeni) == 1
    koltuk = m.koltuklar[1]
    assert koltuk.isim == "Yeni" and koltuk.token == yeni and not koltuk.bot
    assert koltuk.bot_devrede is False
    assert koltuk.bagli is False and koltuk.kopma_zamani == simdi + 101.0
    # Puanlar ve gecmis koltukta kalir.
    assert m.oyun.toplamlar() == toplamlar and m.gecmis == gecmis
    # Eski anahtar cikarilanlara yazilir (sunucu bagliysa kapatsin).
    assert m.cikarilanlar == [t[1]]


def test_ilk_kopuk_insan_koltugu_secilir():
    m, t, simdi = bitmis_masa()
    m.koptu(t[3], simdi)
    m.koptu(t[1], simdi)
    yeni = m.katil("Yeni", simdi)
    assert m.koltuk_bul(yeni) == 1
    assert m.koltuklar[3].isim == "Can"


def test_herkes_bagliyken_devralinamaz_bot_koltugu_alinmaz():
    m, t, simdi = bitmis_masa()
    onceki = m.surum
    with pytest.raises(MasaHatasi, match="Oyun başladı"):
        m.katil("Yeni", simdi)
    assert m.koltuklar[2].bot and m.surum == onceki and m.cikarilanlar == []


def test_eski_anahtar_artik_gecersiz():
    m, t, simdi = bitmis_masa()
    m.koptu(t[1], simdi)
    yeni = m.katil("Yeni", simdi)
    assert m.koltuk_bul(t[1]) is None
    with pytest.raises(MasaHatasi, match="Bu masada değilsin"):
        m.baglandi(t[1], simdi)
    with pytest.raises(MasaHatasi, match="Bu masada değilsin"):
        m.islem(t[1], TekrarOyna(tip="tekrar_oyna"), simdi)
    m.baglandi(yeni, simdi)
    assert m.koltuklar[1].bagli


@pytest.mark.parametrize("asama", ["oyun", "el_sonu"])
def test_oyun_ve_el_sonunda_devralinamaz(asama):
    m, t, simdi = bitmis_masa()
    m.koptu(t[1], simdi)
    m.asama = asama
    with pytest.raises(MasaHatasi, match="Oyun başladı"):
        m.katil("Yeni", simdi)
    assert m.koltuklar[1].isim == "Veli"
