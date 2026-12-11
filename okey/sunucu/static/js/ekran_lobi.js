// Bekleme odası: masa kodu + link paylaşma, masanın etrafında 4 koltuk kartı, el sayısı seçici ve "Başlat".
// Yönetici (masayı açan) koltuklara bot koyar/kaldırır, oyuncu çıkarır, el sayısını seçer ve başlatır;
// diğerleri aynı ekranı sadece görür. Üstteki saf fonksiyonlar tarayıcısız test edilir (tests/web/lobi.test.mjs).

// ---------------------------------------------------------------------------
// Saf fonksiyonlar (ekrana dokunmaz)
// ---------------------------------------------------------------------------

// Bir koltuk kartında hangi düğmeler görünecek.
// Sadece yönetici düğme görür; kendi koltuğunda hiçbir şey yoktur.
export function lobi_eylemleri(durum, koltuk_no) {
  if (!durum.yonetici || koltuk_no === durum.ben) return [];
  const koltuk = durum.koltuklar[koltuk_no];
  if (koltuk === null) return ["bot_koy"];
  if (koltuk.bot) return ["bot_kaldir"];
  return ["cikar"];
}

// "Başlat" düğmesi basılabilir mi; değilse altında yazacak neden.
export function baslat_durumu(durum) {
  if (!durum.yonetici) return { aktif: false, neden: "Masayı açan başlatacak" };
  if (durum.koltuklar.some((k) => k === null)) return { aktif: false, neden: "4 koltuk dolmalı" };
  return { aktif: true, neden: null };
}

// Avatarda görünen baş harfler: "Ali Veli" -> "AV", "ayşe" -> "A". Türkçe büyük harf (i -> İ).
export function bas_harfler(isim) {
  const kelimeler = String(isim || "").trim().split(/\s+/).filter(Boolean);
  if (kelimeler.length === 0) return "?";
  const harfler = kelimeler.slice(0, 2).map((k) => [...k][0]);
  return harfler.join("").toLocaleUpperCase("tr");
}

// El sayısı 1 ile 50 arasında bir tam sayı olmalı (sunucu da aynı sınırı uygular).
export function el_sayisi_sinirla(sayi) {
  const tam = Math.round(Number(sayi));
  if (!Number.isFinite(tam)) return 1;
  return Math.min(50, Math.max(1, tam));
}

// Koltuğun masadaki yeri, "ben"e göre döndürülmüş: ben altta, sıradaki sağda, karşıdaki üstte,
// benden önceki solda (oyun ekranıyla aynı yerleşim).
export function lobi_yeri(ben, koltuk) {
  return ["alt", "sag", "ust", "sol"][(koltuk - ben + 4) % 4];
}

// ---------------------------------------------------------------------------
// Simgeler (satır içi SVG; içinde veri yok, sabit şablon)
// ---------------------------------------------------------------------------

export const SIMGE = {
  eksi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
  arti: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg>',
  bot: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="8" width="14" height="11" rx="3.5"/><path d="M12 8V5"/><circle cx="12" cy="4" r="1.2"/><circle cx="9.5" cy="13" r="1.3" class="dolu"/><circle cx="14.5" cy="13" r="1.3" class="dolu"/><path d="M3 13v2M21 13v2"/></svg>',
  bos: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="3.5"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0"/></svg>',
  tac: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l-1-9 5 4 4-6 4 6 5-4-1 9z"/></svg>',
  cikar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
};

// Düğme yazıları ve simgeleri; anahtarlar sunucu mesajlarının "tip" adlarıyla aynı.
const EYLEM_DUGMESI = {
  bot_koy: { yazi: "Bot koy", simge: SIMGE.arti, sinif: "ikinci" },
  bot_kaldir: { yazi: "Bot kaldır", simge: SIMGE.cikar, sinif: "hayalet" },
  cikar: { yazi: "Çıkar", simge: SIMGE.cikar, sinif: "tehlike" },
};

