// Animasyonların saf kısmını dener: iki durum arasındaki farktan hangi hareketlerin çıktığı (fark_bul)
// ve "hareketi azalt" ayarında sürelerin sıfıra inmesi (sure). Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import { fark_bul, sure } from "../../okey/sunucu/static/js/animasyon.js";

const tas = (k, r = "kirmizi", s = 5) => ({ k, r, s, sahte: false });
const yigin = (ust = null, sayi = ust ? 1 : 0) => ({ ust, sayi });

// Varsayılan: ben 0. koltuktayım, elimde 1, 2, 3 var, sıra bende (çekme), yerde per yok.
// Soldaki (3. koltuk) 9 numaralı taşı atmış.
function durum({ elim = [1, 2, 3], sira = 0, atilanlar, yer_perler = [], yer_ciftler = [],
  tepkiler = [], el_no = 1, oyun_no = 1 } = {}) {
  return {
    kod: "ABCD", asama: "oyun", ben: 0, oyun_no, el_no, tepkiler,
    el: {
      elim: elim.map((k) => tas(k)),
      sira, asama: "cek",
      atilanlar: atilanlar ?? [yigin(), yigin(), yigin(), yigin(tas(9))],
      yer_perler, yer_ciftler,
    },
  };
}

const turler = (olaylar) => olaylar.map((o) => o.tur);

test("fark_bul: ilk durumda (önceki yok) hiç olay yok", () => {
  assert.deepEqual(fark_bul(null, durum({ tepkiler: [{ id: 4, koltuk: 1, metin: "Bravo" }] }), 0), []);
});

test("fark_bul: aynı durum iki kez gelirse olay yok", () => {
  assert.deepEqual(fark_bul(durum(), durum(), 0), []);
});

test("fark_bul: ortadan çekme", () => {
  const olaylar = fark_bul(durum(), durum({ elim: [1, 2, 3, 20] }), 0);
  assert.deepEqual(olaylar, [{ tur: "cektim", kimlik: 20, kaynak: "orta" }]);
});

test("fark_bul: soldakinin yığınından çekme", () => {
  const sonra = durum({ elim: [1, 2, 3, 9], atilanlar: [yigin(), yigin(), yigin(), yigin()] });
  assert.deepEqual(fark_bul(durum(), sonra, 0), [{ tur: "cektim", kimlik: 9, kaynak: "yan" }]);
});

test("fark_bul: taş atma ve sıra değişimi", () => {
  const sonra = durum({
    elim: [1, 2], sira: 1,
    atilanlar: [yigin(tas(3)), yigin(), yigin(), yigin(tas(9))],
  });
  assert.deepEqual(fark_bul(durum(), sonra, 0), [
    { tur: "attim", kimlik: 3 },
    { tur: "sira_degisti", koltuk: 1 },
  ]);
});

test("fark_bul: rakip atışı (yığın büyüdü, üstte yeni taş)", () => {
  const once = durum({ sira: 2 });
  const sonra = durum({ sira: 3, atilanlar: [yigin(), yigin(), yigin(tas(30, "mavi", 7)), yigin(tas(9))] });
  assert.deepEqual(fark_bul(once, sonra, 0), [
    { tur: "rakip_atti", koltuk: 2, tas: tas(30, "mavi", 7) },
    { tur: "sira_degisti", koltuk: 3 },
  ]);
});

test("fark_bul: biri yığından alınca (yığın küçüldü) rakip atışı sayılmaz", () => {
  const once = durum({ sira: 2, atilanlar: [yigin(), yigin(tas(40), 2), yigin(), yigin(tas(9))] });
  const sonra = durum({ sira: 2, atilanlar: [yigin(), yigin(tas(41), 1), yigin(), yigin(tas(9))] });
  assert.deepEqual(fark_bul(once, sonra, 0), []);
});

