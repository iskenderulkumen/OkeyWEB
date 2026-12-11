# Okey sunucusu: masa açma/katılma için HTTP, oyun için WebSocket.
# Bütün oyun mantığı okey/masa içindedir; burası sadece mesajları masaya iletir,
# sonucu bağlı oyunculara yayar ve saniyede bir "tık" ile süreleri işletir.
import asyncio
import logging
import time
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from okey.kurallar.el import HamleHatasi
from okey.masa.masa import MasaHatasi
from okey.masa.mesajlar import MesajHatasi, mesaj_coz
from okey.masa.salon import Salon

STATIK = Path(__file__).parent / "static"
ANA_SAYFA = STATIK / "index.html"          # yeni ekran
DENEME_SAYFASI = STATIK / "deneme.html"    # eski geliştirme sayfası
log = logging.getLogger(__name__)


class IsimGovdesi(BaseModel):
    isim: str


def uygulama_olustur(saat: Callable[[], float] = time.monotonic,
                     tik_araligi: float = 1.0) -> FastAPI:
    salon = Salon()
    # Bağlantı kayıtları: oda kodu -> oyuncu anahtarı -> o oyuncunun açık WebSocket'i.
    # Bir anahtarın aynı anda tek geçerli bağlantısı olur.
    baglantilar: dict[str, dict[str, WebSocket]] = {}

    # "async def" ile yazılan fonksiyonlar beklerken (await) sunucuyu kilitlemez;
    # o sırada başka oyuncuların mesajları da işlenebilir.
    async def yayinla(kod: str) -> None:
        # Masadaki her bağlı oyuncuya kendi koltuğundan görünen durumu gönderir.
        masa = salon.masalar.get(kod)
        if masa is None:
            return
        simdi = saat()
        for token, ws in list(baglantilar.get(kod, {}).items()):
            koltuk = masa.koltuk_bul(token)
            if koltuk is None:
                continue
            try:
                await ws.send_json({"tip": "durum", "durum": masa.gorunum(koltuk, simdi)})
            except Exception:
                # Ölü bağlantı: sadece kaydet. Kaydı, o bağlantının kendi işleyicisi
                # kapanırken siler (ve oyuncuyu "kopuk" yapar).
                log.warning("Gönderilemedi: masa %s", kod, exc_info=True)

    async def cikarilanlari_kapat(masa) -> None:
        # Masadan çıkarılanların bağlantısını 4001 ile kapatır.
        # Kayıtlar kapatmadan ÖNCE (arada hiç beklemeden) silinir: böylece o bağlantıların
        # kendi "finally"si artık kayıtlı olmadığını görür ve "koptu" çağırmaz.
        kayitlar = baglantilar.get(masa.kod, {})
        kapanacaklar = [kayitlar.pop(token, None) for token in masa.cikarilanlar]
        masa.cikarilanlar.clear()
        for ws in kapanacaklar:
            if ws is None:
                continue                  # oyuncu zaten bağlı değildi
            try:
                await ws.close(code=4001, reason="Masadan çıkarıldın")
            except Exception:
                pass                      # bağlantı zaten kapanmış olabilir

    async def tik() -> None:
        # Tek tık: her masada süreleri işlet, değişen masaları yayınla, boş masaları sil.
        simdi = saat()
        for kod, masa in list(salon.masalar.items()):
            try:
                if masa.zaman_kontrol(simdi):
                    await yayinla(kod)
            except Exception:
                # Bir masanın hatası diğer masaların işleyişini durdurmasın.
                log.exception("Tık hatası: masa %s", kod)
        for kod in salon.temizle(saat()):
            baglantilar.pop(kod, None)

    async def tik_dongusu() -> None:
        # Sunucu açık kaldığı sürece her tik_araligi saniyede bir tik() çalışır.
        while True:
            await asyncio.sleep(tik_araligi)
            try:
                await tik()
            except Exception:
                log.exception("Tık hatası")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # Sunucu başlarken tık döngüsünü arka planda başlat, kapanırken durdur.
        gorev = asyncio.create_task(tik_dongusu())
        yield
        gorev.cancel()
        with suppress(asyncio.CancelledError):
            await gorev            # görev gerçekten bitene kadar bekle

    app = FastAPI(lifespan=lifespan)
    app.state.salon = salon
    app.state.tik = tik
    app.state.baglantilar = baglantilar

    # --- HTTP ---

    @app.exception_handler(RequestValidationError)
    async def dogrulama_hatasi(request: Request, hata: RequestValidationError):
        # Gövde (isim) eksik, yanlış türde ya da JSON bozuksa İngilizce 422 yerine Türkçe 400.
        # Gövde dışındaki doğrulama hataları FastAPI'nin varsayılan cevabıyla döner.
        if all(e["loc"] and e["loc"][0] == "body" for e in hata.errors()):
            return JSONResponse({"hata": "İsim gerekli"}, status_code=400)
        return await request_validation_exception_handler(request, hata)

    # Uçlar "async def": masa durumuna sadece olay döngüsünden dokunulur (ayrı iş parçacığı yok).

    @app.post("/api/masa")
    async def masa_ac(govde: IsimGovdesi):
        try:
            kod, token = salon.masa_ac(govde.isim, saat())
        except MasaHatasi as e:
            return JSONResponse({"hata": str(e)}, status_code=400)
        return {"kod": kod, "token": token}

    @app.post("/api/masa/{kod}/katil")
    async def masaya_katil(kod: str, govde: IsimGovdesi):
        try:
            masa = salon.masa_bul(kod)
            token = masa.katil(govde.isim, saat())
        except MasaHatasi as e:
            durum = 404 if str(e) == "Masa bulunamadı" else 400
            return JSONResponse({"hata": str(e)}, status_code=durum)
        # Oyun bitince katılan, kopuk birinin koltuğunu devralmış olabilir: eski anahtarın
        # (varsa) bağlantısı kapatılır.
        await cikarilanlari_kapat(masa)
        await yayinla(masa.kod)       # bağlı olanlar yeni koltuğu hemen görsün
        return {"kod": masa.kod, "token": token}

    @app.get("/")
    def ana_sayfa():
        return FileResponse(ANA_SAYFA)

    @app.get("/m/{kod}")
    def masa_sayfasi(kod: str):
        # Kodu sayfanın kendisi adresten okur; sunucu her kod için aynı sayfayı verir.
        return FileResponse(ANA_SAYFA)

    @app.get("/deneme")
    def deneme_sayfasi():
        return FileResponse(DENEME_SAYFASI)

    # CSS ve JS dosyaları: /static/... adresi static/ klasöründen okunur.
    app.mount("/static", StaticFiles(directory=STATIK), name="static")

    # Sayfalar ve statik dosyalar "no-cache" ile gider: tarayıcı dosyayı saklayabilir ama her
    # kullanımdan önce sunucuya "değişti mi?" diye sorar. Böylece güncellemeden sonra eski JS/CSS
    # çalışmaz; değişmeyen dosya için sunucu sadece kısa bir "304 değişmedi" cevabı verir.
    @app.middleware("http")
    async def onbellek_basligi(request: Request, call_next):
        cevap = await call_next(request)
        yol = request.url.path
        if yol.startswith("/static/") or yol in ("/", "/deneme") or yol.startswith("/m/"):
            cevap.headers["Cache-Control"] = "no-cache"
        return cevap

    # --- WebSocket ---

    @app.websocket("/ws/{kod}")
    async def oyun_baglantisi(ws: WebSocket, kod: str, token: str = ""):
        masa = salon.masalar.get(kod.strip().upper())
        # Önce kabul edip sonra kapatıyoruz ki tarayıcı 4404 kodunu görebilsin.
        await ws.accept()
        if masa is None or masa.koltuk_bul(token) is None:
            await ws.close(code=4404)
            return
        kod = masa.kod

        # Bu anahtarın eski bir bağlantısı varsa yenisi geçerli olur, eskisi kapatılır.
        masa_baglantilari = baglantilar.setdefault(kod, {})
        eski = masa_baglantilari.get(token)
        masa_baglantilari[token] = ws
        try:
            # Kayıttan hemen sonra try başlar: ne olursa olsun finally kaydı temizler.
            if eski is not None:
                try:
                    await eski.close(code=4000)
                except Exception:
                    pass
            if masa.koltuk_bul(token) is None:
                # Eski bağlantı kapanırken (beklerken) oyuncu masadan çıkarıldı: bağlanacak koltuk yok.
                try:
                    await ws.close(code=4001, reason="Masadan çıkarıldın")
                except Exception:
                    pass                  # çıkaran taraf zaten kapatmış olabilir
                return
            masa.baglandi(token, saat())
            await yayinla(kod)
            while True:
                gelen = await ws.receive()
                if gelen["type"] == "websocket.disconnect":
                    break
                if baglantilar.get(kod, {}).get(token) is not ws:
                    # Bu bağlantı artık geçerli değil (çıkarıldı ya da yerine yenisi geldi)
                    # ve sunucu onu kapattı: geç gelen mesajı işleme, çık.
                    break
                ham = gelen.get("text")
                if ham is None:
                    # Metin yerine ikili (bytes) çerçeve geldi: okunamaz.
                    await ws.send_json({"tip": "hata", "mesaj": "Mesaj okunamadı"})
                    continue
                try:
                    masa.islem(token, mesaj_coz(ham), saat())
                except (MesajHatasi, MasaHatasi, HamleHatasi) as e:
                    await ws.send_json({"tip": "hata", "mesaj": str(e)})
                    continue
                except Exception:
                    log.exception("Beklenmeyen hata")
                    await ws.send_json({"tip": "hata", "mesaj": "Sunucu hatası"})
                    continue
                await cikarilanlari_kapat(masa)
                await yayinla(kod)
        except WebSocketDisconnect:
            pass
        finally:
            # Sadece hâlâ kayıtlı bağlantı bizsek oyuncu "koptu" sayılır.
            # Yeni bir bağlantı bizim yerimizi aldıysa oyuncu aslında bağlı.
            if baglantilar.get(kod, {}).get(token) is ws:
                del baglantilar[kod][token]
                # Çıkarılan oyuncunun anahtarı artık masada yok: ona "koptu" denmez.
                if salon.masalar.get(kod) is masa and masa.koltuk_bul(token) is not None:
                    masa.koptu(token, saat())
                    await yayinla(kod)

    return app


# uvicorn için: uvicorn okey.sunucu.app:app
app = uygulama_olustur()
