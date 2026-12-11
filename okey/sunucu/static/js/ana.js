// Sayfanın giriş noktası: ana sayfayı kurar, masaya bağlanır ve gelen her durumu doğru ekrana dağıtır.
// Masanın aşaması "lobi" ise bekleme odası, "oyun / el_sonu / bitti" ise oyun ekranı gösterilir.
// Bağlantı şeridi, kısa bildirimler ve "başka sekmede açıldı" uyarısı da buradan yönetilir.
// Sohbet / puan tablosu panelleri ve tepki balonları js/paneller.js'tedir; her durum ona da verilir.

import { Baglanti, masa_ac, masaya_katil } from "./baglanti.js";
import * as depo from "./depo.js";
import { ana_ekrani_kur } from "./ekran_ana.js";
import { lobi_ekrani_kur } from "./ekran_lobi.js";
import { oyun_ekrani_kur } from "./ekran_oyun.js";
import { tumunu_iptal } from "./animasyon.js";
import { paneller_kur, gorunen_alani_izle } from "./paneller.js";

const $ = (id) => document.getElementById(id);

// Tarayıcı deposu; erişilemezse (ör. gizli mod kısıtı) sadece bellekte tutan yedek kullanılır.
function yerel_depo_bul() {
  try {
    const d = window.localStorage;
    d.getItem("okey_isim");
    return d;
  } catch {
    const veri = new Map();
    return {
      get length() { return veri.size; },
      key: (i) => [...veri.keys()][i] ?? null,
      getItem: (a) => (veri.has(a) ? veri.get(a) : null),
      setItem: (a, d) => veri.set(a, String(d)),
      removeItem: (a) => veri.delete(a),
    };
  }
}

const yerel = yerel_depo_bul();
const baglanti = new Baglanti();
let masa = null;            // bağlı olunan masa: { kod, token }
let son_durum = null;       // sunucudan gelen en son durum

// --- Ekranlar arası geçiş ---

// Aşamaya göre hangi bölüm gösterilecek.
function asama_ekrani(asama) {
  return asama === "lobi" ? "lobi" : "oyun";
}

// Bir bölümü gösterir, diğerlerini gizler. Geçişin kendisi CSS'te (.ekran / .ekran.etkin).
// Gizli bölümler "inert" olur: içlerine dokunulamaz, klavyeyle de gidilemez.
// Oyun ekranından çıkılınca süren taş animasyonları (ve uçan kopyaları) hemen bitirilir.
function ekran_goster(ad) {
  if (ad !== "oyun") tumunu_iptal();
  for (const bolum of document.querySelectorAll(".ekran")) {
    const etkin = bolum.id === ad;
    bolum.classList.toggle("etkin", etkin);
    bolum.inert = !etkin;
  }
}

// Bölümleri dolduran çiziciler. İkisi de dosyanın aşağısında, ekranlar kurulunca atanır.
// "oyun" çizicisi oyun, el sonu ve oyun bitti aşamalarının hepsini çizer.
const CIZICILER = {
  lobi: null,
  oyun: null,
};

// --- Bağlantı şeridi, bildirim, uyarı ---

function serit_goster(gorunur) {
  $("serit").classList.toggle("gorunur", gorunur);
}

// tur: "hata" (kırmızı, sunucu hataları) ya da "bilgi" (yeşil, ör. "Link kopyalandı").
let bildirim_zamanlayici = null;
function bildirim_goster(metin, tur = "hata") {
  const kutu = $("bildirim");
  kutu.textContent = metin;
  kutu.classList.toggle("bilgi", tur === "bilgi");
  kutu.setAttribute("role", tur === "bilgi" ? "status" : "alert");
  kutu.classList.add("gorunur");
  clearTimeout(bildirim_zamanlayici);
  bildirim_zamanlayici = setTimeout(() => kutu.classList.remove("gorunur"), 3000);
}

