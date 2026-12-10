# Plan 2: Sunucu ve Masa - Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plan 1'deki kural motorunu bir FastAPI + WebSocket sunucusuna bağlamak: davet kodlu oda, 4 koltuk, bot koltuk, düşen oyuncunun yerine bot, 30 sn süreler, sohbet ve tepkiler; ve elle denemek için basit bir deneme sayfası.

**Architecture:** Bütün masa mantığı saf Python `Masa` sınıfında (`okey/masa/`). Masa ağ bilmez, saati parametre (`simdi: float`) olarak alır, bu yüzden süreler sahte saatle anında test edilir. Masa durum-tabanlıdır: her değişiklikte `surum` artar; sunucu her işlemden ve her saniyelik tıktan sonra sürüm değişmişse her bağlı oyuncuya **kendi görünümünü** gönderir. Görünüm başka oyuncuların taşlarını asla içermez. Sunucu (`okey/sunucu/app.py`) ince bir katmandır: HTTP ile masa aç/katıl, WebSocket ile mesaj al/görünüm yolla, 1 sn'lik arka plan tıkı.

**Tech Stack:** Python 3.10, FastAPI 0.162 (pydantic v2 dahil), uvicorn 0.54, httpx (TestClient için), pytest.

**Spec:** `docs/superpowers/specs/2026-12-11-okey-101-design.md` (özellikle 5. bölüm masa akışı, 7. bölüm teknik yapı). Kural motoru: Plan 1 (`okey/kurallar/`, `okey/bot/`).

## Global Constraints

- Python 3.10. Yeni bağımlılıklar `requirements.txt`'e: `fastapi==0.162.5`, `uvicorn==0.54.0`; geliştirmede `requirements-dev.txt`'e ek olarak `httpx==0.29.0`.
- `okey/kurallar/` ve `okey/bot/` bu planda **değiştirilmez** (sadece kullanılır). Bir motor hatası bulunursa durup raporlanır.
- Türkçe ASCII adlandırma; her modülün başında 2-3 satır Türkçe açıklama. Kullanıcı yeni başlayan bir Python'cu, kod okunur olmalı.
- Oyuncuya giden bütün hata mesajları Türkçe.
- Süreler (`okey/masa/ayarlar.py`, aynen): `HAMLE_SURESI = 30.0`, `DUSME_BEKLEME = 30.0`, `BOT_GECIKME = 1.0`, `EL_SONU_BEKLEME = 15.0`, `BOS_MASA_SURESI = 1800.0`. Varsayılan el sayısı `9`.
- Oda kodu: 4 harf, alfabe `"ABCDEFGHJKLMNPQRSTUVWXYZ"` (O ve I yok, rakam yok).
- İsim: baştaki/sondaki boşluk kırpılır, 1-16 karakter.
- Sohbet metni: kırpılır, 1-200 karakter. Sohbet görünümde son 50 mesaj.
- Hızlı tepkiler (aynen, sıra korunur): `"Hadi oyna"`, `"İşlek attın!"`, `"Okeyi kaptım"`, `"Bravo"`, `"Şansa bak"`. Tepki görünümde 3 sn kalır.
- Hile koruması: bir koltuğun görünümünde sadece **kendi** eli; diğerlerinin sadece taş sayısı. Orta deste sadece sayı. Atılan yığınlarda sadece en üstteki taş ve yığın sayısı.
- Commit'lerde Co-Authored-By/imza satırı yok; push yok.

### Bu planda verilen kararlar (spec'te yok; kullanıcıya bildirilecek)
- Odayı açan kişi koltuk 0'a oturur ve **yönetici**dir (bot koy/kaldır, el sayısı, başlat, sonraki ele geç).
- Katılan kişi ilk boş koltuğa oturur. Oyun başladıktan sonra yeni kişi katılamaz (sadece eski oyuncu kendi anahtarıyla geri döner).
- Bot koltuklar sırası gelince `BOT_GECIKME` (1 sn) sonra oynar, oyuncular hamleyi görebilsin diye.
- El bitince `EL_SONU_BEKLEME` (15 sn) sonra yeni el kendiliğinden başlar; yönetici "sonraki el" ile beklemeyi atlayabilir.
- Aynı oyuncu anahtarıyla ikinci bir bağlantı gelirse eskisi kapatılır, yenisi geçerli olur.

