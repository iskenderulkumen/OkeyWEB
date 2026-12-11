// Istaka modeli: 2 sıra x 15 yuva = 30 yuvalı bir dizi; her yuvada taş kimliği ya da null durur.
// 0-14 üst sıra, 15-29 alt sıra. Elle eşitleme, taş taşıma, grup çıkarma ve "Seri diz" / "Çift diz"
// burada yapılır. DOM kullanmaz; fonksiyonlar girdiyi değiştirmez, hep yeni dizi döndürür.
import { joker_mi, deger, seri_sayilari } from "./kurallar.js";

export const YUVA_SAYISI = 30;
export const SIRA_UZUNLUGU = 15;
const RENK_SIRASI = ["kirmizi", "sari", "mavi", "siyah"];

export function bos_istaka() {
  return new Array(YUVA_SAYISI).fill(null);
}

// ---------------------------------------------------------------------------
// Eşitleme, taşıma, gruplar
// ---------------------------------------------------------------------------

// Istakayı sunucudaki elle eşitler: elde olmayan taşlar yuvadan silinir, yuvada olmayan el taşları
// sırayla ilk boş yuvaya konur. yeniler = yeni konan kimlikler (uçma animasyonu için).
// Kayıt bozuksa (uzunluk yanlış, aynı kimlik iki kez) toparlanır.
export function istaka_esitle(yuvalar, elim_kimlikleri) {
  const elde = new Set(elim_kimlikleri);
  const gorulen = new Set();
  const yeni = bos_istaka();
  for (let i = 0; i < YUVA_SAYISI; i++) {
    const k = Array.isArray(yuvalar) ? yuvalar[i] : null;
    if (k === null || k === undefined || !elde.has(k) || gorulen.has(k)) continue;
    yeni[i] = k;
    gorulen.add(k);
  }
  const yeniler = [];
  for (const k of elim_kimlikleri) {
    if (gorulen.has(k)) continue;
    const bos = yeni.indexOf(null);
    if (bos === -1) break;            // elde 30'dan fazla taş olmaz; olursa sığmayanlar konmaz
    yeni[bos] = k;
    gorulen.add(k);
    yeniler.push(k);
  }
  return { yuvalar: yeni, yeniler };
}

// Taşı kaynak yuvadan hedef yuvaya götürür; hedef doluysa iki taş yer değiştirir.
export function tasi(yuvalar, kaynak, hedef) {
  const yeni = [...yuvalar];
  yeni[hedef] = yuvalar[kaynak];
  yeni[kaynak] = yuvalar[hedef];
  return yeni;
}

// Her sırada boş yuvayla ayrılmış ardışık taş dizileri (sıra sonu da ayırır), üst sıra önce.
export function gruplar(yuvalar) {
  const sonuc = [];
  let simdiki = [];
  for (let i = 0; i < YUVA_SAYISI; i++) {
    if (i % SIRA_UZUNLUGU === 0 && simdiki.length) {   // yeni sıra başladı
      sonuc.push(simdiki);
      simdiki = [];
    }
    if (yuvalar[i] === null || yuvalar[i] === undefined) {
      if (simdiki.length) sonuc.push(simdiki);
      simdiki = [];
    } else {
      simdiki.push(yuvalar[i]);
    }
  }
  if (simdiki.length) sonuc.push(simdiki);
  return sonuc;
}

// ---------------------------------------------------------------------------
// Dizme için ortak yardımcılar
// ---------------------------------------------------------------------------

// taslar_haritasi: kimlik -> taş. Map de olabilir düz nesne de ({1: taş, 2: taş}).
function tas_al(harita, k) {
  return harita instanceof Map ? harita.get(k) : harita[k];
}

// Taşları renk sonra sayıya göre sıralamak için anahtar (joker ve bilinmeyen taş en sona).
function siralama_anahtari(tas, okey) {
  const d = tas ? deger(tas, okey) : null;
  if (!d) return 1000;
  const renk = RENK_SIRASI.indexOf(d.r);
  return (renk === -1 ? 4 : renk) * 100 + d.s;
}

function sirala(taslar, okey) {
  return [...taslar].sort((a, b) => siralama_anahtari(a, okey) - siralama_anahtari(b, okey));
}

// Grupları aralarında bir boş yuva bırakarak dizer; bir grup sıraya sığmıyorsa alt sıraya geçer.
// Kalanlar en sona konur. 30 yuvaya sığmazsa yavaş yavaş sıkıştırır (bkz. yerlestir_dene ayarları):
// önce kalanlar alt sıraya atlamaz, sonra kalanlardan önceki boşluk kalkar, sonra sondan başlayarak
// gruplar arasındaki boşluklar birer birer kalkar. Hiçbiri olmazsa hepsi bitişik dizilir.
// Her durumda her taş tam bir kez yer alır.
function yerlestir(grup_listesi, kalanlar) {
  const denemeler = [
    { kalan_atlar: true, kalan_boslugu: true, bosluksuz_son: 0 },
    { kalan_atlar: false, kalan_boslugu: true, bosluksuz_son: 0 },
  ];
  for (let b = 0; b < grup_listesi.length; b++) {
    denemeler.push({ kalan_atlar: false, kalan_boslugu: false, bosluksuz_son: b });
  }
  for (const ayar of denemeler) {
    const yuvalar = yerlestir_dene(grup_listesi, kalanlar, ayar);
    if (yuvalar) return yuvalar;
  }
  return bitisik(grup_listesi, kalanlar);
}

