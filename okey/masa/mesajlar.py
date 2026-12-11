# Istemciden gelen WebSocket mesajlarinin semasi (pydantic).
# mesaj_coz(ham_metin) metni dogrular ve ilgili model nesnesini dondurur;
# sorun varsa oyuncuya gosterilecek Turkce mesajla MesajHatasi firlatir.
import json
from typing import Annotated, List, Literal, Optional, Union

from pydantic import BaseModel, Field, StrictInt, TypeAdapter, ValidationError, field_validator, model_validator

from okey.masa.ayarlar import SOHBET_EN_AZ, SOHBET_EN_COK, TEPKILER


class MesajHatasi(Exception):
    """Gelen mesaj okunamadi ya da gecersiz; metin oyuncuya gosterilir."""


# Koltuk 0-3 arasi; StrictInt: "2" gibi metinler kabul edilmez.
Koltuk = Annotated[StrictInt, Field(ge=0, le=3)]


class BotKoy(BaseModel):
    tip: Literal["bot_koy"]
    koltuk: Koltuk


class BotKaldir(BaseModel):
    tip: Literal["bot_kaldir"]
    koltuk: Koltuk


class Cikar(BaseModel):
    # Yonetici bu koltuktaki insan oyuncuyu lobide masadan cikarir.
    tip: Literal["cikar"]
    koltuk: Koltuk


class Ayar(BaseModel):
    tip: Literal["ayar"]
    el_sayisi: Annotated[StrictInt, Field(ge=1, le=50)]


class Baslat(BaseModel):
    tip: Literal["baslat"]


class SonrakiEl(BaseModel):
    tip: Literal["sonraki_el"]


class TekrarOyna(BaseModel):
    tip: Literal["tekrar_oyna"]


class Sohbet(BaseModel):
    tip: Literal["sohbet"]
    metin: str

    @field_validator("metin")
    @classmethod
    def kirp(cls, deger: str) -> str:
        return deger.strip()


class Tepki(BaseModel):
    tip: Literal["tepki"]
    metin: str


class Hamle(BaseModel):
    tip: Literal["hamle"]
    islem: Literal["ortadan_cek", "yandan_cek", "geri_birak", "ac", "cift_ac", "isle", "okey_al", "at"]
    kimlik: Optional[StrictInt] = None
    perler: Optional[List[List[StrictInt]]] = None
    ciftler: Optional[List[List[StrictInt]]] = None
    per_no: Optional[StrictInt] = None
    konum: Optional[Literal["bas", "son"]] = None

    @model_validator(mode="after")
    def zorunlu_alanlar(self):
        # Her islem icin gereken alanlar eksikse mesaj gecersizdir.
        gerekli = []
        if self.islem in ("at", "isle", "okey_al"):
            gerekli.append("kimlik")
        if self.islem in ("isle", "okey_al"):
            gerekli.append("per_no")
        if self.islem == "isle":
            gerekli.append("konum")
        if self.islem == "ac":
            gerekli.append("perler")
        if self.islem == "cift_ac":
            gerekli.append("ciftler")
        for alan in gerekli:
            if getattr(self, alan) is None:
                raise ValueError(f"{alan} zorunlu")
        return self


# "tip" alanina bakarak dogru modeli secen birlesik tur.
Mesaj = Annotated[
    Union[BotKoy, BotKaldir, Cikar, Ayar, Baslat, SonrakiEl, TekrarOyna, Sohbet, Tepki, Hamle],
    Field(discriminator="tip"),
]
_MESAJ_DOGRULAYICI = TypeAdapter(Mesaj)


def mesaj_coz(ham: str) -> Mesaj:
    """Ham JSON metnini dogrulanmis bir mesaj nesnesine cevirir."""
    try:
        veri = json.loads(ham)
    except (ValueError, TypeError, RecursionError):
        raise MesajHatasi("Mesaj okunamadı")
    try:
        mesaj = _MESAJ_DOGRULAYICI.validate_python(veri)
    except (ValidationError, RecursionError):
        raise MesajHatasi("Geçersiz mesaj")

    # Sohbet ve tepki icin ozel mesajlar (sema dogrulandiktan sonra).
    if isinstance(mesaj, Sohbet) and not SOHBET_EN_AZ <= len(mesaj.metin) <= SOHBET_EN_COK:
        raise MesajHatasi(f"Mesaj {SOHBET_EN_AZ}-{SOHBET_EN_COK} karakter olmalı")
    if isinstance(mesaj, Tepki) and mesaj.metin not in TEPKILER:
        raise MesajHatasi("Bilinmeyen tepki")
    return mesaj
