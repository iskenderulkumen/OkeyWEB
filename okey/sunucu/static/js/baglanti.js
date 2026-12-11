// Sunucuyla konuşma katmanı: masa açma/katılma için HTTP istekleri ve oyun için WebSocket.
// Bağlantı koparsa artan aralıklarla kendiliğinden yeniden bağlanır; eski sürümlü durumları süzer.
// Bu dosya ekrana (DOM'a) dokunmaz; ne olduğunu verilen geri çağırma fonksiyonlarıyla bildirir.

// Bu kodlarla kapanan bağlantı yeniden denenmez (sunucu bilerek kapattı):
// 4000 = aynı oyuncu başka sekmede açtı, 4001 = masadan çıkarıldın, 4404 = masa/anahtar geçersiz.
const KALICI_KAPANISLAR = [4000, 4001, 4404];
const ACIK = 1;   // WebSocket.OPEN değeri: bağlantı açık, mesaj yollanabilir

// --- Saf yardımcılar (testlerde doğrudan denenir) ---

// Sayfanın adresinden WebSocket adresini kurar. https sayfası şifreli (wss) bağlantı ister.
export function ws_adresi(konum, kod, token) {
  const protokol = konum.protocol === "https:" ? "wss:" : "ws:";
  return protokol + "//" + konum.host + "/ws/" + kod + "?token=" + encodeURIComponent(token);
}

// Sunucu aynı durumu üst üste yollayabilir; sadece son görülenden büyük sürüm yenidir.
export function yeni_mi(son_surum, gelen_surum) {
  return gelen_surum > son_surum;
}

export function yeniden_baglan_mi(kapanis_kodu) {
  return !KALICI_KAPANISLAR.includes(kapanis_kodu);
}

// Kaçıncı denemede ne kadar beklenir (ms): 1000, 2000, 4000, 8000, sonra hep 8000.
export function bekleme_suresi(deneme_no) {
  const us = Math.max(1, deneme_no) - 1;
  return Math.min(8000, 1000 * 2 ** us);
}

// --- HTTP: masa aç / katıl ---
// İkisi de {kod, token} döner; sunucu hata verirse Türkçe mesajıyla bir Error fırlatır.

async function post_istegi(yol, govde) {
  let cevap;
  try {
    cevap = await fetch(yol, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(govde),
    });
  } catch {
    throw new Error("Sunucuya ulaşılamadı");
  }
  const veri = await cevap.json().catch(() => ({}));
  if (!cevap.ok || veri.hata) throw new Error(veri.hata || "Bir hata oldu");
  return veri;
}

export function masa_ac(isim) {
  return post_istegi("/api/masa", { isim });
}

export function masaya_katil(kod, isim) {
  return post_istegi("/api/masa/" + encodeURIComponent(kod) + "/katil", { isim });
}

// --- WebSocket bağlantısı ---
// Kullanım:
//   const b = new Baglanti();
//   b.baglan(kod, token, { durum, hata, kapandi, durum_degisti });
//   b.gonder({ tip: "baslat" });  b.kapat();
// Geri çağırmalar:
//   durum(d)          yeni bir masa durumu geldi (eski sürümler süzülmüş olarak)
//   hata(mesaj)       sunucu bir hamleyi reddetti (Türkçe mesaj)
//   kapandi(kod)      sunucu bağlantıyı kalıcı kapattı (4000 / 4001 / 4404); yeniden denenmez
//   durum_degisti(h)  bağlantı hali: "bagli" ya da "koptu" (koptu = yeniden deneniyor)
// Testlerde tarayıcı yerine sahte WebSocket/konum/zamanlayıcı verilebilir.
export class Baglanti {
  constructor(secenekler = {}) {
    this.WebSocket = secenekler.WebSocket ?? globalThis.WebSocket;
    this.konum = secenekler.konum ?? globalThis.location;
    this.zamanla = secenekler.zamanla ?? ((is, ms) => setTimeout(is, ms));
    this.iptal = secenekler.iptal ?? ((no) => clearTimeout(no));
    this.soket = null;
    this.bekleme = null;     // bekleyen yeniden deneme zamanlayıcısı
  }

  baglan(kod, token, geri) {
    this.kapat();            // önceki bağlantı varsa sessizce bitir
    this.kod = kod;
    this.token = token;
    this.geri = geri;
    this.son_surum = -1;
    this.deneme = 0;         // art arda başarısız deneme sayısı (durum gelince sıfırlanır)
    this.bitti = false;      // kapat() çağrıldıysa true: artık yeniden bağlanma yok
    this._soket_ac();
  }

  gonder(mesaj) {
    if (!this.soket || this.soket.readyState !== ACIK) return false;
    this.soket.send(JSON.stringify(mesaj));
    return true;
  }

  kapat() {
    this.bitti = true;
    if (this.bekleme !== null) this.iptal(this.bekleme);
    this.bekleme = null;
    const soket = this.soket;
    this.soket = null;       // önce kaydı sil: kapanış olayı artık bizi ilgilendirmez
    if (soket) soket.close();
  }

  _soket_ac() {
    this.bekleme = null;
    const soket = new this.WebSocket(ws_adresi(this.konum, this.kod, this.token));
    this.soket = soket;
    // Her olayda "bu hâlâ güncel soket mi?" diye bakılır; eski soketlerin olayları yok sayılır.
    soket.onopen = () => {
      if (soket !== this.soket) return;
      // Deneme sayacı burada değil, ilk durum gelince sıfırlanır: sunucu kabul edip hemen
      // kapatıyorsa (açıl-kapan döngüsü) bekleme yine de uzasın.
      this.geri.durum_degisti?.("bagli");
    };
    soket.onmessage = (olay) => {
      if (soket === this.soket) this._mesaj_isle(olay.data);
    };
    soket.onclose = (olay) => {
      if (soket === this.soket) this._kapandi(olay.code);
    };
  }

  _mesaj_isle(ham) {
    let mesaj;
    try {
      mesaj = JSON.parse(ham);
    } catch {
      return;                // okunamayan mesaj: yok say
    }
    if (mesaj.tip === "durum") {
      if (!yeni_mi(this.son_surum, mesaj.durum.surum)) return;
      this.son_surum = mesaj.durum.surum;
      this.deneme = 0;       // gerçekten çalışan bir bağlantı: sonraki kopmada bekleme baştan başlar
      this.geri.durum?.(mesaj.durum);
    } else if (mesaj.tip === "hata") {
      this.geri.hata?.(mesaj.mesaj);
    }
  }

  _kapandi(kapanis_kodu) {
    this.soket = null;
    if (this.bitti) return;
    if (!yeniden_baglan_mi(kapanis_kodu)) {
      this.bitti = true;
      this.geri.kapandi?.(kapanis_kodu);
      return;
    }
    // Beklenmedik kopma: biraz bekleyip yeniden dene, her başarısızlıkta bekleme uzar.
    this.deneme += 1;
    this.geri.durum_degisti?.("koptu");
    this.bekleme = this.zamanla(() => this._soket_ac(), bekleme_suresi(this.deneme));
  }
}
