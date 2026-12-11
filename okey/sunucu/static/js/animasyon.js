// Oyun masasının hareketleri: iki durum arasındaki farkı bulur (saf, testli) ve taşları eski yerlerinden
// yenilerine kaydırır / uçurur (Web Animations API, sadece transform ve opacity). Kütüphane yok.
// Kural: ekran her zaman EN SON duruma göre çizilir; animasyon sadece "eski yerden yeni yere" bir geçiştir.
//
// Neden böyle (FLIP: First, Last, Invert, Play)?
// 1) Çizimden önce taşların ekrandaki yerleri ölçülür (First).
// 2) Ekran yeni duruma göre çizilir; taşlar artık doğru yerlerindedir (Last).
// 3) Her taş, kısa bir an için eski yerine geri itilmiş gibi gösterilir (Invert) ve oradan
//    yeni yerine kayar (Play). Animasyon iptal edilirse taş zaten doğru yerinde durur.
// Böylece art arda gelen durumlarda (botlar her saniye oynar) taş ne kaybolur ne çiftlenir:
// animasyon hiçbir zaman taşı taşımaz, sadece görüntüsünü bir süre kaydırır.

import { el_anahtari, soldaki } from "./oyun_durumu.js";

// ---------------------------------------------------------------------------
// Saf kısım (tarayıcı gerekmez, testli)
// ---------------------------------------------------------------------------

// Cihazda "hareketi azalt" açıksa bütün süreler 0 olur (animasyon hiç oynamaz).
export function sure(ms) {
  const azalt = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  return azalt ? 0 : ms;
}

// Yerdeki (perler + çiftler) bütün taş kimlikleri, ekrandaki sırayla.
function yerdeki_kimlikler(el) {
  return [...(el.yer_perler ?? []), ...(el.yer_ciftler ?? [])].flatMap((p) => p.taslar.map((t) => t.k));
}

// Önceki durumda olmayan tepkiler (her tepkinin kendi artan "id"si var).
function yeni_tepkiler(onceki, yeni) {
  const gorulen = new Set((onceki.tepkiler ?? []).map((t) => t.id));
  return (yeni.tepkiler ?? [])
    .filter((t) => !gorulen.has(t.id))
    .map((t) => ({ tur: "tepki", id: t.id, koltuk: t.koltuk, metin: t.metin }));
}

// Elime yeni gelen taşlar: soldakinin yığınının üstündeyse "yan", yerdeyse (okey alma) "yer", yoksa "orta".
function cektiklerim(once, sonra, ben) {
  const vardi = new Set(once.elim.map((t) => t.k));
  const yandaki = once.atilanlar[soldaki(ben)]?.ust?.k;
  const yerdeki = new Set(yerdeki_kimlikler(once));
  return sonra.elim
    .filter((t) => !vardi.has(t.k))
    .map((t) => ({
      tur: "cektim",
      kimlik: t.k,
      kaynak: t.k === yandaki ? "yan" : (yerdeki.has(t.k) ? "yer" : "orta"),
    }));
}

// Elimden çıkıp benim yığınımın üstüne geçen taş.
function attiklarim(once, sonra, ben) {
  const ust = sonra.atilanlar[ben]?.ust;
  if (!ust || once.atilanlar[ben]?.ust?.k === ust.k) return [];
  const elimdeydi = once.elim.some((t) => t.k === ust.k);
  return elimdeydi ? [{ tur: "attim", kimlik: ust.k }] : [];
}

// Rakiplerin yığınına yeni taş geldi (yığın büyüdü ve üstteki taş değişti).
function rakip_atislari(once, sonra, ben) {
  const olaylar = [];
  sonra.atilanlar.forEach((yigin, koltuk) => {
    const eski = once.atilanlar[koltuk];
    if (koltuk === ben || !yigin?.ust) return;
    if (yigin.sayi > (eski?.sayi ?? 0) && yigin.ust.k !== eski?.ust?.k) {
      olaylar.push({ tur: "rakip_atti", koltuk, tas: yigin.ust });
    }
  });
  return olaylar;
}

// Yere yeni inen taşlar (açma, çift açma, işleme). Kimin indirdiği: taşlar benim elimdeyse ben,
// değilse sırası olan oyuncu (rakip benim perime de işleyebilir; perin sahibi değil, işleyen önemli).
function yere_inenler(once, sonra, ben) {
  const vardi = new Set(yerdeki_kimlikler(once));
  const kimlikler = yerdeki_kimlikler(sonra).filter((k) => !vardi.has(k));
  if (kimlikler.length === 0) return [];
  const elim = new Set(once.elim.map((t) => t.k));
  const koltuk = kimlikler.some((k) => elim.has(k)) ? ben : once.sira;
  return [{ tur: "yere_indi", koltuk, kimlikler }];
}

