# Sunucu testleri: HTTP ile masa açma/katılma ve WebSocket üzerinden oyun akışı.
# Sahte saat kullanılır; tık döngüsü testte beklenmez, app.state.tik doğrudan çağrılır.
import inspect
import logging

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from okey.masa.ayarlar import BOT_GECIKME
from okey.sunucu.app import uygulama_olustur


class SahteSaat:
    def __init__(self):
        self.t = 0.0

    def __call__(self) -> float:
        return self.t


@pytest.fixture
def saat():
    return SahteSaat()


@pytest.fixture
def app(saat):
    # Tık aralığı çok uzun: arka plandaki döngü testlere karışmasın.
    return uygulama_olustur(saat=saat, tik_araligi=1000.0)


@pytest.fixture
def client(app):
    with TestClient(app) as c:
        yield c


def masa_ac(client, isim="Ali"):
    cevap = client.post("/api/masa", json={"isim": isim})
    assert cevap.status_code == 200
    return cevap.json()


def katil(client, kod, isim):
    cevap = client.post(f"/api/masa/{kod}/katil", json={"isim": isim})
    assert cevap.status_code == 200
    return cevap.json()


def ws_adresi(kod, token):
    return f"/ws/{kod}?token={token}"


def durum_bekle(ws):
    mesaj = ws.receive_json()
    assert mesaj["tip"] == "durum", mesaj
    return mesaj["durum"]


def test_masa_ac_ve_katil(client):
    acan = masa_ac(client)
    assert len(acan["kod"]) == 4 and acan["token"]
    katilan = katil(client, acan["kod"], "Veli")
    assert katilan["kod"] == acan["kod"]
    assert katilan["token"] != acan["token"]
    cevap = client.post("/api/masa/ZZZZ/katil", json={"isim": "Can"})
    assert cevap.status_code == 404
    assert cevap.json() == {"hata": "Masa bulunamadı"}


def test_hatali_isim_400(client):
    cevap = client.post("/api/masa", json={"isim": "   "})
    assert cevap.status_code == 400
    assert "hata" in cevap.json()


def test_rotalar(client):
    # Yeni ekran / ve /m/KOD'da; eski deneme sayfasi /deneme'de; dosyalar /static altinda.
    for yol in ("/", "/m/ABCD", "/deneme"):
        cevap = client.get(yol)
        assert cevap.status_code == 200, yol
        assert "text/html" in cevap.headers["content-type"], yol
    assert "OkeyWEB" in client.get("/").text
    assert "new WebSocket" in client.get("/deneme").text
    assert client.get("/static/css/tema.css").status_code == 200


def test_deneme_sayfasi_ws_ve_eski_surum_korumasi_icerir(client):
    # Placeholder degil, gercek deneme sayfasi sunulmali.
    html = client.get("/deneme").text
    assert "new WebSocket" in html
    assert "surum" in html
    assert "innerHTML" not in html     # kullanici metni asla innerHTML ile basilmaz


def test_ws_gecersiz_token_kapatilir(client):
    acan = masa_ac(client)
    with pytest.raises(WebSocketDisconnect) as hata:
        with client.websocket_connect(ws_adresi(acan["kod"], "yanlis")) as ws:
            ws.receive_json()
    assert hata.value.code == 4404
    with pytest.raises(WebSocketDisconnect) as hata:
        with client.websocket_connect(ws_adresi("ZZZZ", acan["token"])) as ws:
            ws.receive_json()
    assert hata.value.code == 4404


def test_ws_baglaninca_durum_gelir(client):
    acan = masa_ac(client)
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum = durum_bekle(ws)
        assert durum["ben"] == 0
        assert durum["koltuklar"][0]["bagli"] is True


def test_bozuk_mesaj_baglantiyi_koparmaz(client):
    acan = masa_ac(client)
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum_bekle(ws)
        ws.send_text("{bozuk")
        assert ws.receive_json() == {"tip": "hata", "mesaj": "Mesaj okunamadı"}
        ws.send_json({"tip": "bot_koy", "koltuk": 1})
        durum = durum_bekle(ws)
        assert durum["koltuklar"][1]["bot"] is True