test("fark_bul: benim açtığım per yere iner", () => {
  const once = durum({ elim: [1, 2, 3, 4] });
  const sonra = durum({
    elim: [4],
    yer_perler: [{ tur: "seri", taslar: [tas(1), tas(2), tas(3)], sahip: 0 }],
  });
  assert.deepEqual(fark_bul(once, sonra, 0), [{ tur: "yere_indi", koltuk: 0, kimlikler: [1, 2, 3] }]);
});

test("fark_bul: rakibin açtığı per ve çift yere iner (koltuk = sırası olan)", () => {
  const once = durum({ sira: 1 });
  const sonra = durum({
    sira: 1,
    yer_perler: [{ tur: "grup", taslar: [tas(50), tas(51), tas(52)], sahip: 1 }],
    yer_ciftler: [{ sahip: 1, taslar: [tas(60), tas(61)] }],
  });
  assert.deepEqual(fark_bul(once, sonra, 0), [{ tur: "yere_indi", koltuk: 1, kimlikler: [50, 51, 52, 60, 61] }]);
});

test("fark_bul: rakip benim perime işlerse koltuk yine işleyendir", () => {
  const per = (taslar) => ({ tur: "seri", taslar, sahip: 0 });
  const once = durum({ elim: [4], sira: 2, yer_perler: [per([tas(1), tas(2), tas(3)])] });
  const sonra = durum({ elim: [4], sira: 2, yer_perler: [per([tas(1), tas(2), tas(3), tas(70)])] });
  assert.deepEqual(fark_bul(once, sonra, 0), [{ tur: "yere_indi", koltuk: 2, kimlikler: [70] }]);
});

test("fark_bul: sadece yeni tepkiler olay olur", () => {
  const eski = { id: 4, koltuk: 1, metin: "Bravo" };
  const yeni = { id: 7, koltuk: 2, metin: "Hadi oyna", zaman: 12.5 };
  const olaylar = fark_bul(durum({ tepkiler: [eski] }), durum({ tepkiler: [eski, yeni] }), 0);
  assert.deepEqual(olaylar, [{ tur: "tepki", id: 7, koltuk: 2, metin: "Hadi oyna" }]);
});

test("fark_bul: yeni el başlayınca uçuş olayı yok (taş kimlikleri yeniden kullanılır)", () => {
  const once = durum({ elim: [1, 2, 3] });
  const sonra = durum({ elim: [1, 5, 6, 7], el_no: 2, sira: 1 });
  assert.deepEqual(fark_bul(once, sonra, 0), []);
  const yeni_oyun = durum({ elim: [8], oyun_no: 2, sira: 2 });
  assert.deepEqual(fark_bul(once, yeni_oyun, 0), []);
});

test("fark_bul: yeni elde de yeni tepkiler gelir", () => {
  const t = { id: 9, koltuk: 3, metin: "Bravo" };
  const olaylar = fark_bul(durum(), durum({ el_no: 2, tepkiler: [t] }), 0);
  assert.deepEqual(turler(olaylar), ["tepki"]);
});

test("fark_bul: el yoksa (lobi) sadece tepkiler", () => {
  const lobi = { kod: "ABCD", asama: "lobi", ben: 0, el: null, tepkiler: [] };
  const sonra = { ...lobi, tepkiler: [{ id: 1, koltuk: 0, metin: "Bravo" }] };
  assert.deepEqual(turler(fark_bul(lobi, sonra, 0)), ["tepki"]);
  assert.deepEqual(fark_bul(lobi, durum(), 0), []);
});

test("sure: normalde verilen süre, 'hareketi azalt' açıksa 0", () => {
  const eski = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: false });
    assert.equal(sure(300), 300);
    globalThis.matchMedia = (sorgu) => ({ matches: sorgu === "(prefers-reduced-motion: reduce)" });
    assert.equal(sure(300), 0);
    delete globalThis.matchMedia;   // tarayıcı dışı (matchMedia yok): süre olduğu gibi
    assert.equal(sure(450), 450);
  } finally {
    if (eski) globalThis.matchMedia = eski;
    else delete globalThis.matchMedia;
  }
});
