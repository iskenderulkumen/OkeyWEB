# Plan 1: 101 Okey Kural Motoru ve Bot - Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ağdan ve ekrandan bağımsız, tamamen testli bir Python 101 okey kural motoru ve bu motoru kullanarak kendi kendine oynayabilen basit bir bot.

**Architecture:** Saf Python paketi `okey/`. `kurallar/` taş, per, çift, işleme, puanlama ve bir elin durum makinesini (`El`) içerir. `El` her hamleyi doğrular ve geçersiz hamlede `HamleHatasi` fırlatır. `bot/` sadece `El`'in açık yöntemlerini çağırarak oynar. 4 botun tam oyun oynadığı simülasyon testi motorun bütünlüğünü kanıtlar.

**Tech Stack:** Python 3.10, pytest. Dış bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-11-okey-101-design.md` (özellikle 4. bölüm)

**Yol haritası:** Plan 2 = sunucu + masa (oda kodu, koltuk, düşme/bot devri, süre, sohbet; FastAPI + WebSocket). Plan 3 = telefon yatay ekranı (HTML/CSS/JS). Bu plan bitince yazılacak.

## Global Constraints

- Python 3.10 uyumlu (`match` kullanılabilir, 3.11+ özellikleri yok). Dış bağımlılık yok; sadece geliştirmede pytest.
- Kod adlandırması Türkçe ve ASCII: `kirmizi`, `sari`, `mavi`, `siyah`; sınıf/fonksiyon adları Türkçe. Kullanıcı yeni başlayan bir Python'cu: her modülün başında 2-3 satırlık açıklama yorumu, karmaşık fonksiyonlarda kısa yorum.
- 106 taş: 4 renk × 1-13 × 2 + 2 sahte okey. Dağıtan 22, diğerleri 21 taş. 1 gösterge. Ortada 20 taş kalır.
- Okey: göstergenin aynı renkte bir üstü (13 -> 1). Sahte okey okeyin değerini taşır.
- Açış: seri/grup toplamı >= 101, veya >= 5 çift.
- Cezalar: işlek atmak +101 (atana); okey (joker) atmak +101 (atana; son taşla bitişte yazılmaz); okeyi alınan per sahibine +101; yandan alıp açılırsa atana taş değeri × 10 (çift açışta × 20).
- El sonu: bitiren 0; açmayan 101; açmış = eldeki toplam (okey 101); çift açan kendi cezası × 2; okey atarak bitiş diğerlerine × 2; çift açmış oyuncu bitirirse diğerlerine × 2 (ikisi birden: × 4); elden bitiş diğer herkese sabit 202.
- Oyun 9 el (değiştirilebilir); en düşük toplam kazanır.
- Hata mesajları Türkçe ve oyuncuya gösterilebilir (Plan 3 bunları ekranda gösterecek).

### Bu planda verilen kararlar (spec'te yok, kullanıcıya bildirildi)
- 12-13-1 serisinde 1, **1 puan** sayılır. 13-1-2 geçersiz.
- Okey (joker) atmak işlek sayılmaz; ayrı bir +101 cezasıdır (kullanıcı kararı). Son taşla bitişte yazılmaz.
- Açmış oyuncu da yandan taş alabilir, ama o taşı aynı turda yere indirmek (per ya da işleme) zorundadır.
- Oyuncu kendi perindeki okeyi alırsa ceza yazılmaz.
- Elden bitişte de 101 açış şartı aranır.
- El berabere biterse (orta taş kalmadı) el içinde yazılan cezalar geçerli kalır, el sonu puanlaması yapılmaz.
- Per taşları oyuncunun dizdiği sırayla değerlendirilir (seri küçükten büyüğe).

## Review Focus

1. 12-13-1 serisi kabul, 13-1-2 reddedilir; okey 12-13-**1** konumundayken toplam doğru (Task 2).
2. İki okey ve sahte okey aynı perde: sahte okey okeyin gerçek değeri olarak, okeyler joker olarak çözülür (Task 2).
3. Oyuncu açarak veya işleyerek elindeki son taşı da yere indirmeye çalışır: reddedilir, son taş atılmalı (Task 7).
4. Sırası olmayan oyuncu veya yanlış aşamadaki hamle (çekmeden atma, iki kez çekme) reddedilir ve durum değişmez (Task 6).
5. Yandan taş alıp açmadan atmaya çalışmak reddedilir; "geri bırak" sonrası taş eski yerine döner ve oyuncu ortadan çekmek zorundadır (Task 7).

---

## Dosya yapısı

```
okey/
  pyproject.toml                 # pytest ayarı (testpaths = ["tests"])
  requirements-dev.txt           # pytest
  okey/__init__.py
  okey/kurallar/__init__.py
  okey/kurallar/tas.py           # Tas, Okey, deste_olustur, okey_belirle, taş değeri
  okey/kurallar/per.py           # Per, per_cozumle, per_toplami
  okey/kurallar/cift.py          # cift_gecerli
  okey/kurallar/acis.py          # acis_dogrula, cift_acis_dogrula
  okey/kurallar/isleme.py        # isle_dene, okey_alma_dene, islek_mi
  okey/kurallar/puan.py          # OyuncuElDurumu, el_sonu_puanla
  okey/kurallar/el.py            # El (bir elin durum makinesi), HamleHatasi, CezaKaydi
  okey/kurallar/oyun.py          # Oyun (çok el, toplam puan)
  okey/bot/__init__.py
  okey/bot/bot.py                # bot_oyna, en_iyi_acis, en_iyi_ciftler
  tests/yardimci.py              # taslar("k5 k6 OK SO") kısaltma çözücü
  tests/kurallar/test_*.py
  tests/bot/test_bot.py
