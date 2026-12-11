# Plan 3 sunucu testleri: oyun/el numarasi ve yonetici devri (sahte saat `simdi` ile).
import pytest

from okey.kurallar.oyun import Oyun
from okey.masa.masa import Masa, MasaHatasi
from okey.masa.mesajlar import (Ayar, Baslat, BotKoy, Cikar, Hamle, MesajHatasi, SonrakiEl,
                                TekrarOyna, mesaj_coz)


def iki_kisilik(bagli=(True, True)):
    # Koltuk 0 ve 1 insan; istenen baglanti durumu verilir.
    m = Masa("ABCD", 0.0)
    t = [m.katil("Ali", 0.0), m.katil("Veli", 0.0)]
    for token, b in zip(t, bagli):
        if b:
            m.baglandi(token, 0.0)
    return m, t


def hamle(**alanlar):
    return Hamle(tip="hamle", **alanlar)


def test_oyun_ve_el_no():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(4)]
    g = m.gorunum(0, 0.0)
    assert g["oyun_no"] == 0 and g["el_no"] == 0
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    g = m.gorunum(0, 0.0)
    assert g["oyun_no"] == 1 and g["el_no"] == 1
    # Beraberlikle eli bitir, sonraki ele gec.
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 1.0)
    el.orta = el.orta[:1]
    m.islem(t[1], hamle(islem="ortadan_cek"), 2.0)
    m.islem(t[1], hamle(islem="at", kimlik=el.eller[1][0].kimlik), 3.0)
    assert m.asama == "el_sonu"
    m.islem(t[0], SonrakiEl(tip="sonraki_el"), 4.0)
    g = m.gorunum(0, 4.0)
    assert g["oyun_no"] == 1 and g["el_no"] == 2


def test_yonetici_kopuk_lobide_devredilir():
    m, t = iki_kisilik()
    m.koptu(t[0], 100.0)
    assert m.zaman_kontrol(129.0) is False
    assert m.yonetici == 0
    assert m.zaman_kontrol(130.0) is True
    assert m.yonetici == 1
    g = m.gorunum(1, 130.0)
    assert g["yonetici"] is True and g["yonetici_koltuk"] == 1
    assert m.gorunum(0, 130.0)["yonetici"] is False


def test_yonetici_devri_bagli_insan_yoksa_olmaz():
    # Diger koltuk kopuk insan, bir diger bot: kimseye devredilmez.
    m, t = iki_kisilik(bagli=(True, False))
    m.islem(t[0], BotKoy(tip="bot_koy", koltuk=2), 1.0)
    m.koptu(t[0], 100.0)
    m.zaman_kontrol(200.0)
    assert m.yonetici == 0


def test_yonetici_devri_oyun_sirasinda_olmaz():
    m, t = iki_kisilik()
    m.koptu(t[0], 100.0)
    m.asama = "oyun"
    m.oyun = Oyun(9)    # zaman_kontrol oyun asamasinda oyuna bakar
    m.oyun.yeni_el()
    m.tur_baslangic = 100.0
    m.zaman_kontrol(130.0)
    assert m.yonetici == 0


def test_yonetici_devri_oyun_bitince():
    m, t = iki_kisilik()
    m.koptu(t[0], 100.0)
    m.asama = "bitti"
    assert m.zaman_kontrol(130.0) is True
    assert m.yonetici == 1


def test_yeni_yonetici_bot_koyabilir_ve_eski_koltuk_icin():
    m, t = iki_kisilik()
    m.koptu(t[0], 100.0)
    m.zaman_kontrol(130.0)
    m.islem(t[1], BotKoy(tip="bot_koy", koltuk=2), 131.0)
    assert m.koltuklar[2].bot
    # Eski yonetici artik yapamaz.
    with pytest.raises(MasaHatasi, match="Bunu sadece masayı açan yapabilir"):
        m.islem(t[0], BotKoy(tip="bot_koy", koltuk=3), 132.0)
    # Eski yoneticinin koltugu 0 icin de bot konabilir ama dolu oldugundan reddedilir.
    with pytest.raises(MasaHatasi, match="Koltuk dolu"):
        m.islem(t[1], BotKoy(tip="bot_koy", koltuk=0), 133.0)
    # Kendi koltuguna bot koyma reddedilir.
    with pytest.raises(MasaHatasi, match="Kendi koltuğuna bunu yapamazsın"):
        m.islem(t[1], BotKoy(tip="bot_koy", koltuk=1), 134.0)


