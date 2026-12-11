// Tarayıcı deposu (localStorage) yardımcıları: oyuncunun ismi, masa anahtarları, ıstaka dizilimi
// ve sohbette son okunan mesaj.
// Her fonksiyon depoyu parametre olarak alır; böylece testte gerçek tarayıcı yerine sahte bir depo
// verilebilir. Sayfada bu parametreye "localStorage" geçilir.

const ISIM_ANAHTARI = "okey_isim";
const ISTAKA_ON_EKI = "okey_istaka_";

// Depo bazı tarayıcılarda (gizli sekme, dolu depo) hata fırlatabilir.
// Kaydedememek oyunu bozmasın diye yazma işlemleri bu sarmalayıcıdan geçer.
function guvenli_yaz(depo, anahtar, deger) {
  try {
    depo.setItem(anahtar, deger);
  } catch {
    // Kaydedilemedi: sadece bu bilgi hatırlanmaz, oyun devam eder.
  }
}

// --- İsim ---

export function isim_al(depo) {
  return depo.getItem(ISIM_ANAHTARI) ?? "";
}

export function isim_kaydet(depo, isim) {
  guvenli_yaz(depo, ISIM_ANAHTARI, isim);
}

// --- Masa anahtarı (sunucunun verdiği token) ---
// Ad "okey_<KOD>": eski deneme sayfasıyla aynı, iki sayfa aynı kaydı kullanır.

function anahtar_adi(kod) {
  return "okey_" + String(kod).toUpperCase();
}

export function anahtar_al(depo, kod) {
  return depo.getItem(anahtar_adi(kod));
}

export function anahtar_kaydet(depo, kod, token) {
  guvenli_yaz(depo, anahtar_adi(kod), token);
}

export function anahtar_sil(depo, kod) {
  depo.removeItem(anahtar_adi(kod));
}

// --- Istaka dizilimi (hangi taş hangi yuvada) ---
// Masa kodu + oyun no + el no ile saklanır: yeni elde eski dizilim kullanılmaz.

export function istaka_anahtari(kod, oyun_no, el_no) {
  return ISTAKA_ON_EKI + String(kod).toUpperCase() + "_" + oyun_no + "_" + el_no;
}

export function istaka_al(depo, kod, oyun_no, el_no) {
  const ham = depo.getItem(istaka_anahtari(kod, oyun_no, el_no));
  if (ham === null) return null;
  try {
    const yuvalar = JSON.parse(ham);
    return Array.isArray(yuvalar) ? yuvalar : null;
  } catch {
    return null;   // bozuk kayıt: yokmuş gibi davran
  }
}

export function istaka_kaydet(depo, kod, oyun_no, el_no, yuvalar) {
  guvenli_yaz(depo, istaka_anahtari(kod, oyun_no, el_no), JSON.stringify(yuvalar));
}

// Aynı masanın şimdiki elden daha eski (önceki oyun ya da aynı oyunun önceki eli) kayıtlarını siler.
// Başka masaların kayıtlarına ve isim/anahtar kayıtlarına dokunmaz.
export function eski_istakalari_temizle(depo, kod, oyun_no, el_no) {
  const on_ek = ISTAKA_ON_EKI + String(kod).toUpperCase() + "_";
  const silinecekler = [];
  // Önce listeyi topla, sonra sil: silerken sıra numaraları kaymasın.
  for (let i = 0; i < depo.length; i++) {
    const anahtar = depo.key(i);
    if (!anahtar || !anahtar.startsWith(on_ek)) continue;
    const [oyun, el] = anahtar.slice(on_ek.length).split("_").map(Number);
    const daha_eski = oyun < oyun_no || (oyun === oyun_no && el < el_no);
    if (daha_eski) silinecekler.push(anahtar);
  }
  silinecekler.forEach((anahtar) => depo.removeItem(anahtar));
}

// --- Sohbet: son okunan mesajın id'si (masa başına) ---
// Sayfa yenilenince eski mesajlar yeniden "okunmamış" görünmesin diye saklanır.

function okunan_adi(kod) {
  return "okey_okunan_" + String(kod).toUpperCase();
}

export function okunan_al(depo, kod) {
  const sayi = Number.parseInt(depo.getItem(okunan_adi(kod)) ?? "", 10);
  return Number.isFinite(sayi) ? sayi : null;
}

export function okunan_kaydet(depo, kod, id) {
  guvenli_yaz(depo, okunan_adi(kod), String(id));
}

// Masa anahtarı geçersiz olunca (çıkarıldın / masa yok) o masanın okunan kaydı da silinir.
export function okunan_sil(depo, kod) {
  depo.removeItem(okunan_adi(kod));
}
