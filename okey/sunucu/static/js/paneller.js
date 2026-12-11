// Masanın yan panelleri: sağdan açılan sohbet paneli (son 50 mesaj, yazı kutusu, 5 hazır tepki),
// puan tablosu paneli (el el puanlar + toplam, bu elin cezaları), oyundaki hızlı tepki menüsü ve
// oyuncunun avatarının yanında çıkan tepki balonları. Sohbet bekleme odasında da çalışır.
// Üstteki saf fonksiyonlar tarayıcısız test edilir (tests/web/paneller.test.mjs).

import { fark_bul, sure } from "./animasyon.js";
import * as depo from "./depo.js";

// ---------------------------------------------------------------------------
// Saf fonksiyonlar (ekrana dokunmaz)
// ---------------------------------------------------------------------------

// Sunucudaki hazır tepkiler (okey/masa/ayarlar.py TEPKILER ile aynı, aynı sırada).
export const TEPKILER = ["Hadi oyna", "İşlek attın!", "Okeyi kaptım", "Bravo", "Şansa bak"];

// Sohbet mesajının uzunluk sınırı (okey/masa/ayarlar.py SOHBET_EN_AZ, SOHBET_EN_COK).
const SOHBET_EN_AZ = 1;
const SOHBET_EN_COK = 200;

// Ceza sebep kodu -> yazı (okey/masa/el_sonu.py CEZA_YAZILARI ile aynı).
const CEZA_YAZILARI = {
  islek: "İşlek attı",
  okey_atma: "Okey attı",
  okey_alindi: "Okeyi alındı",
  yandan_acis: "Yandan açış",
};

// Mesaj benim mi? Koltuk yetmez: bekleme odasında çıkarılan birinin koltuğuna sonradan ben
// oturmuş olabilirim. Koltuk da isim de tutmalı.
export function benim_mi(mesaj, ben, koltuklar) {
  return mesaj.koltuk === ben && mesaj.isim === koltuklar?.[ben]?.isim;
}

// Son okunandan sonra gelen, başkalarının yazdığı mesaj sayısı (kendi mesajım okunmamış sayılmaz).
// son_okunan_id null ise (bu masada hiç okunmadı) bütün mesajlar yenidir.
export function okunmamis_sayisi(sohbet, son_okunan_id, ben, koltuklar) {
  const sinir = son_okunan_id ?? 0;
  return (sohbet ?? []).filter((m) => m.id > sinir && !benim_mi(m, ben, koltuklar)).length;
}

// Kayıtlı "son okunan" id hâlâ anlamlı mı? Sohbetteki en büyük id'den büyükse kayıt eski bir
// masadan kalmıştır (ör. aynı kodla yeni açılmış masa): yokmuş gibi (null) sayılır.
export function okunan_gecerli(son_okunan_id, sohbet) {
  if (son_okunan_id === null || son_okunan_id === undefined) return null;
  const en_buyuk = (sohbet ?? []).reduce((en, m) => Math.max(en, m.id), 0);
  return son_okunan_id > en_buyuk ? null : son_okunan_id;
}

// Koltuğun tablodaki adı: kendi koltuğum "Sen", boş koltuk boş metin.
function koltuk_adi(koltuklar, koltuk, ben) {
  if (koltuk === ben) return "Sen";
  return koltuklar[koltuk]?.isim ?? "";
}

// Puan tablosu: sütunlar benden başlayarak oyun sırasıyla (ben, sağımdaki, karşımdaki, solumdaki),
// her biten el bir satır, en altta toplam. puanlar null ise (lobi) boş tablo.
export function puan_tablosu(puanlar, koltuklar, ben = 0) {
  const sira = [0, 1, 2, 3].map((i) => (ben + i) % 4);
  const basliklar = sira.map((koltuk) => ({ koltuk, isim: koltuk_adi(koltuklar, koltuk, ben), ben: koltuk === ben }));
  const satirlar = (puanlar?.eller ?? []).map((el, i) => ({ el: i + 1, puanlar: sira.map((k) => el[k]) }));
  const toplam = sira.map((k) => puanlar?.toplam?.[k] ?? 0);
  return { basliklar, satirlar, toplam };
}

