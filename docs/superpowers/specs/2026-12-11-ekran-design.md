# OkeyWEB Ekran (Plan 3) - Tasarım

Ana tasarım: `docs/superpowers/specs/2026-12-11-okey-101-design.md` (oyun kuralları, masa akışı, teknik yapı).
Bu belge onun 6. bölümünü (ekran) ayrıntılandırır ve kullanıcıyla sonradan kararlaştırılan eklemeleri yazar.

## 1. Amaç ve neden

Plan 1 (kural motoru) ve Plan 2 (sunucu + masa) bitti; oyun şu an sadece bir deneme sayfasıyla oynanabiliyor.
Plan 3'ün amacı: 4 arkadaşın telefondan (yatay), linke tıklayıp, göze hoş gelen ve hareketli bir ekranda,
birkaç oyunu arka arkaya sorunsuz oynayabilmesi. Kullanıcı ekranın "eski/demode" görünmemesini,
modern ve animasyonlu olmasını özellikle istedi.

Başarı: Akşam masa açılır, link gruba atılır, herkes telefonundan girer, istedikleri el sayısıyla oynarlar,
bitince "Tekrar oyna" ile aynı masada devam ederler; oyun internette (Render) çalışır, kimse ücret ödemez.

## 2. Hedefler, hedef olmayanlar, anti-hedefler

**Hedefler**
- Üç ekran: ana sayfa (masa aç / katıl), bekleme odası, oyun ekranı. Hepsi "Gece" temasında.
- Telefon yatay öncelikli; bilgisayar tarayıcısında da düzgün görünür ve fareyle oynanır.
- Akıcı, göze hoş gelen animasyonlar (bkz. 6. bölüm).
- Sunucuya küçük eklemeler: "Tekrar oyna", bekleme odasında oyuncu çıkarma, Türkçe hata mesajları.
- Render ücretsiz paketine yükleme (kartsız).

**Hedef olmayanlar**
- Ses / müzik, hesap sistemi, istatistik sayfası, mağaza, rastgele eşleşme.
- Dikey ekran düzeni (dikeyde sadece "Telefonu yan çevir" uyarısı).
- Birden fazla dil (sadece Türkçe).

**Anti-hedefler (çalışsa bile başarısızlık sayılır)**
- Animasyonlar oyunu yavaşlatırsa: hiçbir animasyon hamleyi beklemez; bir hamlenin ekrandaki karşılığı
  en geç ~300 ms içinde başlar ve oyuncu animasyon bitmeden bir sonraki işlemi yapabilir.
- Yanlış dokunuşla taş atılırsa ya da açılırsa: "Taş at" ve "Aç" kasıtlı bir hareket ister (sürükleme ya da
  seçip düğmeye basma); işlek taş ve okey atışında onay sorulur.
- Istakada dizdiğin düzen bağlantı kopunca / sayfa yenilenince kaybolursa.
- Ekran bir hata yüzünden donar ve oyuncu sayfayı yenilemek zorunda kalırsa.
- Oyuncunun görmemesi gereken bir şeyin (başkasının taşları) ekrana gelmesi - sunucu zaten göndermiyor,
  ekran da tahmin/hesap yoluyla göstermeye çalışmaz.

## 3. Kısıtlar

- Düz HTML + CSS + JavaScript; React/Svelte gibi kütüphane yok, derleme (build) adımı yok, dışarıdan
  (CDN) dosya ya da yazı tipi çekilmez. Animasyonlar CSS geçişleri/animasyonları ve tarayıcının
  Web Animations API'si ile yapılır. Sürükleme tarayıcının kendi dokunma/fare olaylarıyla (Pointer Events).
- Sunucu Python (FastAPI) ve ekran dosyalarını kendisi servis eder (mevcut yapı).
- Kod açıklamaları ve adlar Türkçe; kullanıcı JS bilmiyor, kod okunabilir ve dosyalara bölünmüş olmalı.
- Emoji kullanılmaz (kullanıcı tercihi); simgeler basit SVG çizimler.
- Hedef cihaz: yatayda yaklaşık 640x300 ile 932x430 CSS piksel arası telefon ekranları; daha büyük ekranlarda
  masa ortalanır ve ölçeklenir.
- Sunucu protokolü (Plan 2) mevcut haliyle kullanılır; değişiklikler sadece 7. bölümde yazanlardır.
- Barındırma: Render ücretsiz paketi, kart bilgisi girilmeden. Kota dolarsa servis durur, ücret çıkmaz.