def test_kural_hatasi_sadece_gonderene(client):
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws1:
            durum_bekle(ws1)
            durum_bekle(ws0)            # Veli bağlandı yayını
            ws1.send_json({"tip": "baslat"})
            assert ws1.receive_json() == {"tip": "hata",
                                          "mesaj": "Bunu sadece masayı açan yapabilir"}
            # Hata sadece gönderene gider; ws0'a giden bir sonraki mesaj kendi işleminin durumu.
            ws0.send_json({"tip": "sohbet", "metin": "selam"})
            assert durum_bekle(ws0)["sohbet"][-1]["metin"] == "selam"


def test_tam_akis_iki_insan_iki_bot(client):
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws1:
            durum_bekle(ws1)
            durum_bekle(ws0)
            for koltuk in (2, 3):
                ws0.send_json({"tip": "bot_koy", "koltuk": koltuk})
                durum_bekle(ws0)
                durum_bekle(ws1)
            ws0.send_json({"tip": "baslat"})
            d0 = durum_bekle(ws0)
            d1 = durum_bekle(ws1)
            assert d0["asama"] == "oyun" and d1["asama"] == "oyun"
            # Herkes sadece kendi elini görür; diğerlerinin sadece taş sayısı gelir.
            kimlik0 = {t["k"] for t in d0["el"]["elim"]}
            kimlik1 = {t["k"] for t in d1["el"]["elim"]}
            assert kimlik0 and kimlik1 and not kimlik0 & kimlik1
            assert d0["el"]["tas_sayilari"][1] == len(d1["el"]["elim"])
            # Dağıtan (koltuk 0) bir taş atar; diğer istemci yeni durumu alır.
            assert d0["el"]["sira"] == 0
            atilan = d0["el"]["elim"][0]["k"]
            ws0.send_json({"tip": "hamle", "islem": "at", "kimlik": atilan})
            durum_bekle(ws0)
            yeni = durum_bekle(ws1)
            assert yeni["el"]["sira"] == 1
            assert yeni["el"]["atilanlar"][0]["ust"]["k"] == atilan


def test_tik_bot_oynatir_ve_yayinlar(client, app, saat):
    acan = masa_ac(client)
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum_bekle(ws)
        for koltuk in (1, 2, 3):
            ws.send_json({"tip": "bot_koy", "koltuk": koltuk})
            durum_bekle(ws)
        ws.send_json({"tip": "baslat"})
        d = durum_bekle(ws)
        ws.send_json({"tip": "hamle", "islem": "at", "kimlik": d["el"]["elim"][0]["k"]})
        onceki = durum_bekle(ws)
        assert onceki["el"]["sira"] == 1          # sıra botta
        saat.t += BOT_GECIKME + 0.1
        client.portal.call(app.state.tik)
        yeni = durum_bekle(ws)
        assert yeni["surum"] > onceki["surum"]
        assert yeni["el"]["sira"] == 2            # bot oynadı


def test_ayni_token_ikinci_baglanti_eskisini_kapatir(client):
    acan = masa_ac(client)
    adres = ws_adresi(acan["kod"], acan["token"])
    eski = client.websocket_connect(adres)
    eski.__enter__()
    durum_bekle(eski)
    with client.websocket_connect(adres) as yeni:
        assert durum_bekle(yeni)["koltuklar"][0]["bagli"] is True
        with pytest.raises(WebSocketDisconnect) as hata:
            eski.receive_json()
        assert hata.value.code == 4000
        eski.__exit__(None, None, None)   # eski bağlantının işleyicisi tamamen biter
        # Eski bağlantının kapanması oyuncuyu "kopuk" yapmamalı.
        yeni.send_json({"tip": "sohbet", "metin": "buradayim"})
        assert durum_bekle(yeni)["koltuklar"][0]["bagli"] is True