```

---

### Task 1: Proje iskeleti, taşlar ve okey

**Files:**
- Create: `pyproject.toml`, `requirements-dev.txt`, `.gitignore` (`.venv/`, `__pycache__/`), `okey/__init__.py`, `okey/kurallar/__init__.py`, `okey/kurallar/tas.py`, `tests/__init__.py`, `tests/yardimci.py`
- Test: `tests/kurallar/test_tas.py`

**Interfaces:**
- Produces:
  - `RENKLER = ("kirmizi", "sari", "mavi", "siyah")`
  - `@dataclass(frozen=True) class Tas: kimlik: int; renk: str | None; sayi: int; sahte: bool = False` (sahte okeyde `renk=None, sayi=0`)
  - `@dataclass(frozen=True) class Okey: renk: str; sayi: int` ve yöntemleri:
    - `joker_mi(tas: Tas) -> bool`: gerçek okey taşı mı (iki kopyası da; sahte değil)
    - `deger(tas: Tas) -> tuple[str, int] | None`: taşın temsil ettiği (renk, sayı); joker için `None`; sahte okey için `(self.renk, self.sayi)`
    - `ceza_degeri(tas: Tas) -> int`: elde kalan ceza değeri; joker 101, sahte okey `self.sayi`, diğerleri `sayi`
  - `deste_olustur() -> list[Tas]`: kimlik 0-105, 106 taş
  - `okey_belirle(gosterge: Tas) -> Okey`: gösterge sahte olamaz (`ValueError`)
  - `tests/yardimci.py`: `taslar(metin: str, baslangic: int = 1000) -> list[Tas]`; kısaltmalar: `k`=kirmizi, `s`=sari, `m`=mavi, `si`=siyah, `SO`=sahte okey; örn. `"k5 si13 SO"`. Kimlikler `baslangic`tan artarak verilir.

- [ ] **Step 1: Ortamı kur**

Run: `cd ~/projeler/okey && python3 -m venv .venv && .venv/bin/pip install pytest`
Expected: `Successfully installed ... pytest-...`

- [ ] **Step 2: Failing testleri yaz** (`tests/kurallar/test_tas.py`)

```python
from collections import Counter
from okey.kurallar.tas import deste_olustur, okey_belirle, Okey, Tas
from tests.yardimci import taslar

def test_deste_106_tas_ve_dagilim():
    d = deste_olustur()
    assert len(d) == 106
    assert len({t.kimlik for t in d}) == 106
    assert sum(t.sahte for t in d) == 2
    sayac = Counter((t.renk, t.sayi) for t in d if not t.sahte)
    assert len(sayac) == 52 and set(sayac.values()) == {2}

def test_okey_gostergenin_bir_ustu():
    assert okey_belirle(taslar("s7")[0]) == Okey("sari", 8)
    assert okey_belirle(taslar("m13")[0]) == Okey("mavi", 1)

def test_joker_ve_sahte_degerleri():
    ok = Okey("sari", 8)
    s8, sahte, k5 = taslar("s8 SO k5")
    assert ok.joker_mi(s8) and not ok.joker_mi(sahte) and not ok.joker_mi(k5)
    assert ok.deger(s8) is None
    assert ok.deger(sahte) == ("sari", 8)
    assert ok.deger(k5) == ("kirmizi", 5)
    assert [ok.ceza_degeri(t) for t in (s8, sahte, k5)] == [101, 8, 5]

def test_sahte_gosterge_olamaz():
    import pytest
    with pytest.raises(ValueError):
        okey_belirle(taslar("SO")[0])
```

- [ ] **Step 3: Testin düştüğünü gör**

Run: `.venv/bin/pytest tests/kurallar/test_tas.py -v`
Expected: FAIL (`ModuleNotFoundError: okey.kurallar.tas`)

- [ ] **Step 4: `tas.py`, `yardimci.py` ve iskeleti yaz** (yukarıdaki imzalarla)

- [ ] **Step 5: Testler geçiyor**

Run: `.venv/bin/pytest -v` -> Expected: 4 passed

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "Kural motoru: proje iskeleti, taşlar ve okey"
```

---

### Task 2: Per çözümleme (seri ve grup)

**Files:**
- Create: `okey/kurallar/per.py`
- Test: `tests/kurallar/test_per.py`

