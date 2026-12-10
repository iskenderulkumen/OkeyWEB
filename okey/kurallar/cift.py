# Çift kuralı: iki taşlık bir çiftin geçerli olup olmadığına bakar.
# Aynı taş ya da en az biri joker ise çift geçerlidir.
from okey.kurallar.tas import Okey, Tas


def cift_gecerli(a: Tas, b: Tas, okey: Okey) -> bool:
    # Joker (gerçek okey taşı) herhangi bir taşla çift olur.
    if okey.joker_mi(a) or okey.joker_mi(b):
        return True
    # Değilse ikisi de aynı (renk, sayı) değerini temsil etmeli.
    # Sahte okeyler okeyin değerini taşıdığı için iki sahte okey de geçerlidir.
    return okey.deger(a) == okey.deger(b)
