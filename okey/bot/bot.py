# Bot: sırası gelen oyuncu için basit bir tur oynar (çek -> aç/işle -> at).
# Sunucu bunu düşen oyuncular ve süre aşımı için çağıracak. Açış için elden
# olası perleri çıkarır, sonra sınırlı bir geri izlemeli arama ile en iyisini seçer.
from collections import defaultdict
from itertools import combinations

from okey.kurallar.el import El, HamleHatasi
from okey.kurallar.isleme import isle_dene, islek_mi
from okey.kurallar.tas import RENKLER, Okey, Tas

JOKER = None          # desende jokerin duracağı konum
ARAMA_SINIRI = 5000   # geri izlemeli aramada en fazla bu kadar düğüm denenir


def _aday_perler(sayac: dict, joker_sayisi: int) -> list[tuple[int, list]]:
    # Eldeki değerlerden kurulabilecek bütün per "desenlerini" çıkarır.
    # Desen: (renk, sayı) ya da JOKER listesi. Sonuç: (toplam, desen) listesi.
    adaylar = []
    for renk in RENKLER:
        for bas in range(1, 13):
            desen = []
            eksik = 0
            for n in range(bas, 15):          # 14, serinin sonundaki 1 demek
                if n - bas + 1 > 13:
                    break
                deger = (renk, 1 if n == 14 else n)
                if sayac.get(deger, 0) > 0:
                    desen.append(deger)
                else:
                    desen.append(JOKER)
                    eksik += 1
                if eksik > min(joker_sayisi, 1):
                    break                     # en fazla 1 boşluğu joker doldurur
                if len(desen) >= 3:
                    toplam = sum(range(bas, n + 1)) - (13 if n == 14 else 0)
                    adaylar.append((toplam, list(desen)))
    for sayi in range(1, 14):
        var = [r for r in RENKLER if sayac.get((r, sayi), 0) > 0]
        for boy in (3, 4):
            for secim in combinations(var, boy):
                adaylar.append((sayi * boy, [(r, sayi) for r in secim]))
        if joker_sayisi:
            for boy in (2, 3):
                for secim in combinations(var, boy):
                    adaylar.append((sayi * (boy + 1), [(r, sayi) for r in secim] + [JOKER]))
    return adaylar


def _en_iyi_perler(taslar: list[Tas], okey: Okey) -> list[tuple[int, list[Tas]]]:
    # Toplamı en yüksek, taşları ayrık per kümesini bulur (toplam şartı yok).
    # Sonuç: (per toplamı, taşlar) listesi.
    havuz = defaultdict(list)               # (renk, sayı) -> o değerdeki taşlar
    jokerler = []
    for t in taslar:
        d = okey.deger(t)
        if d is None:
            jokerler.append(t)
        else:
            havuz[d].append(t)
    sayac = {d: len(ts) for d, ts in havuz.items()}
    adaylar = _aday_perler(sayac, len(jokerler))
    adaylar.sort(key=lambda a: -a[0])       # büyük perler önce denensin

    # Kalan taşlarla en fazla ne kazanılabilir? (budama için üst sınır)
    kullanisli = {d for _, desen in adaylar for d in desen if d is not JOKER}
    kalan = sum(sayac[d] * d[1] for d in kullanisli) + 13 * len(jokerler)

    en_iyi = [0, []]          # [toplam, seçilen aday numaraları]
    secili = []
    dugum = [0]
    joker = [len(jokerler)]

    # Geri izleme: i'den itibaren her adayı sırayla "seçmeyi" dener, seçince
    # taşlarını düşer ve devam eder; dönünce taşları geri koyar (geri izleme).
    # Aynı aday tekrar seçilebilir (aynı taştan iki kopya varsa).
    def dene(i: int, toplam: int, kalan: int) -> None:
        dugum[0] += 1
        if toplam > en_iyi[0]:
            en_iyi[0], en_iyi[1] = toplam, list(secili)
        for j in range(i, len(adaylar)):
            if dugum[0] >= ARAMA_SINIRI or toplam + kalan <= en_iyi[0]:
                return               # sınır doldu ya da daha iyisi bulunamaz
            deger, desen = adaylar[j]
            gercekler = [d for d in desen if d is not JOKER]
            j_adet = len(desen) - len(gercekler)
            if j_adet > joker[0] or any(sayac[d] == 0 for d in gercekler):
                continue
            for d in gercekler:
                sayac[d] -= 1
            joker[0] -= j_adet
            secili.append(j)
            dusus = sum(d[1] for d in gercekler) + 13 * j_adet
            dene(j, toplam + deger, kalan - dusus)
            secili.pop()
            joker[0] += j_adet
            for d in gercekler:
                sayac[d] += 1

    dene(0, 0, kalan)

    # Seçilen desenleri gerçek taşlara çevir.
    sonuc = []
    for j in en_iyi[1]:
        deger, desen = adaylar[j]
        sonuc.append((deger, [jokerler.pop() if d is JOKER else havuz[d].pop()
                              for d in desen]))
    return sonuc


def _bir_tas_birak(perler: list[tuple[int, list[Tas]]], el_boyu: int) -> None:
    # Açış elde en az 1 taş bırakmalı: gerekirse en düşük toplamlı peri çıkar.
    while perler and sum(len(p) for _, p in perler) >= el_boyu:
        perler.remove(min(perler, key=lambda p: p[0]))


