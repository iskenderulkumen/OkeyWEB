# Masa ayarlari: sureler, oda kodu, isim/sohbet sinirlari ve hizli tepkiler.
# Sunucunun geri kalani bu sabitleri buradan okur; degistirmek icin tek yer burasi.

HAMLE_SURESI = 30.0        # bir oyuncunun hamle suresi (sn)
DUSME_BEKLEME = 30.0       # baglantisi kopan oyuncuyu bekleme suresi (sn)
BOT_GECIKME = 1.0          # bot oynamadan once bekler (sn)
EL_SONU_BEKLEME = 15.0     # yeni el baslamadan once bekleme (sn)
BOS_MASA_SURESI = 1800.0   # bos kalan masa bu sureden sonra silinir (sn)
YONETICI_DEVIR_SURESI = 30.0   # kopuk yonetici bu sureden sonra yonetimi birakir (sn)

VARSAYILAN_EL_SAYISI = 9

ODA_ALFABESI = "ABCDEFGHJKLMNPQRSTUVWXYZ"   # O ve I yok, rakam yok
ODA_KODU_UZUNLUK = 4

ISIM_EN_AZ, ISIM_EN_COK = 1, 16
SOHBET_EN_AZ, SOHBET_EN_COK = 1, 200
SOHBET_GORUNUM_SAYISI = 50   # gorunumde son kac mesaj
TEPKI_SURESI = 3.0           # tepki gorunumde kac sn kalir

TEPKILER = ("Hadi oyna", "İşlek attın!", "Okeyi kaptım", "Bravo", "Şansa bak")
