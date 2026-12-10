# Masa sinifinin lobi kisminin testleri: katilim, koltuklar, yonetici, bot, baslatma.
# Hepsi sahte saatle (simdi=0.0) calisir.
import pytest

from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import Ayar, Baslat, BotKaldir, BotKoy, Sohbet


def dort_kisilik():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"Oyuncu{i}", 0.0) for i in range(4)]
    return m, t


def test_acan_yonetici_koltuk_0():
    m = Masa("ABCD", 0)
    t0 = m.katil("Ali", 0)
    assert m.koltuk_bul(t0) == 0
    assert m.gorunum(0, 0)["yonetici"] is True


def test_katilim_ilk_bos_koltuk_ve_dolu():
    m, t = dort_kisilik()
    assert [m.koltuk_bul(x) for x in t] == [0, 1, 2, 3]
    with pytest.raises(MasaHatasi, match="Masa dolu"):
        m.katil("Besinci", 0.0)


def test_bot_koyulan_koltuk_atlanir():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    m.islem(t0, BotKoy(tip="bot_koy", koltuk=1), 0.0)
    t = m.katil("Veli", 0.0)
    assert m.koltuk_bul(t) == 2
    assert m.koltuklar[1].isim == "Bot 1" and m.koltuklar[1].bot


def test_isim_kurallari():
    m = Masa("ABCD", 0.0)
    for kotu in ("  ", "a" * 17):
        with pytest.raises(MasaHatasi, match="İsim 1-16 karakter olmalı"):
            m.katil(kotu, 0.0)
    assert m.surum == 0
    m.katil("  Ayşe ", 0.0)
    assert m.koltuklar[0].isim == "Ayşe"


def test_yonetici_yetkisi():
    m, t = dort_kisilik()
    onceki = m.surum
    with pytest.raises(MasaHatasi, match="Bunu sadece masayı açan yapabilir"):
        m.islem(t[1], Baslat(tip="baslat"), 0.0)
    assert m.surum == onceki and m.asama == "lobi"


def test_bilinmeyen_anahtar():
    m, _ = dort_kisilik()
    with pytest.raises(MasaHatasi, match="Bu masada değilsin"):
        m.islem("yok", Baslat(tip="baslat"), 0.0)


def test_bot_koy_kaldir_ve_baslat():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    m.katil("Veli", 0.0)
    m.islem(t0, BotKoy(tip="bot_koy", koltuk=2), 0.0)
    m.islem(t0, BotKoy(tip="bot_koy", koltuk=3), 0.0)
    m.islem(t0, Baslat(tip="baslat"), 0.0)
    assert m.asama == "oyun"
    assert sum(m.gorunum(0, 0)["el"]["tas_sayilari"]) == 85


def test_bot_hatalari_ve_kaldirma():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    m.katil("Veli", 0.0)
    onceki = m.surum
    with pytest.raises(MasaHatasi, match="Koltuk dolu"):
        m.islem(t0, BotKoy(tip="bot_koy", koltuk=1), 0.0)
    with pytest.raises(MasaHatasi, match="Bu koltukta bot yok"):
        m.islem(t0, BotKaldir(tip="bot_kaldir", koltuk=1), 0.0)
    assert m.surum == onceki
    m.islem(t0, BotKoy(tip="bot_koy", koltuk=2), 0.0)
    m.islem(t0, BotKaldir(tip="bot_kaldir", koltuk=2), 0.0)
    assert m.koltuklar[2] is None


def test_eksik_koltukla_baslatilamaz():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    onceki = m.surum
    with pytest.raises(MasaHatasi, match="4 koltuk dolmadan başlatılamaz"):
        m.islem(t0, Baslat(tip="baslat"), 0.0)
    assert m.asama == "lobi" and m.surum == onceki


def test_baslamis_oyuna_katilinamaz():
    m, t = dort_kisilik()
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    with pytest.raises(MasaHatasi, match="Oyun başladı"):
        m.katil("Gec", 0.0)
    with pytest.raises(MasaHatasi, match="Oyun zaten başladı"):
        m.islem(t[0], Baslat(tip="baslat"), 0.0)
    with pytest.raises(MasaHatasi, match="Oyun zaten başladı"):
        m.islem(t[0], Ayar(tip="ayar", el_sayisi=2), 0.0)


def test_ayar_el_sayisi():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    m.islem(t0, Ayar(tip="ayar", el_sayisi=3), 0.0)
    assert m.gorunum(0, 0)["el_sayisi"] == 3


def test_diger_mesajlar_simdilik_yapilamaz():
    m, t = dort_kisilik()
    with pytest.raises(MasaHatasi, match="Şu an yapılamaz"):
        m.islem(t[0], Sohbet(tip="sohbet", metin="selam"), 0.0)


def test_gorunum_anahtarlari_ve_surum():
    m, t = dort_kisilik()
    g = m.gorunum(2, 0.0)
    assert list(g) == ["kod", "asama", "ben", "yonetici", "el_sayisi", "koltuklar", "el",
                       "puanlar", "kazananlar", "hamle_kalan", "sohbet", "tepkiler", "surum"]
    assert g["ben"] == 2 and g["yonetici"] is False and g["el"] is None
    assert g["koltuklar"][0] == {"isim": "Oyuncu0", "bot": False, "bagli": False, "bot_devrede": False}
    assert g["surum"] == 4   # 4 katilim