// İki durum arasındaki farktan ekranda oynatılacak olayların listesi.
// Önceki durum yoksa (ilk çizim) hiç olay yoktur. Yeni el / yeni oyun başladıysa taş kimlikleri
// yeniden kullanıldığı için taş olayı üretilmez (taşlar baştan dağıtılır); sadece yeni tepkiler gelir.
export function fark_bul(onceki, yeni, ben) {
  if (!onceki || !yeni) return [];
  const tepkiler = yeni_tepkiler(onceki, yeni);
  const once = onceki.el;
  const sonra = yeni.el;
  if (!once || !sonra || el_anahtari(onceki) !== el_anahtari(yeni)) return tepkiler;
  const olaylar = [
    ...cektiklerim(once, sonra, ben),
    ...attiklarim(once, sonra, ben),
    ...rakip_atislari(once, sonra, ben),
    ...yere_inenler(once, sonra, ben),
  ];
  if (sonra.sira !== once.sira) olaylar.push({ tur: "sira_degisti", koltuk: sonra.sira });
  return [...olaylar, ...tepkiler];
}

// ---------------------------------------------------------------------------
// Ekran kısmı (tarayıcıda çalışır)
// ---------------------------------------------------------------------------

const EGRI = "cubic-bezier(.22, 1, .36, 1)";      // yumuşak ease-out (tema.css --egri ile aynı)
const YAY = "cubic-bezier(.34, 1.4, .64, 1)";     // hafif yaylanma (tema.css --yay ile aynı)

// Süren animasyonlar: her kayıt { animasyonlar: Animation[], temizle(): void }.
// tumunu_iptal hepsini hemen bitirir: animasyon iptal edilince taş zaten son yerinde görünür.
const surenler = new Set();

function kaydet(animasyonlar, temizle = () => {}) {
  const kayit = { animasyonlar, temizle };
  surenler.add(kayit);
  Promise.all(animasyonlar.map((a) => a.finished)).then(() => bitir(kayit), () => {});
  return kayit;
}

function bitir(kayit) {
  if (!surenler.delete(kayit)) return;   // zaten bitmiş (iptal edilmiş) olabilir
  kayit.temizle();
}

// Süren her animasyonu hemen sona atlatır (yeni durum geldi ya da sürükleme başladı).
// cancel() eşzamanlıdır: bu çağrıdan sonra ölçülen konumlar taşların gerçek yerleridir.
export function tumunu_iptal() {
  for (const kayit of [...surenler]) {
    for (const a of kayit.animasyonlar) a.cancel();
    bitir(kayit);
  }
}

// Öğelerin ekrandaki kutuları: data-k (taş kimliği) -> DOMRect. Önce hepsi ölçülür (tek düzen hesabı).
export function konumlari_olc(ogeler) {
  const konumlar = new Map();
  for (const oge of ogeler) konumlar.set(oge.dataset.k, oge.getBoundingClientRect());
  return konumlar;
}

function animasyon_var(oge) {
  return typeof oge?.animate === "function";
}

// Aynı kap içinde yeri değişen taşları eski yerinden yenisine kaydırır (taşın kendisi kayar).
// Önce bütün yeni konumlar ölçülür, sonra animasyonlar başlatılır: ölçme ve yazma karışmaz.
// yeni_konumlar verilirse (çağıran zaten ölçtüyse) yeniden ölçülmez.
// Dönen: başlatılan animasyonlar (bitişini bekleyip ardından başka bir şey oynatmak için).
export function flip_kaydir(ogeler, onceki_konumlar, ms = 300, yeni_konumlar = null) {
  const sure_ms = sure(ms);
  const baslayanlar = [];
  if (sure_ms === 0) return baslayanlar;
  const kaymalar = [];
  for (const oge of ogeler) {
    const eski = onceki_konumlar.get(oge.dataset.k);
    if (!eski) continue;
    const yeni = yeni_konumlar?.get(oge.dataset.k) ?? oge.getBoundingClientRect();
    const dx = eski.left - yeni.left;
    const dy = eski.top - yeni.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    kaymalar.push({ oge, dx, dy, buyume: yeni.width ? eski.width / yeni.width : 1 });
  }
  for (const { oge, dx, dy, buyume } of kaymalar) {
    if (!animasyon_var(oge)) continue;
    // "translate" ve "scale" ayrı özellikler: seçili taşın yukarı kalkışı (transform) bozulmaz.
    // Kayan taş komşularının üstünden geçsin diye kısa süre üstte durur.
    oge.classList.add("kayiyor");
    const a = oge.animate(
      [
        { translate: `${dx}px ${dy}px`, scale: `${buyume}` },
        { translate: "0 0", scale: "1" },
      ],
      { duration: sure_ms, easing: EGRI },
    );
    kaydet([a], () => oge.classList.remove("kayiyor"));
    baslayanlar.push(a);
  }
  return baslayanlar;
}

