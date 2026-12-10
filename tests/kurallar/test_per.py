# per.py testleri: seri ve grup çözümlemesi (joker, sahte okey, 12-13-1 sarması).
from okey.kurallar.tas import Okey
from okey.kurallar.per import per_cozumle, per_toplami
from tests.yardimci import taslar

OK = Okey("sari", 8)   # s8 joker, SO = sarı 8

def c(m): return per_cozumle(taslar(m), OK)

def test_basit_seri_ve_toplam():
    p = c("k5 k6 k7")
    assert p.tur == "seri" and p.sayilar == [5, 6, 7] and per_toplami(p) == 18

def test_seri_jokerli_ortada_ve_basta():
    assert c("k5 s8 k7").sayilar == [5, 6, 7]
    assert c("s8 k6 k7").sayilar == [5, 6, 7]

def test_12_13_1_gecerli_13_1_2_gecersiz():
    p = c("m12 m13 m1")
    assert p.sayilar == [12, 13, 1] and per_toplami(p) == 26
    assert c("m13 m1 m2") is None
    assert c("m12 m13 s8").sayilar == [12, 13, 1]

def test_seri_hatalari():
    assert c("k5 k6") is None            # 2 taş
    assert c("k5 m6 k7") is None          # renk farklı
    assert c("k7 k6 k5") is None          # ters sıra

def test_grup():
    p = c("k9 m9 si9")
    assert p.tur == "grup" and per_toplami(p) == 27
    assert c("k9 m9 s8 si9").sayilar == [9, 9, 9, 9]
    assert c("k9 k9 m9") is None          # aynı renk iki kez
    assert c("k9 m9 si9 s9 s8") is None   # 5 taş

def test_sahte_okey_gercek_deger_iki_okey_joker():
    p = c("s7 SO s8 s8")                  # sarı 7, (sahte=sarı 8), joker, joker
    assert p.sayilar == [7, 8, 9, 10]
    assert c("s8 s8 s8") is None          # tamamı joker olan per geçersiz

def test_grup_eksik_renkler():
    p = c("k9 m9 s8")
    assert p.grup_eksik_renkler(OK) == {"sari", "siyah"}
    assert p.joker_konumlari(OK) == [2]

def test_sarma_sadece_sonda_ve_uzun_seri():
    assert c("s8 s8 m1").sayilar == [12, 13, 1]      # baştaki jokerler 12-13 olur
    assert c("m11 m12 m13 m1").sayilar == [11, 12, 13, 1]
    assert c("m1 m2 m3").sayilar == [1, 2, 3]
    assert c("m13 s8 m2") is None                    # 1 ortada olamaz
    assert c("m12 m13 m1 m2") is None                # 15+ yok
