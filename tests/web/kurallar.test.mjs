// kurallar.js'in saf yardımcılarını dener: koltuk yönü, okey/taş değeri, işlek tahmini ve
// açma önizlemesindeki yaklaşık toplam. Örnekler tests/kurallar/ içindeki Python testleriyle aynıdır.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  koltuk_yeri, joker_mi, tas_degeri, islek_mi, yaklasik_toplam,
} from "../../okey/sunucu/static/js/kurallar.js";

// Python testlerindeki gibi okey sarı 8: "s8" joker, "SO" sahte okey.
const OK = { r: "sari", s: 8 };
const KISALTMA = { k: "kirmizi", s: "sari", m: "mavi", si: "siyah" };

// "k5 si13 SO" -> sunucu görünümündeki biçimde taşlar ({k, r, s, sahte}).
function taslar(metin, baslangic = 1000) {
  return metin.split(" ").map((parca, i) => {
    const k = baslangic + i;
    if (parca === "SO") return { k, r: null, s: 0, sahte: true };
    const kisa = parca.startsWith("si") ? "si" : parca[0];
    return { k, r: KISALTMA[kisa], s: Number(parca.slice(kisa.length)), sahte: false };
  });
}
const tas = (m) => taslar(m)[0];
const per = (tur, m, sahip = 0) => ({ tur, taslar: taslar(m), sahip });

test("koltuk_yeri: 4 x 4 tablo (sağdaki sıradaki oyuncu)", () => {
  const beklenen = [
    ["alt", "sag", "ust", "sol"],
    ["sol", "alt", "sag", "ust"],
    ["ust", "sol", "alt", "sag"],
    ["sag", "ust", "sol", "alt"],
  ];
  for (let ben = 0; ben < 4; ben++) {
    for (let koltuk = 0; koltuk < 4; koltuk++) {
      assert.equal(koltuk_yeri(ben, koltuk), beklenen[ben][koltuk], `ben=${ben} koltuk=${koltuk}`);
    }
  }
});

test("joker_mi: sadece okeyle aynı renk ve sayıdaki gerçek taş", () => {
  assert.equal(joker_mi(tas("s8"), OK), true);
  assert.equal(joker_mi(tas("SO"), OK), false);
  assert.equal(joker_mi(tas("k8"), OK), false);
  assert.equal(joker_mi(tas("s9"), OK), false);
});

test("tas_degeri: sahte okey okeyin sayısı, diğerleri kendi sayısı", () => {
  assert.equal(tas_degeri(tas("SO"), OK), 8);
  assert.equal(tas_degeri(tas("k5"), OK), 5);
  assert.equal(tas_degeri(tas("si13"), OK), 13);
});

// tests/kurallar/test_isleme.py::test_islek ile aynı yer ve aynı sonuçlar.
test("islek_mi: Python test_islek örnekleri", () => {
  const yer = [per("seri", "k5 k6 k7"), per("grup", "k9 m9 si9"), per("seri", "m3 s8 m5")];
  assert.equal(islek_mi(tas("k8"), yer, OK), true);     // seri sonuna
  assert.equal(islek_mi(tas("s9"), yer, OK), true);     // gruba
  assert.equal(islek_mi(tas("m4"), yer, OK), true);     // okeyin yerine
  assert.equal(islek_mi(tas("si1"), yer, OK), false);
  assert.equal(islek_mi(tas("s8"), yer, OK), false);    // okey atmak işlek değil
  assert.equal(islek_mi(tas("k8"), [], OK), false);     // yerde per yok
});

test("islek_mi: seri başı ve sonu, 13-1 geçişi", () => {
  const yer = [per("seri", "k5 k6 k7")];
  assert.equal(islek_mi(tas("k4"), yer, OK), true);     // başa
  assert.equal(islek_mi(tas("k8"), yer, OK), true);     // sona
  assert.equal(islek_mi(tas("k9"), yer, OK), false);
  assert.equal(islek_mi(tas("m6"), yer, OK), false);    // renk farklı
  assert.equal(islek_mi(tas("m1"), [per("seri", "m11 m12 m13")], OK), true);   // 11-12-13-1
  assert.equal(islek_mi(tas("m2"), [per("seri", "m12 m13 m1")], OK), false);   // 1'den sonra devam yok
  assert.equal(islek_mi(tas("m10"), [per("seri", "m12 m13 m1")], OK), false);  // m10 m12 boşluklu
  assert.equal(islek_mi(tas("m11"), [per("seri", "m12 m13 m1")], OK), true);   // başa
});

