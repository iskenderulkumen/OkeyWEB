# Masa sinifinin oyun kismi testleri: hamle yonlendirme, el sonu, sonraki el,
# oyun sonu, sohbet ve tepki. Hepsi sahte saatle calisir.
import pytest

from okey.kurallar.el import HamleHatasi
from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import Baslat, Hamle, Ayar, SonrakiEl, Sohbet, Tepki


def baslamis_masa(el_sayisi=None):
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"Oyuncu{i}", 0.0) for i in range(4)]
    if el_sayisi:
        m.islem(t[0], Ayar(tip="ayar", el_sayisi=el_sayisi), 0.0)
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    return m, t


def hamle(**alanlar):
    return Hamle(tip="hamle", **alanlar)


def beraberlige_getir(m, t):
    # Dagitan atar, orta tek tasa iner; siradaki cekip atinca el berabere biter.
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 1.0)
    el.orta = el.orta[:1]
    m.islem(t[1], hamle(islem="ortadan_cek"), 2.0)
    m.islem(t[1], hamle(islem="at", kimlik=el.eller[1][0].kimlik), 3.0)


def test_hamle_yonlendirme_ve_surum():
    m, t = baslamis_masa()
    el = m.oyun.simdiki_el
    onceki = m.surum
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 5.0)
    assert el.sira == 1
    assert m.surum == onceki + 1


def test_sirasi_olmayan_hamle_reddedilir_surum_degismez():
    m, t = baslamis_masa()
    onceki = m.surum
    with pytest.raises(HamleHatasi, match="Sıra sende değil"):
        m.islem(t[2], hamle(islem="ortadan_cek"), 5.0)
    assert m.surum == onceki


def test_hamle_oyun_disinda_reddedilir():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    with pytest.raises(MasaHatasi, match="Şu an hamle yapılamaz"):
        m.islem(t0, hamle(islem="ortadan_cek"), 0.0)


def test_el_sonu_ve_sonraki_el():
    m, t = baslamis_masa()
    beraberlige_getir(m, t)
    assert m.asama == "el_sonu"
    assert m.el_sonu_zamani == 3.0
    assert len(m.gorunum(0, 3.0)["puanlar"]["eller"]) == 1
    assert m.gorunum(0, 3.0)["hamle_kalan"] is None
    with pytest.raises(MasaHatasi, match="Bunu sadece masayı açan yapabilir"):
        m.islem(t[1], SonrakiEl(tip="sonraki_el"), 4.0)
    m.islem(t[0], SonrakiEl(tip="sonraki_el"), 10.0)
    assert m.asama == "oyun"
    assert m.oyun.simdiki_el.dagitan == 1
    assert m.tur_baslangic == 10.0


def test_sonraki_el_yanlis_asamada_reddedilir():
    m, t = baslamis_masa()
    with pytest.raises(MasaHatasi, match="Şu an sonraki ele geçilemez"):
        m.islem(t[0], SonrakiEl(tip="sonraki_el"), 1.0)


def test_oyun_sonu():
    m, t = baslamis_masa(el_sayisi=1)
    beraberlige_getir(m, t)
    assert m.asama == "bitti"
    assert m.gorunum(0, 3.0)["kazananlar"]
    with pytest.raises(MasaHatasi, match="Şu an sonraki ele geçilemez"):
        m.islem(t[0], SonrakiEl(tip="sonraki_el"), 4.0)


def test_tur_baslangic_ve_hamle_kalan():
    m, t = baslamis_masa()
    assert m.tur_baslangic == 0.0
    assert m.gorunum(0, 10.0)["hamle_kalan"] == 20.0
    assert m.gorunum(0, 99.0)["hamle_kalan"] == 0.0
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 12.0)
    assert m.tur_baslangic == 12.0


def test_sohbet_son_50_ve_tepki_3_sn():
    m, t = baslamis_masa()
    for i in range(55):
        m.islem(t[1], Sohbet(tip="sohbet", metin=f"mesaj {i}"), float(i))
    sohbet = m.gorunum(0, 60.0)["sohbet"]
    assert len(sohbet) == 50
    assert sohbet[0]["metin"] == "mesaj 5"
    assert sohbet[0]["koltuk"] == 1 and sohbet[0]["isim"] == "Oyuncu1"
    m.islem(t[2], Tepki(tip="tepki", metin="Bravo"), 100.0)
    assert len(m.gorunum(0, 102.9)["tepkiler"]) == 1
    assert m.gorunum(0, 103.1)["tepkiler"] == []
    # eski tepki yeni tepkiyle birlikte listeden atilir
    m.islem(t[2], Tepki(tip="tepki", metin="Bravo"), 110.0)
    assert len(m.tepkiler) == 1


def test_sohbet_lobide_serbest_ve_surum_artar():
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    onceki = m.surum
    m.islem(t0, Sohbet(tip="sohbet", metin="selam"), 1.0)
    assert m.surum == onceki + 1
    assert m.gorunum(0, 1.0)["sohbet"][0]["metin"] == "selam"


@pytest.mark.parametrize("kotu", ["a\ud800b", "a\x00b"])
def test_sohbet_gecersiz_karakter_reddedilir(kotu):
    m = Masa("ABCD", 0.0)
    t0 = m.katil("Ali", 0.0)
    onceki = m.surum
    with pytest.raises(MasaHatasi, match="Mesaj geçersiz karakter içeriyor"):
        m.islem(t0, Sohbet(tip="sohbet", metin=kotu), 1.0)
    assert m.surum == onceki and m.sohbet == []
