# Açış doğrulama: 101 toplamlı per açışını ya da 5 çiftlik açışı kontrol eder.
# Sonuç AcisSonucu ile döner; hata varsa hata alanında Türkçe mesaj bulunur.
from dataclasses import dataclass, field

from okey.kurallar.cift import cift_gecerli
from okey.kurallar.per import Per, per_cozumle, per_toplami
from okey.kurallar.tas import Okey, Tas, tas_yazisi


@dataclass
class AcisSonucu:
    gecerli: bool
    toplam: int
    hata: str | None
    perler: list[Per] = field(default_factory=list)


def acis_dogrula(gruplar: list[list[Tas]], okey: Okey, en_az: int = 101) -> AcisSonucu:
    perler = []
    for grup in gruplar:
        per = per_cozumle(grup, okey)
        if per is None:
            # Bir tane bile geçersiz per varsa açış baştan reddedilir.
            yazi = ", ".join(tas_yazisi(t) for t in grup)
            return AcisSonucu(False, 0, f"Geçersiz per: {yazi}", [])
        perler.append(per)
    # Perlerin sayı toplamı (seri: sayıların toplamı, grup: sayı x taş adedi).
    toplam = sum(per_toplami(p) for p in perler)
    if toplam < en_az:
        return AcisSonucu(False, toplam, f"Toplam 101'e ulaşmıyor (şu an {toplam})", perler)
    return AcisSonucu(True, toplam, None, perler)


def cift_acis_dogrula(ciftler: list[list[Tas]], okey: Okey, en_az: int = 5) -> AcisSonucu:
    # Her çift tam 2 taş olmalı ve geçerli çift olmalı.
    for cift in ciftler:
        if len(cift) != 2 or not cift_gecerli(cift[0], cift[1], okey):
            return AcisSonucu(False, 0, "Geçersiz çift", [])
    adet = len(ciftler)
    if adet < en_az:
        return AcisSonucu(False, adet, f"En az {en_az} çift gerekli (şu an {adet})", [])
    return AcisSonucu(True, adet, None, [])
