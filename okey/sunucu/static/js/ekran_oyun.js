// Oyun masası ekranı: üç rakip, orta panel (gösterge, okey, deste), yerdeki perler, atılan taş yuvaları,
// 2 x 15 yuvalı ıstaka, hamle düğmeleri ve durum yazısı. Her yeni durumda ciz(durum) çağrılır.
// Bu adımda ekran sadece çizer; taş seçme, sürükleme ve hamle göndermek sonraki adımda eklenecek.
//
// Neden taşlar "anahtarlı" çiziliyor?
// Her taşın ekranda tek bir öğesi vardır ve öğe data-k (taş kimliği) ile bulunur. Yeni durum gelince
// öğeler silinip baştan yaratılmaz: var olan öğe yerinde güncellenir ya da yeni yuvasına taşınır.
// Böylece çizim ucuz kalır, taşa bağlı olay dinleyicileri kaybolmaz ve animasyon adımı (FLIP) aynı
// taşın eski ve yeni konumunu karşılaştırıp onu kaydırarak gösterebilir.

import { tas_ogesi, tas_guncelle } from "./taslar.js";
import * as depo from "./depo.js";
import { istaka_esitle, seri_diz, cift_diz, YUVA_SAYISI, SIRA_UZUNLUGU } from "./istaka.js";
import { koltuk_yeri } from "./kurallar.js";
import { bas_harfler, avatar_rengi, SIMGE } from "./ekran_lobi.js";
import { aktif_dugmeler, durum_yazisi, isimden, soldaki, bot_oynuyor_mu } from "./oyun_durumu.js";

const HAMLE_SURESI = 30;   // sn; sunucudaki okey/masa/ayarlar.py HAMLE_SURESI ile aynı (halkanın dolu hali)
const AZ_SURE = 10;        // son bu kadar saniyede süre halkası kırmızı olur
const AZ_TAS = 5;          // elinde bu kadar ya da daha az taş kalan rakibin rozeti kırmızı olur
const SAYAC_ARALIGI = 200; // ms; geri sayımın ekranda yenilenme aralığı

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Anahtarlı taş yardımcıları
// ---------------------------------------------------------------------------

// Taşın görünüşünü belirleyen her şey; değişmediyse öğeye hiç dokunulmaz.
function tas_imzasi(tas, okey) {
  return [tas.k, tas.r, tas.s, tas.sahte, okey?.r, okey?.s].join("|");
}

// Öğe bu taşı gösteriyorsa olduğu gibi bırakır, görünüşü değiştiyse yerinde günceller.
function tas_tazele(oge, tas, okey) {
  const imza = tas_imzasi(tas, okey);
  if (oge.dataset.imza === imza) return;
  tas_guncelle(oge, tas, okey);
  oge.dataset.imza = imza;
}

function yeni_tas(tas, okey, mini) {
  const oge = tas_ogesi(tas, { okey, mini });
  oge.dataset.imza = tas_imzasi(tas, okey);
  return oge;
}

// Kabın çocukları zaten bu sıradaysa dokunmaz; değilse aynı öğeleri yeni sırayla koyar
// (replaceChildren öğeleri yeniden yaratmaz, sadece yerlerini değiştirir).
function cocuklari_sirala(kap, ogeler) {
  const ayni = kap.children.length === ogeler.length && ogeler.every((o, i) => kap.children[i] === o);
  if (!ayni) kap.replaceChildren(...ogeler);
}

// Kaptaki taşları verilen listeye göre günceller; aynı kimlikli öğe varsa onu yeniden kullanır.
function taslari_doldur(kap, taslar, okey, mini) {
  const eskiler = new Map([...kap.children].map((o) => [o.dataset.k, o]));
  const ogeler = taslar.map((tas) => {
    const oge = eskiler.get(String(tas.k));
    if (!oge) return yeni_tas(tas, okey, mini);
    tas_tazele(oge, tas, okey);
    return oge;
  });
  cocuklari_sirala(kap, ogeler);
}

// Tek taşlık yer (gösterge, okey, atılan taş yuvası): taş yoksa boşalır.
// Aynı kimlik kalırsa öğe korunur; başka bir taş geldiyse yeni öğe konur.
function tek_tas_koy(kap, tas, okey) {
  const eski = kap.querySelector(".tas");
  if (!tas) {
    eski?.remove();
    return;
  }
  if (eski && eski.dataset.k === String(tas.k)) {
    tas_tazele(eski, tas, okey);
    return;
  }
  eski?.remove();
  kap.prepend(yeni_tas(tas, okey, false));
}

