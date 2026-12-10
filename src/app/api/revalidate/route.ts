import { parseBody } from 'next-sanity/webhook';
import { revalidateTag } from 'next/cache';
import type { NextRequest } from 'next/server';

import { POST_TAG } from '@/lib/blog';
import { EVENT_DETAIL_TAG, EVENT_TAG, eventTag } from '@/lib/events';
import { HACKATHON_TAG } from '@/lib/hackathons';

/**
 * Webhook gövdesi. Sanity'deki webhook'un projeksiyonu bunu üretiyor:
 *
 * ```groq
 * {
 *   "_type": coalesce(after()._type, before()._type),
 *   "slugs": [before().slug.current, after().slug.current]
 * }
 * ```
 *
 * `slugs` değişiklikten ÖNCEKİ ve SONRAKİ adres: adres değişirse eski sayfa
 * da tazelenmeli (artık 404 vermesi gerekiyor), silinen kayıtta `after()`
 * boş. Adres alanı olmayan tiplerde iki değer de `null` gelir.
 */
type WebhookBody = {
  _type?: string;
  slugs?: (string | null)[] | null;
};

/**
 * Doküman tipi → tazelenecek cache etiketleri. Etkinlik burada değil:
 * etiketi kaydın adresine göre `tagsFor` içinde kuruluyor.
 *
 * `post` ve `author` aynı etikete düşüyor: yazar adı değişse bile onu basan
 * yazı sayfalarının tazelenmesi gerekiyor. Listede olmayan bir tip (ör.
 * eklentinin `translation.metadata` dokümanı) hiçbir şeyi tazelemez — eskiden
 * her webhook körlemesine blog etiketini geçersiz kılıyordu.
 *
 * `partner` bütün etkinlik sayfalarına düşüyor: kurum adı ve logosu hem
 * listelerde hem detaylarda basılıyor ve hangi etkinliklerin o kuruma
 * bağlandığını webhook söylemiyor. Kurum kaydı nadiren değiştiği için bedeli
 * düşük.
 */
const TAGS_BY_TYPE: Record<string, string[]> = {
  post: [POST_TAG],
  author: [POST_TAG],
  hackathon: [HACKATHON_TAG],
  partner: [EVENT_TAG, EVENT_DETAIL_TAG],
};

function tagsFor(body: WebhookBody & { _type: string }): string[] | null {
  if (body._type !== 'event') return TAGS_BY_TYPE[body._type] ?? null;

  const slugs = (body.slugs ?? []).filter(
    (slug): slug is string => typeof slug === 'string' && slug.length > 0,
  );

  // Projeksiyon adres göndermiyorsa (projeksiyonsuz ya da eski webhook)
  // hangi sayfanın değiştiği bilinemiyor: bütün detaylar tazelenir. Yanlış
  // sayfayı bayat bırakmaktansa fazladan yazım yeğdir.
  if (slugs.length === 0) return [EVENT_TAG, EVENT_DETAIL_TAG];

  // Listeler (ana sayfa, `/events`, site haritası) + yalnızca o etkinliğin
  // sayfası. Ayrıntı: `src/lib/events.ts`.
  return [EVENT_TAG, ...new Set(slugs.map(eventTag))];
}

/**
 * Sanity webhook ucu — içerik yayınlandığında ilgili sayfaları tazeler.
 *
 * Akış: editör Studio'da Publish'e basar → Sanity buraya imzalı bir POST atar →
 * ilgili cache etiketleri geçersizleşir → bir sonraki ziyaretçi taze içeriği
 * görür. Bu olmadan içerik yalnızca `src/lib/cache.ts`teki zaman aşımı (bir
 * gün) dolunca tazelenirdi.
 *
 * `parseBody` iki iş yapıyor: gövdeyi imzasıyla doğruluyor ve Content Lake'in
 * nihai tutarlılığı için 3 saniye bekliyor. Bu bekleme şart — Sanity webhook'u
 * yazma işlemiyle aynı anda tetikliyor, hemen sorgulasak henüz eski veriyi
 * okuyabilirdik.
 *
 * `'max'` (stale-while-revalidate): etiket bayat işaretlenir, sayfayı açan
 * ilk ziyaretçi eski içeriği görür ve sayfa arkada yeniden üretilir; ikinci
 * istek taze içeriği alır. Editör bu yüzden yayından sonra sayfayı bir kez
 * fazladan yenilemek zorunda kalabilir.
 *
 * `{ expire: 0 }` (anında süre dolumu) KULLANILMAMALI: `dynamicParams = false`
 * olan sayfalarda (ana sayfa, `/events` — bkz. `[locale]/layout.tsx`) süresi
 * dolan kayıt yeniden üretilmiyor, Next `NoFallbackError` fırlatıp kalıcı 404
 * servis ediyor (`next start` ile ölçüldü; Next 16.2). `'max'` bu dala hiç
 * girmiyor. ISR yazım sayısı ikisinde de aynı: sayfa bir sonraki ziyarette bir
 * kez yeniden üretilir. (`updateTag` Next 16'da yalnızca Server Action'larda
 * çağrılabiliyor, route handler'da değil.)
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;

  if (!secret) {
    // Yapılandırma eksikse sessizce "başarılı" dönmek en kötüsü: webhook
    // Sanity tarafında yeşil görünür, site hiç tazelenmez.
    console.error('[revalidate] SANITY_REVALIDATE_SECRET tanımlı değil.');
    return new Response('Revalidation is not configured', { status: 500 });
  }

  const { isValidSignature, body } = await parseBody<WebhookBody>(
    request,
    secret,
  );

  // İmza yoksa `null`, yanlışsa `false` döner; ikisi de reddedilmeli.
  if (!isValidSignature) {
    return new Response('Invalid signature', { status: 401 });
  }

  if (!body?._type) {
    return new Response('Bad request', { status: 400 });
  }

  const tags = tagsFor({ ...body, _type: body._type });

  // Tanımadığımız tip: 200 dönüyoruz ki Sanity teslimatı başarısız sayıp
  // tekrar tekrar denemesin, ama hiçbir etiketi boşuna geçersiz kılmıyoruz.
  if (!tags) {
    return Response.json({ revalidated: false, type: body._type });
  }

  for (const tag of tags) {
    revalidateTag(tag, 'max');
  }

  return Response.json({ revalidated: true, type: body._type, tags });
}
