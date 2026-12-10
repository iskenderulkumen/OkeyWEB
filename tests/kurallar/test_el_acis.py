# El'in acma, yandan alma, isleme ve okey alma hamlelerinin testleri.
# Okey sari 8'dir (gosterge sari 7). Eller El.kur ile kucuk kurulur; her
# testte tas sayisinin hamleyle degismedigi kontrol edilir.
import pytest

from okey.kurallar.el import CezaKaydi, El, HamleHatasi
from okey.kurallar.isleme import isle_dene
from okey.kurallar.per import per_cozumle
from tests.yardimci import taslar

GOSTERGE = taslar("s7", 900)[0]


def kur(el0, sira=0, asama="at", atilan0=None, atilan3=None):
    # 0. oyuncunun eli verilir; digerleri kucuk dolgu taslari tutar.
    eller = [el0, taslar("m5 m9", 200), taslar("si1 si2", 300), taslar("k3 k4", 400)]
    el = El.kur(eller, taslar("si9 si10", 500), GOSTERGE, dagitan=0,
                sira=sira, asama=asama)
    if atilan3:
        el.atilanlar[3] = atilan3
    return el


def yer_per(el, metin, sahip, baslangic=600):
    per = per_cozumle(taslar(metin, baslangic), el.okey)
    per.sahip = sahip
    el.yer_perler.append(per)
    el.acti[sahip] = True
    return per


def kimlikler(liste):
    return [t.kimlik for t in liste]


def durum(el):
    # Hata sonrasi "hicbir sey degismedi" kontrolu icin anlik goruntu.
    return (
        [list(e) for e in el.eller], list(el.yer_perler), list(el.yer_ciftler),
        [list(a) for a in el.atilanlar], list(el.cezalar), list(el.acti),
        list(el.cift_acti), el.yandan_alinan,
    )


def test_101_ile_acis_ve_yere_inis():
    # k10 k11 k12 k13 = 46, m10 m11 m12 m13 = 46, k5 m5 si5 = 15 -> 107
    a = taslar("k10 k11 k12 k13", 100)
    b = taslar("m10 m11 m12 m13", 110)
    c = taslar("k5 m5 si5", 120)
    fazla = taslar("k1 k3", 130)
    el = kur(a + b + c + fazla)
    toplam = el.toplam_tas_sayisi()
    el.ac(0, [kimlikler(a), kimlikler(b), kimlikler(c)])
    assert el.acti[0] and not el.cift_acti[0]
    assert len(el.yer_perler) == 3 and all(p.sahip == 0 for p in el.yer_perler)
    assert kimlikler(el.eller[0]) == kimlikler(fazla)
    assert el.cezalar == []
    assert el.toplam_tas_sayisi() == toplam


def test_101_alti_acis_reddedilir():
    # 15 + 21 = 36
    a = taslar("k5 m5 si5", 100)
    b = taslar("k6 k7 k8", 110)
    fazla = taslar("k1 k3", 120)
    el = kur(a + b + fazla)
    once = durum(el)
    with pytest.raises(HamleHatasi, match=r"Toplam 101'e ulaşmıyor \(şu an 36\)"):
        el.ac(0, [kimlikler(a), kimlikler(b)])
    assert durum(el) == once


def test_gecersiz_per_ve_olmayan_tas_durumu_degistirmez():
    a = taslar("k1 k5 k9", 100)
    el = kur(a + taslar("m1 m3", 110))
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Geçersiz per"):
        el.ac(0, [kimlikler(a)])
    with pytest.raises(HamleHatasi, match="Bu taş elinde yok"):
        el.ac(0, [[9999, 9998, 9997]])
    assert durum(el) == once


def yandan_hazirla(el0_metin, yandan_metin="k7"):
    # 3. oyuncu (0'in oncesi) yandan_metin tasini atmis; 0 yandan alir.
    yandan = taslar(yandan_metin, 700)
    el = kur(taslar(el0_metin, 100), sira=0, asama="cek", atilan3=list(yandan))
    return el, yandan[0]


