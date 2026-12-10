# Testler için yardımcı: "k5 si13 SO" gibi bir metinden taş listesi üretir.
from okey.kurallar.tas import Tas

KISALTMALAR = {"k": "kirmizi", "s": "sari", "m": "mavi", "si": "siyah"}


def taslar(metin: str, baslangic: int = 1000) -> list[Tas]:
    sonuc = []
    for i, parca in enumerate(metin.split()):
        kimlik = baslangic + i
        if parca == "SO":
            sonuc.append(Tas(kimlik, None, 0, sahte=True))
            continue
        # Önce 2 harfli kısaltma ("si"), sonra 1 harfli denenir.
        if parca.startswith("si"):
            kisa, sayi = "si", parca[2:]
        else:
            kisa, sayi = parca[0], parca[1:]
        sonuc.append(Tas(kimlik, KISALTMALAR[kisa], int(sayi)))
    return sonuc
