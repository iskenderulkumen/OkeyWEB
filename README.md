# 101 Okey

Arkadaşlarla oynanan web tabanlı 101 Okey: oyun kuralları, botlar, masa sunucusu (FastAPI +
WebSocket) ve telefonda yatay oynanan oyun ekranı.

## Ekran

Ekran kütüphanesiz, derlemesiz HTML/CSS/JS'dir (`okey/sunucu/static/`); koyu "Gece" temasıyla
telefonda yatay tutularak oynanır. Dik tutulursa "Telefonu yan çevir" uyarısı çıkar.

- Ana sayfa: isim yazıp "Masa aç" ya da masa koduyla "Katıl". Davet linkiyle (`/m/KOD`) gelen sadece
  ismini yazıp katılır.
- Bekleme odası: masa kodu, "Linki kopyala", masanın etrafında dört koltuk. Masayı açan (yönetici)
  boş koltuklara bot koyar, oyuncu çıkarabilir, el sayısını seçer ve "Başlat"a basar.
- Oyun masası: rakipler, gösterge/okey/orta deste, yerdeki perler ve iki sıralı ıstaka. Taşlar
  sürüklenerek dizilir; "Seri diz" / "Çift diz" otomatik dizer; "Aç", "Çift aç", "İşle", "Taş at"
  düğmeleri ve sıra süresi altta. Istaka dizilimi tarayıcıda saklanır, sayfa yenilense de bozulmaz.
- Sohbet, hızlı tepkiler ve puan tablosu sağdan açılan panellerde.
- El sonunda puan özeti, oyun sonunda kazanan, sıralama ve geçmiş; yönetici "Tekrar oyna" ile aynı
  masada yeni oyun başlatır.
- Hareket azaltma (`prefers-reduced-motion`) açıksa animasyonlar kapanır.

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
masa kodunu ya da "Linki kopyala" ile aldığın linki arkadaşlarına ver; onlar kodu yazıp
"Katıl"a basar ya da linki açar. Yönetici (masayı açan) boş koltuklara bot koyabilir ve
"Başlat"a basar.

Eski, basit deneme sayfası geliştirme için hâlâ duruyor: `http://localhost:8000/deneme`.

## Testler

Python testleri (kurallar, botlar, masa, sunucu):

```
.venv/bin/pytest -q
```

Ekranın JS yardımcılarının testleri (Node sadece test için gerekir, npm paketi yok):

```
source ~/.nvm/nvm.sh && node --test tests/web/
```

## Telefondan aynı Wi-Fi ağında deneme

1. Sunucuyu yukarıdaki gibi `--host 0.0.0.0` ile başlat (böylece ağdaki diğer cihazlar erişir).
2. Bilgisayarın yerel IP adresini bul (`hostname -I`).
3. Telefonun tarayıcısında `http://<bilgisayar-ip>:8000` adresini aç.
4. Gerekirse güvenlik duvarında 8000 portuna izin ver.

Sayfa, masa anahtarını tarayıcıda saklar; sayfayı yenilersen ya da `/m/KOD` adresini tekrar
açarsan aynı koltuğa otomatik geri bağlanırsın. Anahtarı kaybettiysen (ör. başka tarayıcı),
oyun bitince aynı linkten isim yazıp katılırsan bağlı olmayan bir oyuncunun koltuğunu (puanıyla)
alırsın.

## Render'a yükleme

Oyun Render'ın ücretsiz paketinde çalışır. Canlı adres: `https://okeyweb.onrender.com/`

1. Render'a GitHub hesabınla gir ve bu (private) repoya erişim izni ver.
2. "New" -> "Web Service" seç ve bu repoyu bağla.
3. Ayarlar:
   - Language (ortam): Python 3
   - Branch: `master`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn okey.sunucu.app:app --host 0.0.0.0 --port $PORT`
   - Instance Type: Free
   - Environment Variables (ortam değişkenleri): `PYTHON_VERSION` = `3.10.12`
     (repodaki `.python-version` dosyası da aynı sürümü söyler; oyun Python 3.10 ile denendi)
4. Kart bilgisi girilmez. Kart bilgisi girilmediği için ücret çekilemez; ücretsiz kota dolarsa servis o ay durur.

Ücretsiz paketin sınırları:

- 15 dakika kimse girmezse servis uyur; uyandıktan sonraki ilk giriş yaklaşık 1 dakika sürer.
- Uyurken masalar silinir (masalar sadece bellekte tutulur).
- Ayda 750 saat çalışma ve aylık 5 GB veri.

Önemli: master'a her gönderim yeniden yükler ve açık masaları siler: oyun sırasında gönderim yapma.
