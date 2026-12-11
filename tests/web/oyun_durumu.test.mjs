// Oyun ekranının saf fonksiyonlarını dener: o an hangi düğmeler basılabilir (aktif_dugmeler),
// alttaki durum yazısı (durum_yazisi) ve "Ayşe'den al" etiketindeki ek (isimden). Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import { aktif_dugmeler, durum_yazisi, isimden } from "../../okey/sunucu/static/js/oyun_durumu.js";

const tas = (k, r, s, sahte = false) => ({ k, r, s, sahte });
const insan = (isim, ek = {}) => ({ isim, bot: false, bagli: true, bot_devrede: false, ...ek });

// Varsayılan: ben 0. koltuktayım, sıra bende, taş çekme aşamasındayım, kimse açmadı.
// Soldaki oyuncu (3. koltuk) bir taş atmış.
function durum({ ben = 0, asama = "oyun", el = {}, koltuklar } = {}) {
  return {
    kod: "ABCD", asama, ben,
    koltuklar: koltuklar ?? [insan("Ali"), insan("Mehmet"), { isim: "Bot 2", bot: true, bagli: false, bot_devrede: false }, insan("Ayşe")],
    el: {
      sira: 0, asama: "cek",
      okey: { r: "sari", s: 8 },
      orta_sayisi: 40,
      atilanlar: [
        { ust: null, sayi: 0 }, { ust: null, sayi: 0 }, { ust: null, sayi: 0 },
        { ust: tas(12, "kirmizi", 5), sayi: 1 },
      ],
      acti: [false, false, false, false],
      cift_acti: [false, false, false, false],
      yandan_alinan: null,
      ...el,
    },
  };
}

const kume = (...ogeler) => new Set(ogeler);

// --- aktif_dugmeler ---

test("aktif_dugmeler: sıra bende değilse hiçbir düğme aktif değil", () => {
  assert.deepEqual(aktif_dugmeler(durum({ el: { sira: 1 } })), kume());
});

test("aktif_dugmeler: oyun aşaması değilse (el sonu, oyun bitti) hiçbir düğme aktif değil", () => {
  assert.deepEqual(aktif_dugmeler(durum({ asama: "el_sonu" })), kume());
  assert.deepEqual(aktif_dugmeler(durum({ asama: "bitti" })), kume());
});

test("aktif_dugmeler: el yoksa boş küme", () => {
  const d = durum();
  d.el = null;
  assert.deepEqual(aktif_dugmeler(d), kume());
});

test("aktif_dugmeler: çekme aşamasında ortadan ve yandan çekilebilir", () => {
  assert.deepEqual(aktif_dugmeler(durum()), kume("ortadan_cek", "yandan_cek"));
});

test("aktif_dugmeler: soldakinin yığını boşsa yandan çekilemez", () => {
  const d = durum();
  d.el.atilanlar[3] = { ust: null, sayi: 0 };
  assert.deepEqual(aktif_dugmeler(d), kume("ortadan_cek"));
});

test("aktif_dugmeler: soldakinin üstteki taşı okeyse yandan çekilemez (sunucu da izin vermez)", () => {
  const d = durum();
  d.el.atilanlar[3] = { ust: tas(30, "sari", 8), sayi: 2 };
  assert.deepEqual(aktif_dugmeler(d), kume("ortadan_cek"));
});

test("aktif_dugmeler: soldaki oyuncu 'ben'e göre bulunur (ben 2 ise soldaki 1. koltuk)", () => {
  const d = durum({ ben: 2, el: { sira: 2 } });
  assert.deepEqual(aktif_dugmeler(d), kume("ortadan_cek"));   // 1. koltuğun yığını boş
  d.el.atilanlar[1] = { ust: tas(7, "mavi", 3), sayi: 1 };
  assert.deepEqual(aktif_dugmeler(d), kume("ortadan_cek", "yandan_cek"));
});

test("aktif_dugmeler: atma aşamasında, açmadıysam: at, aç, çift aç", () => {
  const d = durum({ el: { asama: "at" } });
  assert.deepEqual(aktif_dugmeler(d), kume("at", "ac", "cift_ac"));
});

test("aktif_dugmeler: per açtıysam: at, işle, okey al ve yeni per açma (çift açma yok)", () => {
  const d = durum({ el: { asama: "at", acti: [true, false, false, false] } });
  assert.deepEqual(aktif_dugmeler(d), kume("at", "ac", "isle", "okey_al"));
});

