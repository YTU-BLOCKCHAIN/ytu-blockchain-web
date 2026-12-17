/**
 * Sanity'den okunan verinin zaman aşımı (saniye) — yalnızca emniyet ağı.
 *
 * Asıl tazeleme webhook'la: içerik yayınlanınca Sanity `/api/revalidate`
 * ucunu çağırıyor, ilgili cache etiketi anında geçersizleşiyor. Bu süre
 * yalnızca bir webhook teslimatı düşerse içeriğin en fazla ne kadar bayat
 * kalacağını belirliyor. Sayfaların kendi `revalidate` değeri de buradan
 * türüyor (route'un süresi = içindeki en kısa fetch süresi).
 *
 * Bir gün, çünkü Vercel Hobby'de ISR yazımı aylık kotalı ve süresi dolan bir
 * sayfa ziyaret edildiğinde yeniden üretiliyor. Eskiden 5 dakikaydı: ana
 * sayfa ve etkinlik detayları her üretimde byte olarak farklı çıktığı için
 * (RSC akışının parça sırası) her tazeleme ayrı bir yazım sayılıyordu.
 *
 * Bedeli: "bugün"e bağlı ayrım (yaklaşan / geçmiş etkinlik, bkz.
 * `todayInClubTimeZone`) webhook gelmeyen günlerde en fazla bu kadar geç
 * güncellenir.
 */
export const CONTENT_REVALIDATE_SECONDS = 60 * 60 * 24;