// Taşı (öğenin bir kopyasını) ekranın üstünde kaynak kutudan hedef kutuya uçurur. Gerçek öğe zaten
// hedefte durur; uçuş boyunca sadece görünmez olur. Kopya sayfanın en üstünde uçtuğu için kaydırılan
// ya da taşanı kesen kutular (yerdeki perler) onu yolda kırpmaz.
// kavis: yolun ortasında kaç piksel yukarı kalksın (çekmede hafif bir yay).
// stil: { fontSize, borderRadius } - öğenin yazı boyu ve köşesi; çağıran bunları ölçme adımında
// okur (tas_stili) ki animasyon başlatılan döngüde getComputedStyle çağrılmasın.
export function uc(oge, kaynak_kutu, hedef_kutu, ms = 380, { kavis = 0, gecikme = 0, stil = null } = {}) {
  const sure_ms = sure(ms);
  if (sure_ms === 0 || !animasyon_var(oge) || !hedef_kutu.width) return;
  const kopya = ucan_kopya(oge, hedef_kutu, stil ?? tas_stili(oge));
  const sx = kaynak_kutu.width / hedef_kutu.width;
  const sy = kaynak_kutu.height / hedef_kutu.height;
  const dx = kaynak_kutu.left - hedef_kutu.left;
  const dy = kaynak_kutu.top - hedef_kutu.top;
  const kareler = [
    { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
    { transform: "translate(0, 0) scale(1, 1)" },
  ];
  if (kavis) {
    kareler.splice(1, 0, {
      transform: `translate(${dx / 2}px, ${dy / 2 - kavis}px) scale(${(sx + 1) / 2 * 1.08}, ${(sy + 1) / 2 * 1.08})`,
      offset: 0.55,
    });
  }
  const zaman = { duration: sure_ms, delay: gecikme, easing: EGRI, fill: "backwards" };
  const ucus = kopya.animate(kareler, zaman);
  // Gerçek öğe uçuş boyunca (gecikme dahil) görünmez; animasyon bitince ya da iptal edilince geri gelir.
  const gizle = oge.animate([{ opacity: 0 }, { opacity: 0 }], { duration: sure_ms + gecikme });
  kaydet([ucus, gizle], () => kopya.remove());
}

// Uçan kopya: hedefteki öğenin görünüşü, hedef kutunun boyunda, sayfanın en üstünde.
// Taş boyları CSS değişkenleriyle geldiği için ölçüler kopyaya elle verilir (sürükleme hayaleti gibi).
// Uçan kopyanın öğeden alması gereken stil (ölçme adımında okunur).
export function tas_stili(oge) {
  const stil = getComputedStyle(oge);
  return { fontSize: stil.fontSize, borderRadius: stil.borderRadius };
}

function ucan_kopya(oge, kutu, stil) {
  const kopya = oge.cloneNode(true);
  kopya.classList.remove("secili", "suruklenen", "sallan-hata", "kayiyor", "gecici");
  kopya.classList.add("ucan-tas");
  kopya.removeAttribute("data-k");          // ekrandaki taşlarla karışmasın (data-k ile aranıyor)
  kopya.setAttribute("aria-hidden", "true");
  kopya.style.setProperty("--tas-g", kutu.width + "px");
  kopya.style.setProperty("--tas-y", kutu.height + "px");
  kopya.style.fontSize = stil.fontSize;
  kopya.style.borderRadius = stil.borderRadius;
  kopya.style.left = kutu.left + "px";
  kopya.style.top = kutu.top + "px";
  document.body.append(kopya);
  return kopya;
}

// Öğeyi bir süre görünmez tutar (ör. atma alanına bırakılan taş, cevap gelene kadar ıstakada
// görünmesin). Bu da bir animasyon: tumunu_iptal ya da süresinin dolması onu hemen geri getirir.
export function gizle(oge, ms) {
  if (sure(ms) === 0 || !animasyon_var(oge)) return;
  kaydet([oge.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms })]);
}

