# El sonu puanlaması: her oyuncunun elindeki taşlardan ceza puanını hesaplar.
# Bitiren 0 alır; diğerleri açma durumuna, çift açışa ve okey/bitiş çarpanına göre yazılır.
from dataclasses import dataclass

from okey.kurallar.tas import Okey, Tas


@dataclass
class OyuncuElDurumu:
    acti: bool           # bu el 101 açıp açmadığı
    cift_acti: bool      # çift açıp açmadığı (5 çiftle açış)
    eldeki: list[Tas]    # el sonunda elinde kalan taşlar


def el_sonu_puanla(oyuncular: list[OyuncuElDurumu], bitiren: int | None,
                   okey_atarak: bool, elden: bool, okey: Okey) -> list[int]:
    # Berabere bitiş (orta taş kalmadı): kimse puan almaz.
    if bitiren is None:
        return [0] * len(oyuncular)

    # Elden bitişte bitiren 0, diğerleri sabit 202 (çarpan uygulanmaz).
    if elden:
        return [0 if i == bitiren else 202 for i in range(len(oyuncular))]

    # Okey atarak bitiş ve çift açmış bitiren ayrı ayrı 2 ile çarpar.
    carpan = (2 if okey_atarak else 1) * (2 if oyuncular[bitiren].cift_acti else 1)

    puanlar = []
    for i, oyuncu in enumerate(oyuncular):
        if i == bitiren:
            puanlar.append(0)
            continue
        # Açmadıysa 101 yazılır; açtıysa elindeki taşların cezaları toplanır.
        if not oyuncu.acti:
            taban = 101
        else:
            taban = sum(okey.ceza_degeri(tas) for tas in oyuncu.eldeki)
        # Çift açan kendi cezasını 2 ile çarpar, sonra genel çarpan uygulanır.
        if oyuncu.cift_acti:
            taban *= 2
        puanlar.append(taban * carpan)
    return puanlar