test("aktif_dugmeler: çift açtıysam: at ve yeni çift açma (işle, okey al, per açma yok)", () => {
  const d = durum({ el: { asama: "at", acti: [true, false, false, false], cift_acti: [true, false, false, false] } });
  assert.deepEqual(aktif_dugmeler(d), kume("at", "cift_ac"));
});

test("aktif_dugmeler: yandan aldığım taş duruyorsa geri bırakabilirim ama atamam (önce kullanmalıyım)", () => {
  const d = durum({ el: { asama: "at", yandan_alinan: 12 } });
  assert.deepEqual(aktif_dugmeler(d), kume("ac", "cift_ac", "geri_birak"));
});

test("aktif_dugmeler: bu tur geri bıraktıysam (yandan_yasak) yandan çekemem", () => {
  const d = durum({ el: { yandan_yasak: true } });
  assert.deepEqual(aktif_dugmeler(d), kume("ortadan_cek"));
});

// --- durum_yazisi ---

test("durum_yazisi: sıra bende, çekme aşaması", () => {
  assert.equal(durum_yazisi(durum()), "Sıra sende - taş çek");
});

test("durum_yazisi: sıra bende, atma aşaması", () => {
  assert.equal(durum_yazisi(durum({ el: { asama: "at" } })), "Sıra sende - taş at");
});

test("durum_yazisi: sıra başka bir insanda", () => {
  assert.equal(durum_yazisi(durum({ el: { sira: 1 } })), "Mehmet oynuyor");
});

test("durum_yazisi: sıra bir botta (adı zaten 'Bot' olduğu için ek yok)", () => {
  assert.equal(durum_yazisi(durum({ el: { sira: 2 } })), "Bot 2 oynuyor");
});

test("durum_yazisi: bağlantısı kopan oyuncunun yerine bot oynuyorsa da (bot) yazar", () => {
  const d = durum({ el: { sira: 3 } });
  d.koltuklar[3] = insan("Ayşe", { bagli: false, bot_devrede: true });
  assert.equal(durum_yazisi(d), "Ayşe (bot) oynuyor");
});

test("durum_yazisi: el sonu ve oyun sonu", () => {
  assert.equal(durum_yazisi(durum({ asama: "el_sonu" })), "El bitti");
  assert.equal(durum_yazisi(durum({ asama: "bitti" })), "Oyun bitti");
});

// --- isimden ("Ayşe'den al") ---

test("isimden: son ünlüye göre -den / -dan", () => {
  assert.equal(isimden("Ayşe"), "Ayşe'den");
  assert.equal(isimden("Ali"), "Ali'den");
  assert.equal(isimden("Oya"), "Oya'dan");
  assert.equal(isimden("Burak"), "Burak'tan");
});

test("isimden: sert ünsüzle biten isim -ten / -tan alır", () => {
  assert.equal(isimden("Mehmet"), "Mehmet'ten");
  assert.equal(isimden("Kayış"), "Kayış'tan");
  assert.equal(isimden("Selin"), "Selin'den");
});

test("isimden: sayıyla biten isim sayının okunuşuna göre", () => {
  assert.equal(isimden("Bot 1"), "Bot 1'den");
  assert.equal(isimden("Bot 2"), "Bot 2'den");
  assert.equal(isimden("Bot 3"), "Bot 3'ten");
  assert.equal(isimden("Bot 0"), "Bot 0'dan");
  assert.equal(isimden("Bot 6"), "Bot 6'dan");
});

test("isimden: sıfırla biten sayılar onluk/yüzlük/binlik okunuşa göre", () => {
  assert.equal(isimden("Bot 10"), "Bot 10'dan");
  assert.equal(isimden("Ali 20"), "Ali 20'den");
  assert.equal(isimden("Ali 30"), "Ali 30'dan");
  assert.equal(isimden("Ali 40"), "Ali 40'tan");
  assert.equal(isimden("Ali 50"), "Ali 50'den");
  assert.equal(isimden("Ali 60"), "Ali 60'tan");
  assert.equal(isimden("Ali 70"), "Ali 70'ten");
  assert.equal(isimden("Ali 80"), "Ali 80'den");
  assert.equal(isimden("Ali 90"), "Ali 90'dan");
  assert.equal(isimden("Ali 100"), "Ali 100'den");
  assert.equal(isimden("Ali 2000"), "Ali 2000'den");
  assert.equal(isimden("Ali 13"), "Ali 13'ten");
  assert.equal(isimden("0"), "0'dan");
});

test("isimden: büyük harf ve ünlüsüz isimler de bozulmaz", () => {
  assert.equal(isimden("AHMET"), "AHMET'ten");
  assert.equal(isimden("Xyz"), "Xyz'den");
});