test("islek_mi: grup tamamlama ve per türü korunur", () => {
  assert.equal(islek_mi(tas("s9"), [per("grup", "k9 m9 si9")], OK), true);
  assert.equal(islek_mi(tas("k9"), [per("grup", "k9 m9 si9")], OK), false);   // aynı renk
  // test_tur_korunur: grup seriye çevrilemez, seri gruba çevrilemez.
  assert.equal(islek_mi(tas("si9"), [per("grup", "k9 m9 s8")], OK), true);
  assert.equal(islek_mi(tas("k10"), [per("grup", "k9 m9 s8")], OK), false);
  assert.equal(islek_mi(tas("m9"), [per("seri", "k9 s8 s8")], OK), false);
  // Dolu (4 taşlı) gruba işlenemez.
  assert.equal(islek_mi(tas("k9"), [per("grup", "k9 m9 si9 s9")], OK), false);
});

test("islek_mi: okey alma (Python test_okey_alma örnekleri)", () => {
  assert.equal(islek_mi(tas("k6"), [per("seri", "k5 s8 k7")], OK), true);
  assert.equal(islek_mi(tas("si9"), [per("grup", "k9 m9 s8")], OK), true);
  // k8 seriye sona eklenir (k5 J k7 k8), yani yine işlek; k3 ne eklenir ne okeyin yerine uyar.
  assert.equal(islek_mi(tas("k3"), [per("seri", "k5 s8 k7")], OK), false);
});

test("islek_mi: sahte okey okeyin değeriyle işlenir", () => {
  assert.equal(islek_mi(tas("SO"), [per("seri", "s5 s6 s7")], OK), true);   // sarı 8 gibi
  assert.equal(islek_mi(tas("SO"), [per("seri", "k5 k6 k7")], OK), false);
});

// Beklenen değerler okey/kurallar/per.py per_toplami ile hesaplandı.
test("yaklasik_toplam: Python per toplamlarıyla aynı", () => {
  const ornekler = [
    ["k5 k6 k7", 18], ["m12 m13 m1", 26], ["k9 m9 si9", 27], ["m11 m12 m13 m1", 37],
    ["k5 s8 k7", 18], ["s8 k6 k7", 18], ["s7 SO s8 s8", 34], ["k9 m9 s8 si9", 36],
    ["m12 m13 s8", 26], ["s8 s8 m1", 26], ["k5 s8 s8", 18], ["si1 si2 si3 si4 si5", 15],
    ["k13 m13 s13 si13", 52],
  ];
  for (const [m, beklenen] of ornekler) {
    assert.equal(yaklasik_toplam([taslar(m)], OK), beklenen, m);
  }
});

test("yaklasik_toplam: grupların toplamı, kısa gruplar 0", () => {
  const gruplar = [taslar("k5 k6 k7"), taslar("k9 m9 si9"), taslar("m3 m4"), taslar("si1")];
  assert.equal(yaklasik_toplam(gruplar, OK), 18 + 27);
  assert.equal(yaklasik_toplam([], OK), 0);
  assert.equal(yaklasik_toplam([taslar("s8 s8 s8")], OK), 0);   // hepsi joker: geçersiz
});

test("yaklasik_toplam: sunucunun reddedeceği grup 0 sayılır", () => {
  assert.equal(yaklasik_toplam([taslar("k9 k9 m9")], OK), 0);          // aynı renk iki kez
  assert.equal(yaklasik_toplam([taslar("k9 m9 si9 s9 k9")], OK), 0);   // 5 taşlı grup olmaz
  assert.equal(yaklasik_toplam([taslar("k9 m9 si9 s9")], OK), 36);
});
