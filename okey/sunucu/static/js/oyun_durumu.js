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
// (sunucu "Atılan okey yandan alınamaz" der) ve bu tur geri bırakmamış olmalıyım (yandan_yasak).
function yandan_alinabilir(durum) {
  const { el } = durum;
  if (el.yandan_yasak) return false;
  const ust = el.atilanlar[soldaki(durum.ben)]?.ust;
  return Boolean(ust) && !joker_mi(ust, el.okey);
}

// O an basılabilecek işlerin kümesi. Elemanlar:
// "ortadan_cek", "yandan_cek", "geri_birak", "ac", "cift_ac", "isle", "okey_al", "at".
// Sunucudaki kurallarla aynı: per açan yine per açabilir ama çift açamaz; çift açan sadece
// çift açabilir, işleyemez ve okey alamaz. Yandan aldığım taş henüz kullanılmadıysa atamam
// (sunucu "Yandan aldığın taşı kullanmalısın" der): ya açarken kullanırım ya geri bırakırım.
export function aktif_dugmeler(durum) {
  const aktif = new Set();
  if (!sira_bende(durum)) return aktif;
  const { el, ben } = durum;

  if (el.asama === "cek") {
    aktif.add("ortadan_cek");
    if (yandan_alinabilir(durum)) aktif.add("yandan_cek");
    return aktif;
  }

  const yandan_bekliyor = el.yandan_alinan !== null && el.yandan_alinan !== undefined;
  if (!yandan_bekliyor) aktif.add("at");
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
  if (yandan_bekliyor) aktif.add("geri_birak");
  return aktif;
}

// Bir oyuncunun yerine bot mu oynuyor (koltuk bot ya da bağlantısı kopan insana bot devredildi)?
export function bot_oynuyor_mu(koltuk) {
  return Boolean(koltuk && (koltuk.bot || koltuk.bot_devrede));
}

// Bağlantısı kopan bir insanın yerine bot mu oynuyor? (Gerçek botun adı zaten "Bot N".)
function devredilmis_mi(koltuk) {
  return Boolean(koltuk && !koltuk.bot && koltuk.bot_devrede);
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
  return devredilmis_mi(koltuk) ? `${isim} (bot) oynuyor` : `${isim} oynuyor`;
}

// --- "Ayşe'den", "Mehmet'ten", "Oya'dan", "Bot 3'ten" ---

const KALIN_UNLULER = "aıou";
const INCE_UNLULER = "eiöü";
const SERT_UNSUZLER = "fstkçşhp";   // "fıstıkçı şahap": bunlardan sonra -den yerine -ten
// Sayıyla biten isimde ek, sayının son okunan kelimesine göre:
// birler: (sıfır), bir, iki, üç, dört, beş, altı, yedi, sekiz, dokuz
const BIRLER_EKI = ["'dan", "'den", "'den", "'ten", "'ten", "'ten", "'dan", "'den", "'den", "'dan"];
// onlar: on, yirmi, otuz, kırk, elli, altmış, yetmiş, seksen, doksan
const ONLAR_EKI = [null, "'dan", "'den", "'dan", "'tan", "'den", "'tan", "'ten", "'den", "'dan"];

// "20" -> "'den" (yirmi), "100" -> "'den" (yüz), "13" -> "'ten" (on üç), "0" -> "'dan" (sıfır).
function sayi_eki(rakamlar) {
  const sayi = rakamlar.replace(/^0+(?=\d)/, "");
  if (/^0+$/.test(sayi)) return BIRLER_EKI[0];
  const son = Number(sayi.slice(-1));
  if (son !== 0) return BIRLER_EKI[son];
  const sifirlar = sayi.length - sayi.replace(/0+$/, "").length;
  if (sifirlar === 1) return ONLAR_EKI[Number(sayi.slice(-2, -1))];
  if (sifirlar < 6) return "'den";                  // yüz, bin
  return "'dan";                                    // milyon (ve üstü, kabaca)
}

// İsme ayrılma hali eki ekler: son ünlü kalınsa -dan, inceyse -den; sert ünsüzle bitiyorsa d -> t.
export function isimden(isim) {
  const metin = String(isim).trim();
  const sondaki_sayi = metin.match(/\d+$/);
  if (sondaki_sayi) return metin + sayi_eki(sondaki_sayi[0]);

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
