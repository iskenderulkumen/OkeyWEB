// Panellerin (sohbet, tepkiler, puan tablosu) saf fonksiyonlarını dener. Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  okunmamis_sayisi, puan_tablosu, ceza_yazisi, sohbet_metni, yeni_balonlar, TEPKILER, benim_mi, okunan_gecerli,
} from "../../okey/sunucu/static/js/paneller.js";

const insan = (isim) => ({ isim, bot: false, bagli: true, bot_devrede: false });
const bot = (isim) => ({ isim, bot: true, bagli: false, bot_devrede: false });
const KOLTUKLAR = [insan("Ali"), bot("Bot 1"), insan("Ayşe"), bot("Bot 3")];

const mesaj = (id, koltuk, metin = "selam") => ({ id, koltuk, isim: KOLTUKLAR[koltuk].isim, metin });

// --- okunmamis_sayisi ---

test("okunmamis_sayisi: son okunandan sonra gelen başkalarının mesajları sayılır", () => {
  const sohbet = [mesaj(1, 2), mesaj(4, 0), mesaj(7, 2), mesaj(9, 2)];
  assert.equal(okunmamis_sayisi(sohbet, 4, 0, KOLTUKLAR), 2);
  assert.equal(okunmamis_sayisi(sohbet, 9, 0, KOLTUKLAR), 0);
});

test("okunmamis_sayisi: kendi mesajlarım hiç okunmamış sayılmaz", () => {
  const sohbet = [mesaj(3, 0), mesaj(5, 0), mesaj(6, 2)];
  assert.equal(okunmamis_sayisi(sohbet, 0, 0, KOLTUKLAR), 1);
  assert.equal(okunmamis_sayisi(sohbet, 0, 2, KOLTUKLAR), 2);
});

test("okunmamis_sayisi: hiç okunmamışsa (null) hepsi; boş ya da eksik sohbet 0", () => {
  assert.equal(okunmamis_sayisi([mesaj(1, 2), mesaj(2, 2)], null, 0, KOLTUKLAR), 2);
  assert.equal(okunmamis_sayisi([], 5, 0, KOLTUKLAR), 0);
  assert.equal(okunmamis_sayisi(undefined, 5, 0, KOLTUKLAR), 0);
});

test("okunmamis_sayisi: koltuktan çıkarılan eski oyuncunun mesajı benim sayılmaz", () => {
  // Koltuk 0'da önce "Veli" oturuyordu, çıkarıldı; şimdi orada Ali (ben) var.
  const sohbet = [{ id: 2, koltuk: 0, isim: "Veli", metin: "selam" }, mesaj(3, 0)];
  assert.equal(okunmamis_sayisi(sohbet, 0, 0, KOLTUKLAR), 1);
});

// --- benim_mi ---

test("benim_mi: koltuk ve isim ikisi de tutmalı", () => {
  assert.equal(benim_mi(mesaj(1, 0), 0, KOLTUKLAR), true);
  assert.equal(benim_mi({ id: 2, koltuk: 0, isim: "Veli", metin: "x" }, 0, KOLTUKLAR), false);
  assert.equal(benim_mi(mesaj(3, 2), 0, KOLTUKLAR), false);
});

// --- okunan_gecerli ---

test("okunan_gecerli: kayıtlı id sohbetteki en büyük id'den büyükse geçersiz (null)", () => {
  const sohbet = [mesaj(4, 2), mesaj(7, 2)];
  assert.equal(okunan_gecerli(7, sohbet), 7);
  assert.equal(okunan_gecerli(5, sohbet), 5);
  assert.equal(okunan_gecerli(12, sohbet), null);
  assert.equal(okunan_gecerli(3, []), null);
  assert.equal(okunan_gecerli(null, sohbet), null);
});

// --- puan_tablosu ---

test("puan_tablosu: sütunlar benden başlayarak oyun sırasıyla, ben 'Sen'", () => {
  const puanlar = { eller: [[10, 20, 30, 40], [1, 2, 3, 4]], toplam: [11, 22, 33, 44] };
  const tablo = puan_tablosu(puanlar, KOLTUKLAR, 2);
  assert.deepEqual(tablo.basliklar, [
    { koltuk: 2, isim: "Sen", ben: true },
    { koltuk: 3, isim: "Bot 3", ben: false },
    { koltuk: 0, isim: "Ali", ben: false },
    { koltuk: 1, isim: "Bot 1", ben: false },
  ]);
  assert.deepEqual(tablo.satirlar, [
    { el: 1, puanlar: [30, 40, 10, 20] },
    { el: 2, puanlar: [3, 4, 1, 2] },
  ]);
  assert.deepEqual(tablo.toplam, [33, 44, 11, 22]);
});