def test_yandan_alip_acis_atana_10_kat():
    # Elde k5 k6 k8 + m10..m13 + si13 s13 k13 + k1; yandan k7 -> k5 k6 k7 k8 serisi.
    el, k7 = yandan_hazirla("k5 k6 k8 m10 m11 m12 m13 si13 s13 k13 k1")
    toplam = el.toplam_tas_sayisi()
    assert el.yandan_cek(0) == k7
    assert el.atilanlar[3] == [] and el.yandan_alinan == k7
    h = el.eller[0]
    seri1 = kimlikler(sorted((t for t in h if t.renk == "kirmizi" and 5 <= t.sayi <= 8),
                             key=lambda t: t.sayi))
    seri2 = kimlikler([t for t in h if t.renk == "mavi"])
    grup = kimlikler([t for t in h if t.sayi == 13 and t.renk != "mavi"])
    # 26 + 46 + 39 = 111
    el.ac(0, [seri1, seri2, grup])
    assert el.cezalar == [CezaKaydi(3, 70, "yandan_acis")]
    assert el.yandan_alinan is None and el.acti[0]
    assert el.toplam_tas_sayisi() == toplam


def test_yandan_alip_cift_acis_20_kat():
    # Elde k7 + 4 cift daha; yandan gelen k7 ile besinci cift olusur.
    el, k7 = yandan_hazirla("k7 m2 m2 s3 s3 si4 si4 si5 si5 k1")
    toplam = el.toplam_tas_sayisi()
    el.yandan_cek(0)
    h = el.eller[0]
    ciftler = [[100, k7.kimlik]]
    for sayi in (2, 3, 4, 5):
        ciftler.append(kimlikler([t for t in h if t.sayi == sayi]))
    el.cift_ac(0, ciftler)
    assert el.cezalar == [CezaKaydi(3, 140, "yandan_acis")]
    assert el.cift_acti[0] and el.acti[0] and len(el.yer_ciftler) == 5
    assert all(c[0] == 0 and len(c[1]) == 2 for c in el.yer_ciftler)
    assert el.toplam_tas_sayisi() == toplam


def test_yandan_alip_kullanmadan_atamaz():
    el, k7 = yandan_hazirla("k1 k3 m5")
    el.yandan_cek(0)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Yandan aldığın taşı kullanmalısın"):
        el.at(0, 100)
    assert durum(el) == once and el.asama == "at"


def test_yandan_alip_tassiz_acis_reddedilir():
    el, k7 = yandan_hazirla("k10 k11 k12 k13 m10 m11 m12 m13 k5 m5 si5 k1")
    el.yandan_cek(0)
    h = el.eller[0]
    gruplar = [kimlikler([t for t in h if t.renk == r and t.sayi >= 10])
               for r in ("kirmizi", "mavi")]
    gruplar.append(kimlikler([t for t in h if t.sayi == 5]))
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Yandan aldığın taşla açmalısın"):
        el.ac(0, gruplar)
    assert durum(el) == once


def test_geri_birak_sonra_ortadan_cek():
    el, k7 = yandan_hazirla("k1 k3 m5")
    toplam = el.toplam_tas_sayisi()
    el.yandan_cek(0)
    el.geri_birak(0)
    assert el.atilanlar[3] == [k7] and el.yandan_alinan is None
    assert el.asama == "cek" and k7 not in el.eller[0]
    with pytest.raises(HamleHatasi, match="Bu tur yandan alamazsın"):
        el.yandan_cek(0)
    el.ortadan_cek(0)
    assert el.asama == "at"
    with pytest.raises(HamleHatasi, match="Geri bırakacak taş yok"):
        el.geri_birak(0)
    el.at(0, 100)
    assert el.yandan_yasak is False     # sira gecti, yasak kalkti
    assert el.toplam_tas_sayisi() == toplam