## 4. Yaklaşımlar

| Yaklaşım | Ne | Artı | Eksi |
|---|---|---|---|
| **1) Kütüphanesiz HTML/CSS/JS + CSS animasyonları (SEÇİLDİ)** | Ekran elle yazılır, hareketler CSS ve Web Animations API ile. | Kurulum/derleme yok, Render'a yükleme kolay, kod tarayıcıda çalışanın aynısı, kullanıcı okuyabilir. | Karmaşık zincirleme animasyonlar biraz daha fazla elle kod ister. |
| 2) React/Svelte + animasyon kütüphanesi | Bileşen tabanlı, hazır animasyon araçları. | Karmaşık animasyon daha az kodla. | Derleme adımı, Render'da ek adım, kod okunması zor. Bu oyunda aynı anda birkaç taş hareket ettiği için getirisi küçük. Elendi. |

Kullanıcı başta "düz" kelimesini görünüş sandı; netleştirildi: görünüş ve animasyonlar 1. yolla da
istenen kalitede yapılacak. Kullanıcı 1. yolu animasyon şartıyla seçti.

## 5. Görünüş: "Gece" teması (kullanıcı seçti)

Taslak (onaylanan): `.superpowers/brainstorm/.../gorunus-v3.html` içindeki "A) Gece". Ana çizgiler:
- **Zemin:** koyu lacivertten mora kayan degrade (#141533 -> #0b0c1d), köşelerde yumuşak mor ve
  yeşil-mavi ışık lekeleri.
- **Paneller:** buzlu cam (yarı saydam beyaz %6, ince açık kenar, arkayı bulanıklaştırma).
- **Vurgu rengi:** nane yeşili (#34d399); ana düğme ("Taş at") bu renkte, hafif parıltılı.
- **Taşlar:** krem/fildişi, alt kenarda kalınlık gölgesi, kalın sayı ve altında renk noktası.
  Renkler: kırmızı #e11d48, sarı #d97706, mavi #2563eb, siyah #18181b. Sahte okey: yıldız.
  Okey: vurgu renginde halka + parıltı + küçük "OKEY" etiketi.
- **Oyuncular:** yuvarlak avatar (ismin baş harfleri), isim, taş sayısı rozeti (az kalınca kırmızı), puan.
  Sırası gelenin avatarında kalan süreyi gösteren dönen halka. Bağlantısı kopan oyuncu soluk görünür,
  bot oynuyorsa küçük "bot" etiketi.
- **Üst bar:** solda masa kodu ve "El 3 / 9"; sağda puan tablosu ve sohbet simge düğmeleri
  (okunmamış mesajda nokta).
- **Yerleşim:** sen altta (ıstaka), sağındaki oyuncu sağda, karşındaki üstte, solundaki solda.
  Koltuk numaraları sunucudan geldiği gibi değil, "ben"e göre döndürülerek yerleştirilir.
  Ortada gösterge + okey + orta deste (üst üste taş sırtları ve kalan sayı); altında yere açılmış perler
  (kimin açtığı üstünde yazar, çok olursa yatay kaydırılır); solda "soldakinin attığı" taş (alınabilirse
  vurgulu çerçeve), sağda senin son attığın taş.

## 6. Ekranlar ve davranış

### 6.1 Ana sayfa
- Oyunun adı/logosu, isim kutusu, "Masa aç" düğmesi, "Kodla katıl" (kod kutusu).
- Linkle gelen (`/m/KOD`) doğrudan isim yazıp "Katıl" ekranını görür; bu tarayıcıda o masa için kayıtlı
  anahtar varsa isim sormadan doğrudan masaya girer.
- İsim tarayıcıda hatırlanır (bir sonraki sefer kutu dolu gelir).

### 6.2 Bekleme odası
- Masa kodu büyük harflerle; "Linki kopyala" ve telefonda "Paylaş" (tarayıcının paylaş menüsü varsa).
- 4 koltuk kartı (boş / insan / bot; bağlı mı).
- Masayı açan kişi (yönetici) için: boş koltuğa "Bot koy", bottan "Bot kaldır", insan oyuncuya "Çıkar"
  (onay sorar), el sayısı seçici (1-50, + / - düğmeleri ve hazır seçenekler 3, 5, 9, 11), "Başlat"
  (4 koltuk dolu değilse pasif ve nedenini söyler).
- Diğer oyuncular ayarları görür ama değiştiremez ("Masayı açan başlatacak" yazısı).
- Çıkarılan oyuncu "Masadan çıkarıldın" mesajıyla ana sayfaya döner; kayıtlı anahtarı silinir.

### 6.3 Oyun ekranı
- **Istaka:** 2 sıra x 15 yuva (toplam 30 yuva; elde en fazla 22 taş olur, boşluklar gruplamak için).
  Taşların hangi yuvada durduğu sadece bu tarayıcıda tutulur ve sayfa yenilense de korunur
  (masa kodu + oyun no + el no anahtarıyla saklanır; bkz. 7. bölüm). Yeni gelen taş ilk boş yuvaya, kısa bir "uçma" animasyonuyla gelir.
- **Dizme:** taşı sürükleyip başka yuvaya bırak (dolu yuvaya bırakınca yer değiştirir).
  "Seri diz": aynı renk ardışık sayıları yan yana gruplar; "Çift diz": aynı taşları ikişer gruplar;
  okey ve sahte okey grupların sonuna/uygun yere konur; diz düğmesi taşları animasyonla yerlerine kaydırır.
- **Seçme:** taşa dokununca seçilir (yukarı kalkar), tekrar dokununca bırakılır.
- **Çekme:** sıra sendeyse ve çekmen gerekiyorsa orta deste ve (alınabiliyorsa) soldakinin taşı hafifçe
  nabız gibi atar; dokununca çekilir. Yandan aldığın taş "geçici" işaretli durur; açamayacaksan
  "Geri bırak" düğmesi görünür.
- **Açma:** ıstakada perler aynı sıra içinde boş yuvayla ayrılmış gruplar olarak dizilir; "Aç" bu grupları
  sunucuya yollar. Basmadan önce ekran grupları ve toplam puanı küçük bir önizlemede gösterir
  ("3 per, yaklaşık 104 - Aç?"); toplam kaba hesaplanır (okey bulunduğu yerin değeriyle sayılır), kurallar
  JS'e taşınmaz. 101'e yetmiyorsa ya da per geçersizse sunucunun Türkçe hatası gösterilir.
  "Çift aç" aynı mantıkla ikili gruplar yollar. Kural kontrolünün tek yetkilisi sunucudur; ekrandaki
  toplam sadece bilgi içindir.
- **İşleme:** taşı seç, yerdeki pere dokun; perin başına mı sonuna mı gideceği belirsizse iki küçük ok
  ("başa" / "sona") çıkar. Okey alma da aynı şekilde: yerdeki perdeki okeyin yerine koyacağın taşı seçip
  okeye dokun.
- **Atma:** taşı atma alanına (sağdaki "senin attığın" yuvası) sürükle ya da seçip "Taş at"a bas.
  Taş işlekse "Bu taş işlek, 101 ceza. Yine de at?"; okeyse "Okey atarsan 101 ceza. Yine de at?" onayı.
  (Eli bitiren son taş için onay sorulmaz - sunucu zaten ceza yazmaz.) İşlek olup olmadığını ekran, yerdeki
  perlere bakarak kendisi hesaplar; yanılırsa sadece uyarı eksik/fazla çıkar, ceza sunucuda doğru hesaplanır.
- **Düğmeler:** sadece o an anlamlı olanlar aktif (sıra sende değilse çoğu pasif; çift açtıysan "İşle" yok vb.).
  Altta küçük durum yazısı: "Sıra sende - taş çek", "Mehmet oynuyor - 22 sn".
- **Süre:** sırası gelenin avatarında halka; senin sıranda son 10 saniyede halka kırmızıya döner ve hafif titrer.
- **Sohbet:** sağdan açılan panel (son 50 mesaj), yazı kutusu; 5 hızlı tepki düğmesi. Tepki, atan oyuncunun
  avatarının yanında balon olarak çıkar ve 3 sn sonra kaybolur. Panel kapalıyken yeni mesajda simgede nokta.
- **Puan tablosu:** üst bardaki simgeyle açılan panel: el el ve toplam puanlar, bu eldeki cezalar
  (kime, ne kadar, neden).
- **Hata mesajları:** sunucudan gelen Türkçe hata ekranın üstünde kısa süre görünen bir bildirim olarak
  çıkar; ilgili taş hafifçe sallanır.
- **Dikey tutma:** tam ekran "Telefonu yan çevir" uyarısı (dönen telefon çizimiyle).
- **Bağlantı:** bağlantı koparsa üstte "Bağlantı koptu, yeniden bağlanıyor..." şeridi ve kendiliğinden
  yeniden bağlanma (artan aralıklarla). Kod 4000 (bu oyuncu başka sekmede açıldı) ve 4404 (masa/anahtar
  geçersiz) gelirse yeniden denemez, nedenini söyler. Sunucudan gelen güncellemelerden sürümü (`surum`)
  son görülenden yeni olmayanlar yok sayılır.

### 6.4 El sonu ve oyun sonu
- **El sonu:** masanın ortasında panel: kim bitirdi (ya da berabere), her oyuncuya yazılan puan ve nedeni,
  toplamlar; puanlar sayarak artar. "Yeni el N sn" geri sayımı (sunucudaki `el_sonu_kalan`, şu an 15 sn); yönetici için
  "Hemen başlat" düğmesi.
- **Oyun sonu:** kazanan(lar) büyük gösterilir (kısa bir kutlama animasyonu - konfeti benzeri parçacıklar),
  final puan tablosu. Yönetici: el sayısı seçici + "Tekrar oyna". Diğerleri: "Masayı açan yeni oyunu
  başlatacak". Önceki oyunların sonucu küçük bir geçmiş listesinde ("1. oyun: Ali kazandı, 312").

### 6.5 Animasyon listesi (kullanıcı özellikle istedi)
Her biri kısa (150-450 ms), yumuşak (ease-out / hafif yaylanma), oyunu beklemez:
- Taş çekme: desteden/soldakinin yuvasından ıstakadaki yuvaya uçma.
- Taş atma: ıstakadan atma yuvasına kayma; rakibin attığı taş, rakibin yanından ilgili yuvaya kayar.
- Dizme: "Seri/Çift diz" ve sürükle-bırakta taşların yeni yerlerine kayması; sürüklenen taş parmağın
  altında hafif büyür ve gölgesi derinleşir.
- Açma/işleme: taşların ıstakadan yere uçup per halinde yerleşmesi; rakibin açtığı per yerde belirerek
  (ölçeklenip) gelir.
- Okey: hafif parıltı dalgası (yavaş, dikkat dağıtmayacak kadar).
- Sıra değişimi: yeni sıradaki oyuncunun avatarı parlar, halka dolar.
- Tepki balonları: zıplayarak çıkma, solarak kaybolma.
- El sonu puanları sayarak artma; oyun sonu kutlama.
- Hata: ilgili taş/düğmenin kısa sallanması.
- Ekran geçişleri (ana sayfa -> bekleme -> oyun): yumuşak geçiş.
- Kullanıcının cihazında "hareketi azalt" ayarı açıksa animasyonlar kısaltılır/kapatılır.

## 7. Sunucuya eklemeler

- **Tekrar oyna:** yeni mesaj `{"tip": "tekrar_oyna"}`; sadece yönetici, sadece `asama == "bitti"`.
  Koltuklar (insanlar ve botlar) aynen kalır, yeni `Oyun` seçili el sayısıyla başlar, puanlar sıfırlanır.
  Biten oyunun özeti (oyun no, kazanan isim(ler)i, final toplamları) masada `gecmis` listesine eklenir ve
  görünümde gönderilir. `ayar` (el sayısı) mesajı `bitti` aşamasında da kabul edilir.
  Oyun bittiğinde hemen yeni oyun başlamaz; yönetici basana kadar `bitti` aşamasında beklenir.
- **Oyuncu çıkarma:** yeni mesaj `{"tip": "cikar", "koltuk": 1-3}`; sadece yönetici, sadece lobide, sadece
  insan oyuncu koltuğu. Koltuk boşalır, oyuncunun anahtarı geçersiz olur, açık bağlantısı yeni bir kapanış
  koduyla (4001, "Masadan çıkarıldın") kapatılır. Yönetici kendini çıkaramaz.
- **Türkçe HTTP hataları:** `isim` alanı eksik/yanlış türde istekler FastAPI'nin İngilizce 422 cevabı yerine
  `{"hata": "İsim gerekli"}` gibi Türkçe bir cevap ve 400 döner.
- **El sonu açıklamaları:** görünüme her oyuncu için bu elin puanı ve kısa Türkçe nedeni eklenir
  (ör. "Bitirdi", "Elden bitirdi: diğerlerine 202", "Açamadı: 101", "Elinde kalan: 34", "Çift açtı x2",
  "Okeyle bitti x2"). Neden metni sunucuda üretilir; ekran tahmin etmez.
- **Oyun ve el numarası:** görünüme `oyun_no` (1'den başlar, "Tekrar oyna" ile artar) ve `el_no` eklenir;
  ekran ıstaka dizilimini bunlarla saklar.
- **Yönetici devri:** yönetici (masayı açan) bağlantısı kopuk olarak lobide ya da oyun bittiğinde 30 sn'den
  uzun kalırsa yöneticilik bağlı olan ilk insan oyuncuya geçer (masa kilitlenmesin). Görünüm "yönetici"
  bilgisini koltuk numarasıyla da verir ki herkes kimin başlatacağını görsün.
- **Sunucu dosya yeri:** ekran dosyaları `okey/sunucu/static/` altında (ya da ana tasarımda geçen `web/` adıyla;
  kurucunun kararı); `/` ve `/m/{kod}` yeni ekranı servis eder. Mevcut `deneme.html` geliştirme için
  ayrı bir adreste (`/deneme`) kalır.

## 8. Barındırma (Render)

- Render ücretsiz web servisi; kullanıcı Render hesabını GitHub ile kendisi açar, kart bilgisi girmez.
- Repo'ya bir `render.yaml` (ya da README'de adım adım ayar) eklenir: Python ortamı,
  `pip install -r requirements.txt`, başlatma `uvicorn okey.sunucu.app:app --host 0.0.0.0 --port $PORT`.
- GitHub reposu private; Render'a sadece bu repoya erişim izni verilir.
- Bilinen sınırlar (2026-12 itibarıyla, kurulumda tekrar kontrol edilir): 15 dk trafik yoksa uyur, ilk giriş
  yaklaşık 1 dk sürer, uyurken masalar silinir; ayda 750 saat; aylık 5 GB veri. Kart yokken kota dolarsa servis
  durur, ücret çıkmaz.
- README'ye Türkçe "Render'a yükleme" bölümü; her `master` push'unda otomatik yeniden yükleme (Render varsayılanı) -
  yükleme sırasında açık masalar silinir, bu yüzden oyun sırasında push yapılmaz notu.

## 9. Kurucuya bırakılanlar

- Dosyalara bölme (ör. ayrı CSS, ayrı JS modülleri: bağlantı, ıstaka, çizim, animasyon), JS modül yapısı.
- Animasyonların tam süreleri ve eğrileri (6.5'teki sınırlar içinde).
- "Seri diz" / "Çift diz" algoritmasının ayrıntısı (okeyin nereye konacağı dahil), yeter ki sonuç makul olsun.
- Ekranın testi: kural mantığı olmayan çizim kodu için otomatik test şart değil; ama JS'deki saf yardımcılar
  (dizme, grup çıkarma, işlek tahmini, koltuk döndürme) küçük testlerle (tarayıcısız çalışan) denenmeli.
  Her ekran bittiğinde telefon boyutunda (yatay) ekran görüntüsüyle kontrol.
- Avatar renkleri, logo, kutlama animasyonunun biçimi.

## 10. Benim verdiğim kararlar (kullanıcı kontrol etsin)

- Istaka 2 x 15 yuva; dizilim sadece senin tarayıcında saklanır, sayfa yenilense de korunur.
- "Aç"a basınca önce küçük bir önizleme (gruplar + toplam) çıkar, onaylayınca sunucuya gider.
- İşlek ve okey atışında onay sorulur; eli bitiren son taşta sorulmaz.
- Oyun bitince yeni oyun kendiliğinden başlamaz, yönetici "Tekrar oyna"ya basar.
- Hazır el sayısı seçenekleri: 3, 5, 9, 11 (ayrıca + / - ile 1-50 arası herhangi biri).
- Çıkarılan oyuncu aynı linkle tekrar katılabilir (yeni koltuk olarak); engelleme yok.
- El sonunda her oyuncunun puanının yanında nedeni yazar; bu metni sunucu üretir.
- Masayı açan kişi 30 sn'den uzun kopuk kalırsa (lobide ya da oyun bitince) yöneticilik bağlı olan ilk oyuncuya geçer.
- Masa bulunamazsa (sunucu uyuyup uyandıysa vb.) ekran ana sayfaya döner, kod kutusu dolu gelir, "Masa bulunamadı, yeni masa açabilirsin" der.
  Anahtarını kaybeden biri devam eden oyuna geri giremez (koltuğunda bot oynar); oyun bitince "Tekrar oyna"dan önce yeniden katılabilir.
- "Aç" önizlemesindeki toplam yaklaşıktır; kesin kontrol sunucuda.
- Telefonda "hareketi azalt" ayarı açıksa animasyonlar kısalır.
- Mevcut deneme sayfası `/deneme` adresinde kalır.