// Avatar renkleri: isimden hep aynı renk çıksın diye isme göre seçilir (oyun ekranı da kullanır).
const AVATAR_RENKLERI = [
  ["#7c6cf0", "#4b3fb8"], ["#f0716c", "#b83f4f"], ["#f0b35c", "#b8762f"],
  ["#4fb8e8", "#2f74b8"], ["#e46cc4", "#9e3f8a"], ["#5fd0a8", "#2f8a6c"],
];
export function avatar_rengi(isim) {
  let toplam = 0;
  for (const harf of isim) toplam = (toplam * 31 + harf.codePointAt(0)) >>> 0;
  const [ust, alt] = AVATAR_RENKLERI[toplam % AVATAR_RENKLERI.length];
  return `linear-gradient(145deg, ${ust}, ${alt})`;
}

// Bir CSS animasyonunu baştan oynatır (sınıfı kaldırıp yeniden ekleyerek).
function animasyonu_yenile(oge, sinif) {
  oge.classList.remove(sinif);
  void oge.offsetWidth;
  oge.classList.add(sinif);
}

// ---------------------------------------------------------------------------
// El sayısı seçici (yeniden kullanılabilir bileşen: oyun sonu ekranı da kullanır)
// ---------------------------------------------------------------------------

const HAZIR_EL_SAYILARI = [3, 5, 9, 11];
const GONDERME_GECIKMESI = 250;   // hızlı basışlarda son değeri göndermek için bekleme (ms)
const YANIT_BEKLEME = 1500;       // gönderilen değer sunucudan bu sürede dönmezse sunucunun değerine dön

// Seçicinin karar mantığı (ekrana dokunmaz, test edilebilir):
// ne zaman gönderilecek, sunucudan gelen değer ekrandakini ne zaman ezecek, ne zaman geri dönülecek.
// gonder(sayi): değeri sunucuya yollar; ciz(sayi): ekrandaki değeri günceller.
// zamanla/iptal: setTimeout/clearTimeout (testte sahtesi verilir).
export function el_secici_mantigi({ gonder, ciz, zamanla = setTimeout, iptal = clearTimeout }) {
  let gosterilen = null;        // ekranda yazan değer
  let sunucudaki = null;        // sunucunun bildirdiği son değer
  let degistirebilir = false;
  let gonderme_zamanlayici = null;
  let bekleyen = null;          // gönderilip sunucudan dönmesi beklenen değer
  let bekleme_zamanlayici = null;

  function goster(sayi) {
    gosterilen = sayi;
    ciz(sayi);
  }

  function gondermeyi_iptal_et() {
    if (gonderme_zamanlayici !== null) iptal(gonderme_zamanlayici);
    gonderme_zamanlayici = null;
  }

  function beklemeyi_bitir() {
    if (bekleme_zamanlayici !== null) iptal(bekleme_zamanlayici);
    bekleme_zamanlayici = null;
    bekleyen = null;
  }

  // Kullanıcı bir değer seçti: hemen göster, gönderimi 250 ms ertele (her basış süreyi yeniler).
  function sec(sayi) {
    if (!degistirebilir) return;
    sayi = el_sayisi_sinirla(sayi);
    if (sayi === gosterilen) return;
    goster(sayi);
    gondermeyi_iptal_et();
    gonderme_zamanlayici = zamanla(hemen_gonder, GONDERME_GECIKMESI);
  }

  // Bekleyen değeri şimdi gönderir (ör. "Başlat"tan hemen önce). Bekleyen yoksa bir şey yapmaz.
  function hemen_gonder() {
    if (gonderme_zamanlayici === null) return;
    gondermeyi_iptal_et();
    if (gosterilen === sunucudaki) return;
    beklemeyi_bitir();
    bekleyen = gosterilen;
    gonder(gosterilen);
    // Sunucu reddederse (ya da cevap gelmezse) bir süre sonra sunucunun değerine dönülür;
    // ama kullanıcı o sırada yeniden basıyorsa onun seçimi ezilmez.
    bekleme_zamanlayici = zamanla(() => {
      bekleme_zamanlayici = null;
      bekleyen = null;
      if (gonderme_zamanlayici === null && sunucudaki !== null) goster(sunucudaki);
    }, YANIT_BEKLEME);
  }

  // Sunucudan yeni durum geldi. Kullanıcı hâlâ basıyorsa ya da gönderdiği değer henüz dönmediyse
  // ekrandaki değer korunur; yoksa sunucunun değeri gösterilir.
  function guncelle(sunucu_degeri, yeni_degistirebilir) {
    sunucudaki = sunucu_degeri;
    degistirebilir = Boolean(yeni_degistirebilir);
    if (!degistirebilir) {
      // Yöneticilik gitti ya da oyun başladı: yarım kalan seçim gönderilmez.
      gondermeyi_iptal_et();
      beklemeyi_bitir();
    }
    if (bekleyen !== null && sunucu_degeri === bekleyen) beklemeyi_bitir();
    const kullanici_degistiriyor = gonderme_zamanlayici !== null || bekleyen !== null;
    goster(kullanici_degistiriyor ? gosterilen : sunucu_degeri);
  }

  return {
    sec, hemen_gonder, guncelle,
    gosterilen: () => gosterilen,
    degistirebilir: () => degistirebilir,
  };
}