def test_yandan_cek_hatalari():
    el = kur(taslar("k1 k3", 100), asama="cek")
    with pytest.raises(HamleHatasi, match="Yanda taş yok"):
        el.yandan_cek(0)


def test_atilan_okey_yandan_alinamaz():
    el = kur(taslar("k1 k3", 100), asama="cek", atilan3=taslar("s8", 700))
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Atılan okey yandan alınamaz"):
        el.yandan_cek(0)
    assert durum(el) == once


def test_isleme_acmadan_yasak_acinca_serbest():
    k8 = taslar("k8", 100)[0]
    el = kur([k8] + taslar("m1 m3", 110))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[2] = True
    el.acti[0] = False
    toplam = el.toplam_tas_sayisi()
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Açmadan işleyemezsin"):
        el.isle(0, k8.kimlik, 0, "son")
    assert durum(el) == once
    el.acti[0] = True
    with pytest.raises(HamleHatasi, match="Böyle bir per yok"):
        el.isle(0, k8.kimlik, 5, "son")
    with pytest.raises(HamleHatasi, match="Geçersiz konum"):
        el.isle(0, k8.kimlik, 0, "orta")
    el.isle(0, k8.kimlik, 0, "son")
    assert kimlikler(el.yer_perler[0].taslar)[-1] == k8.kimlik
    assert el.yer_perler[0].sahip == 2 and len(el.eller[0]) == 2
    assert el.toplam_tas_sayisi() == toplam


def test_isleme_uymayan_tas_reddedilir():
    el = kur(taslar("m1 m3 k2", 100))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    once = durum(el)
    with pytest.raises(HamleHatasi, match="işlenemez"):
        el.isle(0, 100, 0, "son")
    assert durum(el) == once


def test_yandan_alan_acik_oyuncu_isleyerek_kullanir():
    # Acmis oyuncu yandan k8 alir, perine isler; ceza yok, yandan_alinan temizlenir.
    el = kur(taslar("m1 m3", 100), asama="cek", atilan3=taslar("k8", 700))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    el.yandan_cek(0)
    el.isle(0, 700, 0, "son")
    assert el.yandan_alinan is None and el.cezalar == []
    el.at(0, 100)


def test_cift_acan_isleyemez():
    el = kur(taslar("k8 m1 m3", 100))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    el.cift_acti[0] = True
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Çift açan işleyemez"):
        el.isle(0, 100, 0, "son")
    with pytest.raises(HamleHatasi, match="Çift açtın, sadece çift açabilirsin"):
        el.ac(0, [[100, 101, 102]])
    assert durum(el) == once


def test_per_acan_cift_acamaz():
    el = kur(taslar("k8 m1 m3", 100))
    el.acti[0] = True
    with pytest.raises(HamleHatasi, match="Per açtın, çift açamazsın"):
        el.cift_ac(0, [[100, 101]])


def test_okey_alinca_per_sahibine_101():
    # Sahip 2'nin "k5 s8 k7" perinde s8 joker; 0, k6 ile okeyi alir.
    k6 = taslar("k6", 100)[0]
    el = kur([k6] + taslar("m1 m3", 110))
    per = per_cozumle(taslar("k5 s8 k7", 600), el.okey)
    per.sahip = 2
    el.yer_perler.append(per)
    el.acti[2] = True
    el.acti[0] = True
    toplam = el.toplam_tas_sayisi()
    joker = el.okey_al(0, k6.kimlik, 0)
    assert el.okey.joker_mi(joker) and joker in el.eller[0]
    assert el.yer_perler[0].taslar[1] == k6 and el.yer_perler[0].sahip == 2
    assert el.cezalar == [CezaKaydi(2, 101, "okey_alindi")]
    assert el.toplam_tas_sayisi() == toplam


def test_kendi_perinden_okey_alma_cezasiz():
    k6 = taslar("k6", 100)[0]
    el = kur([k6] + taslar("m1 m3", 110))
    yer_per(el, "k5 s8 k7", sahip=0)
    el.okey_al(0, k6.kimlik, 0)
    assert el.cezalar == []