def test_kopunca_digerlerine_yayin(client):
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws1:
            durum_bekle(ws1)
            assert durum_bekle(ws0)["koltuklar"][1]["bagli"] is True
        assert durum_bekle(ws0)["koltuklar"][1]["bagli"] is False


def test_http_uclari_olay_dongusunde_calisir(app):
    # Senkron "def" uçlar ayrı bir iş parçacığında çalışır ve masa durumuyla yarışır.
    # Masa/salon durumuna sadece olay döngüsünden dokunulmalı: uçlar "async def" olmalı.
    yollar = {"/api/masa", "/api/masa/{kod}/katil"}
    uclar = [r.endpoint for r in app.routes if getattr(r, "path", None) in yollar]
    assert len(uclar) == 2
    assert all(inspect.iscoroutinefunction(uc) for uc in uclar)


def test_ikili_cerceve_baglantiyi_koparmaz(client):
    acan = masa_ac(client)
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum_bekle(ws)
        ws.send_bytes(b"\x00\x01")
        assert ws.receive_json() == {"tip": "hata", "mesaj": "Mesaj okunamadı"}
        ws.send_json({"tip": "bot_koy", "koltuk": 1})
        assert durum_bekle(ws)["koltuklar"][1]["bot"] is True


class OluBaglanti:
    # Gönderimde hata veren sahte bağlantı (kopmuş bir soketi taklit eder).
    async def send_json(self, veri):
        raise RuntimeError("bağlantı ölü")


def test_olu_baglanti_yayini_durdurmaz(client, app):
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    # Ölü bağlantı kayıtta canlı olandan önce durur, yayın önce ona denk gelir.
    app.state.baglantilar[acan["kod"]] = {katilan["token"]: OluBaglanti()}
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum_bekle(ws)
        ws.send_json({"tip": "sohbet", "metin": "selam"})
        assert durum_bekle(ws)["sohbet"][-1]["metin"] == "selam"


def test_deneme_sayfasi_gecersiz_anahtardan_kurtulur(client):
    # 4404 (masa/anahtar gecersiz) gelince kayitli anahtar silinmeli, giris formu donmeli.
    html = client.get("/deneme").text
    assert "4404" in html
    assert 'removeItem("okey_"' in html
    assert "setInterval" in html      # kalan sure yerelde geri sayar


@pytest.mark.parametrize("isim", ["x\\ud800", "a\\u0000b"])
def test_http_gecersiz_karakterli_isim_400(client, isim):
    # JSON kaçışını elle yazıyoruz: istemci tek başına duran vekil karakteri gönderemez.
    ham = ('{"isim": "%s"}' % isim).encode()
    basliklar = {"content-type": "application/json"}
    cevap = client.post("/api/masa", content=ham, headers=basliklar)
    assert cevap.status_code == 400
    assert cevap.json() == {"hata": "İsim geçersiz karakter içeriyor"}
    acan = masa_ac(client)
    cevap = client.post(f"/api/masa/{acan['kod']}/katil", content=ham, headers=basliklar)
    assert cevap.status_code == 400


def test_http_katilinca_baglilara_yayin(client):
    acan = masa_ac(client)
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws:
        durum_bekle(ws)
        katil(client, acan["kod"], "Veli")
        assert durum_bekle(ws)["koltuklar"][1]["isim"] == "Veli"


def test_bir_masanin_hatasi_digerini_durdurmaz(client, app, saat):
    a = masa_ac(client, "Ali")
    b = masa_ac(client, "Veli")
    salon = app.state.salon

    def patla(simdi):
        raise RuntimeError("masa bozuk")

    salon.masalar[a["kod"]].zaman_kontrol = patla
    saat.t = 5.0
    # b masasi icin degisiklik uret: bot gecikmesi gececek bir oyun gerekir; basitce
    # b'nin zaman_kontrol'unu True dondurup yayini gozlemleriz.
    salon.masalar[b["kod"]].zaman_kontrol = lambda simdi: True
    with client.websocket_connect(ws_adresi(b["kod"], b["token"])) as ws:
        durum_bekle(ws)
        client.portal.call(app.state.tik)
        assert durum_bekle(ws)["kod"] == b["kod"]