## Review Focus

1. Hiçbir koltuğun görünümünde başka bir oyuncunun taşı yok; orta destenin taşları yok (Task 1, Task 7).
2. Bozuk JSON, bilinmeyen `tip`, eksik alan, yanlış türde alan (`per_no: "2"`) bağlantıyı koparmaz; gönderene Türkçe `hata` döner, durum değişmez (Task 2, Task 7).
3. Sırası olmayan oyuncunun hamlesi reddedilir ve `surum` artmaz (Task 4).
4. Oyuncu kendi sırasında düşerse 30 sn sonra bot onun yerine oynar; aynı anahtarla dönünce koltuğu geri alır ve bot artık oynamaz (Task 5).
5. Aynı anahtarla iki sekme: eski bağlantı kapanır, oyun bozulmaz (Task 7).

---

## Dosya yapısı

```
requirements.txt                     # fastapi, uvicorn
requirements-dev.txt                 # + httpx
okey/masa/__init__.py
okey/masa/ayarlar.py                 # süre sabitleri, tepki listesi
okey/masa/gorunum.py                 # tas_json, el_gorunumu (koltuğa özel)
okey/masa/mesajlar.py                # gelen mesaj şeması (pydantic) ve mesaj_coz
okey/masa/masa.py                    # Masa, Koltuk, MasaHatasi
okey/masa/salon.py                   # Salon: oda kodu, masa bulma, temizlik
okey/sunucu/__init__.py
okey/sunucu/app.py                   # FastAPI uygulaması (HTTP + WebSocket + tık)
okey/sunucu/static/deneme.html       # basit deneme sayfası (Plan 3'te gerçek ekranla değişecek)
README.md                            # kurulum ve çalıştırma
tests/masa/...                       # Task 1-6 testleri
tests/sunucu/test_app.py             # Task 7
```

---

### Task 1: Bağımlılıklar, ayarlar ve görünüm

**Files:**
- Create: `requirements.txt`, `okey/masa/__init__.py`, `okey/masa/ayarlar.py`, `okey/masa/gorunum.py`, `tests/masa/__init__.py`
- Modify: `requirements-dev.txt` (+ `httpx==0.29.0`, `-r requirements.txt`)
- Test: `tests/masa/test_gorunum.py`

**Interfaces:**
- Consumes: `El`, `Tas`, `Per` (Plan 1)
- Produces:
  - `ayarlar.py`: Global Constraints'teki sabitler + `TEPKILER: tuple[str, ...]` + `VARSAYILAN_EL_SAYISI = 9`
  - `tas_json(tas: Tas) -> dict`: `{"k": kimlik, "r": renk, "s": sayi, "sahte": bool}` (sahte okeyde `r=None, s=0`)
  - `el_gorunumu(el: El, koltuk: int) -> dict` anahtarları (aynen): `elim` (list[tas_json]), `gosterge`, `okey` (`{"r","s"}`), `orta_sayisi`, `atilanlar` (4 eleman: `{"ust": tas_json | None, "sayi": int}`), `yer_perler` (`{"tur","taslar","sahip"}` listesi), `yer_ciftler` (`{"sahip","taslar"}` listesi), `tas_sayilari` (4 int), `acti`, `cift_acti`, `sira`, `asama`, `yandan_alinan` (sadece `koltuk == el.sira` ise kimlik, yoksa None), `cezalar` (`{"oyuncu","miktar","sebep"}` listesi), `bitti`, `bitiren`

- [ ] **Step 1: Ortam:** `.venv/bin/pip install -r requirements-dev.txt` -> fastapi, uvicorn, httpx kurulu
- [ ] **Step 2: Failing testler**