// kap: boş bir öğe; bileşen içini kendisi kurar.
// degisti(sayi): kullanıcı değeri değiştirince (son basıştan 250 ms sonra) bir kez çağrılır.
// Dönen nesne: guncelle(sunucu_degeri, degistirebilir) ve hemen_gonder() (bekleyen değeri hemen yollar).
export function el_sayisi_secici_kur(kap, { degisti }) {
  kap.classList.add("el-secici");
  kap.innerHTML = `
    <div class="el-secici-satir">
      <button class="dugme simge-dugme el-eksi" type="button" aria-label="Bir el azalt">${SIMGE.eksi}</button>
      <div class="el-secici-deger"><output class="el-secici-sayi" aria-live="polite"></output><span>el</span></div>
      <button class="dugme simge-dugme el-arti" type="button" aria-label="Bir el arttır">${SIMGE.arti}</button>
    </div>
    <div class="el-secici-cipler" role="group" aria-label="Hazır el sayıları">
      ${HAZIR_EL_SAYILARI.map((n) => `<button class="cip" type="button" data-sayi="${n}">${n}</button>`).join("")}
    </div>`;
  const sayi_ogesi = kap.querySelector(".el-secici-sayi");
  const eksi = kap.querySelector(".el-eksi");
  const arti = kap.querySelector(".el-arti");
  const cipler = [...kap.querySelectorAll(".cip")];
  let cizilen = null;

  // Değeri ekrana yazar; -/+ sınırda pasifleşir, eşleşen hazır çip vurgulanır.
  function ciz(sayi) {
    if (sayi !== cizilen && cizilen !== null) animasyonu_yenile(sayi_ogesi, "zipla");
    cizilen = sayi;
    const acik = mantik.degistirebilir();
    kap.classList.toggle("salt-okunur", !acik);
    sayi_ogesi.textContent = String(sayi);
    eksi.disabled = !acik || sayi <= 1;
    arti.disabled = !acik || sayi >= 50;
    for (const cip of cipler) {
      cip.classList.toggle("secili", Number(cip.dataset.sayi) === sayi);
      cip.disabled = !acik;
    }
  }

  const mantik = el_secici_mantigi({ gonder: degisti, ciz });

  eksi.addEventListener("click", () => mantik.sec(mantik.gosterilen() - 1));
  arti.addEventListener("click", () => mantik.sec(mantik.gosterilen() + 1));
  for (const cip of cipler) cip.addEventListener("click", () => mantik.sec(Number(cip.dataset.sayi)));

  return { guncelle: mantik.guncelle, hemen_gonder: mantik.hemen_gonder };
}

// ---------------------------------------------------------------------------
// Koltuk kartı
// ---------------------------------------------------------------------------