def test_cikarilan_4001_ile_kapanir_ve_digerlerine_yayilir(client, caplog):
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws1:
            durum_bekle(ws1)
            durum_bekle(ws0)                    # Veli bağlandı yayını
            ws0.send_json({"tip": "cikar", "koltuk": 1})
            assert durum_bekle(ws0)["koltuklar"][1] is None
            with pytest.raises(WebSocketDisconnect) as hata:
                ws1.receive_json()
            assert hata.value.code == 4001
            assert hata.value.reason == "Masadan çıkarıldın"
            # Kapanmış bağlantıdan geç gelen mesaj sunucuda hata üretmemeli.
            ws1.send_json({"tip": "sohbet", "metin": "hala buradayim"})
        # Yönetici çalışmaya devam eder; çıkarılanın sohbeti masaya düşmemiştir.
        ws0.send_json({"tip": "sohbet", "metin": "selam"})
        durum = durum_bekle(ws0)
        assert [s["metin"] for s in durum["sohbet"]] == ["selam"]
        assert durum["koltuklar"][1] is None
    # Eski anahtarla yeniden bağlanılamaz.
    with pytest.raises(WebSocketDisconnect) as hata:
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws:
            ws.receive_json()
    assert hata.value.code == 4404
    assert not [k for k in caplog.records if k.levelno >= logging.WARNING]


def test_http_isim_eksik_turkce_400(client):
    acan = masa_ac(client)
    for yol in ("/api/masa", f"/api/masa/{acan['kod']}/katil"):
        for istek in ({}, {"json": {}}, {"json": {"isim": 5}},
                      {"content": b"{bozuk", "headers": {"content-type": "application/json"}}):
            cevap = client.post(yol, **istek)
            assert cevap.status_code == 400, (yol, istek)
            assert cevap.json() == {"hata": "İsim gerekli"}, (yol, istek)


def test_bagli_olmayan_oyuncu_cikarilabilir(client):
    acan = masa_ac(client)
    katil(client, acan["kod"], "Veli")         # Veli hiç bağlanmadı
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        ws0.send_json({"tip": "cikar", "koltuk": 1})
        assert durum_bekle(ws0)["koltuklar"][1] is None


def test_koltugu_gitmis_baglanti_kapaninca_hata_olmaz(client, app, caplog):
    # Hangi sırayla olursa olsun: kaydı duran ama koltuğu artık olmayan bağlantı kapanınca
    # "koptu" çağrılmaz (bilinmeyen anahtar hata fırlatırdı), hata kaydı düşmez.
    acan = masa_ac(client)
    katilan = katil(client, acan["kod"], "Veli")
    masa = app.state.salon.masalar[acan["kod"]]
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        durum_bekle(ws0)
        with client.websocket_connect(ws_adresi(acan["kod"], katilan["token"])) as ws1:
            durum_bekle(ws1)
            durum_bekle(ws0)
            masa.koltuklar[1] = None            # koltuk, bağlantı kaydı silinmeden gitti
        ws0.send_json({"tip": "sohbet", "metin": "selam"})
        assert durum_bekle(ws0)["sohbet"][-1]["metin"] == "selam"
    assert not [k for k in caplog.records if k.levelno >= logging.WARNING]


def test_sayfalar_ve_statik_dosyalar_onbellege_alinmaz(client):
    # Tarayıcı eski JS/CSS'i kullanmasın: her açılışta sunucuya sorsun (no-cache).
    for adres in ("/", "/static/css/tema.css", "/static/js/ana.js", "/deneme", "/m/ABCD"):
        cevap = client.get(adres)
        assert cevap.status_code == 200, adres
        assert cevap.headers.get("cache-control") == "no-cache", adres