```python
def test_tas_json():
    assert tas_json(taslar("k5")[0]) == {"k": 1000, "r": "kirmizi", "s": 5, "sahte": False}
    assert tas_json(taslar("SO")[0])["sahte"] is True

def test_gorunum_sadece_kendi_eli():
    el = El.dagit(random.Random(3), dagitan=0)
    for koltuk in range(4):
        g = el_gorunumu(el, koltuk)
        benim = {t["k"] for t in g["elim"]}
        assert benim == {t.kimlik for t in el.eller[koltuk]}
        diger = {t.kimlik for o in range(4) if o != koltuk for t in el.eller[o]}
        orta = {t.kimlik for t in el.orta}
        metin = json.dumps(g)
        for kimlik in diger | orta:            # hiçbir gizli taş kimliği JSON'da geçmez
            assert f'"k": {kimlik},' not in metin
        assert g["tas_sayilari"] == [len(x) for x in el.eller]
        assert g["orta_sayisi"] == 20

def test_atilanlar_sadece_ust():
    # bir atma sonrası: atilanlar[0] == {"ust": tas_json(atilan), "sayi": 1}, diğerleri {"ust": None, "sayi": 0}
    ...

def test_yandan_alinan_sadece_sira_sahibine():
    # El.kur ile oyuncu 1 yandan çekmiş durumda: koltuk 1 görünümünde kimlik, koltuk 2'de None
    ...

def test_gorunum_json_serilestirilebilir():
    el = El.dagit(random.Random(1), dagitan=0)
    json.dumps(el_gorunumu(el, 0))
```

- [ ] **Step 3:** düştüğünü gör · **Step 4:** yaz · **Step 5:** geçti (`.venv/bin/pytest -q`) · **Step 6:** commit `"Masa: ayarlar ve koltuğa özel görünüm"`

---

### Task 2: Gelen mesaj şeması

**Files:**
- Create: `okey/masa/mesajlar.py`
- Test: `tests/masa/test_mesajlar.py`

**Interfaces:**
- Produces:
  - pydantic v2 modelleri, `tip` alanı ile ayrılan (discriminated union):
    - `BotKoy(tip="bot_koy", koltuk: int 1-3)`, `BotKaldir(tip="bot_kaldir", koltuk: int 1-3)`
    - `Ayar(tip="ayar", el_sayisi: int 1-50)`
    - `Baslat(tip="baslat")`, `SonrakiEl(tip="sonraki_el")`
    - `Sohbet(tip="sohbet", metin: str)` (kırpılmış 1-200)
    - `Tepki(tip="tepki", metin: str)` (`TEPKILER` içinde olmalı)
    - `Hamle(tip="hamle", islem: Literal["ortadan_cek","yandan_cek","geri_birak","ac","cift_ac","isle","okey_al","at"], kimlik: int | None, perler: list[list[int]] | None, ciftler: list[list[int]] | None, per_no: int | None, konum: Literal["bas","son"] | None)` + doğrulayıcı: `at`/`isle`/`okey_al` için `kimlik` zorunlu; `isle`/`okey_al` için `per_no` zorunlu; `isle` için `konum` zorunlu; `ac` için `perler`, `cift_ac` için `ciftler` zorunlu. Tamsayı alanlarında katı tür (`"2"` reddedilir: `strict=True`).
  - `class MesajHatasi(Exception)` (Türkçe)
  - `mesaj_coz(ham: str) -> Mesaj`: JSON değilse `MesajHatasi("Mesaj okunamadı")`; şemaya uymuyorsa `MesajHatasi("Geçersiz mesaj")`; sohbet boşsa/uzunsa `MesajHatasi("Mesaj 1-200 karakter olmalı")`; tepki listede yoksa `MesajHatasi("Bilinmeyen tepki")`.

- [ ] **Step 1: Failing testler**

