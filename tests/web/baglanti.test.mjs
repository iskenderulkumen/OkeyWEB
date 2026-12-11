// baglanti.js'in saf fonksiyonlarını ve Baglanti sınıfını sahte WebSocket ile dener.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ws_adresi, yeni_mi, yeniden_baglan_mi, bekleme_suresi, Baglanti,
} from "../../okey/sunucu/static/js/baglanti.js";

test("ws_adresi: https sayfada wss kullanır", () => {
  assert.equal(ws_adresi({ protocol: "https:", host: "a.b" }, "KX7P", "t"),
    "wss://a.b/ws/KX7P?token=t");
});

test("ws_adresi: http sayfada ws kullanır, anahtarı kodlar", () => {
  assert.equal(ws_adresi({ protocol: "http:", host: "localhost:8000" }, "ABCD", "a b&c"),
    "ws://localhost:8000/ws/ABCD?token=a%20b%26c");
});

test("yeni_mi: sadece daha büyük sürüm yenidir", () => {
  assert.equal(yeni_mi(5, 6), true);
  assert.equal(yeni_mi(5, 5), false);
  assert.equal(yeni_mi(5, 4), false);
  assert.equal(yeni_mi(-1, 0), true);
});

test("yeniden_baglan_mi: 4000, 4001, 4404 için false, diğerleri true", () => {
  assert.equal(yeniden_baglan_mi(4000), false);
  assert.equal(yeniden_baglan_mi(4001), false);
  assert.equal(yeniden_baglan_mi(4404), false);
  assert.equal(yeniden_baglan_mi(1006), true);
  assert.equal(yeniden_baglan_mi(1000), true);
  assert.equal(yeniden_baglan_mi(1012), true);
});

test("bekleme_suresi: 1000, 2000, 4000, 8000 sonra 8000'de sabit", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 20].map(bekleme_suresi),
    [1000, 2000, 4000, 8000, 8000, 8000, 8000]);
  assert.equal(bekleme_suresi(6), 8000);
});

// --- Baglanti sınıfı: gerçek ağ yerine sahte WebSocket ve sahte zamanlayıcı ---

function sahte_ortam() {
  const soketler = [];
  const bekleyenler = [];
  class SahteSoket {
    constructor(adres) { this.adres = adres; this.giden = []; this.readyState = 0; soketler.push(this); }
    send(veri) { this.giden.push(veri); }
    close() { this.readyState = 3; }
    // Testin sunucu yerine kullandığı yardımcılar:
    ac() { this.readyState = 1; this.onopen?.({}); }
    mesaj(nesne) { this.onmessage?.({ data: JSON.stringify(nesne) }); }
    kapan(kod) { this.readyState = 3; this.onclose?.({ code: kod }); }
  }
  const zamanla = (is, ms) => { bekleyenler.push({ is, ms }); return bekleyenler.length; };
  const iptal = () => {};
  const baglanti = new Baglanti({
    WebSocket: SahteSoket, konum: { protocol: "http:", host: "h" }, zamanla, iptal,
  });
  return { baglanti, soketler, bekleyenler };
}

function kayitci() {
  const olaylar = [];
  return {
    olaylar,
    geri: {
      durum: (d) => olaylar.push(["durum", d.surum]),
      hata: (m) => olaylar.push(["hata", m]),
      kapandi: (k) => olaylar.push(["kapandi", k]),
      durum_degisti: (h) => olaylar.push(["baglanti", h]),
    },
  };
}

test("Baglanti: eski ya da aynı sürümlü durumları yok sayar", () => {
  const { baglanti, soketler } = sahte_ortam();
  const { olaylar, geri } = kayitci();
  baglanti.baglan("ABCD", "t", geri);
  assert.equal(soketler[0].adres, "ws://h/ws/ABCD?token=t");
  soketler[0].ac();
  soketler[0].mesaj({ tip: "durum", durum: { surum: 3 } });
  soketler[0].mesaj({ tip: "durum", durum: { surum: 3 } });
  soketler[0].mesaj({ tip: "durum", durum: { surum: 2 } });
  soketler[0].mesaj({ tip: "durum", durum: { surum: 4 } });
  soketler[0].mesaj({ tip: "hata", mesaj: "Sıra sende değil" });
  assert.deepEqual(olaylar.filter((o) => o[0] !== "baglanti"),
    [["durum", 3], ["durum", 4], ["hata", "Sıra sende değil"]]);
});

