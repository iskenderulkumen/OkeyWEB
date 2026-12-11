// El sonu ve oyun sonu: masanın ortasında açılan panel (arkadaki masa ve ıstaka soluk görünür).
// El sonunda kim bitirdi, her oyuncunun bu el puanı (sayarak artar) ve nedeni, toplamlar, "Yeni el N sn".
// Oyun sonunda kazanan büyük gösterilir (kısa parçacık kutlaması), final sıralaması, yönetici için
// el sayısı seçici + "Tekrar oyna", geçmiş oyunlar. Üstteki saf fonksiyonlar tests/web/sonu.test.mjs'te.

import { sure } from "./animasyon.js";
import {
  bas_harfler, avatar_rengi, SIMGE, el_sayisi_secici_kur, tekrar_basis_mi, mesgul_goster,
} from "./ekran_lobi.js";

// ---------------------------------------------------------------------------
// Saf fonksiyonlar (ekrana dokunmaz)
// ---------------------------------------------------------------------------

// El sonu başlığı: "Ali bitirdi", "Ali elden bitirdi" ya da (deste bitti, kimse bitiremedi) "Berabere".
export function el_sonu_basligi(durum) {
  const bitiren = durum.el?.bitiren;
  if (bitiren === null || bitiren === undefined) return "Berabere";
  const isim = durum.koltuklar?.[bitiren]?.isim ?? "";
  return durum.el?.elden ? `${isim} elden bitirdi` : `${isim} bitirdi`;
}

// Final sıralaması: az puan önde. Eşit puanlılar aynı sırayı alır, sonraki sıra atlanır (1, 1, 3, 4).
// Eşitlikte koltuk sırası korunur (sort kararlıdır).
export function sirala(toplamlar, koltuklar) {
  const liste = toplamlar
    .map((toplam, koltuk) => ({ koltuk, isim: koltuklar?.[koltuk]?.isim ?? "", toplam }))
    .sort((a, b) => a.toplam - b.toplam);
  return liste.map((oyuncu) => {
    // Kendinden önce kendisinden az puanlı kaç kişi var: sırası o kadar + 1.
    const sira = liste.findIndex((o) => o.toplam === oyuncu.toplam) + 1;
    return { ...oyuncu, sira };
  });
}

// İsim listesi Türkçe birleştirilir: "Ali", "Ali ve Veli", "Ali, Veli ve Can".
function isimleri_birlestir(isimler) {
  if (isimler.length <= 1) return isimler.join("");
  return `${isimler.slice(0, -1).join(", ")} ve ${isimler.at(-1)}`;
}

// Geçmiş satırı: "1. oyun: Ali kazandı (312)". Parantezdeki sayı kazananın toplam puanı
// (kazanan en az puanlıdır; birden çok kazanan varsa puanları zaten eşittir).
export function gecmis_yazisi(kayit) {
  const puan = Math.min(...kayit.toplamlar);
  return `${kayit.oyun_no}. oyun: ${isimleri_birlestir(kayit.kazananlar)} kazandı (${puan})`;
}

// ---------------------------------------------------------------------------
// Ekran kısmı (tarayıcıda çalışır)
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

// Yazı sadece değiştiyse yazılır: başlıklar aria-live, aynı metni her durumda yeniden okutmayalım.
function yazi_yaz(oge, metin) {
  if (oge.textContent !== metin) oge.textContent = metin;
}

const EL_SONU_BEKLEME = 15;   // sn; sunucudaki okey/masa/ayarlar.py EL_SONU_BEKLEME (halkanın dolu hali)
const SAYAC_ARALIGI = 250;    // ms; "Yeni el N sn" geri sayımının yenilenme aralığı
const SAYMA_SURESI = 450;     // ms; puanların sayarak artma süresi
const PARCACIK_SAYISI = 34;   // kutlamadaki parçacık sayısı
const PARCACIK_RENKLERI = ["#34d399", "#fbbf24", "#f472b6", "#60a5fa", "#eef0f7", "#a78bfa"];
const EGRI = "cubic-bezier(.22, 1, .36, 1)";

