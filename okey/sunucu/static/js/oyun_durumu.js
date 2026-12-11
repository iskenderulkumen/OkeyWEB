// Oyun ekranının saf (DOM kullanmayan) kararları: o an hangi hamle düğmeleri basılabilir,
// alttaki durum yazısı ne olacak ve "Ayşe'den al" gibi etiketlerdeki Türkçe ek.
// Kuralların tek yetkilisi sunucudur; buradaki kararlar sadece düğmeleri açıp kapatmak içindir.
import { joker_mi } from "./kurallar.js";

// Soldaki oyuncunun koltuğu: onun attığı taşı ben alırım.
export function soldaki(ben) {
  return (ben + 3) % 4;
}

// Sıra bende mi ve oyun sürüyor mu?
function sira_bende(durum) {
  return durum.asama === "oyun" && Boolean(durum.el) && durum.el.sira === durum.ben;
}

// Soldakinin yığınından taş alınabilir mi: yığın boş olmamalı, üstteki taş okey olmamalı
// (sunucu "Atılan okey yandan alınamaz" der).
function yandan_alinabilir(durum) {
  const { el } = durum;
  const ust = el.atilanlar[soldaki(durum.ben)]?.ust;
  return Boolean(ust) && !joker_mi(ust, el.okey);
}

// O an basılabilecek işlerin kümesi. Elemanlar:
// "ortadan_cek", "yandan_cek", "geri_birak", "ac", "cift_ac", "isle", "okey_al", "at".
// Sunucudaki kurallarla aynı: per açan yine per açabilir ama çift açamaz; çift açan sadece
// çift açabilir, işleyemez ve okey alamaz.
export function aktif_dugmeler(durum) {
  const aktif = new Set();
  if (!sira_bende(durum)) return aktif;
  const { el, ben } = durum;

  if (el.asama === "cek") {
    aktif.add("ortadan_cek");
    if (yandan_alinabilir(durum)) aktif.add("yandan_cek");
    return aktif;
  }

  aktif.add("at");
  const acti = el.acti[ben];
  const cift_acti = el.cift_acti[ben];
  if (!acti) {
    aktif.add("ac");
    aktif.add("cift_ac");
  } else if (!cift_acti) {
    aktif.add("ac");
    aktif.add("isle");
    aktif.add("okey_al");
  } else {
    aktif.add("cift_ac");
  }
  if (el.yandan_alinan !== null && el.yandan_alinan !== undefined) aktif.add("geri_birak");
  return aktif;
}

// Bir oyuncunun yerine bot mu oynuyor (koltuk bot ya da bağlantısı kopan insana bot devredildi)?
export function bot_oynuyor_mu(koltuk) {
  return Boolean(koltuk && (koltuk.bot || koltuk.bot_devrede));
}

// Alttaki kısa durum yazısı (kalan saniye ayrıca, yanına eklenir).
export function durum_yazisi(durum) {
  if (durum.asama === "el_sonu") return "El bitti";
  if (durum.asama === "bitti") return "Oyun bitti";
  const { el } = durum;
  if (!el) return "";
  if (el.sira === durum.ben) {
    return el.asama === "cek" ? "Sıra sende - taş çek" : "Sıra sende - taş at";
  }
  const koltuk = durum.koltuklar[el.sira];
  const isim = koltuk?.isim ?? "";
  return bot_oynuyor_mu(koltuk) ? `${isim} (bot) oynuyor` : `${isim} oynuyor`;
}

// --- "Ayşe'den", "Mehmet'ten", "Oya'dan", "Bot 3'ten" ---

const KALIN_UNLULER = "aıou";
const INCE_UNLULER = "eiöü";
const SERT_UNSUZLER = "fstkçşhp";   // "fıstıkçı şahap": bunlardan sonra -den yerine -ten
// Sayıyla biten isimde ek, sayının okunuşuna göre: 0 sıfır, 1 bir, 2 iki, 3 üç ...
const RAKAM_EKI = ["'dan", "'den", "'den", "'ten", "'ten", "'ten", "'dan", "'den", "'den", "'dan"];

// İsme ayrılma hali eki ekler: son ünlü kalınsa -dan, inceyse -den; sert ünsüzle bitiyorsa d -> t.
export function isimden(isim) {
  const metin = String(isim).trim();
  const son = metin.slice(-1);
  if (son >= "0" && son <= "9") return metin + RAKAM_EKI[Number(son)];

  const kucuk = metin.toLocaleLowerCase("tr");
  let unlu = "e";                                  // ünlüsüz isimde varsayılan: -den
  for (const harf of [...kucuk].reverse()) {
    if (KALIN_UNLULER.includes(harf) || INCE_UNLULER.includes(harf)) {
      unlu = harf;
      break;
    }
  }
  const sert = SERT_UNSUZLER.includes(kucuk.slice(-1));
  const kalin = KALIN_UNLULER.includes(unlu);
  return metin + "'" + (sert ? "t" : "d") + (kalin ? "an" : "en");
}
