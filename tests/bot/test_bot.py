# Bot testleri: en iyi açışı bulma, tek tur oynama ve 4 botlu tam oyun.
# Tam oyun testi motorun çökmeden 9 eli bitirdiğini ve taş sayısının hep
# 106 kaldığını kontrol eder.
import random

from okey.bot.bot import bot_oyna, en_iyi_acis
from okey.kurallar.el import El
from okey.kurallar.oyun import Oyun
from okey.kurallar.per import per_cozumle, per_toplami
from okey.kurallar.tas import Okey
from tests.yardimci import taslar

OK = Okey("kirmizi", 1)   # bu testlerdeki ellerde joker yok


def test_en_iyi_acis_bulur():
    el = taslar("k10 k11 k12 k13 m10 m11 m12 m13 si9 s9 m9 k3 si4 m1")
    sonuc = en_iyi_acis(el, OK)
    # En iyisi: m10-m11-m12-m13-m1 (47) + k10..k13 (46) + 9'lu grup (27) = 120.
    assert sonuc is not None and sum(per_toplami(per_cozumle(p, OK)) for p in sonuc) == 120


def test_yetersizse_none():
    assert en_iyi_acis(taslar("k1 k2 k3 m5 m9"), OK) is None


def test_bot_tam_tur_oynar():
    el = El.dagit(random.Random(5), dagitan=0)
    bot_oyna(el, 0)
    assert el.sira == 1 and el.asama == "cek" and el.toplam_tas_sayisi() == 106


def test_dort_bot_tam_oyun_cokmez():
    for tohum in range(20):
        oyun = Oyun(el_sayisi=9, tohum=tohum)
        while not oyun.bitti:
            el = oyun.yeni_el()
            for _ in range(500):
                if el.bitti:
                    break
                bot_oyna(el, el.sira)
                assert el.toplam_tas_sayisi() == 106
            assert el.bitti
            oyun.el_bitti()
        assert len(oyun.el_puanlari) == 9