**Interfaces:**
- Consumes: `Tas`, `Okey` (Task 1)
- Produces:
  - `@dataclass class Per: tur: str  # "seri" | "grup"; taslar: list[Tas]; renk: str | None  # seri rengi; sayilar: list[int]  # her konumun temsil ettiği sayı (seri: [12,13,1]; grup: hepsi aynı); sahip: int = -1`
  - `Per.joker_konumlari(okey: Okey) -> list[int]`
  - `Per.grup_eksik_renkler(okey: Okey) -> set[str]`: grupta gerçek taşı olmayan renkler (grup için)
  - `per_cozumle(taslar: list[Tas], okey: Okey) -> Per | None`: geçersizse `None`
  - `per_toplami(per: Per) -> int`: `sum(per.sayilar)`

Kurallar: seri = aynı renk, verilen sırayla ardışık, 3-13 taş; sadece 12-13-1 sarması geçerli (1 en sonda). Grup = aynı sayı, farklı renkler, 3-4 taş. Jokerler herhangi bir konumu doldurur. Bütün taşlar joker olursa geçersiz.

- [ ] **Step 1: Failing testler**

```python
from okey.kurallar.tas import Okey
from okey.kurallar.per import per_cozumle, per_toplami
from tests.yardimci import taslar

OK = Okey("sari", 8)   # s8 joker, SO = sarı 8

def c(m): return per_cozumle(taslar(m), OK)

def test_basit_seri_ve_toplam():
    p = c("k5 k6 k7")
    assert p.tur == "seri" and p.sayilar == [5, 6, 7] and per_toplami(p) == 18

def test_seri_jokerli_ortada_ve_basta():
    assert c("k5 s8 k7").sayilar == [5, 6, 7]
    assert c("s8 k6 k7").sayilar == [5, 6, 7]

def test_12_13_1_gecerli_13_1_2_gecersiz():
    p = c("m12 m13 m1")
    assert p.sayilar == [12, 13, 1] and per_toplami(p) == 26
    assert c("m13 m1 m2") is None
    assert c("m12 m13 s8").sayilar == [12, 13, 1]

def test_seri_hatalari():
    assert c("k5 k6") is None            # 2 taş
    assert c("k5 m6 k7") is None          # renk farklı
    assert c("k7 k6 k5") is None          # ters sıra

def test_grup():
    p = c("k9 m9 si9")
    assert p.tur == "grup" and per_toplami(p) == 27
    assert c("k9 m9 s8 si9").sayilar == [9, 9, 9, 9]
    assert c("k9 k9 m9") is None          # aynı renk iki kez
    assert c("k9 m9 si9 s9 s8") is None   # 5 taş

def test_sahte_okey_gercek_deger_iki_okey_joker():
    p = c("s7 SO s8 s8")                  # sarı 7, (sahte=sarı 8), joker, joker
    assert p.sayilar == [7, 8, 9, 10]
    assert c("s8 s8 s8") is None          # tamamı joker olan per geçersiz

def test_grup_eksik_renkler():
    p = c("k9 m9 s8")
    assert p.grup_eksik_renkler(OK) == {"sari", "siyah"}
    assert p.joker_konumlari(OK) == [2]
```

- [ ] **Step 2: Düştüğünü gör** — Run: `.venv/bin/pytest tests/kurallar/test_per.py -v` -> FAIL (import)

- [ ] **Step 3: `per.py` yaz.** Seri çözümü: ilk joker olmayan taşın konumu `i` ve sayısı `n` ise başlangıç `n - i`; başlangıç >= 1 olmalı; konum `k`'nin sayısı `bas + k`, 14 ise 1 (sadece son konumda ve 14'te; 15+ geçersiz). Her joker olmayan taş bu sayıya ve aynı renge uymalı. Seri denenir, olmazsa grup denenir.

- [ ] **Step 4: Geçti** — Run: `.venv/bin/pytest -v` -> all passed

- [ ] **Step 5: Commit** — `git commit -am "Kural motoru: per çözümleme"` (yeni dosyalar için önce `git add -A`)

---

### Task 3: Çift ve açış doğrulama

**Files:**
- Create: `okey/kurallar/cift.py`, `okey/kurallar/acis.py`
- Test: `tests/kurallar/test_acis.py`

**Interfaces:**
- Consumes: `per_cozumle`, `per_toplami`, `Okey`
- Produces:
  - `cift_gecerli(a: Tas, b: Tas, okey: Okey) -> bool`: aynı (renk, sayı) ya da en az biri joker
  - `@dataclass class AcisSonucu: gecerli: bool; toplam: int; hata: str | None; perler: list[Per]`
  - `acis_dogrula(gruplar: list[list[Tas]], okey: Okey, en_az: int = 101) -> AcisSonucu`
  - `cift_acis_dogrula(ciftler: list[list[Tas]], okey: Okey, en_az: int = 5) -> AcisSonucu` (`toplam` = çift sayısı, `perler` boş)

Hata mesajları (aynen): `"Geçersiz per: <taş listesi>"`, `"Toplam 101'e ulaşmıyor (şu an <n>)"`, `"Geçersiz çift"`, `"En az 5 çift gerekli (şu an <n>)"`. `en_az=0` ile çağrı sonradan eklenen per/çift doğrulaması için kullanılır.

