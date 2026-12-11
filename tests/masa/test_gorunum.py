# Koltuga ozel gorunum testleri: oyuncu sadece kendi elini gormeli,
# gizli taslar (diger eller, orta deste, atilan yigin altlari) JSON'da gecmemeli.
import json
import random

from okey.kurallar.el import El
from okey.masa.gorunum import el_gorunumu, tas_json
from tests.yardimci import taslar


def test_tas_json():
    assert tas_json(taslar("k5")[0]) == {"k": 1000, "r": "kirmizi", "s": 5, "sahte": False}
    assert tas_json(taslar("SO")[0])["sahte"] is True


def test_gorunum_sadece_kendi_eli():
    el = El.dagit(random.Random(3), dagitan=0)
    for koltuk in range(4):
        g = el_gorunumu(el, koltuk)
        benim = {t["k"] for t in g["elim"]}
        assert benim == {t.kimlik for t in el.eller[koltuk]}
        diger = {t.kimlik for o in range(4) if o != koltuk for t in el.eller[o]}
        orta = {t.kimlik for t in el.orta}
        metin = json.dumps(g)
        for kimlik in diger | orta:            # hicbir gizli tas kimligi JSON'da gecmez
            assert f'"k": {kimlik},' not in metin
        assert g["tas_sayilari"] == [len(x) for x in el.eller]
        assert g["orta_sayisi"] == 20


def test_atilanlar_sadece_ust():
    el = El.dagit(random.Random(2), dagitan=0)
    atilan = el.eller[0][0]
    el.at(0, atilan.kimlik)
    g = el_gorunumu(el, 2)
    assert g["atilanlar"][0] == {"ust": tas_json(atilan), "sayi": 1}
    for i in (1, 2, 3):
        assert g["atilanlar"][i] == {"ust": None, "sayi": 0}


def test_atilanlar_yiginda_sadece_en_ust():
    # Ayni yiginda iki tas varsa sadece sonuncusu gorunur, sayi 2 olur.
    el = El.dagit(random.Random(2), dagitan=0)
    ilk, ikinci = el.eller[0][0], el.eller[0][1]
    el.atilanlar[0] = [ilk, ikinci]
    g = el_gorunumu(el, 1)
    assert g["atilanlar"][0] == {"ust": tas_json(ikinci), "sayi": 2}
    assert f'"k": {ilk.kimlik},' not in json.dumps(g)


def test_yandan_alinan_sadece_sira_sahibine():
    el = El.dagit(random.Random(5), dagitan=0)
    el.at(0, el.eller[0][0].kimlik)     # oyuncu 0 atar
    alinan = el.yandan_cek(1)           # oyuncu 1 yandan ceker
    assert el.sira == 1
    assert el_gorunumu(el, 1)["yandan_alinan"] == alinan.kimlik
    assert el_gorunumu(el, 2)["yandan_alinan"] is None


def test_yandan_yasak_sadece_sira_sahibine():
    # Geri birakan oyuncu bu tur yandan alamaz; bunu sadece sirasi gelen oyuncu bilir.
    el = El.dagit(random.Random(5), dagitan=0)
    el.at(0, el.eller[0][0].kimlik)
    el.yandan_cek(1)
    assert el_gorunumu(el, 1)["yandan_yasak"] is False
    el.geri_birak(1)
    assert el_gorunumu(el, 1)["yandan_yasak"] is True
    assert el_gorunumu(el, 2)["yandan_yasak"] is False
    anahtarlar = list(el_gorunumu(el, 1))
    assert anahtarlar.index("yandan_yasak") == anahtarlar.index("yandan_alinan") + 1


def test_gorunum_json_serilestirilebilir():
    el = El.dagit(random.Random(1), dagitan=0)
    json.dumps(el_gorunumu(el, 0))


def test_elden_alani_bitirenin_yaninda():
    # Ekran "elden bitirdi" yazabilsin diye el.elden gorunumde; bitiren'den hemen sonra gelir.
    el = El.dagit(random.Random(3), dagitan=0)
    g = el_gorunumu(el, 0)
    assert g["elden"] is False
    anahtarlar = list(g)
    assert anahtarlar.index("elden") == anahtarlar.index("bitiren") + 1
    el.elden = True
    assert el_gorunumu(el, 2)["elden"] is True