// Kartın sabit iskeleti; içindeki yazılar sonra textContent ile doldurulur.
function koltuk_karti_olustur() {
  const kart = document.createElement("article");
  kart.className = "koltuk-karti";
  kart.innerHTML = `
    <div class="avatar koltuk-avatar">
      <span class="koltuk-harf"></span>
      <span class="koltuk-simge koltuk-simge-bot">${SIMGE.bot}</span>
      <span class="koltuk-simge koltuk-simge-bos">${SIMGE.bos}</span>
      <span class="koltuk-tac" title="Masayı açan" aria-label="Masayı açan">${SIMGE.tac}</span>
    </div>
    <div class="koltuk-bilgi">
      <div class="koltuk-isim-satiri"><span class="koltuk-isim"></span><span class="rozet koltuk-sen">sen</span></div>
      <div class="koltuk-durum"><i class="koltuk-nokta"></i><span class="koltuk-durum-yazi"></span></div>
    </div>
    <div class="koltuk-eylemler"></div>`;
  return kart;
}

// Koltuğun hali: "bos", "bot" ya da "insan"; durum yazısı ve nokta rengi buna göre.
function koltuk_hali(koltuk) {
  if (koltuk === null) return { hal: "bos", yazi: "Boş koltuk", nokta: "bos" };
  if (koltuk.bot) return { hal: "bot", yazi: "bot", nokta: "bot" };
  if (koltuk.bot_devrede) return { hal: "insan", yazi: "bot oynuyor", nokta: "bot" };
  if (koltuk.bagli) return { hal: "insan", yazi: "bağlı", nokta: "bagli" };
  return { hal: "insan", yazi: "bağlantı yok", nokta: "kopuk" };
}

// Kartta kimin oturduğunu anlatan kısa anahtar; değişirse kart "belirerek" yeniden gelir.
function oturan_anahtari(koltuk) {
  if (koltuk === null) return null;
  return (koltuk.bot ? "bot:" : "insan:") + koltuk.isim;
}

// ---------------------------------------------------------------------------
// Bekleme odası ekranı
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

