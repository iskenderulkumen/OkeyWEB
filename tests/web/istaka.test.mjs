// istaka.js'in saf fonksiyonlarını dener: 30 yuvalı ıstakayı elle eşitleme, taş taşıma,
// boşluklarla ayrılmış grupları bulma ve "Seri diz" / "Çift diz". Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bos_istaka, istaka_esitle, tasi, gruplar, seri_diz, cift_diz,
} from "../../okey/sunucu/static/js/istaka.js";

const OK = { r: "sari", s: 8 };   // "s8" joker, "SO" sahte okey
const KISALTMA = { k: "kirmizi", s: "sari", m: "mavi", si: "siyah" };

// "k5 si13 SO" -> taşlar; kimlikler 1, 2, 3, ... diye sırayla verilir.
function taslar(metin) {
  return metin.split(" ").map((parca, i) => {
    const k = i + 1;
    if (parca === "SO") return { k, r: null, s: 0, sahte: true };
    const kisa = parca.startsWith("si") ? "si" : parca[0];
    return { k, r: KISALTMA[kisa], s: Number(parca.slice(kisa.length)), sahte: false };
  });
}

// Taş listesinden ıstaka + kimlik -> taş haritası (Map) kurar; taşlar baştan sırayla dizilir.
function kur(metin) {
  const liste = taslar(metin);
  const harita = new Map(liste.map((t) => [t.k, t]));
  const { yuvalar } = istaka_esitle(bos_istaka(), liste.map((t) => t.k));
  return { liste, harita, yuvalar };
}

// Gruplardaki taşları kısa metne çevirir ("k5 k6 k7"), karşılaştırmayı okunur kılar.
function yazi(harita, grup) {
  const kisa = { kirmizi: "k", sari: "s", mavi: "m", siyah: "si" };
  return grup.map((k) => {
    const t = harita.get(k);
    return t.sahte ? "SO" : kisa[t.r] + t.s;
  }).join(" ");
}

// Sonuç her zaman tüm taşları tam bir kez içermeli, 30 yuva olmalı.
function tam_bir_kez(yuvalar, liste) {
  assert.equal(yuvalar.length, 30);
  const dolu = yuvalar.filter((k) => k !== null).sort((a, b) => a - b);
  assert.deepEqual(dolu, liste.map((t) => t.k).sort((a, b) => a - b));
}

test("bos_istaka: 30 boş yuva", () => {
  const y = bos_istaka();
  assert.equal(y.length, 30);
  assert.ok(y.every((k) => k === null));
});

test("istaka_esitle: yeni taş ilk boş yuvaya, silinen taş boşalır, sıra korunur", () => {
  const y = bos_istaka();
  y[0] = 10; y[2] = 11; y[16] = 12;
  const { yuvalar, yeniler } = istaka_esitle(y, [10, 12, 13, 14]);
  assert.equal(yuvalar[0], 10);
  assert.equal(yuvalar[1], 13);        // ilk boş yuva
  assert.equal(yuvalar[2], 14);        // 11 silindi, yeri boşaldı, sıradaki yeni taş oraya
  assert.equal(yuvalar[16], 12);       // yerinde kaldı
  assert.deepEqual(yeniler, [13, 14]);
  assert.equal(yuvalar.filter((k) => k !== null).length, 4);
  assert.deepEqual(y.slice(0, 3), [10, null, 11], "girdi değiştirilmemeli");
});

test("istaka_esitle: yeniden çağırınca değişmez", () => {
  const ilk = istaka_esitle(bos_istaka(), [5, 6, 7]);
  const ikinci = istaka_esitle(ilk.yuvalar, [5, 6, 7]);
  assert.deepEqual(ikinci.yuvalar, ilk.yuvalar);
  assert.deepEqual(ikinci.yeniler, []);
});

test("istaka_esitle: bozuk kayıt (yanlış uzunluk, çift kimlik) toparlanır", () => {
  const { yuvalar } = istaka_esitle([1, 1, null], [1, 2]);
  assert.equal(yuvalar.length, 30);
  assert.equal(yuvalar.filter((k) => k === 1).length, 1);
  assert.equal(yuvalar.filter((k) => k === 2).length, 1);
});

test("tasi: boş yuvaya taşıma ve dolu yuvayla yer değiştirme", () => {
  const y = bos_istaka();
  y[0] = 1; y[1] = 2;
  const bos_a = tasi(y, 0, 20);
  assert.equal(bos_a[0], null);
  assert.equal(bos_a[20], 1);
  const degis = tasi(y, 0, 1);
  assert.equal(degis[0], 2);
  assert.equal(degis[1], 1);
  assert.deepEqual(y.slice(0, 2), [1, 2], "girdi değiştirilmemeli");
});