# --- Oyun bitince yeniden katılma ve yeniden bağlanırken çıkarılma ---

def masayi_bitir(masa, tokenlar):
    # Koltuk 2 ve 3'e bot konur, tek elli oyun bitene kadar saat ilerletilir (hepsi doğrudan masada).
    from okey.masa.mesajlar import Ayar, Baslat, BotKoy
    masa.islem(tokenlar[0], BotKoy(tip="bot_koy", koltuk=2), 0.0)
    masa.islem(tokenlar[0], BotKoy(tip="bot_koy", koltuk=3), 0.0)
    masa.islem(tokenlar[0], Ayar(tip="ayar", el_sayisi=1), 0.0)
    masa.islem(tokenlar[0], Baslat(tip="baslat"), 0.0)
    simdi = 0.0
    while masa.asama != "bitti":
        simdi += 31.0
        masa.zaman_kontrol(simdi)
    for token in tokenlar:
        masa.koptu(token, simdi)


class KapanisiKaydeden:
    # Sahte bağlantı: close çağrısını kaydeder (ve istenirse o anda bir şey yapar).
    def __init__(self, kapaninca=None):
        self.kodlar = []
        self.kapaninca = kapaninca

    async def close(self, code=1000, reason=""):
        self.kodlar.append(code)
        if self.kapaninca:
            self.kapaninca()


def test_oyun_bitince_http_ile_kopugun_koltugu_devralinir(client, app):
    acan = masa_ac(client)
    veli = katil(client, acan["kod"], "Veli")
    masa = app.state.salon.masalar[acan["kod"]]
    masayi_bitir(masa, [acan["token"], veli["token"]])
    with client.websocket_connect(ws_adresi(acan["kod"], acan["token"])) as ws0:
        assert durum_bekle(ws0)["asama"] == "bitti"
        # Veli kopuk ama bir şekilde eski bağlantı kaydı kalmış olsun: kapatılmalı.
        eski = KapanisiKaydeden()
        app.state.baglantilar[acan["kod"]][veli["token"]] = eski
        yeni = katil(client, acan["kod"], "Yeni")
        assert eski.kodlar == [4001]
        assert veli["token"] not in app.state.baglantilar[acan["kod"]]
        assert masa.cikarilanlar == []
        assert durum_bekle(ws0)["koltuklar"][1]["isim"] == "Yeni"
        with client.websocket_connect(ws_adresi(acan["kod"], yeni["token"])) as ws1:
            durum = durum_bekle(ws1)
            assert durum["asama"] == "bitti" and durum["ben"] == 1
    # Eski anahtarla artık bağlanılamaz.
    with pytest.raises(WebSocketDisconnect) as hata:
        with client.websocket_connect(ws_adresi(acan["kod"], veli["token"])) as ws:
            ws.receive_json()
    assert hata.value.code == 4404


def test_yeniden_baglanirken_cikarilan_temiz_kapanir(client, app, caplog):
    # Yarış: eski bağlantı kapatılırken (await) oyuncu masadan çıkarıldı. Yeni bağlantı
    # hata fırlatmadan 4001 ile kapanmalı.
    from okey.masa.mesajlar import Cikar
    acan = masa_ac(client)
    veli = katil(client, acan["kod"], "Veli")
    masa = app.state.salon.masalar[acan["kod"]]
    cikar = lambda: masa.islem(acan["token"], Cikar(tip="cikar", koltuk=1), 0.0)
    app.state.baglantilar[acan["kod"]] = {veli["token"]: KapanisiKaydeden(cikar)}
    with pytest.raises(WebSocketDisconnect) as hata:
        with client.websocket_connect(ws_adresi(acan["kod"], veli["token"])) as ws:
            ws.receive_json()
    assert hata.value.code == 4001
    assert veli["token"] not in app.state.baglantilar[acan["kod"]]
    assert not [k for k in caplog.records if k.levelno >= logging.WARNING]