// Bir cezanın yazısı: "Ali: İşlek attı +101" (kime, neden, ne kadar).
export function ceza_yazisi(ceza, koltuklar, ben = null) {
  const sebep = CEZA_YAZILARI[ceza.sebep] ?? ceza.sebep;
  return `${koltuk_adi(koltuklar, ceza.oyuncu, ben)}: ${sebep} +${ceza.miktar}`;
}

// Gönderilecek sohbet metni: kırpılmış hali, ya da sınır dışındaysa null.
// Karakterler sunucudaki gibi (Python len) sayılır: [...metin] her harfi bir kez sayar.
export function sohbet_metni(ham) {
  const metin = String(ham ?? "").trim();
  const uzunluk = [...metin].length;
  return uzunluk >= SOHBET_EN_AZ && uzunluk <= SOHBET_EN_COK ? metin : null;
}

// fark_bul olaylarından ekranda balonu çıkacak tepkiler: daha önce gösterilmemiş ve
// bağlanırken zaten var olanlardan (esik) yeni olanlar.
export function yeni_balonlar(olaylar, gosterilen, esik) {
  return olaylar.filter((o) => o.tur === "tepki" && o.id > esik && !gosterilen.has(o.id));
}

// Durumdaki en büyük sohbet/tepki id'si (ikisi aynı sayaçtan gelir).
function en_buyuk_id(durum) {
  const idler = [...(durum.sohbet ?? []), ...(durum.tepkiler ?? [])].map((m) => m.id);
  return idler.length ? Math.max(...idler) : 0;
}

// ---------------------------------------------------------------------------
// Ekran kısmı (tarayıcıda çalışır)
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

const BALON_SURESI = 3000;   // ms; tepki balonu bu kadar ekranda kalır (sunucudaki TEPKI_SURESI)
const EGRI = "cubic-bezier(.22, 1, .36, 1)";
const YAY = "cubic-bezier(.34, 1.4, .64, 1)";