# --- Tekrar oyna ve oyun gecmisi ---

def bitmis_masa(el_sayisi=1):
    # Yonetici insan + 3 bot; yoneticinin suresi dolunca bot oynar, oyun bitene kadar saat ilerler.
    m = Masa("ABCD", 0.0)
    t = m.katil("Ali", 0.0)
    m.baglandi(t, 0.0)
    for k in (1, 2, 3):
        m.islem(t, BotKoy(tip="bot_koy", koltuk=k), 0.0)
    m.islem(t, Ayar(tip="ayar", el_sayisi=el_sayisi), 0.0)
    m.islem(t, Baslat(tip="baslat"), 0.0)
    simdi = 0.0
    for _ in range(2000):
        if m.asama == "bitti":
            return m, t, simdi
        simdi += 31.0
        m.baglandi(t, simdi)   # kopuk sayilmasin
        m.zaman_kontrol(simdi)
    raise AssertionError("oyun bitmedi")


def test_oyun_bitince_gecmise_yazilir():
    m, t, simdi = bitmis_masa()
    assert m.asama == "bitti"
    assert len(m.gecmis) == 1
    kayit = m.gecmis[0]
    assert kayit["oyun_no"] == 1
    assert kayit["kazananlar"] == [m.koltuklar[k].isim for k in m.oyun.kazananlar()]
    assert kayit["toplamlar"] == m.oyun.toplamlar()
    # Bitti asamasinda zaman gecse de ikinci kayit eklenmez.
    m.zaman_kontrol(simdi + 100.0)
    assert len(m.gecmis) == 1
    assert m.gorunum(0, simdi)["gecmis"] == m.gecmis


def test_tekrar_oyna():
    m, t, simdi = bitmis_masa()
    isimler = [k.isim for k in m.koltuklar]
    botlar = [k.bot for k in m.koltuklar]
    m.islem(t, Ayar(tip="ayar", el_sayisi=3), simdi)
    m.islem(t, TekrarOyna(tip="tekrar_oyna"), simdi)
    assert m.asama == "oyun"
    assert m.oyun_no == 2 and m.el_no == 1
    assert m.oyun.el_sayisi == 3
    assert m.oyun.el_puanlari == []
    assert [k.isim for k in m.koltuklar] == isimler
    assert [k.bot for k in m.koltuklar] == botlar
    assert len(m.gecmis) == 1


def test_tekrar_oyna_sadece_yonetici_ve_bitti():
    m, t, simdi = bitmis_masa()
    # Yonetici olmayan: koltuk 1'i insana cevir.
    m.koltuklar[1].bot = False
    m.koltuklar[1].token = "veli-token"
    surum = m.surum
    with pytest.raises(MasaHatasi, match="Bunu sadece masayı açan yapabilir"):
        m.islem("veli-token", TekrarOyna(tip="tekrar_oyna"), simdi)
    assert m.surum == surum
    # Bitmemis asamalar
    for asama in ("lobi", "oyun", "el_sonu"):
        m.asama = asama
        with pytest.raises(MasaHatasi, match="Oyun bitmeden tekrar oynanamaz"):
            m.islem(t, TekrarOyna(tip="tekrar_oyna"), simdi)
        assert m.surum == surum


def test_ayar_oyun_sirasinda_reddedilir():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(4)]
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    surum = m.surum
    with pytest.raises(MasaHatasi, match="Oyun zaten başladı"):
        m.islem(t[0], Ayar(tip="ayar", el_sayisi=2), 1.0)
    assert m.surum == surum


def cikar(koltuk):
    return Cikar(tip="cikar", koltuk=koltuk)