// Tek bir yerleştirme denemesi; sığmazsa null.
//   kalan_atlar:   kalanlar bu sıraya sığmıyor ama alt sıraya sığıyorsa alt sıranın başına geçer
//   kalan_boslugu: son grupla kalanlar arasında boş yuva bırakılır
//   bosluksuz_son: sondaki kaç grup arası boşluk kaldırılır (o gruplar birbirine yapışır)
function yerlestir_dene(grup_listesi, kalanlar, ayar) {
  const yuvalar = bos_istaka();
  const n = grup_listesi.length;
  let imlec = 0;
  for (let i = 0; i < n; i++) {
    const grup = grup_listesi[i];
    const sirada_kalan = SIRA_UZUNLUGU - (imlec % SIRA_UZUNLUGU);
    if (grup.length > sirada_kalan) imlec += sirada_kalan;   // alt sıranın başına geç
    if (imlec + grup.length > YUVA_SAYISI) return null;
    for (const k of grup) yuvalar[imlec++] = k;
    const bosluk = i === n - 1
      ? ayar.kalan_boslugu && kalanlar.length > 0
      : i < n - 1 - ayar.bosluksuz_son;
    // Grup tam sıra sonunda bittiyse sıra sonu zaten ayırır; boş yuva harcanmaz.
    if (bosluk && imlec % SIRA_UZUNLUGU !== 0) imlec++;
  }
  // Kalanlar da mümkünse tek sırada dursun: bu sıraya sığmıyor ama alt sıraya sığıyorsa oraya geç.
  const sirada_kalan = SIRA_UZUNLUGU - (imlec % SIRA_UZUNLUGU);
  const alt_siraya_sigar = imlec + sirada_kalan + kalanlar.length <= YUVA_SAYISI;
  if (ayar.kalan_atlar && kalanlar.length > sirada_kalan && alt_siraya_sigar) {
    imlec += sirada_kalan;
  }
  if (imlec + kalanlar.length > YUVA_SAYISI) return null;
  for (const k of kalanlar) yuvalar[imlec++] = k;
  return yuvalar;
}

function bitisik(grup_listesi, kalanlar) {
  const yuvalar = bos_istaka();
  [...grup_listesi.flat(), ...kalanlar].forEach((k, i) => { yuvalar[i] = k; });
  return yuvalar;
}

// Istakadaki taşları (soldan sağa) ve haritada karşılığı olmayan kimlikleri ayırır.
function istakadaki_taslar(yuvalar, harita) {
  const taslar = [];
  const bilinmeyen = [];
  for (const k of yuvalar) {
    if (k === null || k === undefined) continue;
    const tas = tas_al(harita, k);
    if (tas) taslar.push(tas);
    else bilinmeyen.push(k);       // haritada yoksa kaybolmasın: en sona
  }
  return { taslar, bilinmeyen };
}

const kimlikler = (taslar) => taslar.map((t) => t.k);

// ---------------------------------------------------------------------------
// Seri diz
// ---------------------------------------------------------------------------

// Aynı renkteki taşlardan ardışık zincirler çıkarır. Aynı taşın ikinci kopyası zincire girmez
// (havuzda kalır). 13'le biten zincirin sonuna, kısa bir zincirdeki 1 eklenir (12-13-1).
function renk_zincirleri(taslar, okey) {
  const tekler = [];
  const kopyalar = [];
  const gorulen = new Set();
  for (const t of sirala(taslar, okey)) {
    const d = deger(t, okey);
    const anahtar = d.r + "-" + d.s;
    if (gorulen.has(anahtar)) kopyalar.push(t);
    else { gorulen.add(anahtar); tekler.push(t); }
  }
  // Sıralı tekler: aynı renk ve sayısı bir fazlaysa aynı zincire girer.
  const zincirler = [];
  for (const t of tekler) {
    const son = zincirler[zincirler.length - 1];
    const onceki = son ? deger(son[son.length - 1], okey) : null;
    const d = deger(t, okey);
    if (onceki && onceki.r === d.r && onceki.s + 1 === d.s) son.push(t);
    else zincirler.push([t]);
  }
  // 12-13-1: 13'le biten (en az 2 taşlı) zincir, aynı renkte kısa bir zincirin başındaki 1'i alır.
  for (const zincir of zincirler) {
    const son = deger(zincir[zincir.length - 1], okey);
    if (son.s !== 13 || zincir.length < 2) continue;
    const bir = zincirler.find((z) => z.length > 0 && z.length < 3
      && deger(z[0], okey).r === son.r && deger(z[0], okey).s === 1);
    if (bir) zincir.push(bir.shift());
  }
  return { zincirler: zincirler.filter((z) => z.length > 0), kopyalar };
}