// ---------------------------------------------------------------------------
// Rakip kartı
// ---------------------------------------------------------------------------

// Sabit iskelet (içinde veri yok); isim ve sayılar sonra textContent ile yazılır.
function rakip_karti_olustur(yer) {
  const kart = document.createElement("div");
  kart.className = "rakip";
  kart.dataset.yer = yer;
  kart.innerHTML = `
    <div class="avatar rakip-avatar">
      <span class="rakip-harf"></span>
      <span class="rakip-bot-simge">${SIMGE.bot}</span>
      <span class="rakip-bot">bot</span>
    </div>
    <div class="rakip-bilgi">
      <span class="rakip-isim"></span>
      <span class="rakip-alt">
        <span class="rozet rakip-tas" title="Elindeki taş sayısı"><i class="rakip-tas-simge"></i><b></b></span>
        <span class="rakip-puan"></span>
      </span>
    </div>`;
  return kart;
}

function rakip_karti_ciz(kart, durum, koltuk_no) {
  const koltuk = durum.koltuklar[koltuk_no];
  const el = durum.el;
  const isim = koltuk?.isim ?? "";
  const tas_sayisi = el ? el.tas_sayilari[koltuk_no] : 0;
  const puan = durum.puanlar?.toplam?.[koltuk_no] ?? 0;

  kart.classList.toggle("bot-koltuk", Boolean(koltuk?.bot));
  kart.classList.toggle("bot-oynuyor", bot_oynuyor_mu(koltuk));
  kart.classList.toggle("kopuk", Boolean(koltuk && !koltuk.bot && !koltuk.bagli));
  kart.classList.toggle("sirada", durum.asama === "oyun" && el?.sira === koltuk_no);

  kart.querySelector(".rakip-isim").textContent = isim;
  kart.querySelector(".rakip-harf").textContent = koltuk?.bot ? "" : bas_harfler(isim);
  kart.querySelector(".rakip-avatar").style.background = koltuk && !koltuk.bot ? avatar_rengi(isim) : "";
  const rozet = kart.querySelector(".rakip-tas");
  rozet.querySelector("b").textContent = String(tas_sayisi);
  rozet.classList.toggle("az", tas_sayisi <= AZ_TAS);
  kart.querySelector(".rakip-puan").textContent = `${puan} puan`;
}

// ---------------------------------------------------------------------------
// Oyun ekranı
// ---------------------------------------------------------------------------

