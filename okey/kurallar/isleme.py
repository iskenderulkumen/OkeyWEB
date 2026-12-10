# Isleme kurallari: yerdeki pere tas ekleme, perdeki okeyi alma ve bir tasin
# "islek" (yerdeki bir pere islenebilir) olup olmadigini kontrol etme.
from okey.kurallar.per import Per, _grup_dene, _seri_dene
from okey.kurallar.tas import Okey, Tas


def _ayni_turde_coz(taslar: list[Tas], tur: str, okey: Okey) -> Per | None:
    # Yeni taslar yalnizca perin ilk turunde (seri/grup) gecerliyse kabul edilir.
    if tur == "seri":
        return _seri_dene(taslar, okey)
    return _grup_dene(taslar, okey)


def isle_dene(per: Per, tas: Tas, konum: str, okey: Okey) -> Per | None:
    # konum "bas" veya "son"; grupta ikisi de sona ekler. Orijinal per degismez.
    if konum == "bas" and per.tur == "seri":
        yeni_taslar = [tas] + per.taslar
    else:
        yeni_taslar = per.taslar + [tas]
    yeni = _ayni_turde_coz(yeni_taslar, per.tur, okey)
    if yeni is not None:
        yeni.sahip = per.sahip
        yeni.acilis_okeyleri = per.acilis_okeyleri
    return yeni


def okey_alma_dene(per: Per, tas: Tas, okey: Okey) -> tuple[Per, Tas] | None:
    # Tas, perdeki bir jokerin yerine uyuyorsa jokeri alir: (yeni per, joker).
    if okey.joker_mi(tas):
        return None  # okeyin yerine okey konmaz
    for i in per.joker_konumlari(okey):
        yeni_taslar = list(per.taslar)
        yeni_taslar[i] = tas
        yeni = _ayni_turde_coz(yeni_taslar, per.tur, okey)
        if yeni is not None:
            yeni.sahip = per.sahip
            yeni.acilis_okeyleri = per.acilis_okeyleri
            return yeni, per.taslar[i]
    return None


def islek_mi(tas: Tas, perler: list[Per], okey: Okey) -> bool:
    # Okey atmak islek sayilmaz (ayri ceza). Digerleri: islenebiliyorsa islek.
    if okey.joker_mi(tas):
        return False
    for per in perler:
        if isle_dene(per, tas, "bas", okey) or isle_dene(per, tas, "son", okey):
            return True
        if okey_alma_dene(per, tas, okey):
            return True
    return False
