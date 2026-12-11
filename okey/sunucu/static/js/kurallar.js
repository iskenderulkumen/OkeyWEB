// Ekranın kendi başına yaptığı küçük kural tahminleri: oyuncuların masadaki yönü, okey/taş değeri,
// "bu taş işlek mi?" uyarısı ve "Aç" önizlemesindeki yaklaşık toplam. DOM kullanmaz.
// Kuralların tek yetkilisi sunucudur; buradaki hesaplar okey/kurallar/ içindeki Python kodunun çevirisidir.
//
// Taş biçimi (sunucu görünümü): {k: kimlik, r: renk, s: sayı (1-13, sahte okeyde 0), sahte: true/false}.
// Okey biçimi: {r, s}. Yerdeki per: {tur: "seri" | "grup", taslar: [taş...], sahip}.

// Kendi koltuğum altta; sıradaki oyuncu (ben+1) sağda, karşım (ben+2) üstte, soldaki (ben+3) solda.
// Soldaki oyuncunun attığı taşı alırım, ben de sağdakine taş atarım.
export function koltuk_yeri(ben, koltuk) {
  return ["alt", "sag", "ust", "sol"][(koltuk - ben + 4) % 4];
}

// Gerçek okey (joker): okeyle aynı renk ve sayı, sahte değil. (tas.py: Okey.joker_mi)
export function joker_mi(tas, okey) {
  return !tas.sahte && tas.r === okey.r && tas.s === okey.s;
}

// Taşın sayı değeri: sahte okey okeyin sayısını taşır, diğerleri kendi sayısını.
export function tas_degeri(tas, okey) {
  return tas.sahte ? okey.s : tas.s;
}

// Taşın temsil ettiği {r, s}; joker için null. (tas.py: Okey.deger)
export function deger(tas, okey) {
  if (joker_mi(tas, okey)) return null;
  if (tas.sahte) return { r: okey.r, s: okey.s };
  return { r: tas.r, s: tas.s };
}

// Taşlar geçerli bir seri mi? Geçerliyse her konumun sayısı ([12, 13, 1] gibi), değilse null.
// per.py'deki _seri_dene'nin birebir çevirisi: 3-13 taş, aynı renk, artan sayı;
// 1 sadece en sonda 13'ten sonra gelebilir (12-13-1), ortada olamaz.
export function seri_sayilari(taslar, okey) {
  const adet = taslar.length;
  if (adet < 3 || adet > 13) return null;
  const degerler = taslar.map((t) => deger(t, okey));
  // İlk joker olmayan taş serinin başlangıcını belirler.
  const ilk = degerler.findIndex((d) => d !== null);
  if (ilk === -1) return null;                       // hepsi joker
  const renk = degerler[ilk].r;
  let sayi = degerler[ilk].s;
  if (sayi === 1 && ilk === adet - 1 && ilk > 0) sayi = 14;   // 12-13-1: en sondaki 1, 14 sayılır
  const bas = sayi - ilk;
  if (bas < 1) return null;
  const sayilar = [];
  for (let k = 0; k < adet; k++) {
    let n = bas + k;
    if (n === 14 && k === adet - 1) n = 1;           // sadece son konumda 14 -> 1
    else if (n > 13) return null;
    sayilar.push(n);
  }
  for (let k = 0; k < adet; k++) {
    const d = degerler[k];
    if (d && (d.r !== renk || d.s !== sayilar[k])) return null;
  }
  return sayilar;
}

// Taşlar geçerli bir grup mu? Geçerliyse konum sayıları ([9, 9, 9]), değilse null.
// per.py'deki _grup_dene: 3-4 taş, aynı sayı, her renk en fazla bir kez.
export function grup_sayilari(taslar, okey) {
  if (taslar.length < 3 || taslar.length > 4) return null;
  const gercekler = taslar.map((t) => deger(t, okey)).filter((d) => d !== null);
  if (gercekler.length === 0) return null;           // hepsi joker
  const sayi = gercekler[0].s;
  const renkler = gercekler.map((d) => d.r);
  if (gercekler.some((d) => d.s !== sayi)) return null;
  if (new Set(renkler).size !== renkler.length) return null;
  return taslar.map(() => sayi);
}

// Per kendi türünde (seri ya da grup) geçerli mi? (isleme.py: _ayni_turde_coz)
function ayni_turde_gecerli(taslar, tur, okey) {
  const sayilar = tur === "seri" ? seri_sayilari(taslar, okey) : grup_sayilari(taslar, okey);
  return sayilar !== null;
}

// Taş pere başa ya da sona eklenebilir mi? Grupta "bas" da sona ekler. (isleme.py: isle_dene)
function islenir_mi(per, tas, konum, okey) {
  const yeni = konum === "bas" && per.tur === "seri" ? [tas, ...per.taslar] : [...per.taslar, tas];
  return ayni_turde_gecerli(yeni, per.tur, okey);
}

// Taş perdeki bir jokerin yerine konabilir mi? (isleme.py: okey_alma_dene)
function okey_alinir_mi(per, tas, okey) {
  if (joker_mi(tas, okey)) return false;             // okeyin yerine okey konmaz
  for (let i = 0; i < per.taslar.length; i++) {
    if (!joker_mi(per.taslar[i], okey)) continue;
    const yeni = [...per.taslar];
    yeni[i] = tas;
    if (ayni_turde_gecerli(yeni, per.tur, okey)) return true;
  }
  return false;
}

// Taş yerdeki bir pere işlenebiliyorsa (başa, sona ya da okeyin yerine) işlektir.
// Okey atmak işlek sayılmaz (onun ayrı cezası var). (isleme.py: islek_mi)
// Python'daki per'in acilis_okeyleri alanı sadece cezanın kime yazılacağını belirler,
// işlek kararını etkilemez; görünümde olmaması sorun değil.
export function islek_mi(tas, yer_perler, okey) {
  if (joker_mi(tas, okey)) return false;
  for (const per of yer_perler) {
    if (islenir_mi(per, tas, "bas", okey) || islenir_mi(per, tas, "son", okey)) return true;
    if (okey_alinir_mi(per, tas, okey)) return true;
  }
  return false;
}

// Bir grubun yaklaşık per değeri. per.py'deki sırayla: önce seri denenir (jokerler bulundukları
// konumun sayısıyla, 12-13-1'deki 1 bir sayılır); seri olmazsa jokersiz taşlar aynı sayıdaysa
// grup sayılır (sayı x taş adedi). İkisi de değilse ya da 3'ten kısaysa 0.
function grup_degeri(taslar, okey) {
  if (taslar.length < 3) return 0;
  const seri = seri_sayilari(taslar, okey);
  if (seri) return seri.reduce((a, b) => a + b, 0);
  const gercekler = taslar.map((t) => deger(t, okey)).filter((d) => d !== null);
  if (gercekler.length === 0) return 0;
  const sayi = gercekler[0].s;
  if (gercekler.every((d) => d.s === sayi)) return sayi * taslar.length;
  return 0;
}

// "Aç" önizlemesi için ıstakadaki grupların yaklaşık toplamı (sadece bilgi; sunucu asıl hesabı yapar).
// gruplar_taslari: taş dizilerinin dizisi, örn. [[k5, k6, k7], [k9, m9, si9]].
export function yaklasik_toplam(gruplar_taslari, okey) {
  return gruplar_taslari.reduce((toplam, taslar) => toplam + grup_degeri(taslar, okey), 0);
}