```python
def test_gecerli_hamleler():
    m = mesaj_coz('{"tip":"hamle","islem":"at","kimlik":5}')
    assert isinstance(m, Hamle) and m.islem == "at" and m.kimlik == 5
    m = mesaj_coz('{"tip":"hamle","islem":"ac","perler":[[1,2,3]]}')
    assert m.perler == [[1, 2, 3]]

def test_bozuk_mesajlar():
    for ham, beklenen in [
        ("{bozuk", "Mesaj okunamadı"),
        ('{"tip":"yok"}', "Geçersiz mesaj"),
        ('{"tip":"hamle","islem":"at"}', "Geçersiz mesaj"),                 # kimlik eksik
        ('{"tip":"hamle","islem":"isle","kimlik":1,"per_no":"2","konum":"son"}', "Geçersiz mesaj"),
        ('{"tip":"hamle","islem":"isle","kimlik":1,"per_no":0,"konum":"orta"}', "Geçersiz mesaj"),
        ('{"tip":"bot_koy","koltuk":0}', "Geçersiz mesaj"),
        ('{"tip":"sohbet","metin":"   "}', "Mesaj 1-200 karakter olmalı"),
        ('{"tip":"tepki","metin":"selam"}', "Bilinmeyen tepki"),
    ]:
        with pytest.raises(MesajHatasi, match=beklenen):
            mesaj_coz(ham)

def test_sohbet_kirpilir():
    assert mesaj_coz('{"tip":"sohbet","metin":"  selam  "}').metin == "selam"
```

- [ ] **Step 2-5:** düştüğünü gör, yaz (pydantic `TypeAdapter` ile union; `ValidationError` -> `MesajHatasi`), geçti, commit `"Masa: gelen mesaj şeması"`

---

### Task 3: Masa — lobi

**Files:**
- Create: `okey/masa/masa.py`
- Test: `tests/masa/test_masa_lobi.py`

**Interfaces:**
- Consumes: `ayarlar`, `mesajlar` modelleri
- Produces:
  - `class MasaHatasi(Exception)`
  - `@dataclass class Koltuk: isim: str; token: str | None; bot: bool = False; bagli: bool = False; kopma_zamani: float | None = None; bot_devrede: bool = False`
  - `class Masa:`
    - `__init__(self, kod: str, simdi: float)`; alanlar `kod`, `koltuklar: list[Koltuk | None]` (4), `el_sayisi: int`, `oyun: Oyun | None`, `asama: str` (`"lobi"|"oyun"|"el_sonu"|"bitti"`), `surum: int`, `sohbet: list[dict]`, `tepkiler: list[dict]`, `son_etkinlik: float`
    - `katil(self, isim: str, simdi: float) -> str`: anahtar (`secrets.token_urlsafe(16)`) döner, ilk boş koltuğa oturtur. Hatalar: `"İsim 1-16 karakter olmalı"`, `"Masa dolu"`, `"Oyun başladı"`.
    - `koltuk_bul(self, token: str) -> int | None`
    - `islem(self, token: str, mesaj, simdi: float) -> None`: bilinmeyen anahtar -> `MasaHatasi("Bu masada değilsin")`. Bu task'ta: `BotKoy`, `BotKaldir`, `Ayar`, `Baslat` (sadece yönetici = koltuk 0: `"Bunu sadece masayı açan yapabilir"`; sadece lobide: `"Oyun zaten başladı"`). `BotKoy` dolu koltuğa: `"Koltuk dolu"`; `BotKaldir` bot olmayan koltuğa: `"Bu koltukta bot yok"`; `Baslat` 4 koltuk dolu değilse: `"4 koltuk dolmadan başlatılamaz"`. Başlatınca `Oyun(el_sayisi)` kurulur, ilk el dağıtılır, `asama="oyun"`.
    - Her başarılı durum değişikliği `surum += 1`; hata durumunda durum ve `surum` değişmez.
    - `gorunum(self, koltuk: int, simdi: float) -> dict`: anahtarlar (aynen) `kod`, `asama`, `ben`, `yonetici` (bool), `el_sayisi`, `koltuklar` (4 eleman: `None` ya da `{"isim","bot","bagli","bot_devrede"}`), `el` (`el_gorunumu` ya da `None`), `puanlar` (`{"eller": oyun.el_puanlari, "toplam": oyun.toplamlar()}` ya da `None`), `kazananlar` (oyun bittiyse liste, yoksa `None`), `hamle_kalan` (float | None), `sohbet`, `tepkiler`, `surum`

