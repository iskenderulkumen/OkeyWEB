// Bekleme odasının saf fonksiyonlarını dener: koltuk kartlarındaki düğmeler, "Başlat" durumu,
// avatar baş harfleri ve el sayısı sınırı. Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lobi_eylemleri, baslat_durumu, bas_harfler, el_sayisi_sinirla, lobi_yeri,
} from "../../okey/sunucu/static/js/ekran_lobi.js";

const insan = (isim, bagli = true) => ({ isim, bot: false, bagli, bot_devrede: false });
const bot = (no) => ({ isim: `Bot ${no}`, bot: true, bagli: false, bot_devrede: false });

// ben: kendi koltuğum, yonetici: ben yönetici miyim
function durum(koltuklar, { ben = 0, yonetici = true, yonetici_koltuk = 0 } = {}) {
  return { kod: "ABCD", ben, yonetici, yonetici_koltuk, el_sayisi: 3, koltuklar };
}

test("lobi_eylemleri: yönetici boş koltukta bot koyar, botu kaldırır, insanı çıkarır", () => {
  const d = durum([insan("Ali"), null, bot(2), insan("Ayşe")]);
  assert.deepEqual(lobi_eylemleri(d, 1), ["bot_koy"]);
  assert.deepEqual(lobi_eylemleri(d, 2), ["bot_kaldir"]);
  assert.deepEqual(lobi_eylemleri(d, 3), ["cikar"]);
});

test("lobi_eylemleri: yönetici kendi koltuğunda hiçbir düğme görmez", () => {
  const d = durum([insan("Ali"), null, bot(2), insan("Ayşe")]);
  assert.deepEqual(lobi_eylemleri(d, 0), []);
});

test("lobi_eylemleri: kopuk insan da çıkarılabilir", () => {
  const d = durum([insan("Ali"), insan("Veli", false), null, null]);
  assert.deepEqual(lobi_eylemleri(d, 1), ["cikar"]);
});

test("lobi_eylemleri: yönetici başka koltuktaysa (devir sonrası) kendi koltuğu yine boş liste", () => {
  const d = durum([insan("Ali", false), insan("Veli"), null, bot(3)], { ben: 1, yonetici_koltuk: 1 });
  assert.deepEqual(lobi_eylemleri(d, 1), []);
  assert.deepEqual(lobi_eylemleri(d, 0), ["cikar"]);
  assert.deepEqual(lobi_eylemleri(d, 2), ["bot_koy"]);
  assert.deepEqual(lobi_eylemleri(d, 3), ["bot_kaldir"]);
});

test("lobi_eylemleri: yönetici değilse hiçbir koltukta düğme yok", () => {
  const d = durum([insan("Ali"), insan("Veli"), null, bot(3)], { ben: 1, yonetici: false });
  for (const no of [0, 1, 2, 3]) assert.deepEqual(lobi_eylemleri(d, no), []);
});

test("baslat_durumu: yönetici, 4 koltuk dolu (insan + bot) -> aktif", () => {
  const d = durum([insan("Ali"), bot(1), insan("Ayşe", false), bot(3)]);
  assert.deepEqual(baslat_durumu(d), { aktif: true, neden: null });
});

test("baslat_durumu: yönetici, boş koltuk varsa pasif ve nedeni söyler", () => {
  for (const koltuklar of [
    [insan("Ali"), null, null, null],
    [insan("Ali"), bot(1), bot(2), null],
    [insan("Ali"), null, insan("Ayşe"), bot(3)],
  ]) {
    assert.deepEqual(baslat_durumu(durum(koltuklar)), { aktif: false, neden: "4 koltuk dolmalı" });
  }
});

test("baslat_durumu: yönetici değilse pasif, 'Masayı açan başlatacak'", () => {
  const dolu = durum([insan("Ali"), insan("Veli"), bot(2), bot(3)], { ben: 1, yonetici: false });
  assert.deepEqual(baslat_durumu(dolu), { aktif: false, neden: "Masayı açan başlatacak" });
  const bos = durum([insan("Ali"), insan("Veli"), null, null], { ben: 1, yonetici: false });
  assert.deepEqual(baslat_durumu(bos), { aktif: false, neden: "Masayı açan başlatacak" });
});

test("bas_harfler: iki kelimeden iki harf, tek kelimeden bir harf, Türkçe büyük harf", () => {
  assert.equal(bas_harfler("Ali Veli"), "AV");
  assert.equal(bas_harfler("  ayşe   yılmaz kaya "), "AY");
  assert.equal(bas_harfler("ismail"), "İ");
  assert.equal(bas_harfler("çiğdem"), "Ç");
  assert.equal(bas_harfler(""), "?");
});

test("el_sayisi_sinirla: 1-50 arasına sıkıştırır, tam sayı yapar", () => {
  assert.equal(el_sayisi_sinirla(0), 1);
  assert.equal(el_sayisi_sinirla(1), 1);
  assert.equal(el_sayisi_sinirla(9), 9);
  assert.equal(el_sayisi_sinirla(51), 50);
  assert.equal(el_sayisi_sinirla(7.6), 8);
  assert.equal(el_sayisi_sinirla(Number.NaN), 1);
});

test("lobi_yeri: ben altta, sıradaki sağda, karşıdaki üstte, önceki solda", () => {
  assert.deepEqual([0, 1, 2, 3].map((k) => lobi_yeri(0, k)), ["alt", "sag", "ust", "sol"]);
  assert.deepEqual([0, 1, 2, 3].map((k) => lobi_yeri(2, k)), ["ust", "sol", "alt", "sag"]);
});