// Başlıktaki simgeler (sabit şablon, veri yok).
const SIMGE_BAYRAK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';
const SIMGE_ESIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9h12M6 15h12"/></svg>';

// Panelin sabit iskeleti. İsimler, açıklamalar ve sayılar sonra textContent ile yazılır.
const SABLON = `
  <section class="sonu-kart panel sonu-el" aria-labelledby="sonu-el-baslik">
    <header class="sonu-ust">
      <span class="sonu-baslik-simge"></span>
      <div class="sonu-ust-yazi">
        <span class="etiket sonu-el-no"></span>
        <h2 class="sonu-baslik" id="sonu-el-baslik" aria-live="polite"></h2>
      </div>
    </header>
    <div class="sonu-tablo">
      <div class="sonu-satir sonu-tablo-baslik" aria-hidden="true">
        <span></span><span>Oyuncu</span><span>Bu el</span><span>Toplam</span>
      </div>
      <div class="sonu-satirlar"></div>
    </div>
    <footer class="sonu-alt">
      <p class="sonu-sayac"><span class="sonu-halka" aria-hidden="true"></span><span class="sonu-sayac-yazi"></span></p>
      <button class="dugme ana sonu-hemen" type="button">Hemen başlat</button>
    </footer>
  </section>

  <section class="sonu-kart panel sonu-oyun" aria-labelledby="sonu-kazanan-isim">
    <div class="sonu-sol">
      <div class="sonu-kazanan">
        <span class="sonu-tac">${SIMGE.tac}</span>
        <span class="etiket sonu-kazanan-etiket"></span>
        <h2 class="sonu-kazanan-isim" id="sonu-kazanan-isim" aria-live="polite"></h2>
        <span class="sonu-kazanan-puan"></span>
      </div>
      <ol class="sonu-siralama" aria-label="Final sıralaması"></ol>
    </div>
    <div class="sonu-sag">
      <p class="sonu-son-el"></p>
      <div class="sonu-yeni">
        <span class="etiket">Yeni oyun</span>
        <div class="sonu-el-secici"></div>
        <button class="dugme ana sonu-tekrar" type="button">Tekrar oyna</button>
        <p class="sonu-bekle">Masayı açan yeni oyunu başlatacak</p>
      </div>
      <div class="sonu-gecmis">
        <span class="etiket">Geçmiş</span>
        <ol class="sonu-gecmis-liste"></ol>
      </div>
    </div>
  </section>

  <div class="kutlama" aria-hidden="true"></div>`;

// Puanın yazılışı: el puanı işaretli ("+101", "−101", "0"), toplam düz sayı.
function isaretli(sayi) {
  if (sayi > 0) return `+${sayi}`;
  if (sayi < 0) return `−${Math.abs(sayi)}`;
  return "0";
}
function duz(sayi) {
  return sayi < 0 ? `−${Math.abs(sayi)}` : String(sayi);
}

// Küçük avatar: insanlarda baş harfler ve isme göre renk, botlarda bot simgesi.
function avatar_olustur(koltuk) {
  const avatar = document.createElement("span");
  avatar.className = "avatar sonu-avatar";
  if (koltuk?.bot) {
    avatar.classList.add("bot");
    avatar.innerHTML = SIMGE.bot;                 // sabit simge, veri yok
  } else {
    avatar.textContent = bas_harfler(koltuk?.isim ?? "");
    avatar.style.background = avatar_rengi(koltuk?.isim ?? "");
  }
  return avatar;
}

// Kendi koltuğumun yanına küçük "sen" rozeti.
function sen_rozeti() {
  const rozet = document.createElement("span");
  rozet.className = "rozet sonu-sen";
  rozet.textContent = "sen";
  return rozet;
}