def test_okey_alma_hatalari_durumu_degistirmez():
    k6 = taslar("k6", 100)[0]
    el = kur([k6] + taslar("m1 m3", 110))
    yer_per(el, "k5 s8 k7", sahip=2)
    el.acti[0] = False
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Açmadan okey alamazsın"):
        el.okey_al(0, k6.kimlik, 0)
    el.acti[0] = True
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Böyle bir per yok"):
        el.okey_al(0, k6.kimlik, 3)
    with pytest.raises(HamleHatasi, match="Bu taş elinde yok"):
        el.okey_al(0, 9999, 0)
    with pytest.raises(HamleHatasi, match="okeyin yerine uymuyor"):
        el.okey_al(0, 111, 0)
    assert durum(el) == once


def test_son_tasi_isleyerek_bitiremez():
    k8 = taslar("k8", 100)[0]
    el = kur([k8])
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Son taşı atman lazım"):
        el.isle(0, k8.kimlik, 0, "son")
    assert durum(el) == once


def test_son_tasla_acis_reddedilir():
    a = taslar("k10 k11 k12 k13 m10 m11 m12 m13 k5 m5 si5", 100)
    el = kur(a)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Son taşı atman lazım"):
        el.ac(0, [kimlikler(a[:4]), kimlikler(a[4:8]), kimlikler(a[8:])])
    assert durum(el) == once


def test_sira_ve_asama_kontrolu():
    el = kur(taslar("k1 k3", 100), asama="cek")
    with pytest.raises(HamleHatasi, match="Önce taş çekmelisin"):
        el.isle(0, 100, 0, "son")
    with pytest.raises(HamleHatasi, match="Sıra sende değil"):
        el.yandan_cek(1)
    el2 = kur(taslar("k1 k3", 100))
    with pytest.raises(HamleHatasi, match="Zaten taş çektin"):
        el2.yandan_cek(0)


def test_yere_indirdikten_sonra_geri_birakamaz():
    # Acmis oyuncu yandan k8 alip perine isler; artik geri birakacak tas yok
    # (yandan alinan tas kullanildi, yere indirmis sayilir).
    el = kur(taslar("m1 m3", 100), asama="cek", atilan3=taslar("k8", 700))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    el.yandan_cek(0)
    el.isle(0, 700, 0, "son")
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Geri bırakacak taş yok"):
        el.geri_birak(0)
    assert durum(el) == once


def acik_oyuncu_yandan_almis(el0_metin="k8 m1 m3", yandan_metin="m9"):
    # Acmis oyuncu (0) yandan tas almis, hicbir sey indirmemis.
    el = kur(taslar(el0_metin, 100), asama="cek", atilan3=taslar(yandan_metin, 700))
    yer_per(el, "k5 k6 k7", sahip=2)
    el.acti[0] = True
    el.yandan_cek(0)
    return el


def test_yandan_alinan_beklerken_baska_tas_islenemez():
    # Eski hata: baska tas islenince oyuncu kilitleniyordu.
    el = acik_oyuncu_yandan_almis()
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Önce yandan aldığın taşı kullanmalısın"):
        el.isle(0, 100, 0, "son")
    assert durum(el) == once and not el.yere_indirdi
    el.geri_birak(0)      # hala cikis yolu var


def test_yandan_alinan_beklerken_baska_tasla_okey_alinamaz():
    el = acik_oyuncu_yandan_almis("k6 m1 m3", "m9")
    el.yer_perler.clear()
    per = per_cozumle(taslar("k5 s8 k7", 600), el.okey)
    per.sahip = 2
    el.yer_perler.append(per)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Önce yandan aldığın taşı kullanmalısın"):
        el.okey_al(0, 100, 0)
    assert durum(el) == once and not el.yere_indirdi


