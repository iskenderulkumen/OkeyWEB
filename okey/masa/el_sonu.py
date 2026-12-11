# El sonu aciklamalari: biten bir elde her oyuncunun puaninin NEDEN o oldugunu yazar.
# Aciklama, okey/kurallar/puan.py'deki hesabin aynisini metne doker (temel + carpanlar + cezalar).
from okey.kurallar.el import El

# Ceza sebep kodu -> ekranda gorunen yazi.
CEZA_YAZILARI = {
    "islek": "İşlek attı",
    "okey_atma": "Okey attı",
    "okey_alindi": "Okeyi alındı",
    "yandan_acis": "Yandan açış",
}


def _bitiren_metni(el: El) -> str:
    metin = "Bitirdi"
    if el.elden:
        metin += " (elden)"
    if el.okey_atarak:
        metin += " (okeyle)"
    if el.cift_acti[el.bitiren]:
        metin += " (çift)"
    return metin


def _temel_metin(el: El, i: int) -> str:
    # Cezalar haric: berabere / bitiren / elden / acamadi / elinde kalan + carpanlar.
    if el.bitiren is None:
        return "Berabere"
    if i == el.bitiren:
        return _bitiren_metni(el)
    if el.elden:
        return "Elden bitiş: 202"      # elden bitiste carpan uygulanmaz
    if not el.acti[i]:
        metin = "Açamadı: 101"
    else:
        taban = sum(el.okey.ceza_degeri(t) for t in el.eller[i])
        metin = f"Elinde kalan: {taban}"
    if el.cift_acti[i]:
        metin += " x2 (çift açtı)"
    if el.okey_atarak:
        metin += " x2 (okeyle bitti)"
    if el.cift_acti[el.bitiren]:
        metin += " x2 (çift bitirdi)"
    return metin


def _ceza_metni(el: El, i: int) -> str:
    # El icinde bu oyuncuya yazilan cezalar, yazildigi sirayla.
    metin = ""
    for ceza in el.cezalar:
        if ceza.oyuncu == i:
            yazi = CEZA_YAZILARI.get(ceza.sebep, ceza.sebep)
            metin += f", {yazi} +{ceza.miktar}"
    return metin


def el_sonu_ozeti(el: El) -> list[dict]:
    # 4 eleman: {"puan": o oyuncunun el puani, "aciklama": nedeni}.
    puanlar = el.sonuc()
    return [{"puan": puanlar[i], "aciklama": _temel_metin(el, i) + _ceza_metni(el, i)}
            for i in range(4)]
