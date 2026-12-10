# Okey sunucusu: masa açma/katılma için HTTP, oyun için WebSocket.
# Bütün oyun mantığı okey/masa içindedir; burası sadece mesajları masaya iletir,
# sonucu bağlı oyunculara yayar ve saniyede bir "tık" ile süreleri işletir.
import asyncio
import logging
import time
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from okey.kurallar.el import HamleHatasi
from okey.masa.masa import MasaHatasi
from okey.masa.mesajlar import MesajHatasi, mesaj_coz
from okey.masa.salon import Salon

DENEME_SAYFASI = Path(__file__).parent / "static" / "deneme.html"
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
        await yayinla(masa.kod)       # bağlı olanlar yeni koltuğu hemen görsün
        return {"kod": masa.kod, "token": token}

    @app.get("/")
    def ana_sayfa():
        return FileResponse(DENEME_SAYFASI)

    @app.get("/m/{kod}")
    def masa_sayfasi(kod: str):
        return FileResponse(DENEME_SAYFASI)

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
            masa.baglandi(token, saat())
            await yayinla(kod)
            while True:
                gelen = await ws.receive()
                if gelen["type"] == "websocket.disconnect":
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
                await yayinla(kod)
        except WebSocketDisconnect:
            pass
        finally:
            # Sadece hâlâ kayıtlı bağlantı bizsek oyuncu "koptu" sayılır.
            # Yeni bir bağlantı bizim yerimizi aldıysa oyuncu aslında bağlı.
            if baglantilar.get(kod, {}).get(token) is ws:
                del baglantilar[kod][token]
                if salon.masalar.get(kod) is masa:
                    masa.koptu(token, saat())
                    await yayinla(kod)

    return app


# uvicorn için: uvicorn okey.sunucu.app:app
app = uygulama_olustur()