def test_acik_oyuncu_yandan_alinan_olmadan_yeni_per_acamaz():
    # Acik oyuncu yeni per indirirken yandan alinan tas dahil olmak zorunda.
    a = taslar("k10 k11 k12", 100)
    el = kur(a + taslar("m1 m3", 110), asama="cek", atilan3=taslar("si2", 700))
    el.acti[0] = True
    el.yandan_cek(0)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Önce yandan aldığın taşı kullanmalısın"):
        el.ac(0, [kimlikler(a)])
    assert durum(el) == once and not el.yere_indirdi


def test_acik_oyuncu_cift_ac_yandan_alinansiz_reddedilir():
    ciftler = [taslar("m2 m2", 100), taslar("s3 s3", 110)]
    el = kur(ciftler[0] + ciftler[1] + taslar("k1 k3", 120), asama="cek",
             atilan3=taslar("si2", 700))
    el.acti[0] = True
    el.cift_acti[0] = True
    el.yandan_cek(0)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Önce yandan aldığın taşı kullanmalısın"):
        el.cift_ac(0, [kimlikler(c) for c in ciftler])
    assert durum(el) == once and not el.yere_indirdi


def test_yandan_alinan_pending_iken_el_bitirilemez():
    # Yandan alinan tas kullanilmadan son tas atilip el bitirilemez.
    el = kur(taslar("k8", 100), asama="cek", atilan3=taslar("m9", 700))
    el.acti[0] = True
    el.yandan_cek(0)
    el.eller[0].remove(el.eller[0][0])   # elde sadece yandan alinan kalsin
    el.atilanlar[1].append(taslar("k8", 100)[0])   # tas sayisi dengesi (test icin)
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Yandan aldığın taşı kullanmalısın"):
        el.at(0, 700)
    assert durum(el) == once and not el.bitti


def test_geri_birak_tas_yoksa_once_o_mesaj():
    el = kur(taslar("k1 k3", 100))
    el.yere_indirdi = True
    with pytest.raises(HamleHatasi, match="Geri bırakacak taş yok"):
        el.geri_birak(0)


def test_isle_gecersiz_konum_grup_icin_de():
    el = kur(taslar("k8 m1 m3", 100))
    yer_per(el, "k8 m8 s8", sahip=2)   # okey sari 8: bu bir grup
    el.acti[0] = True
    once = durum(el)
    with pytest.raises(HamleHatasi, match="Geçersiz konum"):
        el.isle(0, 100, 0, "orta")
    assert durum(el) == once


def test_sonradan_islenen_okey_alininca_ceza_yok():
    # Sahip 2 "k5 k6 k7" acti (okeysiz). Biri sonradan okeyi (s8) sona isledi:
    # k5 k6 k7 s8 -> s8 = k8. Oyuncu 0 gercek k8 ile okeyi alir: kimseye ceza yok.
    k8 = taslar("k8", 100)[0]
    el = kur([k8] + taslar("m1 m3", 110))
    per = per_cozumle(taslar("k5 k6 k7", 600), el.okey)
    per.sahip = 2
    islenmis = isle_dene(per, taslar("s8", 700)[0], "son", el.okey)
    el.yer_perler.append(islenmis)
    el.acti[2] = True
    el.acti[0] = True
    joker = el.okey_al(0, k8.kimlik, 0)
    assert el.okey.joker_mi(joker) and joker in el.eller[0]
    assert el.cezalar == []


def test_acilista_olan_okey_islemeden_sonra_da_cezali():
    # Okeyli acilan per sonradan islense de acilistaki okey alininca sahibe 101.
    k6 = taslar("k6", 100)[0]
    el = kur([k6] + taslar("m1 m3", 110))
    per = per_cozumle(taslar("k5 s8 k7", 600), el.okey)
    per.sahip = 2
    per = isle_dene(per, taslar("k8", 700)[0], "son", el.okey)
    el.yer_perler.append(per)
    el.acti[2] = True
    el.acti[0] = True
    el.okey_al(0, k6.kimlik, 0)
    assert el.cezalar == [CezaKaydi(2, 101, "okey_alindi")]