// yardim: {
//   depo         tarayıcı deposu (son okunan mesaj burada saklanır)
//   gonder(m)    sunucuya mesaj yollar; bağlantı yoksa false döner
//   bildirim(metin, tur)
//   balon_yeri(koltuk) -> { kutu: DOMRect, yon: "ust"|"alt"|"sol"|"sag" } | null
// }
// Dönen nesne: ciz(durum) her yeni durumda, baglandi() her (yeniden) bağlanışta, sifirla() masadan çıkınca.
export function paneller_kur(yardim) {
  let son_durum = null;
  let onceki = null;        // tepki farkı için bir önceki durum (bağlanınca null: eski tepkiler oynamaz)
  let kod = null;           // hangi masadayız (değişince hafıza sıfırlanır)
  let son_okunan = null;    // bu masada okunan son sohbet id'si
  let gosterilen = new Set(); // balonu gösterilmiş tepki id'leri (bu masada)
  let esik = 0;             // bağlanırken var olan en büyük id: bundan eskiler balon olmaz
  let acik = null;          // açık panel öğesi (sohbet ya da puan) ya da null
  let acan = null;          // paneli açan düğme: kapanınca odak ona döner
  const balonlar = new Map(); // koltuk -> ekrandaki balonu (koltuk başına bir balon)

  tepki_dugmelerini_kur($("sohbet-tepkiler"), tepki_gonder);
  tepki_dugmelerini_kur($("tepki-menu"), (metin) => {
    menuyu_kapat();
    tepki_gonder(metin);
  });

  // --- Panel açma / kapama ---

  function panel_ac(panel, dugme) {
    if (acik === panel) return;
    if (acik) panel_kapat({ odak: false });
    menuyu_kapat();
    acik = panel;
    acan = dugme;
    panel.inert = false;
    panel.classList.add("acik");
    $("panel-perde").classList.add("acik");
    $("uygulama").inert = true;   // arkadaki masaya dokunulmasın, klavyeyle de gidilmesin
    if (son_durum) {
      if (panel.id === "sohbet-paneli") okundu_isaretle(son_durum);
      noktayi_ciz(son_durum);
      panel_ciz(son_durum);
    }
    // Dokunmatik ekranda yazı kutusuna odaklanmak klavyeyi açıp ekranı kapatır: odak "Kapat"ta durur.
    const dokunmatik = globalThis.matchMedia?.("(pointer: coarse)")?.matches;
    const kutu = $("sohbet-kutu");
    if (panel.id === "sohbet-paneli" && !dokunmatik) kutu.focus();
    else panel.querySelector(".yan-panel-kapat").focus();
  }

  function panel_kapat({ odak = true } = {}) {
    if (!acik) return;
    acik.classList.remove("acik");
    acik.inert = true;
    acik = null;
    $("panel-perde").classList.remove("acik");
    if (!$("uyari").classList.contains("gorunur")) $("uygulama").inert = false;
    if (odak) odagi_geri_ver();
    acan = null;
  }

  // Odak paneli açan düğmeye döner. O düğme artık görünmeyen bir ekrandaysa (ör. panel açıkken
  // oyun başladı) şimdiki ekranın sohbet düğmesine gider.
  function odagi_geri_ver() {
    const ekran = acan?.closest(".ekran");
    if (acan?.isConnected && !(ekran && (ekran.inert || !ekran.classList.contains("etkin")))) {
      acan.focus();
      return;
    }
    const simdiki = document.querySelector(".ekran.etkin");
    simdiki?.querySelector("#oyun-sohbet, #lobi-sohbet")?.focus();
  }

  for (const panel of document.querySelectorAll(".yan-panel")) {
    panel.inert = true;
    panel.querySelector(".yan-panel-kapat").addEventListener("click", () => panel_kapat());
  }
  $("panel-perde").addEventListener("click", () => panel_kapat());

  for (const id of ["oyun-sohbet", "lobi-sohbet"]) {
    $(id).addEventListener("click", (olay) => panel_ac($("sohbet-paneli"), olay.currentTarget));
  }
  $("oyun-puan").addEventListener("click", (olay) => panel_ac($("puan-paneli"), olay.currentTarget));

  // Esc: önce hızlı tepki menüsü, sonra açık panel kapanır (uyarı kutusu açıksa ona bırakılır).
  document.addEventListener("keydown", (olay) => {
    if (olay.key !== "Escape" || $("uyari").classList.contains("gorunur")) return;
    if (!$("tepki-menu").hidden) {
      menuyu_kapat();
      $("oyun-tepki").focus();
    } else if (acik) {
      panel_kapat();
    }
  });

  // --- Hızlı tepki menüsü (oyun ekranının üst barında) ---

  function menuyu_kapat() {
    $("tepki-menu").hidden = true;
    $("oyun-tepki").setAttribute("aria-expanded", "false");
  }

  $("oyun-tepki").addEventListener("click", () => {
    const menu = $("tepki-menu");
    if (!menu.hidden) {
      menuyu_kapat();
      return;
    }
    menu.hidden = false;
    $("oyun-tepki").setAttribute("aria-expanded", "true");
    menu.querySelector("button").focus();
  });
  // Menünün dışına dokununca kapanır.
  document.addEventListener("pointerdown", (olay) => {
    const menu = $("tepki-menu");
    if (!menu.hidden && !menu.contains(olay.target) && !$("oyun-tepki").contains(olay.target)) menuyu_kapat();
  }, true);

  // --- Gönderme ---

  function tepki_gonder(metin) {
    if (!yardim.gonder({ tip: "tepki", metin })) yardim.bildirim("Bağlantı yok, gönderilemedi");
  }

  $("sohbet-form").addEventListener("submit", (olay) => {
    olay.preventDefault();
    const kutu = $("sohbet-kutu");
    const metin = sohbet_metni(kutu.value);
    if (metin === null) {
      if (kutu.value.trim()) yardim.bildirim(`Mesaj ${SOHBET_EN_AZ}-${SOHBET_EN_COK} karakter olmalı`);
      return;
    }
    if (!yardim.gonder({ tip: "sohbet", metin })) {
      yardim.bildirim("Bağlantı yok, mesaj gönderilemedi");
      return;
    }
    kutu.value = "";
    kutu.focus();   // art arda yazabilmek için odak kutuda kalır
  });

  // --- Okunmamış noktası ---

  function okundu_isaretle(d) {
    const son = (d.sohbet ?? []).reduce((en, m) => Math.max(en, m.id), son_okunan ?? 0);
    if (son === son_okunan) return;
    son_okunan = son;
    depo.okunan_kaydet(yardim.depo, d.kod, son);
  }

  function noktayi_ciz(d) {
    const sayi = okunmamis_sayisi(d.sohbet, son_okunan, d.ben, d.koltuklar);
    for (const id of ["oyun-sohbet", "lobi-sohbet"]) {
      const dugme = $(id);
      dugme.classList.toggle("okunmamis", sayi > 0);
      dugme.setAttribute("aria-label", sayi > 0 ? `Sohbet (${sayi} okunmamış)` : "Sohbet");
    }
  }

  // --- Panellerin içi ---

  function panel_ciz(d) {
    if (acik?.id === "sohbet-paneli") sohbeti_ciz(d);
    if (acik?.id === "puan-paneli") puanlari_ciz(d);
  }

  // Listede çizili mesajlar: id -> satır. Her durumda bütün liste yeniden kurulmaz: sadece yeni
  // mesajlar sona eklenir, sunucunun listesinden düşen eskiler silinir. Böylece ekran okuyucu
  // (aria-live) sadece yeni mesajı okur.
  const cizili = new Map();
  function sohbeti_ciz(d) {
    const sohbet = d.sohbet ?? [];
    const liste = $("sohbet-liste");
    const dipte = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 40;
    const simdiki = new Set(sohbet.map((m) => m.id));
    for (const [id, satir] of cizili) {
      if (!simdiki.has(id)) {
        satir.remove();
        cizili.delete(id);
      }
    }
    const yeniler = sohbet.filter((m) => !cizili.has(m.id));
    for (const m of yeniler) {
      const satir = mesaj_ogesi(m, benim_mi(m, d.ben, d.koltuklar));
      cizili.set(m.id, satir);
      liste.append(satir);   // id'ler hep artar: yeni mesaj hep sona gelir
    }
    $("sohbet-paneli").classList.toggle("bos", sohbet.length === 0);
    // Okurken yukarı kaydırılmışsa yeni mesaj yeri bozmaz; dipteyse ya da kendi mesajımsa en yenisi görünür.
    if (yeniler.length && (dipte || benim_mi(yeniler.at(-1), d.ben, d.koltuklar))) {
      liste.scrollTop = liste.scrollHeight;
    }
  }

  function listeyi_bosalt() {
    cizili.clear();
    $("sohbet-liste").replaceChildren();
  }

  function puanlari_ciz(d) {
    const tablo = puan_tablosu(d.puanlar, d.koltuklar, d.ben);
    $("puan-alt-baslik").textContent = d.asama === "lobi" ? "" : `El ${d.el_no} / ${d.el_sayisi}`;
    $("puan-tablo").replaceChildren(...tablo_ogeleri(tablo));
    const cezalar = d.el?.cezalar ?? [];
    $("puan-cezalar").replaceChildren(...cezalar.map((c) => {
      const li = document.createElement("li");
      li.textContent = ceza_yazisi(c, d.koltuklar, d.ben);
      return li;
    }));
    $("puan-paneli").classList.toggle("cezasiz", cezalar.length === 0);
  }

  // --- Tepki balonları ---

  function balonlari_cikar(d) {
    const olaylar = yeni_balonlar(fark_bul(onceki, d, d.ben), gosterilen, esik);
    for (const olay of olaylar) {
      gosterilen.add(olay.id);
      const yer = yardim.balon_yeri(olay.koltuk);
      if (yer && yer.kutu.width) balon_goster(olay.koltuk, olay.metin, yer);
    }
  }

  function balon_goster(koltuk, metin, { kutu, yon }) {
    balonlar.get(koltuk)?.remove();   // aynı oyuncunun önceki balonu yenisine yer açar
    const balon = document.createElement("div");
    balon.className = "tepki-balon";
    balon.dataset.yon = yon;
    const ic = document.createElement("span");
    ic.className = "tepki-balon-ic";
    ic.textContent = metin;
    balon.append(ic);
    balonu_yerlestir(balon, kutu, yon);
    $("balonlar").append(balon);
    balonlar.set(koltuk, balon);

    // Zıplayarak çıkar, 3 sn sonra solarak kaybolur. Bu animasyon taş animasyonlarından ayrıdır:
    // yeni durum gelince iptal edilmez (balon 3 sn kalmalı); girdiyi de engellemez (dokunulmaz).
    const cikis = sure(360);
    if (cikis && ic.animate) {
      ic.animate([
        { opacity: 0, scale: "0.4", translate: "0 6px" },
        { opacity: 1, scale: "1.08", translate: "0 -2px", offset: 0.6 },
        { opacity: 1, scale: "1", translate: "0 0" },
      ], { duration: cikis, easing: YAY });
    }
    const solma = sure(300);
    setTimeout(() => {
      if (solma && ic.animate) {
        ic.animate([{ opacity: 1 }, { opacity: 0, translate: "0 -6px" }], { duration: solma, easing: EGRI, fill: "forwards" });
      }
      setTimeout(() => balonu_kaldir(koltuk, balon), solma);
    }, BALON_SURESI - solma);
  }

  function balonu_kaldir(koltuk, balon) {
    balon.remove();
    if (balonlar.get(koltuk) === balon) balonlar.delete(koltuk);
  }

  function balonlari_temizle() {
    for (const balon of balonlar.values()) balon.remove();
    balonlar.clear();
  }

  // --- Dışarıya açılanlar ---

  function ciz(d) {
    if (d.kod !== kod) {
      // Başka bir masaya geçildi: o masanın son okunanı yüklenir, balon hafızası sıfırlanır.
      kod = d.kod;
      son_okunan = depo.okunan_al(yardim.depo, d.kod);
      gosterilen = new Set();
      onceki = null;
      listeyi_bosalt();
    }
    son_okunan = okunan_gecerli(son_okunan, d.sohbet);
    // (Yeniden) bağlandıktan sonraki ilk durum: o an var olan tepkiler eski sayılır.
    if (onceki === null) esik = Math.max(esik, en_buyuk_id(d));
    son_durum = d;
    if (acik?.id === "sohbet-paneli") okundu_isaretle(d);
    noktayi_ciz(d);
    panel_ciz(d);
    balonlari_cikar(d);
    onceki = d;
  }

  // Bağlantı (yeniden) kuruldu: arada kaçan tepkiler sonradan oynatılmasın diye fark sıfırlanır.
  function baglandi() {
    onceki = null;
  }

  // Masadan çıkıldı (ana sayfaya dönüldü): paneller ve balonlar kapanır.
  function sifirla() {
    panel_kapat({ odak: false });
    menuyu_kapat();
    balonlari_temizle();
    son_durum = null;
    onceki = null;
    kod = null;
    esik = 0;
  }

  return { ciz, baglandi, sifirla };
}