// Ekranın üstünde metin + düğmeli uyarı kutusu açar.
// vazgec_var: true ise yanında "Vazgeç" de çıkar (onay sorarken); Esc ve boşluğa dokunmak da vazgeçer.
// tehlike: true ise düğme kırmızımsı olur (ör. "Çıkar").
function uyari_goster(metin, dugme_yazisi, tiklaninca, { vazgec_var = false, tehlike = false } = {}) {
  $("uyari-metin").textContent = metin;
  const dugme = $("uyari-dugme");
  dugme.textContent = dugme_yazisi;
  dugme.className = tehlike ? "dugme tehlike" : "dugme ana";
  dugme.onclick = () => {
    uyari_kapat();
    tiklaninca();
  };
  $("uyari-vazgec").hidden = !vazgec_var;
  $("uyari").dataset.vazgecilir = vazgec_var ? "evet" : "";
  $("uyari").dataset.onay = "";
  $("uyari").classList.add("gorunur");
  // Uyarı açıkken arkadaki uygulamaya (ve açık yan panele) dokunulamasın, klavyeyle de gidilemesin.
  $("uygulama").inert = true;
  document.querySelectorAll(".yan-panel.acik").forEach((panel) => { panel.inert = true; });
  // Onay sorarken odak "Vazgeç"te durur: yanlışlıkla Enter'a basmak kimseyi çıkarmasın.
  (vazgec_var ? $("uyari-vazgec") : dugme).focus();
}

// Yan panel açıksa uygulama inert kalır (panel kapanınca açılır); panel yeniden kullanılabilir olur.
function uyari_kapat() {
  $("uyari").classList.remove("gorunur");
  const acik_panel = document.querySelector(".yan-panel.acik");
  if (acik_panel) acik_panel.inert = false;
  $("uygulama").inert = Boolean(acik_panel);
}

// "Emin misin?" kutusu: evet_yazisi düğmesine basılırsa evet_ise çalışır, "Vazgeç" kapatır.
// tehlike: false verilirse düğme kırmızı değil yeşil olur (ör. "Aç" önizlemesi).
// Dönen numara onay_kapat'a verilir: soru artık geçersizse (ör. yeni el başladı) kapatmak için.
let onay_no = 0;
function onay_sor(metin, evet_yazisi, evet_ise, { tehlike = true } = {}) {
  onay_no += 1;
  uyari_goster(metin, evet_yazisi, evet_ise, { vazgec_var: true, tehlike });
  $("uyari").dataset.onay = String(onay_no);
  return onay_no;
}

// Sadece o numaralı soru hâlâ açıksa kapatır (sonradan açılmış başka bir kutuya dokunmaz).
function onay_kapat(no) {
  const kutu = $("uyari");
  if (kutu.classList.contains("gorunur") && kutu.dataset.onay === String(no)) uyari_kapat();
}

// Vazgeçilebilir kutuyu kapatma yolları: "Vazgeç", kutunun dışına dokunmak ve Esc.
function vazgecilebilirse_kapat() {
  if ($("uyari").dataset.vazgecilir === "evet") uyari_kapat();
}
$("uyari-vazgec").addEventListener("click", uyari_kapat);
$("uyari").addEventListener("click", (olay) => {
  if (olay.target === $("uyari")) vazgecilebilirse_kapat();
});
document.addEventListener("keydown", (olay) => {
  if (olay.key === "Escape" && $("uyari").classList.contains("gorunur")) vazgecilebilirse_kapat();
});

// --- Masaya bağlanma ---

function masaya_baglan(kod, token) {
  masa = { kod, token };
  history.replaceState(null, "", "/m/" + kod);
  baglanti.baglan(kod, token, {
    durum: durum_geldi,
    hata: hata_geldi,
    kapandi: kalici_kapanis,
    durum_degisti: (hal) => {
      serit_goster(hal === "koptu");
      if (hal === "bagli") paneller.baglandi();
    },
  });
}

// Sunucu bir isteği reddetti: üstte bildirim; oyun ekranındaysak ilgili taş/düğme de sallanır.
function hata_geldi(mesaj) {
  bildirim_goster(mesaj);
  if (son_durum && asama_ekrani(son_durum.asama) === "oyun") oyun.hata_geldi();
}

function durum_geldi(durum) {
  son_durum = durum;
  serit_goster(false);
  const ad = asama_ekrani(durum.asama);
  CIZICILER[ad](durum);
  ekran_goster(ad);
  paneller.ciz(durum);     // ekran çizildikten sonra: balonlar avatarların yeni yerine konur
}

// Sunucu bağlantıyı bilerek kapattı: yeniden denenmez, nedeni söylenir.
function kalici_kapanis(kapanis_kodu) {
  serit_goster(false);
  if (kapanis_kodu === 4000) {
    // Aynı oyuncu başka sekmede açtı. "Burada devam et" bu sekmeyi yeniden geçerli yapar
    // (bu kez öbür sekme 4000 alır).
    uyari_goster("Bu masa başka bir sekmede açıldı", "Burada devam et",
      () => masaya_baglan(masa.kod, masa.token));
    return;
  }
  // 4404 (masa ya da anahtar geçersiz) ve 4001 (çıkarıldın): anahtar artık işe yaramaz.
  depo.anahtar_sil(yerel, masa.kod);
  depo.okunan_sil(yerel, masa.kod);
  const mesaj = kapanis_kodu === 4001 ? "Masadan çıkarıldın" : "Masa bulunamadı, yeni masa açabilirsin";
  ana_sayfaya_don(mesaj, masa.kod);
}

