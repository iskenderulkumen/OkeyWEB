// Oyun masası ekranı: üç rakip, orta panel (gösterge, okey, deste), yerdeki perler, atılan taş yuvaları,
// 2 x 15 yuvalı ıstaka, hamle düğmeleri ve durum yazısı. Her yeni durumda ciz(durum) çağrılır.
// Etkileşim: taşa dokun = seç, sürükle = yer değiştir ya da at, desteye / soldakinin taşına dokun = çek,
// "Aç" / "Çift aç" önizleme ve onayla, seçili taşla yerdeki pere dokun = işle (okeye dokun = okey al).
// Sunucu bir hamleyi reddederse ilgili taş ya da düğme kısa bir sallanır (hata_geldi).
//
// Neden taşlar "anahtarlı" çiziliyor?
// Her taşın ekranda tek bir öğesi vardır ve öğe data-k (taş kimliği) ile bulunur. Yeni durum gelince
// öğeler silinip baştan yaratılmaz: var olan öğe yerinde güncellenir ya da yeni yuvasına taşınır.
// Böylece çizim ucuz kalır, taşa bağlı olay dinleyicileri kaybolmaz ve animasyon adımı (FLIP) aynı
// taşın eski ve yeni konumunu karşılaştırıp onu kaydırarak gösterebilir.
//
// Animasyonlar (animasyon.js): her yeni durumda süren animasyonlar bitmiş haline atlatılır, taşların
// yerleri ölçülür, ekran en son duruma göre çizilir, sonra taşlar eski yerlerinden yenilerine kayar /
// uçar. Animasyon hiçbir zaman girdiyi beklemez ve taşı taşımaz; sadece görüntüsünü kısa süre kaydırır.

import { tas_ogesi, tas_guncelle } from "./taslar.js";
import * as depo from "./depo.js";
import { istaka_esitle, seri_diz, cift_diz, tasi, YUVA_SAYISI, SIRA_UZUNLUGU } from "./istaka.js";
import { koltuk_yeri, joker_mi, okey_alinir_mi } from "./kurallar.js";
import { bas_harfler, avatar_rengi, SIMGE } from "./ekran_lobi.js";
import {
  aktif_dugmeler, durum_yazisi, isimden, soldaki, bot_oynuyor_mu,
  birakma_hedefi, ac_istegi, cift_ac_istegi, isle_konumlari, atis_karari,
  el_anahtari as el_anahtari_bul, hamle_anahtari,
} from "./oyun_durumu.js";
import { surukleme_kur } from "./surukle.js";
import { sonu_ekrani_kur } from "./ekran_sonu.js";
import {
  fark_bul, tumunu_iptal, konumlari_olc, flip_kaydir, uc, belir, dagit, sol_ve_kay, sira_parlat, zipla, gizle,
  tas_stili,
} from "./animasyon.js";

const HAMLE_SURESI = 30;   // sn; sunucudaki okey/masa/ayarlar.py HAMLE_SURESI ile aynı (halkanın dolu hali)
const AZ_SURE = 10;        // son bu kadar saniyede süre halkası kırmızı olur
const AZ_TAS = 5;          // elinde bu kadar ya da daha az taş kalan rakibin rozeti kırmızı olur
const SAYAC_ARALIGI = 200; // ms; geri sayımın ekranda yenilenme aralığı
const HATA_ESLESME = 5000; // ms; sunucu hatası bu kadar içinde gelirse son hamlenin taşı/düğmesi sallanır
const MESGUL_SURESI = 1500; // ms; gönderilen hamleye cevap gelmezse kilit en geç bu kadar sonra açılır
const YUVA_PAYI = 3;       // px; yuvalar arasındaki ince boşluğa bırakılan taş en yakın yuvaya gitsin
const BIRAKMA_HATIRASI = 1500; // ms; atma alanına bırakılan taş, cevap bu kadar içinde gelirse oradan uçar

// Kısa sallanma (hata): sınıf kaldırılıp yeniden eklenir ki üst üste iki hatada da yeniden oynasın.
function sallandir(oge) {
  if (!oge) return;
  oge.classList.remove("sallan-hata");
  void oge.offsetWidth;   // tarayıcıya "sınıf gitti" dedirtir; yoksa animasyon yeniden başlamaz
  oge.classList.add("sallan-hata");
  oge.addEventListener("animationend", () => oge.classList.remove("sallan-hata"), { once: true });
}