- [ ] **Step 1: Failing testler**

```python
def test_101_ustu_acis():
    s = acis_dogrula([taslar("k11 k12 k13"), taslar("m10 m11 m12 m13"), taslar("k9 m9 si9")], OK)
    assert s.gecerli and s.toplam == 36 + 46 + 27  # 109

def test_101_alti_reddedilir():
    s = acis_dogrula([taslar("k11 k12 k13")], OK)
    assert not s.gecerli and s.hata == "Toplam 101'e ulaşmıyor (şu an 36)"

def test_gecersiz_per_reddedilir():
    assert not acis_dogrula([taslar("k1 k2 m3")], OK).gecerli

def test_cift_acis():
    ciftler = [taslar(x) for x in ("k1 k1", "m4 m4", "si7 si7", "k9 s8", "SO SO")]
    s = cift_acis_dogrula(ciftler, OK)
    assert s.gecerli and s.toplam == 5
    s4 = cift_acis_dogrula(ciftler[:4], OK)
    assert not s4.gecerli and s4.hata == "En az 5 çift gerekli (şu an 4)"
    assert not cift_acis_dogrula([taslar("k1 k2")] + ciftler[:4], OK).gecerli
```

(Testler `from tests.yardimci import taslar`, `OK = Okey("sari", 8)` kullanır.)

- [ ] **Step 2: Düştüğünü gör** -> FAIL (import)
- [ ] **Step 3: `cift.py` ve `acis.py` yaz**
- [ ] **Step 4: Geçti** — `.venv/bin/pytest -v`
- [ ] **Step 5: Commit** — `"Kural motoru: çift ve açış doğrulama"`

---

### Task 4: İşleme, okey alma, işlek kontrolü

**Files:**
- Create: `okey/kurallar/isleme.py`
- Test: `tests/kurallar/test_isleme.py`

