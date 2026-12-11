// depo.js'i tarayıcı yerine sahte (bellekte) bir localStorage ile dener.
// Çalıştırma: source ~/.nvm/nvm.sh && node --test tests/web/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isim_al, isim_kaydet, anahtar_al, anahtar_kaydet, anahtar_sil,
  istaka_anahtari, istaka_al, istaka_kaydet, eski_istakalari_temizle, okunan_al, okunan_kaydet, okunan_sil,
} from "../../okey/sunucu/static/js/depo.js";

// localStorage ile aynı yöntemlere sahip küçük bir sahte depo.
function sahte_depo(baslangic = {}) {
  const veri = new Map(Object.entries(baslangic));
  return {
    get length() { return veri.size; },
    key: (i) => [...veri.keys()][i] ?? null,
    getItem: (a) => (veri.has(a) ? veri.get(a) : null),
    setItem: (a, d) => { veri.set(a, String(d)); },
    removeItem: (a) => { veri.delete(a); },
    anahtarlar: () => [...veri.keys()].sort(),
  };
}

test("isim: kaydedilir ve geri okunur, yoksa boş metin", () => {
  const d = sahte_depo();
  assert.equal(isim_al(d), "");
  isim_kaydet(d, "Ayşe");
  assert.equal(isim_al(d), "Ayşe");
});

test("anahtar: okey_<KOD> adıyla saklanır (deneme sayfasıyla aynı)", () => {
  const d = sahte_depo();
  assert.equal(anahtar_al(d, "KX7P"), null);
  anahtar_kaydet(d, "KX7P", "gizli");
  assert.equal(d.getItem("okey_KX7P"), "gizli");
  assert.equal(anahtar_al(d, "KX7P"), "gizli");
  anahtar_sil(d, "KX7P");
  assert.equal(anahtar_al(d, "KX7P"), null);
});

test("istaka_anahtari: okey_istaka_<KOD>_<oyun>_<el>", () => {
  assert.equal(istaka_anahtari("KX7P", 2, 5), "okey_istaka_KX7P_2_5");
});

test("istaka: dizi olarak kaydedilir ve okunur; bozuk kayıt null döner", () => {
  const d = sahte_depo({ okey_istaka_ABCD_1_1: "{bozuk" });
  const yuvalar = [3, null, 7];
  istaka_kaydet(d, "KX7P", 1, 2, yuvalar);
  assert.deepEqual(istaka_al(d, "KX7P", 1, 2), yuvalar);
  assert.equal(istaka_al(d, "KX7P", 1, 3), null);
  assert.equal(istaka_al(d, "ABCD", 1, 1), null);
});

test("eski_istakalari_temizle: sadece aynı masanın eski el/oyun kayıtlarını siler", () => {
  const d = sahte_depo({
    okey_istaka_KX7P_1_1: "[]",   // aynı masa, eski oyun        -> silinir
    okey_istaka_KX7P_1_9: "[]",   // aynı masa, eski oyun        -> silinir
    okey_istaka_KX7P_2_1: "[]",   // aynı masa, aynı oyun eski el -> silinir
    okey_istaka_KX7P_2_3: "[]",   // şimdiki el                  -> kalır
    okey_istaka_ABCD_1_1: "[]",   // başka masa                  -> kalır
    okey_KX7P: "anahtar",         // oyuncu anahtarı             -> kalır
    okey_isim: "Ali",             // isim                        -> kalır
  });
  eski_istakalari_temizle(d, "KX7P", 2, 3);
  assert.deepEqual(d.anahtarlar(),
    ["okey_KX7P", "okey_isim", "okey_istaka_ABCD_1_1", "okey_istaka_KX7P_2_3"].sort());
});

test("okunan: masa başına son okunan sohbet id'si saklanır; yoksa ya da bozuksa null", () => {
  const d = sahte_depo();
  assert.equal(okunan_al(d, "abcd"), null);
  okunan_kaydet(d, "abcd", 17);
  assert.equal(okunan_al(d, "ABCD"), 17);
  assert.deepEqual(d.anahtarlar(), ["okey_okunan_ABCD"]);
  assert.equal(okunan_al(sahte_depo({ okey_okunan_WXYZ: "bozuk" }), "WXYZ"), null);
});

test("okunan_sil: sadece o masanın okunan kaydını siler", () => {
  const d = sahte_depo({ okey_okunan_ABCD: "4", okey_okunan_WXYZ: "9", okey_ABCD: "t" });
  okunan_sil(d, "abcd");
  assert.deepEqual(d.anahtarlar(), ["okey_ABCD", "okey_okunan_WXYZ"]);
});