// Beş tepki düğmesini kurar (sabit metinler, textContent ile).
function tepki_dugmelerini_kur(kap, basinca) {
  kap.replaceChildren(...TEPKILER.map((metin) => {
    const dugme = document.createElement("button");
    dugme.type = "button";
    dugme.className = "dugme kucuk tepki-dugme";
    dugme.textContent = metin;
    dugme.addEventListener("click", () => basinca(metin));
    return dugme;
  }));
}

// Bir sohbet satırı: isim (kendi mesajımda "Sen") ve metin. Kullanıcı metni sadece textContent ile.
function mesaj_ogesi(mesaj, benim) {
  const li = document.createElement("li");
  li.className = "sohbet-mesaj";
  li.classList.toggle("benim", benim);
  const isim = document.createElement("span");
  isim.className = "sohbet-isim";
  isim.textContent = benim ? "Sen" : mesaj.isim;
  const metin = document.createElement("span");
  metin.className = "sohbet-metin";
  metin.textContent = mesaj.metin;
  li.append(isim, metin);
  return li;
}

// Puan tablosunun satırları: başlık (El + oyuncular), el satırları, toplam.
function tablo_ogeleri(tablo) {
  const hucre = (tur, yazi, sinif = "") => {
    const h = document.createElement(tur);
    h.textContent = String(yazi);
    if (sinif) h.className = sinif;
    return h;
  };
  const satir = (...hucreler) => {
    const tr = document.createElement("tr");
    tr.append(...hucreler);
    return tr;
  };
  const sinif = (i) => (tablo.basliklar[i].ben ? "ben" : "");

  const ust = document.createElement("thead");
  ust.append(satir(hucre("th", "El"), ...tablo.basliklar.map((b, i) => hucre("th", b.isim, sinif(i)))));
  const govde = document.createElement("tbody");
  if (tablo.satirlar.length === 0) {
    const bos = hucre("td", "Henüz biten el yok", "puan-bos");
    bos.colSpan = 5;
    govde.append(satir(bos));
  }
  for (const s of tablo.satirlar) {
    govde.append(satir(hucre("th", s.el), ...s.puanlar.map((p, i) => hucre("td", p, sinif(i)))));
  }
  const alt = document.createElement("tfoot");
  alt.append(satir(hucre("th", "Toplam"), ...tablo.toplam.map((p, i) => hucre("td", p, sinif(i)))));
  return [ust, govde, alt];
}