// Masadan tamamen çıkılır: açık uyarı/onay kutusu kapanır, oyunun geri sayımı durur.
function ana_sayfaya_don(mesaj, kod) {
  if ($("uyari").classList.contains("gorunur")) uyari_kapat();
  oyun.durdur();
  paneller.sifirla();
  masa = null;
  son_durum = null;
  history.replaceState(null, "", "/");
  ana.mod_ayarla("normal", { kod });
  ana.mesaj_goster(mesaj, true);
  ekran_goster("ana");
}

// Masa açma / katılma başarılı olunca: ismi ve anahtarı hatırla, bağlan.
function giris_tamam(isim, cevap) {
  depo.isim_kaydet(yerel, isim);
  depo.anahtar_kaydet(yerel, cevap.kod, cevap.token);
  ana.mod_ayarla("baglaniyor");
  masaya_baglan(cevap.kod, cevap.token);
}

const ana = ana_ekrani_kur({
  masa_ac: async (isim) => giris_tamam(isim, await masa_ac(isim)),
  katil: async (kod, isim) => giris_tamam(isim, await masaya_katil(kod, isim)),
  yeni_masa: () => history.replaceState(null, "", "/"),
  // Bağlanırken vazgeçildi: bağlantıyı (ve yeniden denemeleri) bitir, ana sayfada kal.
  // Kayıtlı anahtar silinmez: aynı linke sonra tekrar girilebilir.
  vazgec: () => {
    baglanti.kapat();
    serit_goster(false);
    paneller.sifirla();
    const kod = masa?.kod;
    masa = null;
    son_durum = null;
    history.replaceState(null, "", "/");
    ana.mod_ayarla("normal", { kod });
  },
}, { isim: depo.isim_al(yerel) });

// Bekleme odası: mesajları bağlantıdan yollar, bildirim ve onay kutusunu buradan kullanır.
const lobi = lobi_ekrani_kur({
  gonder: (mesaj) => baglanti.gonder(mesaj),
  bildirim: bildirim_goster,
  onay_sor,
});
CIZICILER.lobi = (d) => lobi.ciz(d);

// Oyun masası: ıstaka dizilimini tarayıcı deposunda saklar (yenilemede korunur).
const oyun = oyun_ekrani_kur({
  depo: yerel,
  gonder: (mesaj) => baglanti.gonder(mesaj),
  bildirim: bildirim_goster,
  onay_sor,
  onay_kapat,
});
CIZICILER.oyun = (d) => oyun.ciz(d);

// Sohbet, puan tablosu ve tepki balonları. Balon, durumun aşamasına göre bekleme odasındaki ya da
// oyun masasındaki avatarın yanına konur.
const paneller = paneller_kur({
  depo: yerel,
  gonder: (mesaj) => baglanti.gonder(mesaj),
  bildirim: bildirim_goster,
  balon_yeri: (koltuk) => {
    if (!son_durum) return null;
    return asama_ekrani(son_durum.asama) === "lobi" ? lobi.balon_yeri(koltuk) : oyun.balon_yeri(koltuk);
  },
});
gorunen_alani_izle();

// --- Açılış: adres /m/KOD mu? ---

function baslangic() {
  const eslesme = location.pathname.match(/^\/m\/([^/]+)\/?$/);
  if (!eslesme) {
    ana.mod_ayarla("normal");
    return;
  }
  // Bozuk bir adres (ör. "/m/%E0") çözülemezse hata vermek yerine normal ana sayfa açılır.
  let kod;
  try {
    kod = decodeURIComponent(eslesme[1]).trim().toUpperCase();
  } catch {
    history.replaceState(null, "", "/");
    ana.mod_ayarla("normal");
    return;
  }
  const token = depo.anahtar_al(yerel, kod);
  if (token) {
    // Bu tarayıcıda bu masanın anahtarı var: isim sormadan doğrudan bağlan.
    ana.mod_ayarla("baglaniyor", { kod });
    masaya_baglan(kod, token);
  } else {
    // Davet linkiyle gelindi: isim yazıp "Katıl".
    ana.mod_ayarla("davet", { kod });
  }
}

baslangic();