- [ ] **Step 1: Failing testler** (hepsi sahte saat `simdi=0.0` ile)
  - `test_acan_yonetici_koltuk_0`: `m = Masa("ABCD", 0)`; `t0 = m.katil("Ali", 0)` -> koltuk 0, `m.gorunum(0,0)["yonetici"] is True`
  - `test_katilim_ilk_bos_koltuk_ve_dolu`: 4 katılım koltuk 0-3; 5.si `"Masa dolu"`; bot koyulan koltuk atlanır
  - `test_isim_kurallari`: `"  "` ve 17 karakter reddedilir; `"  Ayşe "` -> `"Ayşe"`
  - `test_yonetici_yetkisi`: koltuk 1 `Baslat` -> `"Bunu sadece masayı açan yapabilir"`, `surum` değişmez
  - `test_bot_koy_kaldir_ve_baslat`: 2 insan + 2 bot -> `Baslat` -> `asama == "oyun"`, `gorunum(0,0)["el"]["tas_sayilari"]` toplamı 85
  - `test_eksik_koltukla_baslatilamaz`, `test_baslamis_oyuna_katilinamaz` (`"Oyun başladı"`)
  - `test_ayar_el_sayisi`: `Ayar(el_sayisi=3)` -> `gorunum["el_sayisi"] == 3`
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit `"Masa: lobi, koltuklar, yönetici"`

---

### Task 4: Masa — oyun, el sonu, sohbet

**Files:**
- Modify: `okey/masa/masa.py`
- Test: `tests/masa/test_masa_oyun.py`

**Interfaces:**
- Produces (`Masa.islem` genişler):
  - `Hamle`: sadece `asama == "oyun"` (`"Şu an hamle yapılamaz"`); mesajdaki `islem` adıyla `El` yöntemine yönlendirilir (`ortadan_cek(o)`, `yandan_cek(o)`, `geri_birak(o)`, `ac(o, perler)`, `cift_ac(o, ciftler)`, `isle(o, kimlik, per_no, konum)`, `okey_al(o, kimlik, per_no)`, `at(o, kimlik)`). `HamleHatasi` olduğu gibi yukarı fırlar (sunucu mesajını gönderir); `surum` artmaz.
  - Her başarılı hamleden sonra `_el_kontrol(simdi)`: el bittiyse `oyun.el_bitti()`, `asama = "el_sonu"` (oyun bittiyse `"bitti"`), `el_sonu_zamani = simdi`.
  - `SonrakiEl`: sadece yönetici ve `asama == "el_sonu"` -> yeni el, `asama="oyun"`.
  - `Sohbet`: `sohbet`'e `{"koltuk","isim","metin","zaman"}` ekler, en fazla son 50 tutulur. Her aşamada serbest.
  - `Tepki`: `tepkiler`'e `{"koltuk","metin","zaman"}` ekler; görünümde sadece `simdi - zaman < 3.0` olanlar.
  - Sıra değişimini izlemek için `tur_baslangic: float` (yeni el başlayınca ve `el.sira` değişince `simdi`); `hamle_kalan = max(0, HAMLE_SURESI - (simdi - tur_baslangic))` (`asama == "oyun"` iken).