// Sayarak artma: her öğe 0'dan hedefine kısa sürede sayar. Dönen nesnenin bitir() metodu sayımı
// hemen son değere atlatır (yeni durum geldi ya da panel kapandı). "Hareketi azalt" açıksa hiç saymaz.
// hedefler: [{ oge, deger, bicim }]
function sayarak_yaz(hedefler, ms) {
  const yaz = (oran) => {
    for (const { oge, deger, bicim } of hedefler) oge.textContent = bicim(Math.round(deger * oran));
  };
  const sure_ms = sure(ms);
  if (sure_ms === 0) {
    yaz(1);
    return { bitir() {} };
  }
  const baslangic = performance.now();
  let kare = null;
  const adim = (simdi) => {
    const t = Math.min(1, (simdi - baslangic) / sure_ms);
    yaz(1 - (1 - t) ** 3);           // ease-out: hızlı başlar, yavaşlayarak durur
    kare = t < 1 ? requestAnimationFrame(adim) : null;
  };
  yaz(0);
  kare = requestAnimationFrame(adim);
  return {
    bitir() {
      if (kare !== null) cancelAnimationFrame(kare);
      kare = null;
      yaz(1);
    },
  };
}

// yardim: { gonder(mesaj) } (ekran_oyun.js verir, o da ana.js'ten alır).
// Dönen nesne: ciz(durum) -> oyun ekranının her çiziminde çağrılır; aşama el sonu ya da oyun sonu
// değilse panel kapanır.
export function sonu_ekrani_kur(yardim) {
  const perde = document.createElement("div");
  perde.className = "sonu-perde";
  perde.id = "sonu";
  perde.hidden = true;
  perde.innerHTML = SABLON;
  $("masa").append(perde);
  const bul = (secici) => perde.querySelector(secici);

  // Panel açıkken arkadaki masaya (ıstaka, düğmeler, orta) dokunulamaz, klavyeyle de gidilemez.
  // Üst bar (sohbet, puan tablosu, tepki) açık kalır.
  const arka_plan = [$("istaka"), $("rakip-sol"), $("rakip-sag"),
    $("masa").querySelector(".masa-orta"), $("masa").querySelector(".masa-alt")];

  let sayim = null;              // süren sayarak artma (bitir() ile son değere atlar)
  let sayac = null;              // "Yeni el N sn" zamanlayıcısı
  let bitis = 0;                 // yeni elin başlayacağı an (performance.now)
  let son_el_anahtari = null;    // en son gösterilen el sonu: "kod|oyun_no|el_no" (puanlar bir kez sayar)
  let kutlanan = null;           // kutlaması oynamış oyun: "kod|oyun_no" (her durumda tekrar oynamasın)
  let parcaciklar = [];          // süren kutlama animasyonları

  const secici = el_sayisi_secici_kur(bul(".sonu-el-secici"), {
    degisti: (el_sayisi) => yardim.gonder({ tip: "ayar", el_sayisi }),
  });

  // "Hemen başlat": sadece yönetici görür; çift dokunuş iki kez göndermez.
  bul(".sonu-hemen").addEventListener("click", (olay) => {
    if (tekrar_basis_mi("sonraki_el")) return;
    yardim.gonder({ tip: "sonraki_el" });
    mesgul_goster(olay.currentTarget);
  });

  // "Tekrar oyna": son seçilen el sayısı önce gider (lobideki "Başlat" gibi), sonra yeni oyun istenir.
  bul(".sonu-tekrar").addEventListener("click", (olay) => {
    if (tekrar_basis_mi("tekrar_oyna")) return;
    secici.hemen_gonder();
    yardim.gonder({ tip: "tekrar_oyna" });
    mesgul_goster(olay.currentTarget);
  });

  // --- Açma / kapama ---

  function goster(tur) {
    perde.dataset.tur = tur;
    if (perde.hidden) {
      perde.hidden = false;
      void perde.offsetWidth;       // tarayıcı önce gizli hali görsün; yoksa belirme geçişi oynamaz
    }
    perde.classList.add("gorunur");
    for (const oge of arka_plan) if (oge) oge.inert = true;
  }

  function kapat() {
    sayimi_bitir();
    sayaci_durdur();
    kutlamayi_bitir();
    perde.classList.remove("gorunur");
    perde.hidden = true;
    for (const oge of arka_plan) if (oge) oge.inert = false;
  }

  function sayimi_bitir() {
    sayim?.bitir();
    sayim = null;
  }

  // --- El sonu ---

  // Satırlar benden başlayarak oyun sırasıyla (puan tablosuyla aynı): ben, sağım, karşım, solum.
  function el_satirlari_ciz(d) {
    const hedefler = [];
    const satirlar = [0, 1, 2, 3].map((i) => {
      const koltuk_no = (d.ben + i) % 4;
      const koltuk = d.koltuklar[koltuk_no];
      const ozet = d.el_sonu?.[koltuk_no] ?? { puan: 0, aciklama: "" };
      const toplam = d.puanlar?.toplam?.[koltuk_no] ?? 0;

      const satir = document.createElement("div");
      satir.className = "sonu-satir";
      satir.style.setProperty("--sira", String(i));
      satir.classList.toggle("ben", koltuk_no === d.ben);
      satir.classList.toggle("bitiren", koltuk_no === d.el?.bitiren);

      const oyuncu = document.createElement("span");
      oyuncu.className = "sonu-oyuncu";
      const isim = document.createElement("b");
      isim.className = "sonu-isim";
      isim.textContent = koltuk?.isim ?? "";
      if (koltuk_no === d.ben) isim.append(sen_rozeti());
      const aciklama = document.createElement("small");
      aciklama.className = "sonu-aciklama";
      aciklama.textContent = ozet.aciklama;
      oyuncu.append(isim, aciklama);

      const puan = document.createElement("b");
      puan.className = "sonu-puan";
      puan.classList.toggle("eksi", ozet.puan < 0);
      puan.classList.toggle("arti", ozet.puan > 0);
      const toplam_oge = document.createElement("span");
      toplam_oge.className = "sonu-toplam";

      // Sayarken bu el puanı 0'dan, toplam elden önceki toplamdan başlar; ikisi de bu el puanı kadar artar.
      const onceki = toplam - ozet.puan;
      hedefler.push({ oge: puan, deger: ozet.puan, bicim: isaretli });
      hedefler.push({ oge: toplam_oge, deger: ozet.puan, bicim: (n) => duz(onceki + n) });
      satir.append(avatar_olustur(koltuk), oyuncu, puan, toplam_oge);
      return satir;
    });
    bul(".sonu-satirlar").replaceChildren(...satirlar);
    return hedefler;
  }

  function el_sonu_ciz(d, yeni) {
    const bitiren = d.el?.bitiren;
    const berabere = bitiren === null || bitiren === undefined;
    bul(".sonu-el-no").textContent = `El ${d.el_no} / ${d.el_sayisi} bitti`;
    yazi_yaz(bul(".sonu-baslik"), el_sonu_basligi(d));
    bul(".sonu-baslik-simge").innerHTML = berabere ? SIMGE_ESIT : SIMGE_BAYRAK;   // sabit simge
    bul(".sonu-el").classList.toggle("berabere", berabere);

    const hedefler = el_satirlari_ciz(d);
    bul(".sonu-el").classList.toggle("gir", yeni);
    if (yeni) sayim = sayarak_yaz(hedefler, SAYMA_SURESI);
    else for (const h of hedefler) h.oge.textContent = h.bicim(h.deger);

    bul(".sonu-hemen").hidden = !d.yonetici;
    sayaci_kur(d);
  }

  // --- Geri sayım: sunucu kalan süreyi durum geldiği an için söyler; arada saati kendimiz sayarız ---

  function sayaci_kur(d) {
    sayaci_durdur();
    bitis = performance.now() + (d.el_sonu_kalan ?? 0) * 1000;
    sayac_tik();
    sayac = setInterval(sayac_tik, SAYAC_ARALIGI);
  }

  function sayac_tik() {
    const kalan = Math.max(0, (bitis - performance.now()) / 1000);
    const yazi = `Yeni el ${Math.ceil(kalan)} sn`;
    const kutu = bul(".sonu-sayac-yazi");
    if (kutu.textContent !== yazi) kutu.textContent = yazi;
    bul(".sonu-sayac").style.setProperty("--oran", Math.min(1, kalan / EL_SONU_BEKLEME).toFixed(3));
    if (kalan <= 0) sayaci_durdur();     // süre bitti: sunucu yeni eli başlatacak
  }

  function sayaci_durdur() {
    clearInterval(sayac);
    sayac = null;
  }

  // --- Oyun sonu ---

  function siralama_ciz(d, kazananlar) {
    const hedefler = [];
    const satirlar = sirala(d.puanlar?.toplam ?? [0, 0, 0, 0], d.koltuklar).map((oyuncu, i) => {
      const satir = document.createElement("li");
      satir.className = "sonu-sira-satir";
      satir.style.setProperty("--sira", String(i));
      satir.classList.toggle("kazanan", kazananlar.includes(oyuncu.koltuk));
      satir.classList.toggle("ben", oyuncu.koltuk === d.ben);
      const no = document.createElement("span");
      no.className = "sonu-sira-no";
      no.textContent = String(oyuncu.sira);
      const isim = document.createElement("span");
      isim.className = "sonu-sira-isim";
      isim.textContent = oyuncu.isim;
      if (oyuncu.koltuk === d.ben) isim.append(sen_rozeti());
      const puan = document.createElement("b");
      puan.className = "sonu-sira-puan";
      hedefler.push({ oge: puan, deger: oyuncu.toplam, bicim: duz });
      satir.append(no, avatar_olustur(d.koltuklar[oyuncu.koltuk]), isim, puan);
      return satir;
    });
    bul(".sonu-siralama").replaceChildren(...satirlar);
    return hedefler;
  }

  // Geçmiş: en yeni oyun en üstte; bu oyunun satırı hafifçe vurgulu.
  function gecmis_ciz(d) {
    const kayitlar = [...(d.gecmis ?? [])].reverse();
    const satirlar = kayitlar.map((kayit) => {
      const satir = document.createElement("li");
      satir.textContent = gecmis_yazisi(kayit);
      satir.classList.toggle("bu-oyun", kayit.oyun_no === d.oyun_no);
      return satir;
    });
    bul(".sonu-gecmis-liste").replaceChildren(...satirlar);
    bul(".sonu-gecmis").hidden = satirlar.length === 0;
  }

  function oyun_sonu_ciz(d, yeni_kutlama) {
    const kazananlar = d.kazananlar ?? [];
    const isimler = kazananlar.map((k) => d.koltuklar[k]?.isim ?? "");
    bul(".sonu-kazanan-etiket").textContent = kazananlar.length > 1 ? "Kazananlar" : "Kazanan";
    yazi_yaz(bul(".sonu-kazanan-isim"), isimleri_birlestir(isimler));
    const kazanan_puani = kazananlar.length ? (d.puanlar?.toplam?.[kazananlar[0]] ?? 0) : 0;
    const puan_ogesi = bul(".sonu-kazanan-puan");
    bul(".sonu-son-el").textContent = `Son el: ${el_sonu_basligi(d)}`;

    const hedefler = siralama_ciz(d, kazananlar);
    hedefler.push({ oge: puan_ogesi, deger: kazanan_puani, bicim: (n) => `${duz(n)} puan` });
    bul(".sonu-oyun").classList.toggle("gir", yeni_kutlama);
    if (yeni_kutlama) sayim = sayarak_yaz(hedefler, SAYMA_SURESI);
    else for (const h of hedefler) h.oge.textContent = h.bicim(h.deger);

    gecmis_ciz(d);
    yeni_oyun_alani_ciz(d);
    if (yeni_kutlama) requestAnimationFrame(kutla);
  }

  // Yönetici: el sayısı seçici + "Tekrar oyna". Diğerleri: bekleme yazısı. Yöneticilik bu ekrandayken
  // başkasına geçerse (ör. yönetici koptu) düğmeler bir sonraki durumda yeni yöneticide belirir.
  function yeni_oyun_alani_ciz(d) {
    secici.guncelle(d.el_sayisi, d.yonetici);
    bul(".sonu-el-secici").hidden = !d.yonetici;
    bul(".sonu-tekrar").hidden = !d.yonetici;
    bul(".sonu-bekle").hidden = d.yonetici;
  }

  // --- Kutlama: tacın çevresinden renkli parçacıklar fışkırır, düşerek söner, sonra silinir ---

  function kutla() {
    kutlamayi_bitir();
    const sure_ms = sure(450);
    if (sure_ms === 0 || perde.hidden) return;
    const katman = bul(".kutlama");
    const alan = perde.getBoundingClientRect();
    const tac = bul(".sonu-tac").getBoundingClientRect();
    const x = tac.left + tac.width / 2 - alan.left;
    const y = tac.top + tac.height / 2 - alan.top;
    for (let i = 0; i < PARCACIK_SAYISI; i++) parcacik_at(katman, x, y, i, sure_ms);
  }

  function parcacik_at(katman, x, y, sira, sure_ms) {
    const p = document.createElement("i");
    p.className = sira % 3 === 0 ? "parcacik yuvarlak" : "parcacik";
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = PARCACIK_RENKLERI[sira % PARCACIK_RENKLERI.length];
    katman.append(p);
    // Yön: çoğu yukarı ve yanlara (-165° ile -15° arası), birkaçı aşağı yanlara.
    const aci = (sira % 5 === 4 ? 20 + Math.random() * 140 : -165 + Math.random() * 150) * Math.PI / 180;
    const uzaklik = 70 + Math.random() * 110;
    const dx = Math.cos(aci) * uzaklik;
    const dy = Math.sin(aci) * uzaklik;
    const don = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360);
    const ortala = "translate(-50%, -50%)";
    const a = p.animate([
      { transform: `${ortala} scale(.4)`, opacity: 1 },
      { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) ${ortala} rotate(${don / 2}deg) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy + 36}px) ${ortala} rotate(${don}deg) scale(.7)`, opacity: 0 },
    ], {
      duration: sure_ms - Math.random() * 60,
      delay: sira < PARCACIK_SAYISI / 2 ? Math.random() * 60 : 140 + Math.random() * 90,   // iki dalga
      easing: EGRI,
      fill: "none",          // beklerken görünmez (CSS'te opacity 0); kendi anı gelince belirir
    });
    parcaciklar.push(a);
    a.finished.then(() => p.remove(), () => p.remove());
  }

  function kutlamayi_bitir() {
    for (const a of parcaciklar) a.cancel();
    parcaciklar = [];
    bul(".kutlama").replaceChildren();
  }

  // --- Hepsi ---

  function ciz(d) {
    // Süren sayım son değere atlar; yeni durum ne diyorsa o yazılır.
    sayimi_bitir();
    if (d.asama === "el_sonu") {
      const anahtar = `${d.kod}|${d.oyun_no}|${d.el_no}`;
      const yeni = anahtar !== son_el_anahtari;
      son_el_anahtari = anahtar;
      goster("el");
      el_sonu_ciz(d, yeni);
      return;
    }
    if (d.asama === "bitti") {
      sayaci_durdur();
      const anahtar = `${d.kod}|${d.oyun_no}`;
      const yeni = anahtar !== kutlanan;
      kutlanan = anahtar;
      goster("oyun");
      oyun_sonu_ciz(d, yeni);
      return;
    }
    kapat();
  }

  return { ciz };
}
