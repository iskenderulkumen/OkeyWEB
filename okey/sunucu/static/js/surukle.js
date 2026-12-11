// Istakadaki taşlar için dokun / sürükle hareketi (Pointer Events; fare, parmak ve kalem aynı kodla).
// Parmak birkaç piksel kaymadan kalkarsa "dokunma" sayılır (seçme); eşiği geçerse sürükleme başlar
// ve taşın bir kopyası (hayalet) parmağın altında gezer. Bırakılınca ne olacağına ekran karar verir.
//
// Neden kopya (hayalet) gezdiriliyor, taşın kendisi değil?
// Sürükleme sürerken sunucudan yeni durum gelebilir (botlar her saniye oynar) ve ekran ıstakayı
// yeniden çizer: taş öğeleri yuvadan yuvaya taşınabilir ya da elden çıkan taşın öğesi silinebilir.
// Taşın kendisini sürükleseydik çizim onu elimizden alırdı (ya da biz çizimi bozardık).
// Bu yüzden sürükleme sadece taşın KİMLİĞİNİ hatırlar; hayalet ıstakanın dışında (body'de) durur
// ve çizim ona hiç dokunmaz. Bırakınca hedef, o anki en güncel ıstakaya göre uygulanır.
// Böylece taş ne kopyalanır ne kaybolur: ıstakada her taşın tek öğesi vardır, hayalet sadece bir resimdir.

const ESIK = 6;        // px; bundan az kayma dokunma sayılır
const BUYUME = 1.08;   // sürüklenen taş parmağın altında hafifçe büyür

// kap: taşların bulunduğu ve hiç yeniden yaratılmayan öğe (#istaka).
// geri: {
//   dokunuldu(k)          taşa dokunulup bırakıldı (kaymadan)
//   basladi(k)            sürükleme başladı
//   uzerinde(nokta)       sürükleme sürerken parmağın yeri ({x, y}); hedefi vurgulamak için
//   birakildi(k, nokta, kutu)  sürüklenen taş bırakıldı; kutu = hayaletin bırakıldığı andaki yeri
//                         (taş oradan yerine kayarak oturabilsin diye)
//   bitti(k)              sürükleme her türlü bitti (bırakma ya da iptal): vurguları temizle
// }
// Dönen: { iptal(), suruklenen() -> kimlik | null }
export function surukleme_kur(kap, geri) {
  let hareket = null;   // { id, k, x0, y0, hayalet, ofset_x, ofset_y }

  kap.addEventListener("pointerdown", (olay) => {
    if (hareket || !olay.isPrimary || olay.button !== 0) return;
    const oge = olay.target.closest(".tas");
    if (!oge || !kap.contains(oge)) return;
    // Fare ile metin seçilmesin, tarayıcı kendi sürüklemesini başlatmasın.
    olay.preventDefault();
    hareket = { id: olay.pointerId, k: Number(oge.dataset.k), x0: olay.clientX, y0: olay.clientY, hayalet: null };
    // Olaylar hep kaba gelsin: taş öğesi çizim yüzünden yer değiştirse ya da silinse bile
    // hareketi kaybetmeyiz (kap hiç silinmez).
    kap.setPointerCapture(olay.pointerId);
  });

  kap.addEventListener("pointermove", (olay) => {
    if (!hareket || olay.pointerId !== hareket.id) return;
    if (!hareket.hayalet) {
      const kayma = Math.hypot(olay.clientX - hareket.x0, olay.clientY - hareket.y0);
      if (kayma < ESIK) return;
      if (!hayalet_olustur(olay)) {
        iptal();
        return;
      }
      geri.basladi(hareket.k);
    }
    hayaleti_gotur(olay.clientX, olay.clientY);
    geri.uzerinde({ x: olay.clientX, y: olay.clientY });
  });

  kap.addEventListener("pointerup", (olay) => {
    if (!hareket || olay.pointerId !== hareket.id) return;
    const { k, hayalet } = hareket;
    const kutu = hayalet?.getBoundingClientRect() ?? null;
    temizle();
    if (hayalet) {
      geri.birakildi(k, { x: olay.clientX, y: olay.clientY }, kutu);
      geri.bitti(k);
    } else {
      geri.dokunuldu(k);
    }
  });

  // Tarayıcı hareketi kesti (ör. sistem hareketi) ya da sekme odağını kaybetti: taş yerinde kalır.
  kap.addEventListener("pointercancel", (olay) => {
    if (hareket && olay.pointerId === hareket.id) iptal();
  });
  window.addEventListener("blur", () => iptal());
  // Yakalama beklenmedik şekilde kaybolursa (ör. kap gizlendi) olaylar bize artık gelmez:
  // sürükleme iptal edilir ki ıstaka "sürükleniyor" halinde donup kalmasın.
  // (Normal bırakmada temizle() önce hareketi sıfırlar, bu yüzden burada bir şey olmaz.)
  kap.addEventListener("lostpointercapture", (olay) => {
    if (hareket && olay.pointerId === hareket.id) iptal();
  });

  // Taşın o anki öğesinden bir kopya yapar ve body'ye koyar. Boyutu ve yazısı ıstakadaki taşla aynı olsun
  // diye ölçülerini taşırız (ıstakadaki boyutlar CSS değişkenleriyle geliyor, body'de onlar yok).
  function hayalet_olustur(olay) {
    const kaynak = kap.querySelector(`.tas[data-k="${hareket.k}"]`);
    if (!kaynak) return false;
    const kutu = kaynak.getBoundingClientRect();
    const hayalet = kaynak.cloneNode(true);
    hayalet.classList.remove("secili", "suruklenen", "sallan-hata", "gecici");
    hayalet.classList.add("surukle-hayalet");
    hayalet.removeAttribute("data-k");      // ıstakadaki taşla karışmasın (data-k ile aranıyor)
    hayalet.setAttribute("aria-hidden", "true");
    hayalet.style.setProperty("--tas-g", kutu.width + "px");
    hayalet.style.setProperty("--tas-y", kutu.height + "px");
    hayalet.style.fontSize = getComputedStyle(kaynak).fontSize;
    hareket.ofset_x = olay.clientX - kutu.left;
    hareket.ofset_y = olay.clientY - kutu.top;
    hareket.hayalet = hayalet;
    document.body.append(hayalet);
    return true;
  }

  function hayaleti_gotur(x, y) {
    const { hayalet, ofset_x, ofset_y } = hareket;
    hayalet.style.transform = `translate(${x - ofset_x}px, ${y - ofset_y}px) scale(${BUYUME})`;
  }

  function temizle() {
    if (!hareket) return;
    const { id, hayalet } = hareket;
    hareket = null;   // önce sıfırla: yakalamayı bırakmak lostpointercapture tetikler, o da boşa düşsün
    hayalet?.remove();
    if (kap.hasPointerCapture(id)) kap.releasePointerCapture(id);
  }

  // Sürüklemeyi bırakmadan bitirir: hayalet silinir, taş ıstakadaki yerinde kalır.
  function iptal() {
    if (!hareket) return;
    const { k, hayalet } = hareket;
    temizle();
    if (hayalet) geri.bitti(k);
  }

  return {
    iptal,
    // Sadece eşiği geçmiş (gerçekten sürüklenen) taşın kimliği; dokunma sırasında null.
    suruklenen: () => (hareket?.hayalet ? hareket.k : null),
  };
}
