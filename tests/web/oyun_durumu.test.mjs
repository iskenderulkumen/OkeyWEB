// Oyun ekranının saf fonksiyonlarını dener: o an hangi düğmeler basılabilir (aktif_dugmeler),
// alttaki durum yazısı (durum_yazisi), "Ayşe'den al" etiketindeki ek (isimden), sürüklenen taşın
// bırakıldığı yer (birakma_hedefi), "Aç" / "Çift aç" istekleri, işleme yönü ve atış onayı. Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aktif_dugmeler, durum_yazisi, isimden, birakma_hedefi, ac_istegi, cift_ac_istegi, atis_onayi, isle_konumlari,
  atis_karari, el_anahtari, hamle_anahtari,
} from "../../okey/sunucu/static/js/oyun_durumu.js";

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

test("durum_yazisi: yandan aldığım taş bekliyorsa onu kullanmam ya da geri bırakmam söylenir", () => {
  const d = durum({ el: { asama: "at", yandan_alinan: 12 } });
  assert.equal(durum_yazisi(d), "Sıra sende - yandan aldığın taşı kullan ya da geri bırak");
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

// --- birakma_hedefi (sürüklenen taş nereye bırakıldı?) ---

// İki yuva yan yana, atma alanı sağda.
const ALANLAR = [
  { tur: "yuva", no: 0, left: 0, top: 0, right: 40, bottom: 50 },
  { tur: "yuva", no: 1, left: 44, top: 0, right: 84, bottom: 50 },
  { tur: "at", left: 300, top: 0, right: 360, bottom: 60 },
];

test("birakma_hedefi: yuvanın içine bırakılan taş o yuvaya gider", () => {
  assert.deepEqual(birakma_hedefi({ x: 60, y: 25 }, ALANLAR), { tur: "yuva", no: 1 });
  assert.deepEqual(birakma_hedefi({ x: 0, y: 0 }, ALANLAR), { tur: "yuva", no: 0 });   // kenar da içeride
});

test("birakma_hedefi: atma alanına bırakılan taş atılır", () => {
  assert.deepEqual(birakma_hedefi({ x: 330, y: 59 }, ALANLAR), { tur: "at" });
});

test("birakma_hedefi: hiçbir alanın içinde değilse null (taş yerine döner)", () => {
  assert.equal(birakma_hedefi({ x: 200, y: 25 }, ALANLAR), null);
  assert.equal(birakma_hedefi({ x: 20, y: 51 }, ALANLAR), null);
  assert.equal(birakma_hedefi({ x: 20, y: 25 }, []), null);
});

// --- ac_istegi / cift_ac_istegi ---

const OKEY = { r: "sari", s: 8 };
// Istaka: [k5 k6 k7] boş [m9 s9 si9] boş [k1 m4] boş ... alt sırada [k10 k11 sari8(okey)]
function istaka_yap(yerler) {
  const yuvalar = new Array(30).fill(null);
  for (const [no, k] of Object.entries(yerler)) yuvalar[Number(no)] = k;
  return yuvalar;
}
const TASLAR = new Map([
  [1, tas(1, "kirmizi", 5)], [2, tas(2, "kirmizi", 6)], [3, tas(3, "kirmizi", 7)],
  [4, tas(4, "mavi", 9)], [5, tas(5, "sari", 9)], [6, tas(6, "siyah", 9)],
  [7, tas(7, "kirmizi", 1)], [8, tas(8, "mavi", 4)],
  [9, tas(9, "kirmizi", 10)], [10, tas(10, "kirmizi", 11)], [11, tas(11, "sari", 8)],
]);

test("ac_istegi: geçerli görünen grupları sırayla yollar, yaklaşık toplamı hesaplar", () => {
  const yuvalar = istaka_yap({ 0: 1, 1: 2, 2: 3, 4: 4, 5: 5, 6: 6, 8: 7, 9: 8, 15: 9, 16: 10, 17: 11 });
  const istek = ac_istegi(yuvalar, TASLAR, OKEY);
  // [k1 m4] per değil: yollanmaz (açılmayacak artan taşlar). Okey 12 yerine sayılır: 10+11+12.
  assert.deepEqual(istek.perler, [[1, 2, 3], [4, 5, 6], [9, 10, 11]]);
  assert.equal(istek.toplam, 18 + 27 + 33);
});

test("ac_istegi: düz nesne harita da olur; per yoksa boş liste ve 0", () => {
  const yuvalar = istaka_yap({ 0: 7, 1: 8 });
  const istek = ac_istegi(yuvalar, Object.fromEntries(TASLAR), OKEY);
  assert.deepEqual(istek, { perler: [], toplam: 0 });
});

test("cift_ac_istegi: iki taşlı grupları çift olarak yollar, artan taşlar yollanmaz", () => {
  const yuvalar = istaka_yap({ 0: 1, 1: 2, 3: 4, 4: 5, 6: 7, 7: 8, 8: 9 });
  assert.deepEqual(cift_ac_istegi(yuvalar), { ciftler: [[1, 2], [4, 5]], hatali: false });
});

test("cift_ac_istegi: iki taşlı hiç grup yoksa hatali", () => {
  const yuvalar = istaka_yap({ 0: 1, 1: 2, 2: 3, 4: 4 });
  assert.deepEqual(cift_ac_istegi(yuvalar), { ciftler: [], hatali: true });
});

// --- isle_konumlari (yerdeki pere başa mı sona mı?) ---

test("isle_konumlari: serinin iki ucuna da uyuyorsa ikisi, birine uyuyorsa o, hiçbirine uymuyorsa boş", () => {
  const seri = { tur: "seri", taslar: [tas(20, "mavi", 4), tas(21, "mavi", 5), tas(22, "mavi", 6)] };
  assert.deepEqual(isle_konumlari(seri, tas(30, "mavi", 3), OKEY), ["bas"]);
  assert.deepEqual(isle_konumlari(seri, tas(30, "mavi", 7), OKEY), ["son"]);
  assert.deepEqual(isle_konumlari(seri, tas(30, "mavi", 9), OKEY), []);
  // Okey iki uca da uyar.
  assert.deepEqual(isle_konumlari(seri, tas(30, "sari", 8), OKEY), ["bas", "son"]);
});

test("isle_konumlari: grupta yön yok, sadece 'son'", () => {
  const grup = { tur: "grup", taslar: [tas(20, "mavi", 4), tas(21, "sari", 4), tas(22, "siyah", 4)] };
  assert.deepEqual(isle_konumlari(grup, tas(30, "kirmizi", 4), OKEY), ["son"]);
  assert.deepEqual(isle_konumlari(grup, tas(30, "kirmizi", 5), OKEY), []);
});

// --- atis_onayi ---

function atma_durumu(elim, yer_perler = []) {
  return durum({ el: { asama: "at", elim, yer_perler } });
}
const YER_SERI = { tur: "seri", sahip: 1, taslar: [tas(20, "mavi", 4), tas(21, "mavi", 5), tas(22, "mavi", 6)] };

test("atis_onayi: eli bitiren son taş için onay sorulmaz (okey ya da işlek olsa bile)", () => {
  const okey_tasi = tas(40, "sari", 8);
  assert.equal(atis_onayi(okey_tasi, atma_durumu([okey_tasi], [YER_SERI])), null);
});

test("atis_onayi: okey atarken uyarır", () => {
  const okey_tasi = tas(40, "sari", 8);
  const d = atma_durumu([okey_tasi, tas(41, "kirmizi", 2)]);
  assert.equal(atis_onayi(okey_tasi, d), "Okey atarsan 101 ceza. Yine de at?");
});

test("atis_onayi: işlek taşı atarken uyarır", () => {
  const islek = tas(41, "mavi", 7);
  const d = atma_durumu([islek, tas(42, "kirmizi", 2)], [YER_SERI]);
  assert.equal(atis_onayi(islek, d), "Bu taş işlek, 101 ceza. Yine de at?");
});

test("atis_onayi: sıradan taşta onay yok", () => {
  const siradan = tas(42, "kirmizi", 2);
  const d = atma_durumu([siradan, tas(41, "mavi", 7)], [YER_SERI]);
  assert.equal(atis_onayi(siradan, d), null);
});

// --- atis_karari (bu atış gönderilsin mi, onay sorulsun mu?) ---

test("atis_karari: çekme aşamasındaysam gönderilmez, 'Önce taş çek' denir", () => {
  const t = tas(41, "mavi", 7);
  const d = durum({ el: { asama: "cek", elim: [t, tas(42, "kirmizi", 2)], yer_perler: [YER_SERI] } });
  assert.deepEqual(atis_karari(t, d), { gonder: false, ipucu: "Önce taş çek" });
});

test("atis_karari: yandan aldığım taş bekliyorsa gönderilmez", () => {
  const t = tas(42, "kirmizi", 2);
  const d = durum({ el: { asama: "at", elim: [t, tas(41, "mavi", 7)], yer_perler: [], yandan_alinan: 41 } });
  assert.deepEqual(atis_karari(t, d), { gonder: false, ipucu: "Önce yandan aldığın taşı kullan ya da geri bırak" });
});

test("atis_karari: sıra bende değilse gönderilmez", () => {
  const t = tas(42, "kirmizi", 2);
  const d = durum({ el: { sira: 1, asama: "at", elim: [t, tas(41, "mavi", 7)], yer_perler: [] } });
  assert.deepEqual(atis_karari(t, d), { gonder: false, ipucu: "Sıra sende değil" });
});

test("atis_karari: atabiliyorsam gönderilir; işlek ya da okeyse soru da gelir", () => {
  const islek = tas(41, "mavi", 7);
  const siradan = tas(42, "kirmizi", 2);
  const d = atma_durumu([islek, siradan], [YER_SERI]);
  assert.deepEqual(atis_karari(islek, d), { gonder: true, soru: "Bu taş işlek, 101 ceza. Yine de at?" });
  assert.deepEqual(atis_karari(siradan, d), { gonder: true, soru: null });
});

// --- el_anahtari / hamle_anahtari (yeni el ya da sıra değişti mi?) ---

test("el_anahtari: masa, oyun ve el numarasından oluşur; el değişince değişir", () => {
  const d = { ...durum(), oyun_no: 1, el_no: 2 };
  assert.equal(el_anahtari(d), "ABCD 1 2");
  assert.notEqual(el_anahtari({ ...d, el_no: 3 }), el_anahtari(d));
});

test("hamle_anahtari: aynı el ve aynı sırada aynı; sıra ya da el değişince farklı; el yoksa null", () => {
  const d = { ...durum({ el: { asama: "at" } }), oyun_no: 1, el_no: 2 };
  const ayni = { ...durum({ el: { asama: "cek" } }), oyun_no: 1, el_no: 2 };
  assert.equal(hamle_anahtari(d), hamle_anahtari(ayni));
  assert.notEqual(hamle_anahtari({ ...d, el: { ...d.el, sira: 1 } }), hamle_anahtari(d));
  assert.notEqual(hamle_anahtari({ ...d, el_no: 3 }), hamle_anahtari(d));
  assert.equal(hamle_anahtari({ ...d, el: null }), null);
});