test("gruplar: boş yuva ve sıra sonu ayırır, üst sıra önce", () => {
  const y = bos_istaka();
  y[0] = 1; y[1] = 2; y[2] = 3;          // grup
  y[4] = 4;                              // tek taş
  y[13] = 5; y[14] = 6; y[15] = 7;       // sıra sonu 6 ile 7'yi ayırır
  y[28] = 8; y[29] = 9;
  assert.deepEqual(gruplar(y), [[1, 2, 3], [4], [5, 6], [7], [8, 9]]);
  assert.deepEqual(gruplar(bos_istaka()), []);
});

test("seri_diz: bilinen elde seriler ve gruplar oluşur, kalanlar sona", () => {
  const { liste, harita, yuvalar } = kur("m3 k6 si8 k5 m9 k7 si12 k9 m1 m2 si11 s2 si13");
  const sonuc = seri_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  const g = gruplar(sonuc).map((grup) => yazi(harita, grup));
  assert.ok(g.includes("k5 k6 k7"), g.join(" | "));
  assert.ok(g.includes("m1 m2 m3"), g.join(" | "));
  assert.ok(g.includes("si11 si12 si13"), g.join(" | "));
  // Kalan taşlar en sondaki grupta.
  const son = g[g.length - 1].split(" ").sort();
  assert.deepEqual(son, ["k9", "m9", "s2", "si8"].sort());
});

test("seri_diz: aynı sayı farklı renkler grup olur", () => {
  const { liste, harita, yuvalar } = kur("k9 m9 si9 s3");
  const g = gruplar(seri_diz(yuvalar, harita, OK)).map((grup) => yazi(harita, grup));
  assert.ok(g.includes("k9 m9 si9"), g.join(" | "));
  tam_bir_kez(seri_diz(yuvalar, harita, OK), liste);
});

test("seri_diz: okey seriyi tamamlayabiliyorsa oraya, yoksa en sona", () => {
  const a = kur("k5 k7 m1 s8");
  const ga = gruplar(seri_diz(a.yuvalar, a.harita, OK)).map((grup) => yazi(a.harita, grup));
  assert.ok(ga.includes("k5 s8 k7"), ga.join(" | "));

  const b = kur("k5 m9 s8 si1");
  const sb = seri_diz(b.yuvalar, b.harita, OK);
  tam_bir_kez(sb, b.liste);
  const gb = gruplar(sb).map((grup) => yazi(b.harita, grup));
  const son = gb[gb.length - 1].split(" ");
  assert.equal(son[son.length - 1], "s8");
});

test("seri_diz: sahte okey okeyin değeriyle seriye girer, 12-13-1 seri olur", () => {
  const { liste, harita, yuvalar } = kur("s6 s7 SO m12 m13 m1");
  const sonuc = seri_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  const g = gruplar(sonuc).map((grup) => yazi(harita, grup));
  assert.ok(g.includes("s6 s7 SO"), g.join(" | "));
  assert.ok(g.includes("m12 m13 m1"), g.join(" | "));
});

test("seri_diz: aynı taşın ikinci kopyası seriye iki kez girmez", () => {
  const { liste, harita, yuvalar } = kur("k5 k6 k7 k6");
  const sonuc = seri_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  const g = gruplar(sonuc).map((grup) => yazi(harita, grup));
  assert.ok(g.includes("k5 k6 k7"), g.join(" | "));
});

test("cift_diz: aynı taşlar ikişer, okey tek kalanla çift olur", () => {
  const { liste, harita, yuvalar } = kur("k5 m3 k5 si1 SO s8 si1 m7 SO");
  const sonuc = cift_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  const g = gruplar(sonuc).map((grup) => yazi(harita, grup));
  assert.ok(g.includes("k5 k5"), g.join(" | "));
  assert.ok(g.includes("si1 si1"), g.join(" | "));
  assert.ok(g.includes("SO SO"), g.join(" | "));
  // Okey (s8) tek kalan bir taşla (m3 ya da m7) çift olur.
  assert.ok(g.some((x) => /^(m3|m7) s8$/.test(x)), g.join(" | "));
});

