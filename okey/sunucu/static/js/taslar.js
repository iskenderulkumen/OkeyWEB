// Taş bileşeni: sunucudan gelen bir taşı ({k, r, s, sahte}) ekranda krem renkli, kalınlıklı bir taşa çevirir.
// Görünüş tema.css'teki .tas sınıflarından gelir; burada sadece doğru sınıflar ve içerik kurulur.
// Okey taşı vurgu halkası ve küçük "OKEY" etiketi alır; sahte okeyde sayı yerine yıldız çizilir.

const SVG_AD = "http://www.w3.org/2000/svg";
const RENKLER = ["kirmizi", "sari", "mavi", "siyah"];

// Gerçek okey mi? Okeyle aynı renk ve sayı, sahte değil (sahte okey joker değildir).
function okey_mu(tas, okey) {
  return Boolean(okey) && !tas.sahte && tas.r === okey.r && tas.s === okey.s;
}

// Sahte okeyin yıldız çizimi (sabit şekil, veri içermez).
function yildiz_svg() {
  const svg = document.createElementNS(SVG_AD, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "tas-yildiz");
  svg.setAttribute("aria-hidden", "true");
  const yol = document.createElementNS(SVG_AD, "path");
  yol.setAttribute("d", "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z");
  svg.appendChild(yol);
  return svg;
}

function parca(sinif, metin) {
  const e = document.createElement("span");
  e.className = sinif;
  if (metin !== undefined) e.textContent = metin;
  return e;
}

// Yeni bir taş öğesi oluşturur. mini = yerdeki perler, gösterge gibi küçük boy.
export function tas_ogesi(tas, { okey = null, mini = false } = {}) {
  const oge = document.createElement("div");
  if (mini) oge.dataset.mini = "1";
  tas_guncelle(oge, tas, okey);
  return oge;
}

// Var olan öğeyi başka bir taşa (ya da yeni okey bilgisine) göre baştan kurar.
// Öğe yerinde kaldığı için üzerindeki animasyonlar ve olay dinleyicileri korunur.
export function tas_guncelle(oge, tas, okey) {
  const secili = oge.classList.contains("secili");   // seçim, çizimden bağımsız: koru
  oge.className = "tas";
  if (oge.dataset.mini) oge.classList.add("mini");
  if (secili) oge.classList.add("secili");
  oge.dataset.k = tas.k;
  oge.replaceChildren();

  if (tas.sahte) {
    oge.classList.add("sahte");
    oge.appendChild(yildiz_svg());
    oge.setAttribute("aria-label", "Sahte okey");
    return;
  }
  if (RENKLER.includes(tas.r)) oge.classList.add("r-" + tas.r);
  oge.appendChild(parca("tas-sayi", String(tas.s)));
  oge.appendChild(parca("tas-nokta"));
  oge.setAttribute("aria-label", tas.r + " " + tas.s);
  if (okey_mu(tas, okey)) {
    oge.classList.add("okey");
    oge.appendChild(parca("tas-rozet", "OKEY"));
  }
}
