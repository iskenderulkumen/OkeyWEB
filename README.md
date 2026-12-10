# 101 Okey

Arkadaşlarla oynanan web tabanlı 101 Okey. Şu an hazır olanlar: oyun kuralları, botlar ve
masa sunucusu (FastAPI + WebSocket). Sunucu, basit bir deneme sayfası da sunar; gerçek ekran
sonraki planda yapılacak.

## Kurulum

```
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
```

## Çalıştırma

```
.venv/bin/uvicorn okey.sunucu.app:app --host 0.0.0.0 --port 8000
```

Tarayıcıda `http://localhost:8000` adresini aç, isim yaz ve "Masa aç"a bas. Dört harfli
masa kodunu arkadaşlarına ver; onlar kodu yazıp "Katıl"a basar. Yönetici (masayı açan)
boş koltuklara bot koyabilir ve "Başlat"a basar.

## Testler

```
.venv/bin/pytest -q
```

## Telefondan aynı Wi-Fi ağında deneme

1. Sunucuyu yukarıdaki gibi `--host 0.0.0.0` ile başlat (böylece ağdaki diğer cihazlar erişir).
2. Bilgisayarın yerel IP adresini bul (`hostname -I`).
3. Telefonun tarayıcısında `http://<bilgisayar-ip>:8000` adresini aç.
4. Gerekirse güvenlik duvarında 8000 portuna izin ver.

Sayfa, masa anahtarını tarayıcıda saklar; sayfayı yenilersen ya da `/m/KOD` adresini tekrar
açarsan aynı koltuğa otomatik geri bağlanırsın.