// Balonu avatarın yanına koyar. yon: balonun avatara göre nerede duracağı.
function balonu_yerlestir(balon, kutu, yon) {
  const ortax = kutu.left + kutu.width / 2;
  const ortay = kutu.top + kutu.height / 2;
  const ARA = 6;
  const yerler = {
    ust: [ortax, kutu.top - ARA],
    alt: [ortax, kutu.bottom + ARA],
    sag: [kutu.right + ARA, ortay],
    sol: [kutu.left - ARA, ortay],
  };
  const [x, y] = yerler[yon] ?? yerler.ust;
  balon.style.left = x + "px";
  balon.style.top = y + "px";
}

// Telefonda klavye açılınca görünen alan küçülür: paneller görünen alana sığsın diye yüksekliği
// CSS'e verilir (--gorunur-y, --gorunur-ust). Yazı kutusu böylece klavyenin altında kalmaz.
export function gorunen_alani_izle() {
  const vv = globalThis.visualViewport;
  if (!vv) return;
  const guncelle = () => {
    const kok = document.documentElement.style;
    kok.setProperty("--gorunur-y", vv.height + "px");
    kok.setProperty("--gorunur-ust", vv.offsetTop + "px");
  };
  vv.addEventListener("resize", guncelle);
  vv.addEventListener("scroll", guncelle);
  guncelle();
}
