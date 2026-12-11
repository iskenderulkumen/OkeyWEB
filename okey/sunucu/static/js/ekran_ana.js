// Ana sayfa ekranı: isim kutusu, "Masa aç", kod kutusu + "Katıl" ve davet linkiyle gelenler için "Katıl".
// Bu dosya sadece formu yönetir; sunucuya istek atma ve bağlanma işini ana.js'e (verilen fonksiyonlara) bırakır.
// Kartın üç hali var: "normal", "davet" (/m/KOD ile gelindi) ve "baglaniyor".

import { tas_ogesi } from "./taslar.js";

const $ = (id) => document.getElementById(id);

// Vitrindeki dört taş: dört renk 7, siyah 7 okey (parlıyor).
function vitrin_taslarini_ciz() {
  const okey = { r: "siyah", s: 7 };
  const kutu = $("ana-taslar");
  kutu.replaceChildren(
    ...["kirmizi", "sari", "mavi", "siyah"].map((r, i) => tas_ogesi({ k: i, r, s: 7 }, { okey })),
  );
}

// Kodu sunucunun beklediği biçime getirir: boşluksuz, büyük harf.
function kod_temizle(metin) {
  return metin.replace(/\s+/g, "").toUpperCase();
}

// eylemler: { masa_ac(isim), katil(kod, isim), yeni_masa(), vazgec() } -> hepsi Promise döner (ya da hiçbir şey).
// Geri dönen nesneyle ana.js kartın halini ve mesajını değiştirir.
export function ana_ekrani_kur(eylemler, { isim = "" } = {}) {
  const kart = $("ana-kart");
  const isim_kutusu = $("ana-isim");
  const kod_kutusu = $("ana-kod");
  const mesaj = $("ana-mesaj");
  let davet_kodu = null;
  let mesgul = false;

  vitrin_taslarini_ciz();
  isim_kutusu.value = isim;

  function mesaj_goster(metin, hata = false) {
    mesaj.textContent = metin || "";
    mesaj.classList.toggle("hata", hata);
    // Hata mesajı kısa bir sallanmayla dikkat çeker (animasyonu baştan başlatmak için sınıfı yenile).
    mesaj.classList.remove("goster");
    if (metin && hata) {
      void mesaj.offsetWidth;
      mesaj.classList.add("goster");
    }
  }

  function mod_ayarla(mod, { kod = null } = {}) {
    kart.dataset.mod = mod;
    if (mod === "davet") davet_kodu = kod;
    if (mod === "normal") davet_kodu = null;
    if (kod && mod !== "davet") kod_kutusu.value = kod;
    kart.classList.toggle("davetli", Boolean(davet_kodu));
    $("ana-davet-kod").textContent = davet_kodu || "";
  }

  // İsim boşsa uyarır ve kutuya odaklanır; doluysa ismi döner.
  function isim_iste() {
    const isim = isim_kutusu.value.trim();
    if (!isim) {
      mesaj_goster("Önce ismini yaz", true);
      isim_kutusu.focus();
      return null;
    }
    return isim;
  }

  // Bir eylemi çalıştırırken düğmeleri meşgul gösterir; hata olursa mesajı karta yazar.
  async function calistir(is) {
    if (mesgul) return;
    mesgul = true;
    kart.querySelectorAll("button").forEach((d) => d.setAttribute("aria-busy", "true"));
    mesaj_goster("");
    try {
      await is();
    } catch (hata) {
      mesaj_goster(hata.message, true);
    } finally {
      mesgul = false;
      kart.querySelectorAll("button").forEach((d) => d.removeAttribute("aria-busy"));
    }
  }

  function masa_ac() {
    const isim = isim_iste();
    if (isim) calistir(() => eylemler.masa_ac(isim));
  }

  function koda_katil(kod) {
    if (!kod) {
      mesaj_goster("Masa kodunu yaz", true);
      kod_kutusu.focus();
      return;
    }
    const isim = isim_iste();
    if (isim) calistir(() => eylemler.katil(kod, isim));
  }

  // Enter tuşu: davetteysek katıl, değilse masa aç.
  $("ana-form").addEventListener("submit", (olay) => {
    olay.preventDefault();
    if (davet_kodu) koda_katil(davet_kodu); else masa_ac();
  });
  $("ana-davet-katil").addEventListener("click", () => koda_katil(davet_kodu));
  $("ana-katil").addEventListener("click", () => koda_katil(kod_temizle(kod_kutusu.value)));
  kod_kutusu.addEventListener("input", () => { kod_kutusu.value = kod_temizle(kod_kutusu.value); });
  kod_kutusu.addEventListener("keydown", (olay) => {
    if (olay.key === "Enter") {
      olay.preventDefault();
      koda_katil(kod_temizle(kod_kutusu.value));
    }
  });
  $("ana-yeni").addEventListener("click", () => {
    mod_ayarla("normal");
    mesaj_goster("");
    eylemler.yeni_masa?.();
  });

  // "Masaya bağlanıyor..." sırasında "Vazgeç": bağlanmayı bırakıp ana sayfaya dön
  // (sunucuya ulaşılamıyorsa kullanıcı bu ekranda takılı kalmasın).
  $("ana-vazgec").addEventListener("click", () => {
    mod_ayarla("normal");
    mesaj_goster("");
    eylemler.vazgec?.();
  });

  return { mod_ayarla, mesaj_goster };
}
