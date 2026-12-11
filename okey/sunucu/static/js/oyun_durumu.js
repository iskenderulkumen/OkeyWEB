// Oyun ekranının saf (DOM kullanmayan) kararları: o an hangi hamle düğmeleri basılabilir,
// alttaki durum yazısı, "Ayşe'den al" etiketindeki Türkçe ek, sürüklenen taşın nereye bırakıldığı,
// "Aç" / "Çift aç" ile sunucuya ne yollanacağı, taşın pere başa mı sona mı işleneceği ve atış onayı.
// Kuralların tek yetkilisi sunucudur; buradaki kararlar sadece ekranı yönlendirmek içindir.
import { joker_mi, islek_mi, yaklasik_toplam, seri_sayilari, grup_sayilari } from "./kurallar.js";
import { gruplar } from "./istaka.js";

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
    if (el.asama === "cek") return "Sıra sende - taş çek";
    // Yandan aldığım taş bekliyorken atamam: ya onunla açarım/işlerim ya geri bırakırım.
    if (el.yandan_alinan !== null && el.yandan_alinan !== undefined) {
      return "Sıra sende - yandan aldığın taşı kullan ya da geri bırak";
    }
    return "Sıra sende - taş at";
  }
  const koltuk = durum.koltuklar[el.sira];
  const isim = koltuk?.isim ?? "";
  return devredilmis_mi(koltuk) ? `${isim} (bot) oynuyor` : `${isim} oynuyor`;
}

// --- Sürükle-bırak: taş nereye bırakıldı? ---

// nokta: {x, y} (parmağın/farenin ekrandaki yeri).
// alanlar: [{tur: "yuva", no, left, top, right, bottom}, {tur: "at", left, top, right, bottom}, ...]
// (getBoundingClientRect ile ölçülen dikdörtgenler). Nokta hangi alanın içindeyse o döner:
// {tur: "yuva", no} ya da {tur: "at"}. Hiçbirinin içinde değilse null: taş eski yerine döner.
export function birakma_hedefi(nokta, alanlar) {
  for (const alan of alanlar) {
    const icinde = nokta.x >= alan.left && nokta.x <= alan.right
      && nokta.y >= alan.top && nokta.y <= alan.bottom;
    if (!icinde) continue;
    return alan.tur === "yuva" ? { tur: "yuva", no: alan.no } : { tur: alan.tur };
  }
  return null;
}

// --- "Aç" ve "Çift aç" istekleri ---

// taslar: kimlik -> taş; Map ya da düz nesne olabilir.
function tas_bul(taslar, k) {
  return taslar instanceof Map ? taslar.get(k) : taslar[k];
}

// Grup geçerli bir per gibi görünüyor mu (seri ya da aynı sayı grubu)?
function per_gibi_mi(grup_taslari, okey) {
  return seri_sayilari(grup_taslari, okey) !== null || grup_sayilari(grup_taslari, okey) !== null;
}

// "Aç": ıstakada boş yuvayla ayrılmış gruplardan per gibi görünenler sunucuya yollanır.
// Per olmayan gruplar (dizdikten sonra sona kalan artan taşlar) yollanmaz; yoksa sunucu bütün açışı
// reddederdi. Toplam sadece önizleme içindir (okey bulunduğu yerin değeriyle sayılır).
// Dönen: {perler: [[kimlik, ...], ...], toplam}.
export function ac_istegi(yuvalar, taslar, okey) {
  const perler = gruplar(yuvalar).filter((grup) => {
    const grup_taslari = grup.map((k) => tas_bul(taslar, k));
    return grup_taslari.every(Boolean) && per_gibi_mi(grup_taslari, okey);
  });
  const toplam = yaklasik_toplam(perler.map((p) => p.map((k) => tas_bul(taslar, k))), okey);
  return { perler, toplam };
}

// "Çift aç": ıstakada tam 2 taşlı gruplar çift olarak yollanır; başka boydaki gruplar artan taştır.
// Hiç 2 taşlı grup yoksa hatali: ekran sunucuya bir şey yollamadan uyarır.
// Çiftin doğru olup olmadığına (aynı taş mı) sunucu karar verir.
export function cift_ac_istegi(yuvalar) {
  const ciftler = gruplar(yuvalar).filter((grup) => grup.length === 2);
  return { ciftler, hatali: ciftler.length === 0 };
}

// --- İşleme: taş yerdeki pere başa mı sona mı? ---

// Taşın pere eklenebildiği uçlar: ["bas"], ["son"], ["bas", "son"] ya da [].
// Grupta yön yoktur (sunucu "bas"ı da sona ekler), bu yüzden grup için sadece "son" denenir.
export function isle_konumlari(per, tas, okey) {
  const gecerli = per.tur === "seri"
    ? (taslar) => seri_sayilari(taslar, okey) !== null
    : (taslar) => grup_sayilari(taslar, okey) !== null;
  const konumlar = [];
  if (per.tur === "seri" && gecerli([tas, ...per.taslar])) konumlar.push("bas");
  if (gecerli([...per.taslar, tas])) konumlar.push("son");
  return konumlar;
}

// --- Atış onayı ---

// Taşı atmadan önce sorulacak soru; sorulmayacaksa null.
// Eli bitiren son taşta sorulmaz (sunucu ceza yazmaz). Okey ve işlek taş 101 cezadır.
export function atis_onayi(tas, durum) {
  const { el } = durum;
  if (el.elim.length <= 1) return null;
  if (joker_mi(tas, el.okey)) return "Okey atarsan 101 ceza. Yine de at?";
  if (islek_mi(tas, el.yer_perler ?? [], el.okey)) return "Bu taş işlek, 101 ceza. Yine de at?";
  return null;
}

// Bir atış sunucuya gönderilsin mi? Atma şu an mümkün değilse gönderilmez ve kısa bir ipucu döner
// (ör. hızlıca çekip sürükleyince çekme cevabı henüz gelmemişse "Önce taş çek"); taş yerine döner.
// Gönderilecekse okey / işlek taş için sorulacak soru da döner (yoksa null).
// Dönen: {gonder: false, ipucu} ya da {gonder: true, soru}.
export function atis_karari(tas, durum) {
  if (aktif_dugmeler(durum).has("at")) return { gonder: true, soru: atis_onayi(tas, durum) };
  const { el } = durum;
  if (!sira_bende(durum)) return { gonder: false, ipucu: "Sıra sende değil" };
  if (el.asama === "cek") return { gonder: false, ipucu: "Önce taş çek" };
  return { gonder: false, ipucu: "Önce yandan aldığın taşı kullan ya da geri bırak" };
}

// --- Yeni el / yeni sıra anahtarları ---

// Hangi el oynanıyor: "kod oyun_no el_no". Taş kimlikleri her elde yeniden kullanıldığı için
// bu anahtar değişince seçim, sürükleme ve açık sorular sıfırlanmalıdır.
export function el_anahtari(durum) {
  return `${durum.kod} ${durum.oyun_no} ${durum.el_no}`;
}

// Hangi el ve kimin sırası: açılan bir onay sorusu ("Aç?", "Yine de at?") sadece bu anahtar
// aynı kaldıysa geçerlidir. Aynı sırada çekme -> atma geçişi anahtarı değiştirmez. El yoksa null.
export function hamle_anahtari(durum) {
  if (!durum.el) return null;
  return `${el_anahtari(durum)} ${durum.el.sira}`;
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