- [ ] **Step 1: Failing testler**
  - `test_hamle_yonlendirme_ve_surum`: 4 insanlı masa başlatılır; dağıtan (koltuk 0) `Hamle(islem="at", kimlik=elindeki_ilk)` -> `el.sira == 1`, `surum` arttı
  - `test_sirasi_olmayan_hamle_reddedilir_surum_degismez`: koltuk 2 `ortadan_cek` -> `HamleHatasi("Sıra sende değil")`, `surum` aynı
  - `test_el_sonu_ve_sonraki_el`: `oyun.simdiki_el`'i doğrudan berabere bitecek hale getir (ör. `el.orta` tek taş, sıradaki oyuncu çekip atar) -> `asama == "el_sonu"`, `puanlar["eller"]` uzunluğu 1; yönetici `SonrakiEl` -> `asama == "oyun"`, yeni elin dağıtanı 1
  - `test_oyun_sonu`: `el_sayisi=1` ile bir el bitince `asama == "bitti"`, `kazananlar` dolu, `SonrakiEl` -> `MasaHatasi`
  - `test_sohbet_son_50_ve_tepki_3_sn`: 55 mesaj -> görünümde 50, ilki 6. mesaj; tepki `simdi=0` -> `gorunum(…, 2.9)`'da var, `3.1`'de yok
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit `"Masa: oyun akışı, el sonu, sohbet ve tepki"`

---

### Task 5: Masa — süreler, düşme, bot devri

**Files:**
- Modify: `okey/masa/masa.py`
- Test: `tests/masa/test_masa_zaman.py`

**Interfaces:**
- Produces:
  - `baglandi(self, token: str, simdi: float) -> None`: koltuk `bagli=True`, `kopma_zamani=None`, `bot_devrede=False`; `surum += 1`
  - `koptu(self, token: str, simdi: float) -> None`: `bagli=False`, `kopma_zamani=simdi`; `surum += 1`
  - `zaman_kontrol(self, simdi: float) -> bool`: değişiklik olduysa `True` (ve `surum` arttı). Sırayla:
    1. Bağlı olmayan ve `simdi - kopma_zamani >= DUSME_BEKLEME` olan insan koltuk -> `bot_devrede=True`.
    2. `asama == "oyun"`: sıradaki koltuk (`bot` ya da `bot_devrede`) ise ve `simdi - tur_baslangic >= BOT_GECIKME` -> `bot_oyna(el, sira)`. Sıradaki insan bağlıysa ve `simdi - tur_baslangic >= HAMLE_SURESI` -> `bot_oyna(el, sira)` (koltuk insan kalır). Ardından `_el_kontrol`. Bir çağrıda en fazla **bir** tur oynanır.
    3. `asama == "el_sonu"` ve `simdi - el_sonu_zamani >= EL_SONU_BEKLEME` -> yeni el.
  - `bos_mu(self, simdi: float) -> bool`: hiç bağlı insan yok ve `simdi - son_etkinlik >= BOS_MASA_SURESI` (`son_etkinlik`: son bağlanma/kopma/işlem zamanı)

- [ ] **Step 1: Failing testler** (sahte saat)
  - `test_bot_koltuk_1_sn_sonra_oynar`: koltuk 0 insan atar (sıra 1 = bot) -> `zaman_kontrol(0.5)` False; `zaman_kontrol(1.0)` True ve `el.sira == 2`
  - `test_hamle_suresi_dolunca_bot_oynar_koltuk_insan_kalir`: sıradaki insan bağlı, `zaman_kontrol(29.9)` hamle yok; `zaman_kontrol(30.0)` tur oynandı; `koltuklar[o].bot_devrede is False`
  - `test_dusen_oyuncu_30_sn_sonra_bot_devrede`: `koptu(t1, 0)`; `zaman_kontrol(29)` -> `bot_devrede` False; `zaman_kontrol(30)` -> True
  - `test_geri_donen_oyuncu_koltugu_alir`: bot devredeyken `baglandi(t1, 40)` -> `bot_devrede False`, sırası gelince bot 1 sn'de oynamaz
  - `test_kendi_sirasinda_yandan_cekip_dusen_oyuncu`: oyuncu `yandan_cek` yapar, `koptu`; 30 sn sonra bot turu bitirir, tur ilerler, `el.toplam_tas_sayisi() == 106`
  - `test_el_sonu_15_sn_sonra_yeni_el`
  - `test_bos_masa`: kimse bağlı değil -> `bos_mu(1799)` False, `bos_mu(1800)` True; biri bağlıysa False
  - `test_dort_bot_masa_kendi_kendine_biter`: 1 insan (bağlı değil, bot devrede) + 3 bot, `el_sayisi=2`; `simdi` 1'er sn artırılarak `zaman_kontrol` en fazla 2000 kez çağrılır -> `asama == "bitti"`
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit `"Masa: süreler, düşme ve bot devri"`