test("puan_tablosu: henüz el bitmediyse satır yok, toplam sıfır", () => {
  const tablo = puan_tablosu({ eller: [], toplam: [0, 0, 0, 0] }, KOLTUKLAR, 0);
  assert.deepEqual(tablo.satirlar, []);
  assert.deepEqual(tablo.toplam, [0, 0, 0, 0]);
  assert.equal(tablo.basliklar[0].isim, "Sen");
});

test("puan_tablosu: puan yoksa (lobi) boş tablo, boş koltuk isimsiz", () => {
  const tablo = puan_tablosu(null, [insan("Ali"), null, null, null], 0);
  assert.deepEqual(tablo.satirlar, []);
  assert.deepEqual(tablo.toplam, [0, 0, 0, 0]);
  assert.deepEqual(tablo.basliklar.map((b) => b.isim), ["Sen", "", "", ""]);
});

// --- ceza_yazisi (okey/masa/el_sonu.py CEZA_YAZILARI ile aynı yazılar) ---

test("ceza_yazisi: dört sebep, el sonu açıklamalarıyla aynı Türkçe", () => {
  assert.equal(ceza_yazisi({ oyuncu: 0, miktar: 101, sebep: "islek" }, KOLTUKLAR), "Ali: İşlek attı +101");
  assert.equal(ceza_yazisi({ oyuncu: 2, miktar: 101, sebep: "okey_atma" }, KOLTUKLAR), "Ayşe: Okey attı +101");
  assert.equal(ceza_yazisi({ oyuncu: 1, miktar: 101, sebep: "okey_alindi" }, KOLTUKLAR), "Bot 1: Okeyi alındı +101");
  assert.equal(ceza_yazisi({ oyuncu: 3, miktar: 101, sebep: "yandan_acis" }, KOLTUKLAR), "Bot 3: Yandan açış +101");
});

test("ceza_yazisi: kendi cezam 'Sen'; bilinmeyen sebep olduğu gibi yazılır", () => {
  assert.equal(ceza_yazisi({ oyuncu: 0, miktar: 101, sebep: "islek" }, KOLTUKLAR, 0), "Sen: İşlek attı +101");
  assert.equal(ceza_yazisi({ oyuncu: 2, miktar: 50, sebep: "yeni_ceza" }, KOLTUKLAR, 0), "Ayşe: yeni_ceza +50");
});

// --- sohbet_metni: gönderilecek metin (sunucuyla aynı 1-200 karakter sınırı) ---

test("sohbet_metni: baştaki/sondaki boşluk kırpılır; boş ya da 200'den uzun metin null", () => {
  assert.equal(sohbet_metni("  merhaba  "), "merhaba");
  assert.equal(sohbet_metni("   "), null);
  assert.equal(sohbet_metni(""), null);
  assert.equal(sohbet_metni("a".repeat(200)), "a".repeat(200));
  assert.equal(sohbet_metni("a".repeat(201)), null);
});

test("sohbet_metni: karakterler sunucudaki gibi sayılır (ğ, ş tek karakter)", () => {
  assert.equal(sohbet_metni("ğ".repeat(200)), "ğ".repeat(200));
  assert.equal(sohbet_metni("ş".repeat(201)), null);
});

// --- yeni_balonlar: fark_bul'un tepki olaylarından gösterilecekler ---

test("yeni_balonlar: gösterilmiş id ve bağlanırken var olanlar (eşik) tekrar gösterilmez", () => {
  const olaylar = [
    { tur: "sira_degisti", koltuk: 1 },
    { tur: "tepki", id: 5, koltuk: 1, metin: "Bravo" },
    { tur: "tepki", id: 8, koltuk: 2, metin: "Şansa bak" },
    { tur: "tepki", id: 9, koltuk: 3, metin: "Hadi oyna" },
  ];
  const gosterilen = new Set([8]);
  assert.deepEqual(yeni_balonlar(olaylar, gosterilen, 5).map((o) => o.id), [9]);
  assert.deepEqual(yeni_balonlar(olaylar, gosterilen, 0).map((o) => o.id), [5, 9]);
});

test("TEPKILER: sunucudaki beş hazır tepki, aynı sırayla", () => {
  assert.deepEqual(TEPKILER, ["Hadi oyna", "İşlek attın!", "Okeyi kaptım", "Bravo", "Şansa bak"]);
});