def en_iyi_acis(taslar: list[Tas], okey: Okey) -> list[list[Tas]] | None:
    perler = _en_iyi_perler(taslar, okey)
    _bir_tas_birak(perler, len(taslar))
    if sum(deger for deger, _ in perler) < 101:
        return None
    return [p for _, p in perler]


def en_iyi_ciftler(taslar: list[Tas], okey: Okey) -> list[list[Tas]]:
    # Aynı değerdeki taşları çift yapar; jokerler kalan tek taşlarla eşleşir.
    gruplar = defaultdict(list)
    jokerler = []
    for t in taslar:
        d = okey.deger(t)
        if d is None:
            jokerler.append(t)
        else:
            gruplar[d].append(t)
    ciftler, tekler = [], []
    for ts in gruplar.values():
        while len(ts) >= 2:
            ciftler.append([ts.pop(), ts.pop()])
        tekler.extend(ts)
    tekler.sort(key=okey.ceza_degeri, reverse=True)   # yüksek cezalıyı kurtar
    while jokerler:
        if tekler:
            ciftler.append([tekler.pop(0), jokerler.pop()])
        elif len(jokerler) >= 2:
            ciftler.append([jokerler.pop(), jokerler.pop()])
        else:
            break
    return ciftler


def _guvenli(hamle, *args) -> bool:
    # Güvenlik ağı: hamle beklenmedik şekilde reddedilirse atlanır.
    try:
        hamle(*args)
        return True
    except HamleHatasi:
        return False


def _kimlikler(gruplar: list[list[Tas]]) -> list[list[int]]:
    return [[t.kimlik for t in g] for g in gruplar]


def _acmayi_dene(el: El, o: int) -> None:
    el_taslari = el.eller[o]
    acis = en_iyi_acis(el_taslari, el.okey)
    if acis:
        _guvenli(el.ac, o, _kimlikler(acis))
        return
    ciftler = en_iyi_ciftler(el_taslari, el.okey)
    if len(ciftler) * 2 >= len(el_taslari):
        ciftler = ciftler[:-1]            # elde en az 1 taş kalsın
    if len(ciftler) >= 5:
        _guvenli(el.cift_ac, o, _kimlikler(ciftler))


def _acildiktan_sonra(el: El, o: int) -> None:
    # Açmış oyuncu: yeni per (ya da çift) indirir, sonra taş işler.
    el_taslari = el.eller[o]
    if el.cift_acti[o]:
        ciftler = en_iyi_ciftler(el_taslari, el.okey)
        if len(ciftler) * 2 >= len(el_taslari):
            ciftler = ciftler[:-1]
        if ciftler:
            _guvenli(el.cift_ac, o, _kimlikler(ciftler))
        return                            # çift açan işleyemez
    perler = _en_iyi_perler(el_taslari, el.okey)
    _bir_tas_birak(perler, len(el_taslari))
    if perler:
        _guvenli(el.ac, o, _kimlikler([p for _, p in perler]))
    # Elde 1'den fazla taş kaldıkça işlenebilen (joker olmayan) taşları işle.
    degisti = True
    while degisti:
        degisti = False
        for tas in list(el.eller[o]):
            if len(el.eller[o]) <= 1:
                return
            if el.okey.joker_mi(tas):
                continue
            for per_no, per in enumerate(el.yer_perler):
                konum = next((k for k in ("bas", "son")
                              if isle_dene(per, tas, k, el.okey)), None)
                if konum and _guvenli(el.isle, o, tas.kimlik, per_no, konum):
                    degisti = True
                    break


def _atilacak_tas(el: El, o: int) -> Tas:
    # Joker atma (sadece joker kalmadıysa); işlek olmayanı, perde kullanılmayanı
    # ve eşitlikte ceza değeri en yüksek olanı tercih et.
    el_taslari = el.eller[o]
    adaylar = [t for t in el_taslari if not el.okey.joker_mi(t)] or list(el_taslari)
    per_taslari = {t.kimlik for _, p in _en_iyi_perler(el_taslari, el.okey) for t in p}
    return min(adaylar, key=lambda t: (islek_mi(t, el.yer_perler, el.okey),
                                       t.kimlik in per_taslari,
                                       -el.okey.ceza_degeri(t)))


def bot_oyna(el: El, o: int) -> None:
    # Sırası gelen oyuncunun bütün turunu oynar (yarım kalan turu da devralır).
    # Ulaşılabilir hiçbir durumda hata fırlatmamalı: sunucu buna güveniyor.
    if el.bitti or el.sira != o:
        return
    if el.yandan_alinan is not None and not el.yere_indirdi:
        # Bir insan yandan taş alıp bırakmış: taşı geri koyup ortadan çekeriz.
        el.geri_birak(o)
    if el.asama == "cek":
        el.ortadan_cek(o)                 # bot hep ortadan çeker, yandan almaz
    if not el.acti[o]:
        _acmayi_dene(el, o)
    if el.acti[o]:
        _acildiktan_sonra(el, o)
    el.at(o, _atilacak_tas(el, o).kimlik)