// "Başa" / "Sona" okları (sabit şablon, veri yok).
const OK_SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const OK_SAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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
// Dönen nesne: ciz(durum) -> her yeni durumda çağrılır; hata_geldi(); balon_yeri(koltuk) (tepki balonu).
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

  // El sonu / oyun sonu paneli (js/ekran_sonu.js): masanın üstünde açılır, aşama "oyun" olunca kapanır.
  const sonu = sonu_ekrani_kur({ gonder: yardim.gonder });

  let son_durum = null;
  let son_aktif = new Set();          // son durumda basılabilen işler (aktif_dugmeler)
  let secili_k = null;                // seçili (yukarı kalkmış) taşın kimliği; çizimden bağımsız tutulur
  let son_istek = null;               // son gönderilen hamle: { k?, dugme?, zaman } (hata gelince sallanacak olan)
  let yuvalar = null;                 // hangi yuvada hangi taş (30 elemanlı dizi)
  let el_anahtari = null;             // "kod oyun_no el_no": değişince yeni el başladı demektir
  let mesgul = null;                  // hamle gönderildi, cevap bekleniyor (zamanlayıcı); null = serbest
  let acik_onay = null;               // açık onay sorusu: { no, anahtar } (anahtar = hamle_anahtari)
  let sayac = null;                   // geri sayım zamanlayıcısı
  let bitis = 0;                      // sıradaki oyuncunun süresinin bittiği an (performance.now)
  let son_birakma = null;             // atma alanına bırakılan son taş: { k, kutu, zaman } (oradan uçsun)

  // --- Istaka ---

  function istaka_kaydet(d) {
    depo.istaka_kaydet(yardim.depo, d.kod, d.oyun_no, d.el_no, yuvalar);
  }

  // Sunucudaki elle ıstakayı eşitler: kayıtlı dizilim yüklenir, gelen/giden taşlar işlenir, kaydedilir.
  function istakayi_esitle(d) {
    const anahtar = el_anahtari_bul(d);
    if (anahtar !== el_anahtari) {
      // Yeni el (ya da ilk çizim): bu masanın eski ellerinin kayıtları silinir.
      depo.eski_istakalari_temizle(yardim.depo, d.kod, d.oyun_no, d.el_no);
      el_anahtari = anahtar;
      yeni_el_sifirla();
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
    if (secili_k !== null && !harita.has(secili_k)) secili_k = null;   // seçili taş elden çıktı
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
      // Seçim ve "sürükleniyor" işareti öğede değil burada tutulur; her çizimde yeniden uygulanır.
      oge.classList.toggle("secili", k === secili_k);
      oge.classList.toggle("suruklenen", k === surukleme.suruklenen());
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
    istakayi_kaydirarak_ciz(d, () => {
      yuvalar = dizici(yuvalar, taslar_haritasi(d), d.el.okey);
      istaka_kaydet(d);
    });
  }

  // Sadece ıstakadaki dizilim değişti (diz, sürükle-bırak): taşlar eski yuvalarından yenilerine kayar.
  // ozel_konumlar: bazı taşların "eski yeri" ölçülen yer değil de bu olsun (bırakılan taşın hayaleti).
  function istakayi_kaydirarak_ciz(d, degistir, ozel_konumlar = null) {
    tumunu_iptal();
    const ogeler = [...istaka_taslari.values()];
    const eski = konumlari_olc(ogeler);
    for (const [k, kutu] of ozel_konumlar ?? []) eski.set(String(k), kutu);
    degistir();
    istakayi_ciz(d);
    return flip_kaydir(ogeler.filter((o) => o.isConnected), eski);
  }
  $("dugme-seri-diz").addEventListener("click", () => diz(seri_diz));
  $("dugme-cift-diz").addEventListener("click", () => diz(cift_diz));

  // Taş kimlikleri her elde yeniden kullanılır (yeni elde 15 numaralı taş bambaşka bir taş olabilir).
  // Bu yüzden yeni el başlayınca eski elden kalan seçim, sürükleme, oklar ve açık sorular silinir.
  function yeni_el_sifirla() {
    secili_k = null;
    son_istek = null;
    son_birakma = null;
    surukleme.iptal();
    oklari_kapat();
    onayi_kapat();
    mesgul_birak();
  }

  // --- Hamle gönderme ve hata ---

  // Aynı anda tek hamle: gönderilen hamlenin cevabı (yeni durum ya da hata) gelene kadar yenisi gönderilmez.
  // Böylece desteye iki kez dokunmak iki kez çekmeye çalışmaz. Cevap hiç gelmezse kilit kendiliğinden açılır.
  function mesgul_birak() {
    clearTimeout(mesgul);
    mesgul = null;
  }

  // ilgili: sunucu bu hamleyi reddederse sallanacak şey: { k } (ıstakadaki taş) ya da { dugme } (öğe kimliği).
  function hamle_gonder(hamle, ilgili = {}) {
    if (mesgul !== null) return;
    mesgul = setTimeout(mesgul_birak, MESGUL_SURESI);
    son_istek = { ...ilgili, zaman: performance.now() };
    yardim.gonder({ tip: "hamle", ...hamle });
  }

  // Onay sorusu ("Aç?", "Yine de at?"): sadece açıldığı el ve sıra hâlâ sürüyorsa evet işe yarar.
  // Sıra ya da el değişince soru kendiliğinden kapanır (ciz içinde).
  function onayla(metin, evet_yazisi, evet_ise, secenek) {
    const anahtar = hamle_anahtari(son_durum);
    const no = yardim.onay_sor(metin, evet_yazisi, () => {
      acik_onay = null;
      if (hamle_anahtari(son_durum) === anahtar) evet_ise();
    }, secenek);
    acik_onay = { no, anahtar };
  }

  function onayi_kapat() {
    if (acik_onay) yardim.onay_kapat(acik_onay.no);
    acik_onay = null;
  }

  // Sunucudan hata geldi (bildirimi ana.js gösterir): son hamlenin taşı ya da düğmesi sallanır.
  function hata_geldi() {
    mesgul_birak();
    // Atma alanına bırakılıp gizlenen taş hemen geri görünsün (sallanması görülsün).
    son_birakma = null;
    tumunu_iptal();
    const istek = son_istek;
    son_istek = null;
    if (!istek || performance.now() - istek.zaman > HATA_ESLESME) return;
    const oge = (istek.k !== undefined && istaka_taslari.get(istek.k)) || (istek.dugme && $(istek.dugme));
    sallandir(oge || null);
  }

  // Ekranın kendi fark ettiği sorun (sunucuya hiç gitmeden): bildirim + düğme sallanır.
  function yerel_hata(metin, dugme_id) {
    yardim.bildirim(metin);
    sallandir($(dugme_id));
  }

  // Sırası bende ve çekme/atma aşamasında mıyım?
  function sira_bende(asama) {
    const d = son_durum;
    return Boolean(d?.el) && d.asama === "oyun" && d.el.sira === d.ben && d.el.asama === asama;
  }

  // --- Seçme ---

  function sec(k) {
    secili_k = secili_k === k ? null : k;
    if (son_durum) {
      istakayi_ciz(son_durum);
      isle_hedeflerini_ciz(son_durum, son_aktif);
    }
    oklari_gerekirse_kapat();
  }

  // --- Sürükleme (ıstakada yer değiştirme ve atma alanına bırakma) ---

  // Bırakılabilecek yerlerin ekrandaki dikdörtgenleri: 30 yuva ve atma alanı ("Senin attığın").
  // Yuvalar arasındaki ince boşluğa bırakılan taş da yanındaki yuvaya gitsin diye her yuva biraz genişletilir.
  function birakma_alanlari() {
    const alanlar = kuyular.map((kuyu, no) => {
      const r = kuyu.getBoundingClientRect();
      return {
        tur: "yuva", no,
        left: r.left - YUVA_PAYI, top: r.top - YUVA_PAYI, right: r.right + YUVA_PAYI, bottom: r.bottom + YUVA_PAYI,
      };
    });
    if (son_durum?.asama === "oyun" && son_durum.el) {
      const r = $("atilan-ben").getBoundingClientRect();
      alanlar.push({ tur: "at", left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    return alanlar;
  }

  // Sürüklenen taşın altındaki hedef hafifçe vurgulanır.
  function hedef_vurgula(hedef) {
    kuyular.forEach((kuyu, no) => kuyu.classList.toggle("surukle-hedef", hedef?.tur === "yuva" && hedef.no === no));
    $("atilan-ben").classList.toggle("surukle-hedef", hedef?.tur === "at");
  }

  // kutu: hayaletin bırakıldığı yer. Taş ıstakada kalıyorsa (yeni yuvasına ya da eski yerine)
  // oradan kayarak oturur; atma alanına bırakılıp gönderildiyse cevap gelince oradan uçar.
  function birakildi(k, nokta, kutu) {
    const hedef = birakma_hedefi(nokta, birakma_alanlari());
    if (!son_durum) return;
    // Atma alanına bırakılıp gönderilen taş, cevap gelene kadar ıstakada görünmez (yoksa bir an
    // ıstakaya dönüp sonra uçar). Yeni durum gelince ya da en geç kısa süre sonra yeniden görünür
    // (sunucu reddederse taş yerinde durur ve sallanır).
    // Atma reddedilirse (ör. önce taş çekmen gerek) taş önce yerine kayar, SONRA sallanır:
    // ikisi aynı anda oynasaydı kayma ("translate") sallanmayı örterdi.
    let sallanacak = false;
    if (hedef?.tur === "at" && tas_at(k, () => { sallanacak = true; })) {
      son_birakma = { k, kutu, zaman: performance.now() };
      gizle(istaka_taslari.get(k), BIRAKMA_HATIRASI / 3);
      return;
    }
    const d = son_durum;
    const kaymalar = istakayi_kaydirarak_ciz(d, () => {
      // Hedef o anki (belki sürükleme sırasında yeniden çizilmiş) ıstakaya göre uygulanır.
      const kaynak = yuvalar.indexOf(k);
      if (hedef?.tur !== "yuva" || kaynak === -1 || kaynak === hedef.no) return;  // yerine döner
      yuvalar = tasi(yuvalar, kaynak, hedef.no);          // dolu yuvaysa iki taş yer değiştirir
      istaka_kaydet(d);
    }, kutu ? [[k, kutu]] : null);
    if (sallanacak) {
      // Kayma bitince (ya da yeni durum gelip iptal edilince) sallan; kayma yoksa hemen.
      Promise.allSettled(kaymalar.map((a) => a.finished))
        .then(() => sallandir(istaka_taslari.get(k)));
    }
  }

  const surukleme = surukleme_kur($("istaka"), {
    dokunuldu: sec,
    // Sürükleme başlarken süren kaymalar bitirilir: taşlar yerlerinde, hedefler doğru ölçülür.
    basladi: (k) => {
      tumunu_iptal();
      istaka_taslari.get(k)?.classList.add("suruklenen");
    },
    uzerinde: (nokta) => hedef_vurgula(birakma_hedefi(nokta, birakma_alanlari())),
    birakildi,
    bitti: (k) => {
      hedef_vurgula(null);
      istaka_taslari.get(k)?.classList.remove("suruklenen");
    },
  });

  // --- Atma ---

  // Taşı atar; okey ya da işlek taşsa önce onay sorar. Karar her zaman EN SON gelen duruma göre
  // verilir: atma şu an mümkün değilse (ör. hızlıca çekip sürükledin, çekme cevabı henüz gelmedi)
  // hiçbir şey gönderilmez, taş yerinde kalır ve kısa bir ipucu çıkar ("Önce taş çek").
  // Böylece okey/işlek onayı hiçbir yoldan atlanamaz.
  // Dönen: hamle hemen gönderildiyse true (onay sorulduysa ya da gönderilmediyse false).
  // sallat: atma olmazsa taşı sallayan iş (sürükle-bırakta taş önce yerine kaysın diye sonraya bırakılır).
  function tas_at(k, sallat = () => sallandir(istaka_taslari.get(k))) {
    const d = son_durum;
    const tas = taslar_haritasi(d).get(k);
    if (!tas || mesgul !== null) return false;
    const karar = atis_karari(tas, d);
    if (!karar.gonder) {
      yardim.bildirim(karar.ipucu, "bilgi");
      sallat();
      return false;
    }
    const gonder = () => hamle_gonder({ islem: "at", kimlik: k }, { k });
    if (karar.soru) {
      onayla(karar.soru, "At", gonder);
      return false;
    }
    gonder();
    return true;
  }

  $("dugme-at").addEventListener("click", () => {
    if (secili_k === null) {
      yerel_hata("Atacağın taşı seç ya da atma alanına sürükle", "dugme-at");
      return;
    }
    tas_at(secili_k);
  });

  // --- Çekme: ortadaki desteye ya da soldakinin taşına dokun ---
  // Çekme aşamasında sıra bendeyse her dokunuş sunucuya gider; alınamıyorsa (ör. üstteki okey)
  // sunucu nedenini söyler.

  $("orta-deste").closest(".orta-kume").addEventListener("click", () => {
    if (sira_bende("cek")) hamle_gonder({ islem: "ortadan_cek" }, { dugme: "orta-deste" });
  });
  $("atilan-sol").addEventListener("click", () => {
    if (sira_bende("cek")) hamle_gonder({ islem: "yandan_cek" }, { dugme: "atilan-sol" });
  });

  $("dugme-geri-birak").addEventListener("click", () => {
    hamle_gonder({ islem: "geri_birak" }, { dugme: "dugme-geri-birak" });
  });

  // --- Açma ---

  $("dugme-ac").addEventListener("click", () => {
    const d = son_durum;
    if (!d?.el) return;
    const { perler, toplam } = ac_istegi(yuvalar, taslar_haritasi(d), d.el.okey);
    if (perler.length === 0) {
      yerel_hata("Istakada per yok: perleri aralarında boş yuva bırakarak diz", "dugme-ac");
      return;
    }
    if (mesgul !== null) return;
    onayla(`${perler.length} per, yaklaşık ${toplam} - Aç?`, "Aç",
      () => hamle_gonder({ islem: "ac", perler }, { dugme: "dugme-ac" }), { tehlike: false });
  });

  $("dugme-cift-ac").addEventListener("click", () => {
    if (!son_durum?.el) return;
    const { ciftler, hatali } = cift_ac_istegi(yuvalar);
    if (hatali) {
      yerel_hata("Çiftleri ikişer ikişer, aralarında boş yuva bırakarak diz", "dugme-cift-ac");
      return;
    }
    if (mesgul !== null) return;
    onayla(`${ciftler.length} çift - Çift aç?`, "Çift aç",
      () => hamle_gonder({ islem: "cift_ac", ciftler }, { dugme: "dugme-cift-ac" }), { tehlike: false });
  });

  // --- İşleme ve okey alma: taş seçiliyken yerdeki pere (ya da perdeki okeye) dokun ---

  $("dugme-isle").addEventListener("click", () => {
    yardim.bildirim(secili_k === null
      ? "İşleyeceğin taşı seç, sonra yerdeki pere dokun"
      : "Şimdi taşı işleyeceğin pere dokun", "bilgi");
  });

  $("yer-perler").addEventListener("click", (olay) => {
    const kutu = olay.target.closest(".yer-per");
    const d = son_durum;
    if (!kutu || !kutu.dataset.anahtar?.startsWith("p") || !sira_bende("at")) return;
    if (secili_k === null) {
      yardim.bildirim("Önce ıstakadan işleyeceğin taşı seç", "bilgi");
      return;
    }
    const per_no = Number(kutu.dataset.anahtar.slice(1));
    const per = d.el.yer_perler[per_no];
    const tas = taslar_haritasi(d).get(secili_k);
    if (!per || !tas) return;
    const k = secili_k;
    // Perdeki okeye dokunulduysa ve seçili taş okeyin yerine uyuyorsa: okeyi al, yerine seçili taşı koy.
    // Uymuyorsa okeye dokunmak da perin kendisine dokunmak sayılır (işleme denenir).
    const dokunulan = olay.target.closest(".tas");
    const per_tasi = dokunulan && per.taslar.find((t) => String(t.k) === dokunulan.dataset.k);
    if (per_tasi && joker_mi(per_tasi, d.el.okey) && okey_alinir_mi(per, tas, d.el.okey)) {
      hamle_gonder({ islem: "okey_al", kimlik: k, per_no }, { k });
      return;
    }
    // Taş perin iki ucuna da uyuyorsa "başa / sona" sorulur; tek uca uyuyorsa doğrudan oraya.
    // Hiçbir uca uymuyorsa yine de sunucuya sorulur ("son"): neden olmadığını o söyler.
    const konumlar = isle_konumlari(per, tas, d.el.okey);
    if (konumlar.length === 2) oklari_goster(kutu, { k, per_no });
    else hamle_gonder({ islem: "isle", kimlik: k, per_no, konum: konumlar[0] ?? "son" }, { k });
  });

  // Seçili taş işlenebilecek (ya da okeyi alınabilecek) perler hafifçe parlar.
  function isle_hedeflerini_ciz(d, aktif) {
    const tas = secili_k !== null ? taslar_haritasi(d).get(secili_k) : null;
    const okey = d.el?.okey;
    for (const kutu of $("yer-perler").querySelectorAll(".yer-per")) {
      const anahtar = kutu.dataset.anahtar ?? "";
      const per = anahtar.startsWith("p") ? d.el?.yer_perler[Number(anahtar.slice(1))] : null;
      const hedef = Boolean(tas && per && aktif.has("isle")
        && (isle_konumlari(per, tas, okey).length > 0 || okey_alinir_mi(per, tas, okey)));
      kutu.classList.toggle("isle-hedef", hedef);
    }
  }

  // "Başa / Sona" okları: perin üstünde küçük bir panel. Dışarıya dokununca kapanır.
  const oklar = document.createElement("div");
  oklar.className = "isle-oklar panel";
  oklar.hidden = true;
  oklar.innerHTML = `
    <button class="dugme ikinci" type="button" data-konum="bas">${OK_SOL}<span>Başa</span></button>
    <button class="dugme ikinci" type="button" data-konum="son"><span>Sona</span>${OK_SAG}</button>`;
  document.body.append(oklar);
  let ok_hedefi = null;   // { k, per_no }

  function oklari_goster(kutu, hedef) {
    ok_hedefi = hedef;
    oklar.hidden = false;
    const r = kutu.getBoundingClientRect();
    const yukseklik = oklar.offsetHeight;
    // Perin üstüne sığmıyorsa altına konur.
    const ust = r.top - yukseklik - 6 >= 4 ? r.top - yukseklik - 6 : r.bottom + 6;
    const sol = Math.min(Math.max(4, r.left + r.width / 2 - oklar.offsetWidth / 2),
      window.innerWidth - oklar.offsetWidth - 4);
    oklar.style.left = `${sol}px`;
    oklar.style.top = `${ust}px`;
  }

  function oklari_kapat() {
    oklar.hidden = true;
    ok_hedefi = null;
  }

  // Seçim değişti ya da sıra benden gitti: oklar artık geçersiz.
  function oklari_gerekirse_kapat() {
    if (ok_hedefi && (ok_hedefi.k !== secili_k || !sira_bende("at"))) oklari_kapat();
  }

  oklar.addEventListener("click", (olay) => {
    const dugme = olay.target.closest("button");
    if (!dugme || !ok_hedefi) return;
    const { k, per_no } = ok_hedefi;
    oklari_kapat();
    hamle_gonder({ islem: "isle", kimlik: k, per_no, konum: dugme.dataset.konum }, { k });
  });
  document.addEventListener("pointerdown", (olay) => {
    if (!oklar.hidden && !oklar.contains(olay.target)) oklari_kapat();
  }, true);

  // --- Üst bar ve rakipler ---

  function ust_bari_ciz(d) {
    $("oyun-kod").textContent = d.kod;
    // Oyun bitince yönetici bir sonraki oyun için el sayısını değiştirebilir (d.el_sayisi değişir);
    // üst bar biten oyunun el sayısını göstermeye devam etsin: son elin numarası = oynanan el sayısı.
    const el_sayisi = d.asama === "bitti" ? d.el_no : d.el_sayisi;
    $("oyun-el").textContent = `El ${d.el_no} / ${el_sayisi}`;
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

  // Masadan tamamen çıkılınca (ana sayfaya dönüş) geri sayım durur, saniye yazısı silinir.
  function durdur() {
    clearInterval(sayac);
    sayac = null;
    sayac_temizle();
  }

  function sayac_temizle() {
    for (const kart of Object.values(rakip_kartlari)) kart.classList.remove("az-sure");
    $("masa-durum").classList.remove("az-sure");
    $("durum-sure").textContent = "";
  }

  // --- Animasyonlar: çizimden sonra, eski yerlerden yeni yerlere ---

  // Masadaki bütün gerçek taş öğeleri (okey kutusundaki gösterim taşı hariç: o gerçek bir taş değil).
  function ekran_taslari() {
    return [...$("oyun").querySelectorAll(".tas[data-k]")].filter((o) => o.dataset.k !== "okey");
  }

  function rakip_avatari(d, koltuk) {
    return rakip_kartlari[koltuk_yeri(d.ben, koltuk)].querySelector(".rakip-avatar");
  }

  // Taşın bulunduğu bölge: "istaka", "yer" (yerdeki perler) ya da null (gösterge, atılan yuvaları).
  function tas_bolgesi(oge) {
    if (oge.closest("#istaka")) return "istaka";
    if (oge.closest("#yer-perler")) return "yer";
    return null;
  }

  // Atma alanına bıraktığım taşın hatırası: sadece taş bu durumda gerçekten elimden çıktıysa
  // kullanılır (oradan uçar). Taş hâlâ elimdeyse (ör. araya bir botun durumu girdi) bir sonraki
  // duruma saklanır; süresi dolduysa unutulur.
  function birakma_hatirasi(d) {
    if (!son_birakma) return null;
    if (performance.now() - son_birakma.zaman >= BIRAKMA_HATIRASI) {
      son_birakma = null;
      return null;
    }
    if (d.el.elim.some((t) => t.k === son_birakma.k)) return null;
    const birakma = son_birakma;
    son_birakma = null;
    return birakma;
  }

  // Bir taş artık başka yerde mi (yarım pikselden az fark "aynı yer" sayılır)?
  function yer_degisti(a, b) {
    return Math.abs(a.left - b.left) >= 0.5 || Math.abs(a.top - b.top) >= 0.5 || Math.abs(a.width - b.width) >= 0.5;
  }

  // eski_konumlar: çizimden önce ölçülen taş yerleri (data-k -> kutu).
  // eski_ogeler: çizimden önce her taşın öğesi ve bulunduğu bölge (data-k -> { oge, bolge }).
  function hareketleri_oynat(onceki, d, eski_konumlar, eski_ogeler) {
    if (!d.el) return;
    // İlk çizim ya da yeni el: taş kimlikleri yeniden kullanıldığı için kaydırma yok, taşlar dağıtılır.
    if (!onceki?.el || el_anahtari_bul(onceki) !== el_anahtari_bul(d)) {
      dagit(yuvalar.filter((k) => k !== null).map((k) => istaka_taslari.get(k)));
      return;
    }
    const olaylar = fark_bul(onceki, d, d.ben);
    const plan = hareket_plani(d, olaylar, eski_konumlar, eski_ogeler);
    plani_oynat(plan, d, olaylar);
  }

  // 1. adım (sadece ölçme): her taş için ne olacağına karar verilir, gereken bütün kutular ölçülür.
  // Ölçme ve animasyon başlatma (yazma) ayrı döngülerde: tarayıcı düzeni bir kez hesaplar.
  function hareket_plani(d, olaylar, eski_konumlar, eski_ogeler) {
    const suruklenen = String(surukleme.suruklenen());
    const ogeler = ekran_taslari().filter((o) => o.dataset.k !== suruklenen);
    const yeni_konumlar = konumlari_olc(ogeler);
    const birakma = birakma_hatirasi(d);
    const cekilen_ortadan = new Set(olaylar.filter((o) => o.tur === "cektim" && o.kaynak === "orta").map((o) => String(o.kimlik)));
    const rakip_atislari = new Map(olaylar.filter((o) => o.tur === "rakip_atti").map((o) => [String(o.tas.k), o]));
    const rakip_inenler = new Set(olaylar
      .filter((o) => o.tur === "yere_indi" && o.koltuk !== d.ben)
      .flatMap((o) => o.kimlikler.map(String)));

    const plan = { kaydir: [], uc: [], belir: [], solan: [], eski_konumlar, yeni_konumlar };
    const deste = $("orta-deste").getBoundingClientRect();
    for (const oge of ogeler) {
      const k = oge.dataset.k;
      const yeni = yeni_konumlar.get(k);
      let eski = eski_konumlar.get(k);
      if (birakma && String(birakma.k) === k && birakma.kutu) eski = birakma.kutu;   // atma alanına bıraktığım taş
      if (eski) {
        if (!yer_degisti(eski, yeni)) continue;
        // Aynı bölgede (ıstaka ya da yer) aynı öğe olarak kalan taş kendisi kayar (yerdeki
        // perler kayınca da taş kutusunun içinde kalır, kırpılır); başka bir yere geçen (atılan,
        // yere inen, yandan çekilen) taş üstte uçan bir kopyayla gider.
        const once = eski_ogeler.get(k);
        const yerinde_kaldi = once?.oge === oge && once.bolge !== null && once.bolge === tas_bolgesi(oge);
        if (yerinde_kaldi && eski !== birakma?.kutu) plan.kaydir.push(oge);
        else plan.uc.push({ oge, eski, yeni, yere: tas_bolgesi(oge) === "yer", stil: tas_stili(oge) });
      } else if (cekilen_ortadan.has(k)) {
        plan.uc.push({ oge, eski: deste, yeni, kavis: 22, stil: tas_stili(oge) });
      } else if (rakip_atislari.has(k)) {
        const avatar = rakip_avatari(d, rakip_atislari.get(k).koltuk).getBoundingClientRect();
        plan.uc.push({ oge, eski: avatar, yeni, kavis: 10, stil: tas_stili(oge) });
        rakip_atislari.delete(k);
      } else if (rakip_inenler.has(k)) {
        plan.belir.push(oge);
      }
    }
    // Yığını ekranda görünmeyen rakiplerin (karşıdaki ve sağdaki) attığı taş: avatarının yanında
    // belirip masaya doğru kayarak söner, kimin ne attığı görülsün.
    if (rakip_atislari.size > 0) {
      const zemin = $("yer-perler").getBoundingClientRect();
      const orta = { x: zemin.left + zemin.width / 2, y: zemin.top + zemin.height / 2 };
      for (const olay of rakip_atislari.values()) {
        plan.solan.push({ olay, kutu: rakip_avatari(d, olay.koltuk).getBoundingClientRect(), orta });
      }
    }
    return plan;
  }

  // 2. adım (sadece yazma): animasyonlar başlatılır.
  function plani_oynat(plan, d, olaylar) {
    flip_kaydir(plan.kaydir, plan.eski_konumlar, 300, plan.yeni_konumlar);
    let yere_sira = 0;
    for (const u of plan.uc) {
      // Yere inen taşlar arka arkaya (kısa aralıkla) uçar: per yerine dizilerek oturur.
      const gecikme = u.yere ? Math.min(yere_sira++ * 35, 200) : 0;
      uc(u.oge, u.eski, u.yeni, u.yere ? 420 : 380, { kavis: u.kavis ?? (u.yere ? 16 : 0), gecikme, stil: u.stil });
    }
    plan.belir.forEach((oge, sira) => belir(oge, 360, Math.min(sira * 40, 240)));
    for (const { olay, kutu, orta } of plan.solan) {
      sol_ve_kay(tas_ogesi(olay.tas, { okey: d.el.okey, mini: true }), kutu, orta);
    }
    for (const olay of olaylar) {
      if (olay.tur !== "sira_degisti" || d.asama !== "oyun") continue;
      if (olay.koltuk === d.ben) zipla($("masa-durum").querySelector(".durum-halka"));
      else sira_parlat(rakip_avatari(d, olay.koltuk));
    }
  }

  // --- Hepsi ---

  function ciz(d) {
    // Önce süren animasyonlar bitmiş haline atlar, sonra taşların şimdiki yerleri ölçülür.
    tumunu_iptal();
    const onceki = son_durum;
    const eski_taslar = ekran_taslari();
    const eski_konumlar = konumlari_olc(eski_taslar);
    const eski_ogeler = new Map(eski_taslar.map((o) => [o.dataset.k, { oge: o, bolge: tas_bolgesi(o) }]));
    son_durum = d;
    mesgul_birak();                     // yeni durum geldi: bekleyen hamlenin cevabı geldi sayılır
    const aktif = aktif_dugmeler(d);
    son_aktif = aktif;
    // Açık soru başka bir sıraya / ele aitse artık geçersiz: kapanır.
    if (acik_onay && hamle_anahtari(d) !== acik_onay.anahtar) onayi_kapat();
    $("masa").dataset.asama = d.asama;
    ust_bari_ciz(d);
    rakipleri_ciz(d);
    ortayi_ciz(d);
    atilanlari_ciz(d, aktif);
    perleri_ciz(d);
    istakayi_esitle(d);
    // Sürüklenen taş bu durumda elden çıktıysa (ör. süre bitti, sunucu attı) sürükleme iptal:
    // hayalet silinir, kaybolan taşı bırakmaya çalışmayız.
    const suruklenen = surukleme.suruklenen();
    if (suruklenen !== null && !yuvalar.includes(suruklenen)) surukleme.iptal();
    istakayi_ciz(d);
    isle_hedeflerini_ciz(d, aktif);
    oklari_gerekirse_kapat();
    dugmeleri_ciz(d, aktif);
    durumu_ciz(d);
    sayaci_kur(d);
    // El sonu / oyun sonu panelinin üstünden taş uçmasın: hareketler sadece oyun sürerken oynar,
    // değilse süren her şey son haline atlatılır, sonra panel çizilir.
    if (d.asama === "oyun") hareketleri_oynat(onceki, d, eski_konumlar, eski_ogeler);
    else tumunu_iptal();
    sonu.ciz(d);
  }

  // Tepki balonunun yeri: rakipler için avatarının yanı (masanın içine doğru), benim için alttaki
  // durum yazısının üstü.
  function balon_yeri(koltuk) {
    if (!son_durum) return null;
    if (koltuk === son_durum.ben) return { kutu: $("masa-durum").getBoundingClientRect(), yon: "ust" };
    const yon = { ust: "alt", sol: "sag", sag: "sol" }[koltuk_yeri(son_durum.ben, koltuk)];
    return { kutu: rakip_avatari(son_durum, koltuk).getBoundingClientRect(), yon };
  }

  return { ciz, hata_geldi, balon_yeri, durdur };
}
