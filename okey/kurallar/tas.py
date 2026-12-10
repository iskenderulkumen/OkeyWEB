# Taslar ve okey: bir taşın ne olduğunu ve okeyin (jokerin) nasıl
# belirlendiğini tanımlar. Bu modül başka hiçbir şeye bağlı değildir.
from dataclasses import dataclass

RENKLER = ("kirmizi", "sari", "mavi", "siyah")


@dataclass(frozen=True)
class Tas:
    kimlik: int            # her taşın benzersiz numarası (0-105)
    renk: str | None       # sahte okeyde None
    sayi: int              # 1-13; sahte okeyde 0
    sahte: bool = False


@dataclass(frozen=True)
class Okey:
    renk: str
    sayi: int

    def joker_mi(self, tas: Tas) -> bool:
        # Gerçek okey taşı: okeyle aynı renk ve sayı (sahte okey joker değildir).
        return not tas.sahte and tas.renk == self.renk and tas.sayi == self.sayi

    def deger(self, tas: Tas) -> tuple[str, int] | None:
        # Taşın temsil ettiği (renk, sayı). Joker için None.
        if self.joker_mi(tas):
            return None
        if tas.sahte:
            return (self.renk, self.sayi)
        return (tas.renk, tas.sayi)

    def ceza_degeri(self, tas: Tas) -> int:
        # Elde kalırsa yazılan ceza puanı.
        if self.joker_mi(tas):
            return 101
        if tas.sahte:
            return self.sayi
        return tas.sayi


def deste_olustur() -> list[Tas]:
    # 4 renk x 13 sayı x 2 kopya = 104 taş, artı 2 sahte okey = 106.
    deste = []
    kimlik = 0
    for renk in RENKLER:
        for sayi in range(1, 14):
            for _ in range(2):
                deste.append(Tas(kimlik, renk, sayi))
                kimlik += 1
    for _ in range(2):
        deste.append(Tas(kimlik, None, 0, sahte=True))
        kimlik += 1
    return deste


def okey_belirle(gosterge: Tas) -> Okey:
    # Okey, göstergenin aynı renkte bir üstüdür (13'ün üstü 1).
    if gosterge.sahte:
        raise ValueError("Gösterge sahte okey olamaz.")
    return Okey(gosterge.renk, gosterge.sayi % 13 + 1)


# Oyuncuya gösterilecek renk adları (ekranda Türkçe harflerle).
RENK_ADLARI = {"kirmizi": "Kırmızı", "sari": "Sarı", "mavi": "Mavi", "siyah": "Siyah"}


def tas_yazisi(tas: Tas) -> str:
    # Taşı okunur metne çevirir: "Kırmızı 1", "Siyah 13" ya da "Sahte okey".
    if tas.sahte:
        return "Sahte okey"
    return f"{RENK_ADLARI[tas.renk]} {tas.sayi}"