// yardim: { gonder(mesaj), bildirim(metin, tur), onay_sor(metin, evet_yazisi, evet_ise) } (ana.js verir).
// Dönen nesne: ciz(durum) -> her yeni durumda çağrılır; balon_yeri(koltuk) (tepki balonu).
export function lobi_ekrani_kur(yardim) {
  const kartlar = [0, 1, 2, 3].map(() => koltuk_karti_olustur());
  $("lobi-masa").append(...kartlar);
  const onceki_oturan = [undefined, undefined, undefined, undefined];
  let ilk_cizim = true;
  let son_durum = null;

  const secici = el_sayisi_secici_kur($("lobi-el-secici"), {
    degisti: (el_sayisi) => yardim.gonder({ tip: "ayar", el_sayisi }),
  });

  paylasma_dugmelerini_kur(yardim, () => son_durum?.kod);

  $("lobi-baslat").addEventListener("click", () => {
    if (tekrar_basis_mi("baslat")) return;
    secici.hemen_gonder();            // son seçilen el sayısı başlatmadan önce gitsin
    yardim.gonder({ tip: "baslat" });
    mesgul_goster($("lobi-baslat"));
  });

  // Bir koltuk düğmesine basıldı: bot koy / kaldır hemen gider, çıkarmadan önce onay sorulur.
  function eylem_yap(eylem, koltuk_no, dugme) {
    const mesaj = { tip: eylem, koltuk: koltuk_no };
    if (eylem !== "cikar") {
      if (tekrar_basis_mi(`${eylem}:${koltuk_no}`)) return;
      yardim.gonder(mesaj);
      mesgul_goster(dugme);
      return;
    }
    const isim = son_durum?.koltuklar[koltuk_no]?.isim || "Bu oyuncu";
    yardim.onay_sor(`${isim} masadan çıkarılsın mı?`, "Çıkar", () => {
      // Onay beklerken o kişi gitmiş, yerine başkası oturmuş olabilir: sadece hâlâ oradaysa çıkar.
      if (son_durum?.koltuklar[koltuk_no]?.isim === isim) yardim.gonder(mesaj);
    });
  }

  function kart_ciz(durum, koltuk_no) {
    const kart = kartlar[koltuk_no];
    const koltuk = durum.koltuklar[koltuk_no];
    const { hal, yazi, nokta } = koltuk_hali(koltuk);

    kart.dataset.yer = lobi_yeri(durum.ben, koltuk_no);
    kart.dataset.hal = hal;
    kart.classList.toggle("ben", koltuk_no === durum.ben);
    kart.classList.toggle("kopuk", hal === "insan" && !koltuk.bagli);
    kart.classList.toggle("yonetici", koltuk !== null && koltuk_no === durum.yonetici_koltuk);

    const isim = koltuk ? koltuk.isim : (durum.yonetici ? "Boş koltuk" : "Bekleniyor...");
    kart.querySelector(".koltuk-isim").textContent = isim;
    kart.querySelector(".koltuk-durum-yazi").textContent = koltuk ? yazi : "";
    kart.querySelector(".koltuk-nokta").dataset.hal = nokta;
    kart.querySelector(".koltuk-harf").textContent = hal === "insan" ? bas_harfler(koltuk.isim) : "";
    kart.querySelector(".koltuk-avatar").style.background = hal === "insan" ? avatar_rengi(koltuk.isim) : "";

    eylem_dugmelerini_ciz(kart, durum, koltuk_no);
    belirme_animasyonu(kart, koltuk_no, koltuk);
  }

  // Düğmeleri baştan kurar; her yeni durumda meşgul (basılmış) hali de böylece sıfırlanır.
  function eylem_dugmelerini_ciz(kart, durum, koltuk_no) {
    const kutu = kart.querySelector(".koltuk-eylemler");
    const dugmeler = lobi_eylemleri(durum, koltuk_no).map((eylem) => {
      const tanim = EYLEM_DUGMESI[eylem];
      const dugme = document.createElement("button");
      dugme.type = "button";
      dugme.className = `dugme kucuk ${tanim.sinif}`;
      dugme.innerHTML = tanim.simge;
      dugme.append(tanim.yazi);
      dugme.addEventListener("click", () => eylem_yap(eylem, koltuk_no, dugme));
      return dugme;
    });
    kutu.replaceChildren(...dugmeler);
  }

  // Koltuğa yeni biri oturduysa kart belirerek gelir. İlk çizimde kartlar sırayla belirir.
  function belirme_animasyonu(kart, koltuk_no, koltuk) {
    const anahtar = oturan_anahtari(koltuk);
    const degisti = anahtar !== onceki_oturan[koltuk_no];
    // Yeni animasyon başlarken süren varsa iptal edilir (en son hal gösterilir).
    if (ilk_cizim || degisti) kart.classList.remove("ilk-belir", "belir", "bosal");
    if (ilk_cizim) {
      kart.style.setProperty("--sira", String(koltuk_no));
      animasyonu_yenile(kart, "ilk-belir");
    } else if (degisti) {
      animasyonu_yenile(kart, anahtar === null ? "bosal" : "belir");
    }
    onceki_oturan[koltuk_no] = anahtar;
  }

  // Ortadaki masa: kaç koltuğun dolu olduğunu gösterir.
  function masa_ortasi_ciz(durum) {
    const dolu = durum.koltuklar.filter((k) => k !== null).length;
    $("lobi-dolu").textContent = `${dolu}/4`;
    $("lobi-dolu-yazi").textContent = dolu === 4 ? "Masa hazır" : "koltuk dolu";
    $("lobi-masa").classList.toggle("hazir", dolu === 4);
  }

  // Sağdaki panel: el sayısı, "Başlat" ya da "Masayı açan başlatacak".
  function ayar_paneli_ciz(durum) {
    secici.guncelle(durum.el_sayisi, durum.yonetici);
    const { aktif, neden } = baslat_durumu(durum);
    const baslat = $("lobi-baslat");
    baslat.hidden = !durum.yonetici;
    baslat.disabled = !aktif;
    $("lobi-neden").textContent = neden || "";
    $("lobi-ayar").classList.toggle("izleyici", !durum.yonetici);
  }

  function ciz(durum) {
    son_durum = durum;
    $("lobi-kod").textContent = durum.kod;
    for (const no of [0, 1, 2, 3]) kart_ciz(durum, no);
    masa_ortasi_ciz(durum);
    ayar_paneli_ciz(durum);
    ilk_cizim = false;
  }

  // Tepki balonunun yeri: koltuk kartındaki avatarın üstü (üstteki kartta altı, ekrandan taşmasın).
  function balon_yeri(koltuk) {
    const kart = kartlar[koltuk];
    const yon = kart.dataset.yer === "ust" ? "alt" : "ust";
    return { kutu: kart.querySelector(".koltuk-avatar").getBoundingClientRect(), yon };
  }

  return { ciz, balon_yeri };
}

