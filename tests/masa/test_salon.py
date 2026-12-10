# Salon testleri: oda kodu bicimi, benzersizlik, masa bulma, katilma ve temizlik.
# Rastgelelik sabit tohumla (random.Random) verilir ki testler hep ayni sonucu versin.
import random
import re

import pytest

from okey.masa.ayarlar import BOS_MASA_SURESI
from okey.masa.masa import MasaHatasi
from okey.masa.salon import Salon


def yeni_salon() -> Salon:
    return Salon(random.Random(1))


def test_kod_bicimi():
    salon = yeni_salon()
    kod, token = salon.masa_ac("Ali", 0.0)
    assert re.fullmatch("[A-HJ-NP-Z]{4}", kod)
    assert token
    assert salon.masalar[kod].kod == kod


def test_rng_verilmezse_de_calisir():
    kod, _ = Salon().masa_ac("Ali", 0.0)
    assert re.fullmatch("[A-HJ-NP-Z]{4}", kod)


def test_200_masada_kodlar_benzersiz():
    salon = yeni_salon()
    kodlar = {salon.masa_ac("Ali", 0.0)[0] for _ in range(200)}
    assert len(kodlar) == 200
    assert len(salon.masalar) == 200


def test_cakisan_kod_atlanir():
    # Ayni tohumla ayni ilk kod uretilir; ikinci salon onu bos gormemeli.
    ilk = Salon(random.Random(5)).masa_ac("Ali", 0.0)[0]
    salon = Salon(random.Random(5))
    salon.masa_ac("Ali", 0.0)
    salon.rng = random.Random(5)   # ayni diziyi tekrar ver
    ikinci, _ = salon.masa_ac("Veli", 0.0)
    assert ikinci != ilk


def test_masa_bul_buyuk_kucuk_harf_duyarsiz():
    salon = yeni_salon()
    kod, _ = salon.masa_ac("Ali", 0.0)
    assert salon.masa_bul(kod.lower()) is salon.masa_bul(kod)
    assert salon.masa_bul(f"  {kod.lower()} ") is salon.masalar[kod]


def test_olmayan_kod_hata_verir():
    with pytest.raises(MasaHatasi, match="Masa bulunamadı"):
        yeni_salon().masa_bul("ZZZZ")


def test_gecersiz_isimle_masa_acilmaz():
    salon = yeni_salon()
    with pytest.raises(MasaHatasi):
        salon.masa_ac("   ", 0.0)
    assert salon.masalar == {}


def test_katil_token_doner_ve_koltuga_oturur():
    salon = yeni_salon()
    kod, _ = salon.masa_ac("Ali", 0.0)
    token = salon.katil(kod.lower(), "Veli", 1.0)
    assert salon.masalar[kod].koltuk_bul(token) == 1


def test_olmayan_masaya_katilinamaz():
    with pytest.raises(MasaHatasi, match="Masa bulunamadı"):
        yeni_salon().katil("ABCD", "Veli", 0.0)


def test_temizle_sadece_bos_masalari_siler():
    salon = yeni_salon()
    kod_a, token_a = salon.masa_ac("Ali", 0.0)
    kod_b, _ = salon.masa_ac("Veli", 0.0)
    simdi = BOS_MASA_SURESI + 10
    # A masasinda insan bagli ve etkin; B masasinin oyuncusu koptu.
    salon.masalar[kod_a].baglandi(token_a, simdi)
    salon.masalar[kod_b].koptu(salon.masalar[kod_b].koltuklar[0].token, 0.0)
    assert salon.temizle(simdi) == [kod_b]
    assert list(salon.masalar) == [kod_a]