def test_cikar():
    # Yonetici (koltuk 0) koltuk 2'deki insani lobide cikarir.
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(3)]
    surum = m.surum
    m.islem(t[0], cikar(2), 1.0)
    assert m.koltuklar[2] is None
    assert m.koltuk_bul(t[2]) is None          # eski anahtar artik gecersiz
    assert m.cikarilanlar == [t[2]]
    assert m.surum > surum


def test_cikar_reddedilenler():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(2)]
    m.islem(t[0], BotKoy(tip="bot_koy", koltuk=2), 0.0)
    surum = m.surum
    durum = [(k.isim if k else None) for k in m.koltuklar]
    hatalar = [
        (t[1], cikar(0), "Bunu sadece masayı açan yapabilir"),
        (t[0], cikar(3), "Bu koltukta oyuncu yok"),       # bos koltuk
        (t[0], cikar(2), "Bu koltukta oyuncu yok"),       # bot
        (t[0], cikar(0), "Kendi koltuğuna bunu yapamazsın"),
    ]
    for token, mesaj, metin in hatalar:
        with pytest.raises(MasaHatasi, match=metin):
            m.islem(token, mesaj, 1.0)
    assert m.surum == surum
    assert [(k.isim if k else None) for k in m.koltuklar] == durum
    assert m.cikarilanlar == []


def test_cikar_oyun_basladiysa_reddedilir():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(4)]
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    surum = m.surum
    with pytest.raises(MasaHatasi, match="Oyun zaten başladı"):
        m.islem(t[0], cikar(1), 1.0)
    assert m.surum == surum
    assert m.koltuk_bul(t[1]) == 1
    assert m.cikarilanlar == []


def test_cikar_mesaji():
    assert mesaj_coz('{"tip":"cikar","koltuk":2}') == Cikar(tip="cikar", koltuk=2)
    for ham in ('{"tip":"cikar"}', '{"tip":"cikar","koltuk":4}', '{"tip":"cikar","koltuk":"2"}'):
        with pytest.raises(MesajHatasi):
            mesaj_coz(ham)


# ---- El sonu aciklamalari (okey/masa/el_sonu.py) ----
# Gosterge sari 7 -> okey sari 8; ceza degeri normal tasta sayisi kadar.
from okey.kurallar.el import CezaKaydi, El
from okey.masa.el_sonu import el_sonu_ozeti
from tests.yardimci import taslar

_GOSTERGE = taslar("s7", 900)[0]


def biten_el(bitiren=0, acanlar=(0, 1, 2, 3), okey_atarak=False, elden=False,
             cift=(), kalan=("m5 m9", "si1 si2", "k3 k4")):
    # Bitmis bir el kurar: 0 numara bitirenin yeri (eli bos); digerlerine `kalan` taslari verilir.
    eller = [[]] + [taslar(k, 200 + 100 * i) for i, k in enumerate(kalan)]
    el = El.kur(eller, taslar("si9", 500), _GOSTERGE, dagitan=0, sira=0)
    for o in acanlar:
        el.acti[o] = True
    for o in cift:
        el.cift_acti[o] = True
    el.bitti = True
    el.bitiren = bitiren
    el.okey_atarak = okey_atarak
    el.elden = elden
    return el


def test_berabere():
    el = biten_el(bitiren=None)
    assert [o["aciklama"] for o in el_sonu_ozeti(el)] == ["Berabere"] * 4
    assert [o["puan"] for o in el_sonu_ozeti(el)] == [0, 0, 0, 0]


def test_bitiren_ve_acamayan():
    el = biten_el(acanlar=(0, 1, 3))      # 2 acamadi
    o = el_sonu_ozeti(el)
    assert o[0] == {"puan": 0, "aciklama": "Bitirdi"}
    assert o[1] == {"puan": 14, "aciklama": "Elinde kalan: 14"}
    assert o[2] == {"puan": 101, "aciklama": "Açamadı: 101"}
    assert o[3] == {"puan": 7, "aciklama": "Elinde kalan: 7"}