---

### Task 6: Salon (oda kodları)

**Files:**
- Create: `okey/masa/salon.py`
- Test: `tests/masa/test_salon.py`

**Interfaces:**
- Produces:
  - `class Salon: __init__(self, rng: random.Random | None = None)`; `masalar: dict[str, Masa]`
  - `masa_ac(self, isim: str, simdi: float) -> tuple[str, str]`: `(kod, token)`; kod 4 harf, `KOD_ALFABESI`, mevcut kodlarla çakışmaz
  - `masa_bul(self, kod: str) -> Masa`: büyük/küçük harf duyarsız; yoksa `MasaHatasi("Masa bulunamadı")`
  - `katil(self, kod: str, isim: str, simdi: float) -> str` (token)
  - `temizle(self, simdi: float) -> list[str]`: `bos_mu` olan masaları siler, silinen kodları döner

- [ ] **Step 1: Failing testler**: kod biçimi (`re.fullmatch("[A-HJ-NP-Z]{4}", kod)`); 200 masa açılınca kodlar benzersiz; `masa_bul("abcd")` = `masa_bul("ABCD")`; olmayan kod hatası; `temizle` sadece boş masaları siler.
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit `"Masa: salon ve oda kodları"`

---

### Task 7: Sunucu (HTTP + WebSocket)

**Files:**
- Create: `okey/sunucu/__init__.py`, `okey/sunucu/app.py`
- Test: `tests/sunucu/__init__.py`, `tests/sunucu/test_app.py`

**Interfaces:**
- Consumes: `Salon`, `Masa`, `mesaj_coz`, `MesajHatasi`, `MasaHatasi`, `HamleHatasi`
- Produces:
  - `uygulama_olustur(saat: Callable[[], float] = time.monotonic, tik_araligi: float = 1.0) -> FastAPI` (testler sahte saat verir; global `app = uygulama_olustur()` uvicorn için)
  - `POST /api/masa` gövde `{"isim": str}` -> `{"kod", "token"}`; isim hatası 400 `{"hata": mesaj}`
  - `POST /api/masa/{kod}/katil` gövde `{"isim"}` -> `{"kod","token"}`; `MasaHatasi` -> 400 (`"Masa bulunamadı"` için 404) `{"hata": mesaj}`
  - `GET /` -> `static/deneme.html` (Task 8'de dolar; bu task'ta dosya basit bir yer tutucu olabilir); `GET /m/{kod}` aynı sayfa
  - `WS /ws/{kod}?token=...`: masa ya da anahtar geçersizse bağlantı `close(code=4404)`. Geçerliyse `accept`, `masa.baglandi`; o anahtarın eski bir bağlantısı varsa o kapatılır (`close(code=4000)`). Gelen her metin: `mesaj_coz` -> `masa.islem`; `MesajHatasi`/`MasaHatasi`/`HamleHatasi` -> sadece gönderene `{"tip": "hata", "mesaj": str(e)}`; beklenmeyen istisna -> loglanır, gönderene `{"tip":"hata","mesaj":"Sunucu hatası"}`, bağlantı açık kalır. `WebSocketDisconnect` -> `masa.koptu`.
  - Yayın: her işlem/bağlanma/kopma sonrası ve tıkta (`zaman_kontrol` True ise) masanın bütün bağlı oyuncularına `{"tip": "durum", "durum": masa.gorunum(koltuk, simdi)}`. Bağlanan oyuncu hemen bir `durum` alır.
  - Tık: uygulama başlarken (`lifespan`) `tik_araligi` aralıkla `zaman_kontrol` + yayın + `salon.temizle` çalıştıran bir `asyncio` görevi.
  - Bağlantı kayıtları: `baglantilar: dict[str, dict[str, WebSocket]]` (kod -> token -> ws).

