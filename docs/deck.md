# Deck'ler (`/deck`)

Deck'ler `ytublockchain.com/deck/<slug>` adresinde yayınlanır. Sayfada kapak,
başlık ve iki düğme var: **Görüntüle** PDF'i tarayıcının kendi PDF
görüntüleyicisinde açar, **PDF indir** dosyayı indirir. Ayrı bir slayt
görüntüleyici yok. Link mailde, mesajda ya da QR'da paylaşılır; dosya olarak
göndermek gerekirse aynı PDF buradan alınır.

Şu an yayında olanlar:

| Adres                      | Deck                    |
| -------------------------- | ----------------------- |
| `/deck/is-birligi-dosyasi` | İş Birliği Dosyası (TR) |
| `/deck/partnership-deck`   | Partnership Deck (EN)   |
| `/deck`                    | Hepsinin listesi        |

Sayfalar arama motorlarına kapalı (`noindex`); link paylaşım önizlemesi çalışır,
kapak olarak ilk sayfa (`kapak.jpg`) görünür.

## Deck eklemek ya da güncellemek

Gereksinim: [poppler](https://poppler.freedesktop.org/) (`brew install poppler`).

```bash
git switch dev && git pull
git switch -c chore/deck-<slug>

npm run deck:ekle -- yol/dosya.pdf \
  --slug is-birligi-dosyasi \
  --lang tr \
  --title "İş Birliği Dosyası 2026–2027" \
  --description "Kısa açıklama" \
  --pair partnership-deck        # diğer dildeki karşılığı, varsa

npm run dev                      # http://localhost:3000/deck/is-birligi-dosyasi
```

Betik PDF'i `public/deck/<slug>/` altına kopyalar, ilk sayfayı kapak görseline
çevirir ve kaydı `content/decks.json`a yazar. Sonra her zamanki gibi commit'le ve `dev`'e
PR aç; `main`'e geçince Vercel yayına alır.

- **Güncelleme** aynı `--slug` ile yapılır: eski sayfalar silinir, adres aynı
  kalır, daha önce gönderilmiş linkler yeni sürümü açar.
- **Dosya adı** indirmede görünür ve adreste kullanılır: yalnız harf, rakam,
  nokta, tire, alt çizgi (ör. `YTU-Blockchain-Is-Birligi-Dosyasi-2026-2027-TR.pdf`).
- **Slug'ı yıla bağlama**: `is-birligi-dosyasi` her yıl aynı kalsın, yıl
  başlıkta ve dosya adında dursun.
- **Kaldırmak** için `public/deck/<slug>/` klasörünü ve `content/decks.json`daki
  kaydı sil; karşılığı olan deck'in `pair` alanını `null` yap.

PDF'te tıklanabilir link olması için kaynak deck'te adresler link olarak
yazılmış olmalı.