test("seri_diz / cift_diz: kalabalık elde de her taş tam bir kez (22 taş)", () => {
  const metin = "k1 k2 k3 k4 k5 k6 k7 k8 k9 k10 k11 m1 m3 m5 m7 m9 m11 m13 si2 si4 s8 SO";
  const { liste, harita, yuvalar } = kur(metin);
  tam_bir_kez(seri_diz(yuvalar, harita, OK), liste);
  tam_bir_kez(cift_diz(yuvalar, harita, OK), liste);
  // Çok sayıda çift: 11 çift 30 yuvaya boşluklu sığmaz, yine de hiçbir taş kaybolmaz.
  const cok = kur("k1 k1 k2 k2 k3 k3 k4 k4 k5 k5 k6 k6 m1 m1 m2 m2 m3 m3 m4 m4 m5 m5");
  tam_bir_kez(cift_diz(cok.yuvalar, cok.harita, OK), cok.liste);
  // Harita düz nesne de olabilir.
  const nesne = Object.fromEntries([...harita].map(([k, t]) => [k, t]));
  tam_bir_kez(seri_diz(yuvalar, nesne, OK), liste);
});

// Bir çiftin iki taşı gruplar() içinde tek başına bir grup mu? (sadece o iki taş)
function kendi_grubu_olan_cift_sayisi(sonuc, harita) {
  return gruplar(sonuc).filter((g) => g.length === 2 && yazi(harita, [g[0]]) === yazi(harita, [g[1]])).length;
}

test("cift_diz: 9 çift + 1 tek: her çift kendi grubu", () => {
  const { liste, harita, yuvalar } = kur("k1 k1 k2 k2 k3 k3 k4 k4 k5 k5 m1 m1 m2 m2 m3 m3 m4 m4 si7");
  const sonuc = cift_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  assert.equal(kendi_grubu_olan_cift_sayisi(sonuc, harita), 9);
});

// 9 çift + 4 tek ve 10 çift + 2 tek, 30 yuvaya her çift ayrı grup olacak şekilde sığmaz
// (rapor: boşluk hesabı). Bozulma kademeli olmalı: önce tekler son çifte yapışır,
// sonra sondaki çiftler arasındaki boşluk kalkar; hepsi bitişik dizilmez.
test("cift_diz: 9 çift + 4 tek: tekler sondaki çifte yapışır, 8 çift ayrı kalır", () => {
  const { liste, harita, yuvalar } = kur("k1 k1 k2 k2 k3 k3 k4 k4 k5 k5 m1 m1 m2 m2 m3 m3 m4 m4 si7 si9 s2 s4");
  const sonuc = cift_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  assert.equal(kendi_grubu_olan_cift_sayisi(sonuc, harita), 8);
  const g = gruplar(sonuc).map((x) => yazi(harita, x));
  assert.ok(g[g.length - 1].startsWith("m4 m4 "), g.join(" | "));
});

test("cift_diz: 10 çift + 2 tek: 8 çift ayrı kalır, hepsi bitişik dizilmez", () => {
  const { liste, harita, yuvalar } = kur("k1 k1 k2 k2 k3 k3 k4 k4 k5 k5 m1 m1 m2 m2 m3 m3 m4 m4 m5 m5 si7 si9");
  const sonuc = cift_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  assert.equal(kendi_grubu_olan_cift_sayisi(sonuc, harita), 8);
});

test("yerlestirme: sıra sonunda biten gruptan sonra boş yuva eklenmez", () => {
  // Dört 3'lü seri üst sırayı tam doldurur (3+1+3+1+3+1+3 = 15); beşinci seri 15. yuvadan başlar.
  const { liste, harita, yuvalar } = kur("k1 k2 k3 k5 k6 k7 k9 k10 k11 m1 m2 m3 m5 m6 m7");
  const sonuc = seri_diz(yuvalar, harita, OK);
  tam_bir_kez(sonuc, liste);
  assert.equal(yazi(harita, [sonuc[14]]), "m3");
  assert.equal(yazi(harita, [sonuc[15]]), "m5");
});

test("seri_diz: okey 12-13-1 serisinde 12 ya da 13 yerine girer", () => {
  const a = kur("m13 m1 s8");
  const ga = gruplar(seri_diz(a.yuvalar, a.harita, OK)).map((x) => yazi(a.harita, x));
  assert.deepEqual(ga, ["s8 m13 m1"]);
  const b = kur("m1 m12 s8");
  const gb = gruplar(seri_diz(b.yuvalar, b.harita, OK)).map((x) => yazi(b.harita, x));
  assert.deepEqual(gb, ["m12 s8 m1"]);
});
