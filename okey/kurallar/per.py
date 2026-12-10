# Per çözümleme: verilen taşların geçerli bir seri ya da grup olup olmadığına
# bakar. Joker (okey) her konumu doldurabilir; sahte okey okeyin değerini taşır.
from dataclasses import dataclass

from okey.kurallar.tas import RENKLER, Okey, Tas


@dataclass
class Per:
    tur: str               # "seri" | "grup"
    taslar: list[Tas]
    renk: str | None       # seri rengi; grupta None
    sayilar: list[int]     # her konumun temsil ettiği sayı (seri: [12, 13, 1])
    sahip: int = -1
    # Per ilk kurulduğunda (açılırken) içinde olan okeylerin kimlikleri.
    # Sadece bu okeyler alınırsa peri açana ceza yazılır; sonradan
    # işlenen okey alınırsa ceza yok.
    acilis_okeyleri: frozenset[int] = frozenset()

    def joker_konumlari(self, okey: Okey) -> list[int]:
        # Jokerin durduğu konumların sırası.
        return [i for i, t in enumerate(self.taslar) if okey.joker_mi(t)]

    def grup_eksik_renkler(self, okey: Okey) -> set[str]:
        # Grupta gerçek taşı olmayan renkler (jokerin yerine konabilecekler).
        var = {okey.deger(t)[0] for t in self.taslar if okey.deger(t)}
        return set(RENKLER) - var


def _seri_dene(taslar: list[Tas], okey: Okey) -> Per | None:
    adet = len(taslar)
    if not 3 <= adet <= 13:
        return None
    degerler = [okey.deger(t) for t in taslar]
    # İlk joker olmayan taş serinin başlangıcını belirler.
    ilk = next((i for i, d in enumerate(degerler) if d), None)
    if ilk is None:
        return None  # hepsi joker
    renk, sayi = degerler[ilk]
    if sayi == 1 and ilk == adet - 1 and ilk > 0:
        sayi = 14    # 12-13-1: 1 en sonda 14 sayılır
    bas = sayi - ilk
    if bas < 1:
        return None
    sayilar = []
    for k in range(adet):
        n = bas + k
        if n == 14 and k == adet - 1:
            n = 1    # sadece son konumda 14 -> 1
        elif n > 13:
            return None
        sayilar.append(n)
    for d, n in zip(degerler, sayilar):
        if d and d != (renk, n):
            return None
    return Per("seri", list(taslar), renk, sayilar)


def _grup_dene(taslar: list[Tas], okey: Okey) -> Per | None:
    if not 3 <= len(taslar) <= 4:
        return None
    gercekler = [d for d in (okey.deger(t) for t in taslar) if d]
    if not gercekler:
        return None  # hepsi joker
    sayi = gercekler[0][1]
    renkler = [d[0] for d in gercekler]
    if any(d[1] != sayi for d in gercekler) or len(set(renkler)) != len(renkler):
        return None
    return Per("grup", list(taslar), None, [sayi] * len(taslar))


def per_cozumle(taslar: list[Tas], okey: Okey) -> Per | None:
    # Önce seri, olmazsa grup denenir; ikisi de olmazsa geçersiz (None).
    per = _seri_dene(taslar, okey) or _grup_dene(taslar, okey)
    if per is not None:
        per.acilis_okeyleri = frozenset(t.kimlik for t in taslar if okey.joker_mi(t))
    return per


def per_toplami(per: Per) -> int:
    return sum(per.sayilar)