test("Baglanti: gonder JSON yollar, açık değilse false döner", () => {
  const { baglanti, soketler } = sahte_ortam();
  baglanti.baglan("ABCD", "t", kayitci().geri);
  assert.equal(baglanti.gonder({ tip: "baslat" }), false);
  soketler[0].ac();
  assert.equal(baglanti.gonder({ tip: "baslat" }), true);
  assert.deepEqual(soketler[0].giden, ['{"tip":"baslat"}']);
});

test("Baglanti: 4404 gelince yeniden denemez, kapandi(4404) çağırır", () => {
  const { baglanti, soketler, bekleyenler } = sahte_ortam();
  const { olaylar, geri } = kayitci();
  baglanti.baglan("ABCD", "t", geri);
  soketler[0].kapan(4404);
  assert.equal(bekleyenler.length, 0);
  assert.deepEqual(olaylar.at(-1), ["kapandi", 4404]);
});

test("Baglanti: beklenmedik kopmada artan aralıkla yeniden bağlanır", () => {
  const { baglanti, soketler, bekleyenler } = sahte_ortam();
  const { olaylar, geri } = kayitci();
  baglanti.baglan("ABCD", "t", geri);
  soketler[0].ac();
  soketler[0].kapan(1006);
  assert.deepEqual(olaylar.at(-1), ["baglanti", "koptu"]);
  assert.equal(bekleyenler[0].ms, 1000);
  bekleyenler[0].is();                 // süre doldu: yeni soket açılır
  assert.equal(soketler.length, 2);
  soketler[1].kapan(1006);             // açılamadan yine koptu
  assert.equal(bekleyenler[1].ms, 2000);
  bekleyenler[1].is();
  soketler[2].ac();
  assert.deepEqual(olaylar.at(-1), ["baglanti", "bagli"]);
  soketler[2].mesaj({ tip: "durum", durum: { surum: 1 } });   // ilk durum geldi: sayaç sıfırlanır
  soketler[2].kapan(1006);
  assert.equal(bekleyenler[2].ms, 1000);
});

test("Baglanti: açılıp durum gelmeden kapanan bağlantıda bekleme yine uzar", () => {
  const { baglanti, soketler, bekleyenler } = sahte_ortam();
  baglanti.baglan("ABCD", "t", kayitci().geri);
  soketler[0].ac();
  soketler[0].kapan(1006);
  assert.equal(bekleyenler[0].ms, 1000);
  bekleyenler[0].is();
  soketler[1].ac();                    // açıldı ama hiç durum gelmedi
  soketler[1].kapan(1006);
  assert.equal(bekleyenler[1].ms, 2000);
  bekleyenler[1].is();
  soketler[2].ac();
  soketler[2].kapan(1006);
  assert.equal(bekleyenler[2].ms, 4000);
});

test("Baglanti: yeni baglan() sürüm süzgecini sıfırlar", () => {
  const { baglanti, soketler } = sahte_ortam();
  const { olaylar, geri } = kayitci();
  baglanti.baglan("AAAA", "t", geri);
  soketler[0].ac();
  soketler[0].mesaj({ tip: "durum", durum: { surum: 5 } });
  baglanti.baglan("BBBB", "u", geri);
  soketler[1].ac();
  soketler[1].mesaj({ tip: "durum", durum: { surum: 1 } });
  assert.deepEqual(olaylar.filter((o) => o[0] === "durum"), [["durum", 5], ["durum", 1]]);
});

test("Baglanti: kapat() sonrası kopma yeniden bağlanmaz", () => {
  const { baglanti, soketler, bekleyenler } = sahte_ortam();
  baglanti.baglan("ABCD", "t", kayitci().geri);
  soketler[0].ac();
  baglanti.kapat();
  soketler[0].kapan(1000);
  assert.equal(bekleyenler.length, 0);
});