// Aynı iş (ör. "bot_koy:2" ya da "baslat") az önce yapıldıysa ikinci basış yok sayılır.
// Böylece çift dokunuş iki mesaj göndermez, sunucu da "Koltuk dolu" gibi hata vermez.
// Düğme yeni durumla yeniden çizilse bile bu süre boyunca koruma sürer.
// Oyun sonu ekranı da ("Hemen başlat", "Tekrar oyna") aynı korumayı kullanır.
const MESGUL_SURESI = 1500;
const son_basislar = new Map();   // iş adı -> basıldığı an (ms)
export function tekrar_basis_mi(is_adi) {
  const simdi = Date.now();
  const onceki = son_basislar.get(is_adi);
  if (onceki !== undefined && simdi - onceki < MESGUL_SURESI) return true;
  son_basislar.set(is_adi, simdi);
  return false;
}

// Düğmeye basıldığını gösterir (soluk ve dokunulmaz; bkz. tema.css .dugme[aria-busy]).
// Cevap gelmezse (ör. sunucu hata verdi) 1.5 sn sonra düğme yine basılabilir olur.
export function mesgul_goster(dugme) {
  dugme.setAttribute("aria-busy", "true");
  setTimeout(() => dugme.removeAttribute("aria-busy"), MESGUL_SURESI);
}

// ---------------------------------------------------------------------------
// Link kopyalama ve paylaşma
// ---------------------------------------------------------------------------

function masa_linki(kod) {
  return `${location.origin}/m/${kod}`;
}

// Panoya kopyalar. Güvenli olmayan adreste (http + yerel ağ IP'si) navigator.clipboard yoktur;
// o zaman eski yöntemle (gizli metin kutusu + "copy" komutu) denenir.
async function panoya_kopyala(metin) {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
    const alan = document.createElement("textarea");
    alan.value = metin;
    alan.setAttribute("readonly", "");
    alan.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    document.body.append(alan);
    alan.select();
    let oldu = false;
    try { oldu = document.execCommand("copy"); } catch { oldu = false; }
    alan.remove();
    return oldu;
  }
}

function paylasma_dugmelerini_kur(yardim, kod_al) {
  const kopyala = $("lobi-kopyala");
  const kopyala_yazi = kopyala.querySelector("span");
  let geri_al = null;

  kopyala.addEventListener("click", async () => {
    const kod = kod_al();
    if (!kod) return;
    if (await panoya_kopyala(masa_linki(kod))) {
      yardim.bildirim("Link kopyalandı", "bilgi");
      // Düğme kısa bir süre "Kopyalandı" der, sonra eski haline döner.
      kopyala.classList.add("kopyalandi");
      kopyala_yazi.textContent = "Kopyalandı";
      clearTimeout(geri_al);
      geri_al = setTimeout(() => {
        kopyala.classList.remove("kopyalandi");
        kopyala_yazi.textContent = "Linki kopyala";
      }, 1600);
    } else {
      yardim.bildirim("Kopyalanamadı, linki adres çubuğundan al");
    }
  });

  // Paylaş düğmesi sadece tarayıcının paylaş menüsü varsa (çoğunlukla telefonda) görünür.
  const paylas = $("lobi-paylas");
  paylas.hidden = typeof navigator.share !== "function";
  paylas.addEventListener("click", async () => {
    const kod = kod_al();
    if (!kod) return;
    try {
      await navigator.share({ title: "OkeyWEB", text: `Okey masama gel: ${kod}`, url: masa_linki(kod) });
    } catch {
      // Kullanıcı paylaşmaktan vazgeçti: bir şey yapmaya gerek yok.
    }
  });
}