- [ ] **Step 1: Failing testler** (`TestClient`, sahte saat; `tik_araligi` küçük ya da testlerde tık yerine doğrudan çağrı için `app.state.tik()` yardımcı fonksiyonu)
  - `test_masa_ac_ve_katil`: POST ile aç -> kod/token; katıl -> farklı token; olmayan kod -> 404
  - `test_ws_gecersiz_token_kapatilir`
  - `test_ws_baglaninca_durum_gelir`: ilk mesaj `tip == "durum"` ve `durum["ben"] == 0`
  - `test_bozuk_mesaj_baglantiyi_koparmaz`: `"{bozuk"` -> `{"tip":"hata","mesaj":"Mesaj okunamadı"}`; sonra geçerli `bot_koy` çalışır
  - `test_tam_akis_iki_insan_iki_bot`: iki istemci bağlanır, yönetici 2 bot koyar ve başlatır; iki istemci de `durum` alır; her ikisinin görünümünde diğerinin eli yok; dağıtan geçerli bir `at` yapar; diğer istemci yeni `durum` alır
  - `test_ayni_token_ikinci_baglanti_eskisini_kapatir`
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit `"Sunucu: HTTP ve WebSocket"`

---

### Task 8: Deneme sayfası ve README

**Files:**
- Create/Modify: `okey/sunucu/static/deneme.html`, `README.md`
- Test: `tests/sunucu/test_app.py` (`GET /` 200 ve `text/html`)

**Interfaces:**
- Consumes: Task 7 HTTP/WS sözleşmesi
- Produces: Tek dosya HTML + düz JS (framework yok), görsellik önemsiz (Plan 3 gerçek ekranı yapacak). İçerik:
  - İsim kutusu + "Masa aç" / kod kutusu + "Katıl"; anahtar `localStorage`'da `okey_<KOD>` adıyla saklanır, `/m/KOD` açılınca varsa otomatik bağlanır (geri dönme testi için).
  - Koltuk listesi (isim, bot, bağlı), yönetici için "Bot koy" (koltuk 1-3), "Başlat", "Sonraki el".
  - Kendi elim: her taş bir düğme (`"Kırmızı 5"` gibi yazı); seçilen taşlar işaretlenir. Düğmeler: "Ortadan çek", "Yandan çek", "Geri bırak", "At" (1 seçili taş), "Aç" (seçili taşlar tek per olarak; virgülle ayrılmış gruplar için basit bir metin kutusu: `"1,2,3 | 4,5,6"` kimlik listesi), "Çift aç" (aynı metin kutusu), "İşle" (seçili taş + per no + bas/son), "Okey al" (seçili taş + per no).
  - Yerdeki perler, gösterge/okey, orta sayısı, atılan üst taşlar, sıra, kalan süre, puan tablosu, cezalar, son hata mesajı, sohbet kutusu ve 5 tepki düğmesi.
  - `README.md`: kurulum (`python3 -m venv .venv`, `pip install -r requirements-dev.txt`), çalıştırma (`.venv/bin/uvicorn okey.sunucu.app:app --host 0.0.0.0 --port 8000`), testler (`.venv/bin/pytest -q`), aynı ağdan telefonla deneme (`http://<bilgisayar-ip>:8000`).

- [ ] **Step 1:** `GET /` testi (failing) · **Step 2:** sayfa + README · **Step 3:** testler geçti · **Step 4:** Elle duman testi: sunucuyu başlat, iki tarayıcı sekmesiyle (ya da `agent-browser` ile) masa aç, katıl, 2 bot koy, başlat, bir taş at; ekran görüntüsü/sonuç rapora yazılır · **Step 5:** commit `"Deneme sayfası ve README"`

---

## Bitiş kontrolü
- `.venv/bin/pytest -q` tamamı yeşil (Plan 1'in 93 testi dahil).
- Kullanıcıya: sunucuyu nasıl başlatacağı, telefondan aynı ağda nasıl gireceği, Plan 3'e (gerçek ekran) geçiş.
