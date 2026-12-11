// Bekleme odasının saf fonksiyonlarını dener: koltuk kartlarındaki düğmeler, "Başlat" durumu,
// avatar baş harfleri ve el sayısı sınırı. Tarayıcı gerekmez.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lobi_eylemleri, baslat_durumu, bas_harfler, el_sayisi_sinirla, lobi_yeri, el_secici_mantigi,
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

// --- El sayısı seçicinin karar mantığı (DOM'suz; zamanlayıcı elle ilerletilir) ---

// Sahte zamanlayıcı: ilerle(ms) ile zaman geçer, süresi dolan işler çalışır.
function sahte_saat() {
  let simdi = 0;
  let sayac = 0;
  const isler = new Map();
  return {
    zamanla: (fn, ms) => { isler.set(++sayac, { fn, zaman: simdi + ms }); return sayac; },
    iptal: (no) => { isler.delete(no); },
    ilerle(ms) {
      simdi += ms;
      for (const [no, is] of [...isler].sort((a, b) => a[1].zaman - b[1].zaman)) {
        if (is.zaman <= simdi && isler.has(no)) { isler.delete(no); is.fn(); }
      }
    },
  };
}

function secici_hazirla(sunucu = 3) {
  const saat = sahte_saat();
  const giden = [];
  const cizilen = [];
  const m = el_secici_mantigi({
    gonder: (n) => giden.push(n), ciz: (n) => cizilen.push(n), zamanla: saat.zamanla, iptal: saat.iptal,
  });
  m.guncelle(sunucu, true);
  return { m, saat, giden, cizilen };
}

test("seçici: hızlı basışlarda 250 ms sonra sadece son değer gider", () => {
  const { m, saat, giden } = secici_hazirla(3);
  m.sec(4); saat.ilerle(100); m.sec(5); saat.ilerle(100); m.sec(6);
  assert.deepEqual(giden, []);
  assert.equal(m.gosterilen(), 6);
  saat.ilerle(250);
  assert.deepEqual(giden, [6]);
});

test("seçici: bekleyen değer varken gelen durum ekrandakini ezmez", () => {
  const { m, saat } = secici_hazirla(3);
  m.sec(7);
  m.guncelle(3, true);                // eski değerli durum (ör. biri katıldı)
  assert.equal(m.gosterilen(), 7);
  saat.ilerle(250);                   // gönderildi, cevap bekleniyor
  m.guncelle(3, true);
  assert.equal(m.gosterilen(), 7);
});

test("seçici: sunucu aynı değeri döndürünce bekleme biter, sonra sunucu değeri gösterilir", () => {
  const { m, saat } = secici_hazirla(3);
  m.sec(7); saat.ilerle(250);
  m.guncelle(7, true);                // yankı geldi
  m.guncelle(9, true);                // başkası (devir sonrası yönetici) değiştirdi
  assert.equal(m.gosterilen(), 9);
});

test("seçici: cevap gelmezse 1.5 sn sonra sunucu değerine döner", () => {
  const { m, saat } = secici_hazirla(3);
  m.sec(7); saat.ilerle(250);
  saat.ilerle(1500);
  assert.equal(m.gosterilen(), 3);
});

test("seçici: geri dönüş, kullanıcı yeniden basıyorsa yapılmaz", () => {
  const { m, saat, giden } = secici_hazirla(3);
  m.sec(7); saat.ilerle(250);         // 7 gönderildi
  saat.ilerle(1400);
  m.sec(8);                           // yeni basış, gönderim bekliyor
  saat.ilerle(150);                   // 7'nin geri dönüş süresi doldu
  assert.equal(m.gosterilen(), 8);
  saat.ilerle(100);
  assert.deepEqual(giden, [7, 8]);
});

test("seçici: hemen_gonder bekleyen son değeri hemen yollar, iki kez yollamaz", () => {
  const { m, saat, giden } = secici_hazirla(3);
  m.sec(4); m.sec(5);
  m.hemen_gonder();
  assert.deepEqual(giden, [5]);
  saat.ilerle(500);
  m.hemen_gonder();
  assert.deepEqual(giden, [5]);
});

test("seçici: değer sunucudakiyle aynıysa gönderilmez", () => {
  const { m, saat, giden } = secici_hazirla(3);
  m.sec(4); m.sec(3);
  saat.ilerle(300);
  assert.deepEqual(giden, []);
});

test("seçici: değiştirme yetkisi gidince bekleyen gönderim iptal, sunucu değeri gösterilir", () => {
  const { m, saat, giden } = secici_hazirla(3);
  m.sec(6);
  m.guncelle(3, false);               // yöneticilik gitti / oyun başladı
  saat.ilerle(500);
  assert.deepEqual(giden, []);
  assert.equal(m.gosterilen(), 3);
  m.sec(9);                           // yetkisiz seçim yok sayılır
  assert.equal(m.gosterilen(), 3);
});

test("seçici: 1-50 sınırı", () => {
  const { m } = secici_hazirla(50);
  m.sec(51);
  assert.equal(m.gosterilen(), 50);
  m.sec(0);
  assert.equal(m.gosterilen(), 1);
});
