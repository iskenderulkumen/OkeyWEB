# Masa sinifinin zaman testleri: bot gecikmesi, hamle suresi, dusme, geri donme,
# el sonu bekleme, bos masa ve son_etkinlik. Hepsi sahte saatle calisir.
import pytest

from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import Ayar, Baslat, BotKoy, Hamle, Sohbet


def hamle(**alanlar):
    return Hamle(tip="hamle", **alanlar)


def masa_kur(bagli=True, el_sayisi=None):
    # 4 insanli, baslamis masa; istenirse hepsi baglanmis olur.
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"Oyuncu{i}", 0.0) for i in range(4)]
    if el_sayisi:
        m.islem(t[0], Ayar(tip="ayar", el_sayisi=el_sayisi), 0.0)
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    if bagli:
        for token in t:
            m.baglandi(token, 0.0)
    return m, t


def bot_masa_kur(el_sayisi=None):
    # Koltuk 0 insan, 1-3 bot. Baslamis masa.
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    if el_sayisi:
        m.islem(t0, Ayar(tip="ayar", el_sayisi=el_sayisi), 0.0)
    for k in (1, 2, 3):
        m.islem(t0, BotKoy(tip="bot_koy", koltuk=k), 0.0)
    m.islem(t0, Baslat(tip="baslat"), 0.0)
    return m, t0


def beraberlige_getir(m, t):
    # Dagitan atar, orta tek tasa iner; siradaki cekip atinca el berabere biter (zaman 3.0).
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 1.0)
    el.orta = el.orta[:1]
    m.islem(t[1], hamle(islem="ortadan_cek"), 2.0)
    m.islem(t[1], hamle(islem="at", kimlik=el.eller[1][0].kimlik), 3.0)


def test_baglandi_koptu_alanlari_ve_surum():
    m, t = masa_kur(bagli=False)
    onceki = m.surum
    m.baglandi(t[1], 5.0)
    assert m.koltuklar[1].bagli is True
    assert m.koltuklar[1].kopma_zamani is None
    assert m.surum == onceki + 1
    m.koptu(t[1], 7.0)
    assert m.koltuklar[1].bagli is False
    assert m.koltuklar[1].kopma_zamani == 7.0
    assert m.surum == onceki + 2


def test_bilinmeyen_anahtar_reddedilir():
    m, t = masa_kur()
    with pytest.raises(MasaHatasi, match="Bu masada değilsin"):
        m.baglandi("yok", 1.0)
    with pytest.raises(MasaHatasi, match="Bu masada değilsin"):
        m.koptu("yok", 1.0)


def test_bot_koltuk_1_sn_sonra_oynar():
    m, t0 = bot_masa_kur()
    el = m.oyun.simdiki_el
    m.islem(t0, hamle(islem="at", kimlik=el.eller[0][0].kimlik), 0.0)
    assert el.sira == 1
    assert m.zaman_kontrol(0.5) is False
    assert el.sira == 1
    assert m.zaman_kontrol(1.0) is True
    assert el.sira == 2


def test_hamle_suresi_dolunca_bot_oynar_koltuk_insan_kalir():
    m, t = masa_kur()
    el = m.oyun.simdiki_el
    o = el.sira
    assert m.zaman_kontrol(29.9) is False
    assert el.sira == o
    surum = m.surum
    assert m.zaman_kontrol(30.0) is True
    assert el.sira != o
    assert m.surum > surum
    assert m.koltuklar[o].bot_devrede is False
    assert m.tur_baslangic == 30.0


def test_dusen_oyuncu_30_sn_sonra_bot_devrede():
    m, t = masa_kur()
    m.koptu(t[1], 0.0)
    m.zaman_kontrol(29.0)
    assert m.koltuklar[1].bot_devrede is False
    assert m.zaman_kontrol(30.0) is True
    assert m.koltuklar[1].bot_devrede is True


def test_geri_donen_oyuncu_koltugu_alir():
    m, t = masa_kur()
    el = m.oyun.simdiki_el
    m.koptu(t[1], -1.0)
    m.zaman_kontrol(29.0)               # bot_devrede olur (sira 0'da, insan bagli: hamle yok)
    assert m.koltuklar[1].bot_devrede is True
    m.baglandi(t[1], 40.0)
    assert m.koltuklar[1].bot_devrede is False
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 40.0)
    assert el.sira == 1
    assert m.zaman_kontrol(41.0) is False       # bot 1 sn'de oynamaz
    assert el.sira == 1
    assert m.zaman_kontrol(70.0) is True        # hamle suresi dolunca oynar
    assert el.sira == 2


def test_kendi_sirasinda_yandan_cekip_dusen_oyuncu():
    m, t = masa_kur()
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 0.0)
    m.islem(t[1], hamle(islem="yandan_cek"), 0.0)
    assert el.yandan_alinan is not None
    m.koptu(t[1], 0.0)
    assert m.zaman_kontrol(29.0) is False
    assert el.sira == 1
    assert m.zaman_kontrol(30.0) is True
    assert el.sira == 2
    assert el.toplam_tas_sayisi() == 106


def test_el_sonu_15_sn_sonra_yeni_el():
    m, t = masa_kur()
    beraberlige_getir(m, t)
    assert m.asama == "el_sonu"
    assert m.zaman_kontrol(17.9) is False
    assert m.asama == "el_sonu"
    assert m.zaman_kontrol(18.0) is True
    assert m.asama == "oyun"
    assert m.oyun.simdiki_el.dagitan == 1
    assert m.tur_baslangic == 18.0


def test_bos_masa():
    m, t = masa_kur(bagli=False)
    assert m.bos_mu(1799.0) is False
    assert m.bos_mu(1800.0) is True
    m.baglandi(t[2], 1000.0)
    assert m.bos_mu(5000.0) is False
    m.koptu(t[2], 2000.0)
    assert m.bos_mu(3799.0) is False      # son etkinlik koptu zamani
    assert m.bos_mu(3800.0) is True


def test_son_etkinlik_katil_islem_baglandi_koptu():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 10.0)
    assert m.son_etkinlik == 10.0
    m.islem(t0, Sohbet(tip="sohbet", metin="selam"), 20.0)
    assert m.son_etkinlik == 20.0
    m.baglandi(t0, 30.0)
    assert m.son_etkinlik == 30.0
    m.koptu(t0, 40.0)
    assert m.son_etkinlik == 40.0


def test_dort_bot_masa_kendi_kendine_biter():
    m, t0 = bot_masa_kur(el_sayisi=2)
    m.koptu(t0, 0.0)
    simdi = 0.0
    for _ in range(2000):
        if m.asama == "bitti":
            break
        simdi += 1.0
        m.zaman_kontrol(simdi)
    assert m.asama == "bitti"