**Interfaces:**
- Consumes: `Per`, `per_cozumle`, `Okey`
- Produces:
  - `isle_dene(per: Per, tas: Tas, konum: str, okey: Okey) -> Per | None`: `konum` `"bas"` veya `"son"`; grup için ikisi de sona ekler. Yeni `Per` döner (sahip korunur), orijinali değiştirmez.
  - `okey_alma_dene(per: Per, tas: Tas, okey: Okey) -> tuple[Per, Tas] | None`: `tas` bir jokerin temsil ettiği değere uyuyorsa (seri: o konumun (renk, sayı)'sı; grup: eksik renklerden biri ve grubun sayısı) yeni per ve alınan joker taşı döner.
  - `islek_mi(tas: Tas, perler: list[Per], okey: Okey) -> bool`: joker için her zaman `False`; aksi halde herhangi bir perde `isle_dene` (bas/son) veya `okey_alma_dene` başarılıysa `True`.

- [ ] **Step 1: Failing testler**

```python
def per(m, sahip=0):
    p = per_cozumle(taslar(m), OK); p.sahip = sahip; return p

def test_seriye_bastan_sondan_isleme():
    p = per("k5 k6 k7")
    assert isle_dene(p, taslar("k4")[0], "bas", OK).sayilar == [4, 5, 6, 7]
    assert isle_dene(p, taslar("k8")[0], "son", OK).sayilar == [5, 6, 7, 8]
    assert isle_dene(p, taslar("k9")[0], "son", OK) is None
    assert isle_dene(per("m11 m12 m13"), taslar("m1")[0], "son", OK).sayilar == [11, 12, 13, 1]

def test_gruba_isleme():
    p = per("k9 m9 si9")
    assert len(isle_dene(p, taslar("s9")[0], "son", OK).taslar) == 4
    assert isle_dene(p, taslar("k9")[0], "son", OK) is None

def test_okey_alma_seri_ve_grup():
    sonuc = okey_alma_dene(per("k5 s8 k7"), taslar("k6")[0], OK)
    yeni, alinan = sonuc
    assert OK.joker_mi(alinan) and yeni.joker_konumlari(OK) == []
    assert okey_alma_dene(per("k5 s8 k7"), taslar("k8")[0], OK) is None
    assert okey_alma_dene(per("k9 m9 s8"), taslar("si9")[0], OK) is not None
    assert okey_alma_dene(per("k9 m9 s8"), taslar("k9")[0], OK) is None

def test_islek():
    yer = [per("k5 k6 k7"), per("k9 m9 si9"), per("m3 s8 m5")]
    assert islek_mi(taslar("k8")[0], yer, OK)        # seri sonuna
    assert islek_mi(taslar("s9")[0], yer, OK)        # gruba
    assert islek_mi(taslar("m4")[0], yer, OK)        # okeyin yerine
    assert not islek_mi(taslar("si1")[0], yer, OK)
    assert not islek_mi(taslar("s8")[0], yer, OK)    # okey atmak işlek değil
    assert not islek_mi(taslar("k8")[0], [], OK)     # yerde per yok
```

- [ ] **Step 2: Düştüğünü gör**
- [ ] **Step 3: `isleme.py` yaz.** `isle_dene` yeni taş listesini (`[tas] + per.taslar` veya `per.taslar + [tas]`) `per_cozumle`'ye verip türün aynı kaldığını kontrol eder; `okey_alma_dene` joker konumuna `tas`ı koyup `per_cozumle` ile doğrular.
- [ ] **Step 4: Geçti**
- [ ] **Step 5: Commit** — `"Kural motoru: işleme, okey alma, işlek"`

---

### Task 5: El sonu puanlama

**Files:**
- Create: `okey/kurallar/puan.py`
- Test: `tests/kurallar/test_puan.py`

**Interfaces:**
- Consumes: `Okey.ceza_degeri`
- Produces:
  - `@dataclass class OyuncuElDurumu: acti: bool; cift_acti: bool; eldeki: list[Tas]`
  - `el_sonu_puanla(oyuncular: list[OyuncuElDurumu], bitiren: int | None, okey_atarak: bool, elden: bool, okey: Okey) -> list[int]`

Algoritma (spec 4.3): `bitiren is None` -> `[0]*4`. `elden` -> bitiren 0, diğerleri 202. Aksi halde `carpan = (2 if okey_atarak else 1) * (2 if oyuncular[bitiren].cift_acti else 1)`; her diğer oyuncu için `taban = 101 if not acti else sum(ceza_degeri)`, `cift_acti` ise `taban *= 2`, sonra `taban * carpan`. Bitiren 0.

- [ ] **Step 1: Failing testler**

```python
def d(acti, m, cift=False): return OyuncuElDurumu(acti, cift, taslar(m) if m else [])

def test_normal_bitis():
    o = [d(True, ""), d(True, "k5 m7"), d(False, "k1 k2 k3"), d(True, "s8 si2")]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 12, 101, 103]

def test_cift_acan_kendi_cezasi_2_kat():
    o = [d(True, ""), d(True, "k5 m7", cift=True), d(False, "k1"), d(True, "k2")]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 24, 101, 2]

def test_okey_atarak_bitis_2_kat():
    o = [d(True, ""), d(True, "k5 m7"), d(False, "k1"), d(True, "k2")]
    assert el_sonu_puanla(o, 0, True, False, OK) == [0, 24, 202, 4]

def test_cift_acan_bitirince_2_kat_okeyle_4_kat():
    o = [d(True, "", cift=True), d(True, "k5"), d(False, "k1"), d(True, "k2", cift=True)]
    assert el_sonu_puanla(o, 0, False, False, OK) == [0, 10, 202, 8]
    assert el_sonu_puanla(o, 0, True, False, OK) == [0, 20, 404, 16]

def test_elden_bitis_herkese_202():
    o = [d(True, ""), d(True, "k5"), d(False, "k1"), d(True, "s8")]
    assert el_sonu_puanla(o, 0, True, True, OK) == [0, 202, 202, 202]

def test_berabere():
    assert el_sonu_puanla([d(False, "k1")] * 4, None, False, False, OK) == [0, 0, 0, 0]
```

- [ ] **Step 2: Düştüğünü gör** · **Step 3: `puan.py`** · **Step 4: Geçti** · **Step 5: Commit** — `"Kural motoru: el sonu puanlama"`

---

### Task 6: El — dağıtma, çekme, atma, sıra

**Files:**
- Create: `okey/kurallar/el.py`
- Test: `tests/kurallar/test_el_temel.py`

**Interfaces:**
- Consumes: Task 1-5
- Produces (`el.py`):
  - `class HamleHatasi(Exception)` (mesaj Türkçe)
  - `@dataclass class CezaKaydi: oyuncu: int; miktar: int; sebep: str` (sebep: `"islek"`, `"okey_atma"`, `"okey_alindi"`, `"yandan_acis"`)
  - `class El` alanları: `eller: list[list[Tas]]`, `orta: list[Tas]` (çekilen = `orta.pop()`), `atilanlar: list[list[Tas]]` (oyuncu başına, üstteki = son), `gosterge: Tas`, `okey: Okey`, `dagitan: int`, `yer_perler: list[Per]`, `yer_ciftler: list[tuple[int, list[Tas]]]` (sahip, iki taş), `acti: list[bool]`, `cift_acti: list[bool]`, `sira: int`, `asama: str` (`"cek"` | `"at"`), `yandan_alinan: Tas | None`, `cezalar: list[CezaKaydi]`, `bitti: bool`, `bitiren: int | None`, `okey_atarak: bool`, `elden: bool`
  - `El.dagit(rng: random.Random, dagitan: int) -> El`: deste karıştır, gösterge: sahte olmayan ilk taş (sahteler desteye geri), dağıtan 22 diğerleri 21, sıra dağıtanda, aşama `"at"`
  - `El.kur(eller, orta, gosterge, dagitan, sira=None, asama="at") -> El`: testler için hazır durum
  - `El.onceki(o: int) -> int` = `(o - 1) % 4`; sıradaki = `(o + 1) % 4`
  - `ortadan_cek(o: int) -> Tas`, `at(o: int, kimlik: int) -> None`
  - `toplam_tas_sayisi() -> int` (eller + orta + atılanlar + yer perler + yer çiftler + gösterge; her zaman 106 olmalı)

Hata mesajları: `"Sıra sende değil"`, `"Önce taş çekmelisin"`, `"Zaten taş çektin"`, `"Bu taş elinde yok"`, `"El bitti"`.
`at` sonrası: atılan taş joker ise `CezaKaydi(o, 101, "okey_atma")`, işlek ise `CezaKaydi(o, 101, "islek")`; sıra ilerler, aşama `"cek"`; orta boşsa el berabere biter (`bitti=True, bitiren=None`).

- [ ] **Step 1: Failing testler**

```python
import random
def test_dagitim_sayilari():
    el = El.dagit(random.Random(1), dagitan=2)
    assert [len(x) for x in el.eller] == [21, 21, 22, 21]
    assert len(el.orta) == 20 and not el.gosterge.sahte
    assert el.sira == 2 and el.asama == "at" and el.toplam_tas_sayisi() == 106

def test_sira_ve_asama_hatalari():
    el = El.dagit(random.Random(1), dagitan=0)
    with pytest.raises(HamleHatasi, match="Sıra sende değil"): el.at(1, el.eller[1][0].kimlik)
    with pytest.raises(HamleHatasi, match="Zaten taş çektin"): el.ortadan_cek(0)
    el.at(0, el.eller[0][0].kimlik)
    assert el.sira == 1 and el.asama == "cek" and len(el.atilanlar[0]) == 1
    with pytest.raises(HamleHatasi, match="Önce taş çekmelisin"): el.at(1, el.eller[1][0].kimlik)
    once = len(el.eller[1]); el.ortadan_cek(1); assert len(el.eller[1]) == once + 1
    assert el.toplam_tas_sayisi() == 106

def test_hatali_hamle_durumu_degistirmez():
    el = El.dagit(random.Random(3), dagitan=0)
    kopya = [list(x) for x in el.eller]
    with pytest.raises(HamleHatasi, match="Bu taş elinde yok"): el.at(0, el.eller[1][0].kimlik)
    assert el.eller == kopya and el.sira == 0

def test_orta_bitince_berabere():
    # El.kur ile orta boş, oyuncu 1 çekmiş durumda; at -> el berabere biter
    ...

def test_islek_atana_101_ceza():
    # El.kur: yerde "k5 k6 k7" per (sahip 2, acti[2]=True), oyuncu 0 "at" aşamasında elinde k8 var
    # el.at(0, k8.kimlik) -> el.cezalar == [CezaKaydi(0, 101, "islek")]
    ...

def test_okey_atana_101_ceza():
    # El.kur: oyuncu 0 "at" aşamasında, elinde joker ve başka taşlar var
    # el.at(0, joker.kimlik) -> el.cezalar == [CezaKaydi(0, 101, "okey_atma")]
    ...
```

(`...` olan üç test: uygulayıcı `El.kur` ile yorumda tarif edilen durumu kurup yorumda yazan beklentiyi assert eder.)

- [ ] **Step 2: Düştüğünü gör** · **Step 3: `el.py` temel kısmı** · **Step 4: Geçti** · **Step 5: Commit** — `"Kural motoru: El dağıtma, çekme, atma"`

---

### Task 7: El — açma, yandan alma, işleme, okey alma ve cezalar

**Files:**
- Modify: `okey/kurallar/el.py`
- Test: `tests/kurallar/test_el_acis.py`

**Interfaces:**
- Consumes: Task 3-4 fonksiyonları, Task 6 `El`
- Produces (yeni `El` yöntemleri):
  - `yandan_cek(o: int) -> Tas`: `atilanlar[onceki(o)]` üstteki taşı alır, `yandan_alinan`'a yazar. Hatalar: `"Yanda taş yok"`, `"Atılan okey yandan alınamaz"`.
  - `geri_birak(o: int) -> None`: `yandan_alinan`'ı eski yerine koyar, aşama `"cek"`; sonra oyuncu `ortadan_cek` yapmalı; aynı turda tekrar `yandan_cek` -> `"Bu tur yandan alamazsın"`.
  - `ac(o: int, perler: list[list[int]]) -> None`: kimlik listeleri. Açmamışsa `acis_dogrula(en_az=101)`, açmışsa (ve çift açmamışsa) `en_az=0`. Çift açmışsa `"Çift açtın, sadece çift açabilirsin"`.
  - `cift_ac(o: int, ciftler: list[list[int]]) -> None`: açmamışsa en az 5; çift açmışsa en az 1; seri/grup açmışsa `"Per açtın, çift açamazsın"`.
  - `isle(o: int, kimlik: int, per_no: int, konum: str) -> None`: açmamışsa `"Açmadan işleyemezsin"`; çift açmışsa `"Çift açan işleyemez"`.
  - `okey_al(o: int, kimlik: int, per_no: int) -> Tas`: açmamışsa `"Açmadan okey alamazsın"`; per sahibi `o` değilse `CezaKaydi(sahip, 101, "okey_alindi")`.
  - Tüm bu yöntemler aşama `"at"` ister ve hamleyi yapan oyuncunun elinde en az 1 taş bırakmalıdır: `"Son taşı atman lazım"`.

Yandan alma kuralları:
- Açmamış oyuncu yandan aldıysa: aynı turdaki `ac`/`cift_ac` bu taşı içermeli, yoksa `"Yandan aldığın taşla açmalısın"`. Açış başarılıysa `CezaKaydi(onceki(o), okey.ceza_degeri(tas) * 10, "yandan_acis")` (çift açışta × 20). Joker yandan alınamadığı için ceza değeri her zaman taşın sayısı (sahte: okeyin sayısı).
- Açmış oyuncu yandan aldıysa: ceza yok, ama taş tur sonuna kadar yere inmeli.
- `at` sırasında `yandan_alinan` hâlâ eldeyse: `"Yandan aldığın taşı kullanmalısın"`.

- [ ] **Step 1: Failing testler** (hepsi `El.kur` ile hazır elle)

```python
def test_101_ile_acis_ve_yere_inis(): ...         # acti[o] True, perler yer_perler'de, sahip=o, taşlar elden çıktı
def test_101_alti_acis_reddedilir(): ...          # HamleHatasi "Toplam 101'e ulaşmıyor (şu an 36)", el değişmez
def test_yandan_alip_acis_atana_10_kat():         # önceki oyuncu k7 attı; o yandan alıp 7'yi içeren 101+ açış yapar
    ...                                           # el.cezalar == [CezaKaydi(onceki, 70, "yandan_acis")]
def test_yandan_alip_cift_acis_20_kat(): ...      # k7 ile çift açış -> 140
def test_yandan_alip_kullanmadan_atamaz(): ...    # "Yandan aldığın taşı kullanmalısın"
def test_yandan_alip_tassiz_acis_reddedilir(): ...# "Yandan aldığın taşla açmalısın"
def test_geri_birak_sonra_ortadan_cek(): ...      # taş atilanlar[onceki] üstüne döner; tekrar yandan_cek -> hata
def test_atilan_okey_yandan_alinamaz(): ...
def test_isleme_acmadan_yasak_acinca_serbest(): ...
def test_cift_acan_isleyemez(): ...
def test_okey_alinca_per_sahibine_101(): ...      # sahip 2'nin "k5 s8 k7" perinden o=0 k6 ile okeyi alır -> CezaKaydi(2,101,"okey_alindi"); okey o'nun elinde
def test_kendi_perinden_okey_alma_cezasiz(): ...
def test_son_tasi_isleyerek_bitiremez(): ...      # elde 1 taş, isle -> "Son taşı atman lazım"
```

Her testin sonunda `el.toplam_tas_sayisi() == 106` assert edilir. Hata testlerinde `el.eller`, `el.yer_perler`, `el.cezalar` hamleden önceki haliyle aynı kalmalı (hamle önce tamamen doğrulanır, sonra uygulanır).

- [ ] **Step 2: Düştüğünü gör** · **Step 3: Yöntemleri yaz** · **Step 4: Geçti** (`.venv/bin/pytest -v`, önceki testler de) · **Step 5: Commit** — `"Kural motoru: açma, yandan alma, işleme, okey alma"`

---

### Task 8: El — bitiş ve sonuç

**Files:**
- Modify: `okey/kurallar/el.py`
- Test: `tests/kurallar/test_el_bitis.py`

**Interfaces:**
- Produces:
  - `at` son taşla çağrılırsa: `bitti=True`, `bitiren=o`, `okey_atarak = okey.joker_mi(tas)`, `elden = o bu tura açmamış başladı` (El her turun başında `tur_basi_acikti` tutar). Bitiren son taşla işlek veya okey atma cezası yemez.
  - `El.sonuc() -> list[int]`: el bitmemişse `HamleHatasi("El bitmedi")`; `el_sonu_puanla(...)` + oyuncu bazında `cezalar` toplamı. Berabere: sadece cezalar.

- [ ] **Step 1: Failing testler**

```python
def test_normal_bitis_sonuc(): ...        # o=0 açmış, 1 taşı kaldı, atar; diğer eller bilinen -> sonuc() beklenen liste (Task 5 değerleri + önceden yazılmış bir işlek cezası)
def test_okey_atarak_bitis(): ...         # okey_atarak True, diğerleri 2 kat
def test_elden_bitis(): ...               # tur başında açmamış, ac + at aynı tur -> [0,202,202,202]
def test_berabere_sadece_cezalar(): ...
def test_bitmis_elde_hamle_yok(): ...     # "El bitti"
```

- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit — `"Kural motoru: el bitişi ve sonuç"`

---

### Task 9: Oyun (çok el)

**Files:**
- Create: `okey/kurallar/oyun.py`
- Test: `tests/kurallar/test_oyun.py`

**Interfaces:**
- Produces:
  - `class Oyun: __init__(self, el_sayisi: int = 9, tohum: int | None = None)`; alanlar `el_puanlari: list[list[int]]`, `simdiki_el: El | None`
  - `yeni_el() -> El`: dağıtan sırayla 0,1,2,3,0...; önceki el bitmemişse `HamleHatasi("El bitmedi")`; oyun bittiyse `HamleHatasi("Oyun bitti")`
  - `el_bitti() -> None`: `simdiki_el.sonuc()`'u `el_puanlari`'na ekler
  - `toplamlar() -> list[int]`, `bitti -> bool` (property), `kazananlar() -> list[int]` (en düşük toplam; eşitlikte hepsi)

- [ ] **Step 1: Failing testler**: dağıtan sırası `[0,1,2,3,0]`; `el_sayisi=2` iki elden sonra `bitti`; `toplamlar` el puanlarının toplamı; eşitlikte iki kazanan.
- [ ] **Step 2-5:** düştüğünü gör, yaz, geçti, commit — `"Kural motoru: çok elli oyun"`

---

### Task 10: Bot ve tam oyun simülasyonu

**Files:**
- Create: `okey/bot/__init__.py`, `okey/bot/bot.py`
- Test: `tests/bot/test_bot.py`

**Interfaces:**
- Consumes: `El`'in açık yöntemleri, `per_cozumle`, `cift_gecerli`, `isle_dene`, `islek_mi`
- Produces:
  - `en_iyi_acis(taslar: list[Tas], okey: Okey) -> list[list[Tas]] | None`: toplamı en yüksek, taşları ayrık per kümesi; toplam < 101 ise `None`
  - `en_iyi_ciftler(taslar: list[Tas], okey: Okey) -> list[list[Tas]]`
  - `bot_oyna(el: El, o: int) -> None`: sırası gelen oyuncu için bütün turu oynar (çek -> gerekirse aç/işle -> at). Plan 2 bunu düşen oyuncu ve süre aşımı için çağıracak.

Bot davranışı:
1. Her zaman ortadan çeker (yandan almaz).
2. Açmamışsa: `en_iyi_acis` varsa açar; yoksa `en_iyi_ciftler` >= 5 ise çift açar. Açış elde en az 1 taş bırakmalı (gerekirse en düşük toplamlı peri dışarıda bırak).
3. Açmışsa (çift değil): elde 1'den fazla taş kaldıkça işlenebilen joker olmayan taşları işler; yeni per kurabiliyorsa açar.
4. Atar: joker atmaz (elde sadece joker kalmadıysa); işlek olmayan taşları tercih eder; aday perlerde yer almayan taşları tercih eder; eşitlikte en yüksek ceza değerli taşı.

`en_iyi_acis` algoritması: önce adaylar çıkarılır: her renk için joker olmayan taşlardan ardışık 3+ seriler (12-13-1 dahil) ve her sayı için 3-4 renkli gruplar; elde joker varsa tek boşluğu dolduran ve ucu uzatan varyantlar. Sonra adaylar üzerinde geri izlemeli (backtracking) arama yapılır: taş kimlikleri ayrık, joker sayısı elde olanı geçmeyen, toplamı en yüksek alt küme. Arama 5000 düğümle sınırlıdır; sınır dolunca o ana kadarki en iyi sonuç döner.

- [ ] **Step 1: Failing testler**

```python
def test_en_iyi_acis_bulur():
    el = taslar("k10 k11 k12 k13 m10 m11 m12 m13 si9 s9 m9 k3 si4 m1")
    sonuc = en_iyi_acis(el, OK)            # OK = Okey("kirmizi", 1); bu elde joker yok
    assert sonuc is not None and sum(per_toplami(per_cozumle(p, OK)) for p in sonuc) == 119

def test_yetersizse_none():
    assert en_iyi_acis(taslar("k1 k2 k3 m5 m9"), OK) is None

def test_bot_tam_tur_oynar():
    el = El.dagit(random.Random(5), dagitan=0)
    bot_oyna(el, 0)
    assert el.sira == 1 and el.asama == "cek" and el.toplam_tas_sayisi() == 106

def test_dort_bot_tam_oyun_cokmez():
    for tohum in range(20):
        oyun = Oyun(el_sayisi=9, tohum=tohum)
        while not oyun.bitti:
            el = oyun.yeni_el()
            for _ in range(500):
                if el.bitti: break
                bot_oyna(el, el.sira)
                assert el.toplam_tas_sayisi() == 106
            assert el.bitti
            oyun.el_bitti()
        assert len(oyun.el_puanlari) == 9
```

- [ ] **Step 2: Düştüğünü gör**
- [ ] **Step 3: `bot.py` yaz**
- [ ] **Step 4: Tüm testler geçti** — Run: `.venv/bin/pytest -v` -> all passed; ayrıca `.venv/bin/pytest tests/bot -v --durations=5` ile simülasyon < 60 sn
- [ ] **Step 5: Commit** — `"Bot ve 4 botlu tam oyun simülasyonu"`

---

## Bitiş kontrolü
- `.venv/bin/pytest -v` tamamı yeşil.
- Kullanıcıya özet: hangi kurallar kodda nerede (dosya:satır), kendisi bir kuralı değiştirmek isterse hangi dosyaya bakacağı.