// Havuzdaki taşlardan aynı sayı, farklı renk 3-4'lü gruplar çıkarır.
function sayi_gruplari(havuz, okey) {
  const sayiya_gore = new Map();
  for (const t of sirala(havuz, okey)) {
    const s = deger(t, okey).s;
    if (!sayiya_gore.has(s)) sayiya_gore.set(s, []);
    sayiya_gore.get(s).push(t);
  }
  const perler = [];
  const kalan = [];
  for (const taslar of sayiya_gore.values()) {
    const renkler = new Set();
    const grup = [];
    for (const t of taslar) {
      const r = deger(t, okey).r;
      if (renkler.has(r)) kalan.push(t);
      else { renkler.add(r); grup.push(t); }
    }
    if (grup.length >= 3) perler.push(grup);
    else kalan.push(...grup);
  }
  return { perler, kalan: sirala(kalan, okey) };
}

// Okey, havuzdaki iki taşla 3'lü bir seri tamamlayabiliyorsa o seriyi döndürür
// (k5 + k7 -> k5 J k7; k5 + k6 -> k5 k6 J), yoksa null. Kullanılan iki taş havuzdan çıkarılır.
function okeyle_tamamla(joker, havuz, okey) {
  for (let i = 0; i < havuz.length; i++) {
    for (let j = i + 1; j < havuz.length; j++) {
      const a = havuz[i];
      const b = havuz[j];
      // İki taş her iki sırayla denenir: m13 + m1 -> J m13 m1 (12-13-1), m1 + m12 -> m12 J m1.
      const denemeler = [
        [a, joker, b], [a, b, joker], [joker, a, b],
        [b, joker, a], [b, a, joker], [joker, b, a],
      ];
      const uyan = denemeler.find((d) => seri_sayilari(d, okey) !== null);
      if (uyan) {
        havuz.splice(j, 1);
        havuz.splice(i, 1);
        return uyan;
      }
    }
  }
  return null;
}

// "Seri diz": aynı renk ardışık taşlar (en az 3) seri, kalanlardan aynı sayı farklı renk gruplar,
// okey iki taşlık bir seriyi tamamlayabiliyorsa oraya, yoksa en sona. Sahte okey okeyin değeriyle
// sıradan bir taş gibi davranır. Kalan taşlar renk/sayı sırasıyla sona, kullanılmayan okeyler en sona.
export function seri_diz(yuvalar, taslar_haritasi, okey) {
  const { taslar, bilinmeyen } = istakadaki_taslar(yuvalar, taslar_haritasi);
  const jokerler = taslar.filter((t) => joker_mi(t, okey));
  const normaller = taslar.filter((t) => !joker_mi(t, okey));

  const { zincirler, kopyalar } = renk_zincirleri(normaller, okey);
  const seriler = zincirler.filter((z) => z.length >= 3);
  const havuz = [...zincirler.filter((z) => z.length < 3).flat(), ...kopyalar];
  const { perler: sayi_perleri, kalan } = sayi_gruplari(havuz, okey);

  const okeyli = [];
  const artan_okey = [];
  for (const j of jokerler) {
    const seri = okeyle_tamamla(j, kalan, okey);
    if (seri) okeyli.push(seri);
    else artan_okey.push(j);
  }

  const grup_listesi = [...seriler, ...okeyli, ...sayi_perleri].map(kimlikler);
  return yerlestir(grup_listesi, [...kimlikler(kalan), ...kimlikler(artan_okey), ...bilinmeyen]);
}

// ---------------------------------------------------------------------------
// Çift diz
// ---------------------------------------------------------------------------

// "Çift diz": aynı değerdeki iki taş çift olur (iki sahte okey de). Okey, tek kalan bir taşla
// çift yapılır; tek taş kalmadıysa iki okey birbiriyle çift olur. Kalanlar sona.
export function cift_diz(yuvalar, taslar_haritasi, okey) {
  const { taslar, bilinmeyen } = istakadaki_taslar(yuvalar, taslar_haritasi);
  const jokerler = taslar.filter((t) => joker_mi(t, okey));
  const normaller = sirala(taslar.filter((t) => !joker_mi(t, okey)), okey);

  const ciftler = [];
  const tekler = [];
  for (const t of normaller) {
    const d = deger(t, okey);
    const es = tekler.findIndex((u) => {
      const e = deger(u, okey);
      return e.r === d.r && e.s === d.s;
    });
    if (es === -1) tekler.push(t);
    else ciftler.push([tekler.splice(es, 1)[0], t]);
  }

  // Okeyler: önce tek kalan taşlarla, sonra birbirleriyle çift olur.
  const kalan_okey = [...jokerler];
  while (kalan_okey.length && tekler.length) ciftler.push([tekler.shift(), kalan_okey.shift()]);
  while (kalan_okey.length >= 2) ciftler.push([kalan_okey.shift(), kalan_okey.shift()]);

  return yerlestir(ciftler.map(kimlikler), [...kimlikler(tekler), ...kimlikler(kalan_okey), ...bilinmeyen]);
}
