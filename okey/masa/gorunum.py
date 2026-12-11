# Koltuga ozel oyun gorunumu: bir el durumunu, belirli bir oyuncunun
# gorebilecegi kadarini JSON'a cevrilebilir sozluge donusturur.
# Hile korumasi burada: baskasinin eli ve orta deste asla gonderilmez.
from okey.kurallar.el import El
from okey.kurallar.tas import Tas


def tas_json(tas: Tas) -> dict:
    # Anahtar sirasi (k, r, s, sahte) onemli: testler metin icinde '"k": N,' arar.
    return {"k": tas.kimlik, "r": tas.renk, "s": tas.sayi, "sahte": tas.sahte}


def el_gorunumu(el: El, koltuk: int) -> dict:
    return {
        "elim": [tas_json(t) for t in el.eller[koltuk]],
        "gosterge": tas_json(el.gosterge),
        "okey": {"r": el.okey.renk, "s": el.okey.sayi},
        "orta_sayisi": len(el.orta),            # ortadaki taslar gizli, sadece sayi
        # Her yiginin sadece en ustundeki tas gorunur.
        "atilanlar": [
            {"ust": tas_json(y[-1]) if y else None, "sayi": len(y)}
            for y in el.atilanlar
        ],
        "yer_perler": [
            {"tur": p.tur, "taslar": [tas_json(t) for t in p.taslar], "sahip": p.sahip}
            for p in el.yer_perler
        ],
        "yer_ciftler": [
            {"sahip": sahip, "taslar": [tas_json(t) for t in taslar]}
            for sahip, taslar in el.yer_ciftler
        ],
        "tas_sayilari": [len(e) for e in el.eller],   # digerlerinin eli: sadece sayi
        "acti": list(el.acti),
        "cift_acti": list(el.cift_acti),
        "sira": el.sira,
        "asama": el.asama,
        # Yandan alinan tasi sadece sirasi gelen oyuncu bilir.
        "yandan_alinan": (el.yandan_alinan.kimlik
                          if el.yandan_alinan is not None and koltuk == el.sira else None),
        # Bu tur geri biraktiysa yandan alamaz; bunu da sadece sirasi gelen bilir.
        "yandan_yasak": el.yandan_yasak if koltuk == el.sira else False,
        "cezalar": [
            {"oyuncu": c.oyuncu, "miktar": c.miktar, "sebep": c.sebep}
            for c in el.cezalar
        ],
        "bitti": el.bitti,
        "bitiren": el.bitiren,
        "elden": el.elden,                       # bitiren tek seferde (elden) mi bitirdi
    }