def test_elden_bitis():
    el = biten_el(acanlar=(0,), elden=True)
    o = el_sonu_ozeti(el)
    assert o[0]["aciklama"] == "Bitirdi (elden)"
    assert [x["aciklama"] for x in o[1:]] == ["Elden bitiş: 202"] * 3
    assert [x["puan"] for x in o] == [0, 202, 202, 202]


def test_okeyle_bitis_carpani():
    el = biten_el(okey_atarak=True)
    o = el_sonu_ozeti(el)
    assert o[0]["aciklama"] == "Bitirdi (okeyle)"
    assert o[1] == {"puan": 28, "aciklama": "Elinde kalan: 14 x2 (okeyle bitti)"}


def test_bitiren_cift_carpani_ve_cift_acan_kendi_carpani():
    el = biten_el(cift=(0, 1), okey_atarak=True)
    o = el_sonu_ozeti(el)
    assert o[0]["aciklama"] == "Bitirdi (okeyle) (çift)"
    # 1 cift acti: 14*2 (kendi) *2 (okey) *2 (bitiren cift) = 112
    assert o[1] == {"puan": 112, "aciklama":
                    "Elinde kalan: 14 x2 (çift açtı) x2 (okeyle bitti) x2 (çift bitirdi)"}
    assert o[2] == {"puan": 12, "aciklama": "Elinde kalan: 3 x2 (okeyle bitti) x2 (çift bitirdi)"}


def test_cift_acan_kendi_carpani():
    el = biten_el(cift=(2,))
    assert el_sonu_ozeti(el)[2] == {"puan": 6, "aciklama": "Elinde kalan: 3 x2 (çift açtı)"}


def test_cezalar_eklenir():
    el = biten_el()
    el.cezalar.append(CezaKaydi(1, 101, "islek"))
    el.cezalar.append(CezaKaydi(1, 20, "yandan_acis"))
    el.cezalar.append(CezaKaydi(2, 101, "okey_alindi"))
    el.cezalar.append(CezaKaydi(3, 101, "okey_atma"))
    el.cezalar.append(CezaKaydi(3, 5, "yeni_sebep"))
    o = el_sonu_ozeti(el)
    assert o[1] == {"puan": 135, "aciklama": "Elinde kalan: 14, İşlek attı +101, Yandan açış +20"}
    assert o[2]["aciklama"] == "Elinde kalan: 3, Okeyi alındı +101"
    assert o[3]["aciklama"] == "Elinde kalan: 7, Okey attı +101, yeni_sebep +5"


def test_ceza_bitirene_de_yazilir():
    el = biten_el()
    el.cezalar.append(CezaKaydi(0, 101, "okey_alindi"))
    assert el_sonu_ozeti(el)[0] == {"puan": 101, "aciklama": "Bitirdi, Okeyi alındı +101"}


def test_puan_sonuc_ile_ayni():
    el = biten_el(acanlar=(0, 1), cift=(1,), okey_atarak=True)
    el.cezalar.append(CezaKaydi(3, 101, "islek"))
    assert [o["puan"] for o in el_sonu_ozeti(el)] == el.sonuc()
    el2 = biten_el(acanlar=(0,), elden=True)
    assert [o["puan"] for o in el_sonu_ozeti(el2)] == el2.sonuc()


def test_gorunumde_el_sonu():
    m = Masa("ABCD", 0.0)
    t = [m.katil(f"O{i}", 0.0) for i in range(4)]
    m.islem(t[0], Baslat(tip="baslat"), 0.0)
    assert m.gorunum(0, 0.0)["el_sonu"] is None
    el = m.oyun.simdiki_el
    m.islem(t[0], hamle(islem="at", kimlik=el.eller[0][0].kimlik), 1.0)
    el.orta = el.orta[:1]
    m.islem(t[1], hamle(islem="ortadan_cek"), 2.0)
    m.islem(t[1], hamle(islem="at", kimlik=el.eller[1][0].kimlik), 3.0)
    assert m.asama == "el_sonu"
    g = m.gorunum(0, 4.0)["el_sonu"]
    assert len(g) == 4 and g[0]["aciklama"].startswith("Berabere")
