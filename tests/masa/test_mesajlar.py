# Gelen mesaj semasinin testleri: gecerli mesajlar cozulur, bozuklar Turkce hata verir.
import pytest

from okey.masa.mesajlar import Hamle, MesajHatasi, Sohbet, Tepki, TekrarOyna, mesaj_coz


def test_gecerli_hamleler():
    m = mesaj_coz('{"tip":"hamle","islem":"at","kimlik":5}')
    assert isinstance(m, Hamle) and m.islem == "at" and m.kimlik == 5
    m = mesaj_coz('{"tip":"hamle","islem":"ac","perler":[[1,2,3]]}')
    assert m.perler == [[1, 2, 3]]


def test_bozuk_mesajlar():
    for ham, beklenen in [
        ("{bozuk", "Mesaj okunamadı"),
        ('{"tip":"yok"}', "Geçersiz mesaj"),
        ('{"tip":"hamle","islem":"at"}', "Geçersiz mesaj"),                 # kimlik eksik
        ('{"tip":"hamle","islem":"isle","kimlik":1,"per_no":"2","konum":"son"}', "Geçersiz mesaj"),
        ('{"tip":"hamle","islem":"isle","kimlik":1,"per_no":0,"konum":"orta"}', "Geçersiz mesaj"),
        ('{"tip":"bot_koy","koltuk":4}', "Geçersiz mesaj"),
        ('{"tip":"sohbet","metin":"   "}', "Mesaj 1-200 karakter olmalı"),
        ('{"tip":"tepki","metin":"selam"}', "Bilinmeyen tepki"),
    ]:
        with pytest.raises(MesajHatasi, match=beklenen):
            mesaj_coz(ham)


def test_sohbet_kirpilir():
    m = mesaj_coz('{"tip":"sohbet","metin":"  selam  "}')
    assert isinstance(m, Sohbet) and m.metin == "selam"


def test_sohbet_cok_uzun():
    with pytest.raises(MesajHatasi, match="Mesaj 1-200 karakter olmalı"):
        mesaj_coz('{"tip":"sohbet","metin":"' + "a" * 201 + '"}')


def test_tepki_gecerli():
    m = mesaj_coz('{"tip":"tepki","metin":"Bravo"}')
    assert isinstance(m, Tepki) and m.metin == "Bravo"


def test_basit_mesajlar_ve_sinirlar():
    assert mesaj_coz('{"tip":"baslat"}').tip == "baslat"
    assert mesaj_coz('{"tip":"sonraki_el"}').tip == "sonraki_el"
    assert mesaj_coz('{"tip":"bot_koy","koltuk":3}').koltuk == 3
    assert mesaj_coz('{"tip":"ayar","el_sayisi":50}').el_sayisi == 50
    for ham in ['{"tip":"ayar","el_sayisi":51}', '{"tip":"bot_kaldir","koltuk":4}',
                '{"tip":"bot_koy","koltuk":"1"}', '[1,2]', '"x"']:
        with pytest.raises(MesajHatasi, match="Geçersiz mesaj"):
            mesaj_coz(ham)


def test_hamle_zorunlu_alanlar():
    for ham in [
        '{"tip":"hamle","islem":"isle","kimlik":1,"konum":"bas"}',        # per_no eksik
        '{"tip":"hamle","islem":"isle","kimlik":1,"per_no":0}',           # konum eksik
        '{"tip":"hamle","islem":"okey_al","kimlik":1}',                   # per_no eksik
        '{"tip":"hamle","islem":"ac"}',                                   # perler eksik
        '{"tip":"hamle","islem":"cift_ac"}',                              # ciftler eksik
        '{"tip":"hamle","islem":"ac","perler":[["1"]]}',                  # katı tür
    ]:
        with pytest.raises(MesajHatasi, match="Geçersiz mesaj"):
            mesaj_coz(ham)
    m = mesaj_coz('{"tip":"hamle","islem":"isle","kimlik":1,"per_no":0,"konum":"bas","x":1}')
    assert m.per_no == 0 and m.konum == "bas"
    assert mesaj_coz('{"tip":"hamle","islem":"cift_ac","ciftler":[[1,2]]}').ciftler == [[1, 2]]
    assert mesaj_coz('{"tip":"hamle","islem":"ortadan_cek"}').kimlik is None


def test_derin_ic_ice_girdi():
    # Cok derin ic ice JSON, RecursionError yerine MesajHatasi vermeli.
    derin = "[" * 100000 + "]" * 100000
    with pytest.raises(MesajHatasi):
        mesaj_coz(derin)
    ic = "[" * 5000 + "]" * 5000
    with pytest.raises(MesajHatasi):
        mesaj_coz('{"tip":"hamle","islem":"ac","perler":[' + ic + ']}')


def test_metin_olmayan_girdi():
    with pytest.raises(MesajHatasi, match="Mesaj okunamadı"):
        mesaj_coz(None)


def test_tekrar_oyna_mesaji():
    assert isinstance(mesaj_coz('{"tip":"tekrar_oyna"}'), TekrarOyna)
