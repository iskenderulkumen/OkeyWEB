// El sonu ve oyun sonu ekranının saf fonksiyonlarını dener: el sonu başlığı (kim bitirdi / berabere),
// final sıralaması (az puan önde, eşitlik aynı sıra) ve geçmiş satırı. Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import { el_sonu_basligi, sirala, gecmis_yazisi } from "../../okey/sunucu/static/js/ekran_sonu.js";

const insan = (isim) => ({ isim, bot: false, bagli: true, bot_devrede: false });
const KOLTUKLAR = [insan("Ali"), insan("Veli"), { isim: "Bot 2", bot: true }, insan("Ayşe")];

// bitiren: el.bitiren; aciklamalar: el_sonu[].aciklama (sunucudaki okey/masa/el_sonu.py metinleri)
function durum(bitiren, aciklamalar = ["", "", "", ""]) {
  return {
    asama: "el_sonu",
    koltuklar: KOLTUKLAR,
    el: { bitiren, bitti: true },
    el_sonu: aciklamalar.map((aciklama) => ({ puan: 0, aciklama })),
  };
}

test("el_sonu_basligi: bitiren varsa '{isim} bitirdi'", () => {
  const d = durum(1, ["Elinde kalan: 23", "Bitirdi", "Açamadı: 101", "Elinde kalan: 7"]);
  assert.equal(el_sonu_basligi(d), "Veli bitirdi");
});

test("el_sonu_basligi: elden bitişte '{isim} elden bitirdi'", () => {
  const d = durum(3, ["Elden bitiş: 202", "Elden bitiş: 202", "Elden bitiş: 202", "Bitirdi (elden)"]);
  assert.equal(el_sonu_basligi(d), "Ayşe elden bitirdi");
});

test("el_sonu_basligi: elden ve okeyle bitişte de 'elden bitirdi'", () => {
  const d = durum(0, ["Bitirdi (elden) (okeyle)", "Elden bitiş: 202", "Elden bitiş: 202", "Elden bitiş: 202"]);
  assert.equal(el_sonu_basligi(d), "Ali elden bitirdi");
});

test("el_sonu_basligi: okeyle ya da çift bitirmek 'elden' sayılmaz", () => {
  const d = durum(2, ["Elinde kalan: 10 x2 (okeyle bitti)", "Açamadı: 101 x2 (okeyle bitti)",
    "Bitirdi (okeyle) (çift)", "Elinde kalan: 4 x2 (okeyle bitti)"]);
  assert.equal(el_sonu_basligi(d), "Bot 2 bitirdi");
});

test("el_sonu_basligi: deste bitti, bitiren yoksa 'Berabere'", () => {
  const d = durum(null, ["Berabere", "Berabere", "Berabere", "Berabere"]);
  assert.equal(el_sonu_basligi(d), "Berabere");
});

test("el_sonu_basligi: el ya da el_sonu yoksa da çökmez", () => {
  assert.equal(el_sonu_basligi({ koltuklar: KOLTUKLAR, el: null, el_sonu: null }), "Berabere");
  assert.equal(el_sonu_basligi({ koltuklar: KOLTUKLAR, el: { bitiren: 0 }, el_sonu: null }), "Ali bitirdi");
});

test("sirala: az puan önde, sıra numarası 1'den başlar", () => {
  assert.deepEqual(sirala([312, -101, 450, 90], KOLTUKLAR), [
    { koltuk: 1, isim: "Veli", toplam: -101, sira: 1 },
    { koltuk: 3, isim: "Ayşe", toplam: 90, sira: 2 },
    { koltuk: 0, isim: "Ali", toplam: 312, sira: 3 },
    { koltuk: 2, isim: "Bot 2", toplam: 450, sira: 4 },
  ]);
});

test("sirala: eşit puanlılar aynı sırada, sonraki sıra atlanır (1, 1, 3, 4)", () => {
  const sonuc = sirala([100, 250, 100, 300], KOLTUKLAR);
  assert.deepEqual(sonuc.map((s) => [s.koltuk, s.sira]), [[0, 1], [2, 1], [1, 3], [3, 4]]);
});

test("sirala: hepsi eşitse hepsi birinci, eşitlikte koltuk sırası korunur", () => {
  const sonuc = sirala([0, 0, 0, 0], KOLTUKLAR);
  assert.deepEqual(sonuc.map((s) => [s.koltuk, s.sira]), [[0, 1], [1, 1], [2, 1], [3, 1]]);
});

test("sirala: boş koltuk adı boş metin olur, girdi dizisi değişmez", () => {
  const toplamlar = [5, 1, 3, 2];
  const sonuc = sirala(toplamlar, [insan("Ali"), null, insan("Can"), insan("Su")]);
  assert.equal(sonuc[0].isim, "");
  assert.deepEqual(toplamlar, [5, 1, 3, 2]);
});

test("gecmis_yazisi: tek kazanan", () => {
  const kayit = { oyun_no: 1, kazananlar: ["Ali"], toplamlar: [312, 400, 515, 610] };
  assert.equal(gecmis_yazisi(kayit), "1. oyun: Ali kazandı (312)");
});

test("gecmis_yazisi: iki kazanan 've' ile birleşir", () => {
  const kayit = { oyun_no: 2, kazananlar: ["Ali", "Veli"], toplamlar: [150, 150, 300, 420] };
  assert.equal(gecmis_yazisi(kayit), "2. oyun: Ali ve Veli kazandı (150)");
});

test("gecmis_yazisi: üç kazanan 'Ali, Veli ve Can'", () => {
  const kayit = { oyun_no: 3, kazananlar: ["Ali", "Veli", "Can"], toplamlar: [-20, -20, -20, 99] };
  assert.equal(gecmis_yazisi(kayit), "3. oyun: Ali, Veli ve Can kazandı (-20)");
});