// yardim: { depo (tarayıcı deposu), gonder, bildirim, onay_sor } (ana.js verir).
// Dönen nesne: ciz(durum) -> her yeni durumda çağrılır.
export function oyun_ekrani_kur(yardim) {
  // Üç rakip kartı yerlerine bir kez konur; hangi koltuğun hangi yerde olduğu çizimde belirlenir.
  const rakip_kartlari = {};
  for (const yer of ["ust", "sol", "sag"]) {
    rakip_kartlari[yer] = rakip_karti_olustur(yer);
    $("rakip-" + yer).append(rakip_kartlari[yer]);
  }

  // Istaka: iki sıra, her sırada 15 boş yuva (kuyu). Yuvalar hiç yeniden yaratılmaz.
  const kuyular = [];
  for (let s = 0; s < YUVA_SAYISI / SIRA_UZUNLUGU; s++) {
    const sira = document.createElement("div");
    sira.className = "istaka-sira";
    for (let i = 0; i < SIRA_UZUNLUGU; i++) {
      const kuyu = document.createElement("div");
      kuyu.className = "yuva";
      kuyu.dataset.no = String(kuyular.length);
      kuyular.push(kuyu);
      sira.append(kuyu);
    }
    $("istaka").append(sira);
  }
  const istaka_taslari = new Map();   // taş kimliği -> ıstakadaki öğesi (anahtarlı çizim)

  let son_durum = null;
  let yuvalar = null;                 // hangi yuvada hangi taş (30 elemanlı dizi)
  let el_anahtari = null;             // "kod oyun_no el_no": değişince yeni el başladı demektir
  let sayac = null;                   // geri sayım zamanlayıcısı
  let bitis = 0;                      // sıradaki oyuncunun süresinin bittiği an (performance.now)

  // --- Istaka ---

  function istaka_kaydet(d) {
    depo.istaka_kaydet(yardim.depo, d.kod, d.oyun_no, d.el_no, yuvalar);
  }

  // Sunucudaki elle ıstakayı eşitler: kayıtlı dizilim yüklenir, gelen/giden taşlar işlenir, kaydedilir.
  function istakayi_esitle(d) {
    const anahtar = `${d.kod} ${d.oyun_no} ${d.el_no}`;
    if (anahtar !== el_anahtari) {
      // Yeni el (ya da ilk çizim): bu masanın eski ellerinin kayıtları silinir.
      depo.eski_istakalari_temizle(yardim.depo, d.kod, d.oyun_no, d.el_no);
      el_anahtari = anahtar;
    }
    if (!d.el) {
      yuvalar = istaka_esitle(null, []).yuvalar;   // el yok: boş ıstaka, kayda dokunulmaz
      return;
    }
    const kayitli = depo.istaka_al(yardim.depo, d.kod, d.oyun_no, d.el_no);
    yuvalar = istaka_esitle(kayitli, d.el.elim.map((t) => t.k)).yuvalar;
    istaka_kaydet(d);
  }

  // Taş öğelerini yuvalarına yerleştirir. Elden çıkan taşın öğesi silinir; kalanlar sadece
  // gerekiyorsa başka yuvaya taşınır (appendChild öğeyi eski yerinden alıp yenisine koyar).
  function istakayi_ciz(d) {
    const okey = d.el?.okey ?? null;
    const harita = taslar_haritasi(d);
    for (const [k, oge] of istaka_taslari) {
      if (!harita.has(k)) {
        oge.remove();
        istaka_taslari.delete(k);
      }
    }
    yuvalar.forEach((k, no) => {
      if (k === null) return;
      const tas = harita.get(k);
      let oge = istaka_taslari.get(k);
      if (oge) tas_tazele(oge, tas, okey);
      else {
        oge = yeni_tas(tas, okey, false);
        istaka_taslari.set(k, oge);
      }
      if (oge.parentNode !== kuyular[no]) kuyular[no].append(oge);
      // Yandan alınan taş, kullanılana ya da geri bırakılana kadar "geçici" işaretli durur.
      oge.classList.toggle("gecici", k === d.el?.yandan_alinan);
    });
    $("istaka").classList.toggle("sirada", d.asama === "oyun" && d.el?.sira === d.ben);
  }

  function taslar_haritasi(d) {
    return new Map((d.el?.elim ?? []).map((t) => [t.k, t]));
  }

  // "Seri diz" / "Çift diz": sadece bu tarayıcıdaki dizilimi değiştirir, sunucuya bir şey gitmez.
  function diz(dizici) {
    const d = son_durum;
    if (!d?.el || !yuvalar) return;
    yuvalar = dizici(yuvalar, taslar_haritasi(d), d.el.okey);
    istaka_kaydet(d);
    istakayi_ciz(d);
  }
  $("dugme-seri-diz").addEventListener("click", () => diz(seri_diz));
  $("dugme-cift-diz").addEventListener("click", () => diz(cift_diz));

  // --- Üst bar ve rakipler ---

  function ust_bari_ciz(d) {
    $("oyun-kod").textContent = d.kod;
    $("oyun-el").textContent = `El ${d.el_no} / ${d.el_sayisi}`;
    $("oyun-puanim").textContent = String(d.puanlar?.toplam?.[d.ben] ?? 0);
  }

  // Kendi koltuğum dışındaki üç koltuk, "ben"e göre döndürülmüş yerlerine (üst, sol, sağ) çizilir.
  function rakipleri_ciz(d) {
    for (let no = 0; no < 4; no++) {
      if (no === d.ben) continue;
      const kart = rakip_kartlari[koltuk_yeri(d.ben, no)];
      kart.dataset.koltuk = String(no);
      rakip_karti_ciz(kart, d, no);
    }
  }

  // --- Orta: gösterge, okey, deste ---

  function ortayi_ciz(d) {
    const el = d.el;
    tek_tas_koy($("orta-gosterge"), el?.gosterge, el?.okey);
    // Okey kutusunda okeyin kendisi gösterilir (parıltılı, "OKEY" etiketli). Gerçek bir taş değil,
    // bu yüzden kimliği sayı değil "okey": ıstakadaki taşlarla karışmaz.
    const okey_tasi = el ? { k: "okey", r: el.okey.r, s: el.okey.s, sahte: false } : null;
    tek_tas_koy($("orta-okey"), okey_tasi, el?.okey);
    const kalan = el?.orta_sayisi ?? 0;
    $("orta-sayi").textContent = String(kalan);
    $("orta-deste").classList.toggle("bos", kalan === 0);
  }

  // --- Atılan taşlar: solda soldakinin yığını (alınabilir), sağda benim yığınım (atma alanı) ---

  function atilanlari_ciz(d, aktif) {
    const el = d.el;
    const sol_no = soldaki(d.ben);
    const sol = $("atilan-sol");
    const ben = $("atilan-ben");
    atilan_yuvasini_ciz(sol, el?.atilanlar[sol_no], el?.okey);
    atilan_yuvasini_ciz(ben, el?.atilanlar[d.ben], el?.okey);
    sol.querySelector(".atilan-yazi").textContent = `${isimden(d.koltuklar[sol_no]?.isim ?? "")} al`;
    sol.classList.toggle("vurgulu", aktif.has("yandan_cek"));
    ben.classList.toggle("vurgulu", aktif.has("at"));
    $("orta-deste").classList.toggle("vurgulu", aktif.has("ortadan_cek"));
  }

  function atilan_yuvasini_ciz(kap, yigin, okey) {
    const yuva = kap.querySelector(".atilan-yuva");
    tek_tas_koy(yuva, yigin?.ust ?? null, okey);
    // Yığında birden çok taş varsa köşede kaç taş olduğu yazar.
    const sayi = yigin?.sayi ?? 0;
    const rozet = yuva.querySelector(".atilan-sayi");
    rozet.textContent = sayi > 1 ? String(sayi) : "";
    rozet.hidden = sayi <= 1;
    kap.classList.toggle("bos", !yigin?.ust);
  }

  // --- Yerdeki perler ve çiftler ---

  // Her per bir kutu: üstünde açanın adı, içinde küçük taşlar. Kutular sıra numarasıyla eşlenir
  // (perler hep listenin sonuna eklenir; işlenen taş kendi perinin kutusuna girer).
  function perleri_ciz(d) {
    const kap = $("yer-perler");
    const el = d.el;
    const okey = el?.okey ?? null;
    const liste = [
      ...(el?.yer_perler ?? []).map((p, i) => ({ anahtar: "p" + i, cift: false, ...p })),
      ...(el?.yer_ciftler ?? []).map((c, i) => ({ anahtar: "c" + i, cift: true, ...c })),
    ];
    const eskiler = new Map([...kap.querySelectorAll(".yer-per")].map((o) => [o.dataset.anahtar, o]));
    const kutular = liste.map((per) => {
      const kutu = eskiler.get(per.anahtar) ?? per_kutusu_olustur(per.anahtar);
      kutu.classList.toggle("cift", per.cift);
      kutu.classList.toggle("benim", per.sahip === d.ben);
      kutu.querySelector(".yer-per-sahip").textContent =
        per.sahip === d.ben ? "Sen" : (d.koltuklar[per.sahip]?.isim ?? "");
      taslari_doldur(kutu.querySelector(".yer-per-taslar"), per.taslar, okey, true);
      return kutu;
    });
    if (kutular.length === 0) kutular.push(eskiler.get("bos") ?? bos_yazisi());
    cocuklari_sirala(kap, kutular);
    tasma_solmasini_guncelle();
  }

  // Perler sığmayıp yana kayıyorsa kenarlar hafifçe solar (devamı olduğu anlaşılsın).
  // Yeni per gelince ve ekran boyu değişince (telefon çevrilince) yeniden hesaplanır.
  function tasma_solmasini_guncelle() {
    const kap = $("yer-perler");
    kap.classList.toggle("tasiyor", kap.scrollWidth > kap.clientWidth + 1);
  }
  new ResizeObserver(tasma_solmasini_guncelle).observe($("yer-perler"));

  function per_kutusu_olustur(anahtar) {
    const kutu = document.createElement("div");
    kutu.className = "yer-per";
    kutu.dataset.anahtar = anahtar;
    kutu.innerHTML = '<span class="yer-per-sahip"></span><div class="yer-per-taslar"></div>';
    return kutu;
  }

  function bos_yazisi() {
    const yazi = document.createElement("p");
    yazi.className = "yer-per yer-bos";
    yazi.dataset.anahtar = "bos";
    yazi.textContent = "Yerde henüz per yok";
    return yazi;
  }

  // --- Düğmeler ve durum yazısı ---

  const HAMLE_DUGMELERI = {
    ac: "dugme-ac", cift_ac: "dugme-cift-ac", isle: "dugme-isle",
    geri_birak: "dugme-geri-birak", at: "dugme-at",
  };

  // Hamle düğmeleri o an anlamlıysa basılabilir; "Geri bırak" sadece gerektiğinde görünür.
  // (Basınca ne olacağı sonraki adımda eklenecek.)
  function dugmeleri_ciz(d, aktif) {
    for (const [is_adi, id] of Object.entries(HAMLE_DUGMELERI)) $(id).disabled = !aktif.has(is_adi);
    $("dugme-geri-birak").hidden = !aktif.has("geri_birak");
    const istaka_var = Boolean(d.el?.elim.length);
    $("dugme-seri-diz").disabled = !istaka_var;
    $("dugme-cift-diz").disabled = !istaka_var;
  }

  function durumu_ciz(d) {
    // Ekran okuyucu yazıyı her değişince okur; aynı yazıyı yeniden yazıp boşuna okutmayalım.
    const yazi = durum_yazisi(d);
    if ($("durum-yazi").textContent !== yazi) $("durum-yazi").textContent = yazi;
    $("masa-durum").classList.toggle("benim", d.asama === "oyun" && d.el?.sira === d.ben);
  }

  // --- Süre: sıradaki oyuncunun avatarındaki halka ve durum yazısının yanındaki saniye ---

  // Sunucu kalan süreyi durum geldiği an için söyler; arada saati burada kendimiz sayarız.
  function sayaci_kur(d) {
    clearInterval(sayac);
    sayac = null;
    if (d.asama !== "oyun" || d.hamle_kalan === null || d.hamle_kalan === undefined) {
      sayac_temizle();
      return;
    }
    bitis = performance.now() + d.hamle_kalan * 1000;
    sayac_tik();
    sayac = setInterval(sayac_tik, SAYAC_ARALIGI);
  }

  function sayac_tik() {
    const kalan = Math.max(0, (bitis - performance.now()) / 1000);
    const oran = Math.min(1, kalan / HAMLE_SURESI);
    const az = kalan <= AZ_SURE;
    for (const kart of Object.values(rakip_kartlari)) {
      const sirada = kart.classList.contains("sirada");
      kart.style.setProperty("--oran", sirada ? oran.toFixed(3) : "1");
      kart.classList.toggle("az-sure", sirada && az);
    }
    const durum = $("masa-durum");
    durum.style.setProperty("--oran", oran.toFixed(3));
    durum.classList.toggle("az-sure", az);
    // Yazı sadece saniye değişince yenilenir (saniyede 5 kez aynı metni yazmaya gerek yok).
    const sure_yazisi = `${Math.ceil(kalan)} sn`;
    if ($("durum-sure").textContent !== sure_yazisi) $("durum-sure").textContent = sure_yazisi;
  }

  function sayac_temizle() {
    for (const kart of Object.values(rakip_kartlari)) kart.classList.remove("az-sure");
    $("masa-durum").classList.remove("az-sure");
    $("durum-sure").textContent = "";
  }

  // --- Hepsi ---

  function ciz(d) {
    son_durum = d;
    const aktif = aktif_dugmeler(d);
    $("masa").dataset.asama = d.asama;
    ust_bari_ciz(d);
    rakipleri_ciz(d);
    ortayi_ciz(d);
    atilanlari_ciz(d, aktif);
    perleri_ciz(d);
    istakayi_esitle(d);
    istakayi_ciz(d);
    dugmeleri_ciz(d, aktif);
    durumu_ciz(d);
    sayaci_kur(d);
  }

  return { ciz };
}