// Yeni beliren taş (rakibin açtığı per): küçükten büyüyerek ve hafif yaylanarak gelir.
export function belir(oge, ms = 360, gecikme = 0) {
  const sure_ms = sure(ms);
  if (sure_ms === 0 || !animasyon_var(oge)) return;
  const a = oge.animate(
    [{ opacity: 0, scale: "0.4" }, { opacity: 1, scale: "1" }],
    { duration: sure_ms, delay: gecikme, easing: YAY, fill: "backwards" },
  );
  kaydet([a]);
}

// Yeni el: ıstakadaki taşlar soldan sağa sırayla aşağıdan yukarı süzülerek yerine oturur.
export function dagit(ogeler, ms = 280, aralik = 14) {
  const sure_ms = sure(ms);
  if (sure_ms === 0) return;
  ogeler.forEach((oge, sira) => {
    if (!animasyon_var(oge)) return;
    const a = oge.animate(
      [{ opacity: 0, translate: "0 16px", scale: "0.85" }, { opacity: 1, translate: "0 0", scale: "1" }],
      { duration: sure_ms, delay: sira * aralik, easing: YAY, fill: "backwards" },
    );
    kaydet([a]);
  });
}

// Bir kutudan çıkıp hedefe doğru kısa yol alarak solan geçici görüntü (ör. ekranda yığını görünmeyen
// rakibin attığı taş: avatarının yanından masaya doğru kayıp kaybolur). oge geçicidir, sonunda silinir.
export function sol_ve_kay(oge, kaynak_kutu, hedef_nokta, ms = 450) {
  const sure_ms = sure(ms);
  if (sure_ms === 0 || !animasyon_var(oge)) return;
  oge.classList.add("ucan-tas", "solan");
  oge.removeAttribute("data-k");          // geçici görüntü: masadaki taşlarla karışmasın
  oge.setAttribute("aria-hidden", "true");
  const x = kaynak_kutu.left + kaynak_kutu.width / 2;
  const y = kaynak_kutu.top + kaynak_kutu.height / 2;
  oge.style.left = x + "px";
  oge.style.top = y + "px";
  document.body.append(oge);
  // Taşın ortası kutunun ortasına gelsin: kendi boyunun yarısı kadar geri çekilir
  // (.solan: büyüme/küçülme taşın ortasından olur).
  const yari = "translate(-50%, -50%)";
  const dx = (hedef_nokta.x - x) * 0.35;
  const dy = (hedef_nokta.y - y) * 0.35;
  const a = oge.animate(
    [
      { transform: `${yari} scale(.6)`, opacity: 0 },
      { transform: `${yari} scale(1.05)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${dx}px, ${dy}px) ${yari} scale(.9)`, opacity: 0 },
    ],
    { duration: sure_ms, easing: EGRI },
  );
  kaydet([a], () => oge.remove());
}

// Sıra değişimi: yeni sıradakinin avatarı kısa bir zıplar, çevresinden bir ışık dalgası yayılır
// (avatarın ::after katmanı) ve süre halkası (::before) küçükten açılarak dolar.
export function sira_parlat(avatar) {
  const sure_ms = sure(450);
  if (sure_ms === 0 || !animasyon_var(avatar)) return;
  const zaman = { duration: sure_ms, easing: EGRI };
  const animasyonlar = [
    avatar.animate([{ scale: "1" }, { scale: "1.14", offset: 0.35 }, { scale: "1" }], zaman),
  ];
  try {
    animasyonlar.push(avatar.animate([{ opacity: 0.9, scale: "1" }, { opacity: 0, scale: "1.7" }],
      { ...zaman, pseudoElement: "::after" }));
    animasyonlar.push(avatar.animate([{ scale: "0.6" }, { scale: "1" }],
      { duration: sure_ms, easing: YAY, pseudoElement: "::before" }));
  } catch {
    // Eski tarayıcı ::after / ::before animasyonunu bilmiyorsa sadece zıplama oynar.
  }
  kaydet(animasyonlar);
}

// Küçük bir "zıplama" (ör. sıra bana gelince alttaki süre halkası).
export function zipla(oge, ms = 360) {
  const sure_ms = sure(ms);
  if (sure_ms === 0 || !animasyon_var(oge)) return;
  kaydet([oge.animate([{ scale: "1" }, { scale: "1.25", offset: 0.4 }, { scale: "1" }],
    { duration: sure_ms, easing: EGRI })]);
}
