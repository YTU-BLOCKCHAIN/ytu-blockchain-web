import type { Locale } from 'next-intl';

import type { SanityImageSource } from '@sanity/image-url';

import { CONTENT_REVALIDATE_SECONDS } from '@/lib/cache';
import { sanityClient } from '@/sanity/lib/client';
import { imageUrlByWidth } from '@/sanity/lib/image';
import { eventQuery, eventRoutesQuery, eventsQuery } from '@/sanity/queries';

/*
  Etkinlik sorgularının cache etiketleri. `src/app/api/revalidate/route.ts` da
  bu sabitleri kullanıyor (gerekçe: `src/lib/blog.ts` → `POST_TAG`).

  Liste ile detay ayrı etiketli: bir etkinlik düzenlendiğinde yalnızca
  listeler (ana sayfa, `/events`, site haritası) ve O etkinliğin sayfası
  tazeleniyor — eskiden tek etiket bütün detay sayfalarını (169 kayıt × 2 dil)
  geçersiz kılıyor, her biri ziyaret edildikçe yeniden üretilip ISR'a
  yazılıyordu.

  - `EVENT_TAG`: listeler ve adres listesi.
  - `eventTag(slug)`: tek bir etkinliğin detayı.
  - `EVENT_DETAIL_TAG`: bütün detaylar — kurum (`partner`) değişince ya da
    webhook hangi etkinliğin değiştiğini söylemezse.

  Bilinen boşluk: detay sayfası aynı serideki diğer etkinlikleri de listeliyor;
  bir etkinliğin adı/tarihi değişince kardeşlerinin sayfasındaki seri listesi
  webhook'la değil, `CONTENT_REVALIDATE_SECONDS` dolunca tazelenir.
*/
export const EVENT_TAG = 'event';
export const EVENT_DETAIL_TAG = 'event-detail';

export function eventTag(slug: string) {
  return `event:${slug}`;
}

/** Tazelik blog ile aynı iki katmanlı düzende; ayrıntı `src/lib/cache.ts`. */
const EVENT_LIST_CACHE = {
  next: { tags: [EVENT_TAG], revalidate: CONTENT_REVALIDATE_SECONDS },
};

export async function getEvents() {
  return sanityClient.fetch(eventsQuery, {}, EVENT_LIST_CACHE);
}

export async function getEvent(slug: string) {
  return sanityClient.fetch(
    eventQuery,
    { slug },
    {
      next: {
        tags: [eventTag(slug), EVENT_DETAIL_TAG],
        revalidate: CONTENT_REVALIDATE_SECONDS,
      },
    },
  );
}

export async function getEventRoutes() {
  return sanityClient.fetch(eventRoutesQuery, {}, EVENT_LIST_CACHE);
}

/**
 * Kulübün saat dilimi. Etkinlik tarihleri takvim günü olarak saklanıyor
 * (`YYYY-MM-DD`, bkz. `schemaTypes/event.ts`); "bugün" de aynı takvime göre
 * hesaplanmalı — sunucu UTC'de çalışıyor ve gece 00:00–03:00 arasında bir gün
 * geride kalırdı.
 */
const CLUB_TIME_ZONE = 'Europe/Istanbul';

/** İstanbul'da bugünün tarihi, `YYYY-MM-DD`. (`en-CA` bu biçimi veriyor.) */
export function todayInClubTimeZone(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLUB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Etkinlik henüz bitmedi mi? Çok günlü etkinlik son gününe kadar "yaklaşan"
 * sayılıyor: stant haftasının ikinci günü listeden geçmişe düşmesin.
 *
 * Karşılaştırma düz metinle: `YYYY-MM-DD` sözlük sırası tarih sırasıyla aynı.
 */
export function isUpcoming(
  event: { date: string | null; endDate?: string | null },
  today = todayInClubTimeZone(),
): boolean {
  const last = event.endDate ?? event.date;
  return last !== null && last >= today;
}

/** `YYYY-MM-DD` → UTC gece yarısı. Biçimleme de UTC'de yapıldığı için gün kaymaz. */
function parseDay(value: string): Date | null {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Okunur tarih: "20 Ekim 2026", çok günlüyse "28 Eylül – 1 Ekim 2026".
 *
 * `formatRange` ortak parçayı (ay, yıl) bir kez yazıyor; elle birleştirmek
 * dile göre değişen sırayı ("October 28 – November 1, 2026") bozardı.
 */
export function formatEventDate(
  date: string | null | undefined,
  endDate: string | null | undefined,
  locale: Locale,
): string | null {
  const start = date ? parseDay(date) : null;
  if (!start) return null;

  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const end = endDate && endDate !== date ? parseDay(endDate) : null;
  return end && end > start
    ? format.formatRange(start, end)
    : format.format(start);
}

/**
 * Etkinliğin akademik yılı: Eylül'den Ağustos'a ("2025–2026"). Geçmiş
 * etkinlikler listede bu başlıklar altında gruplanıyor — kulübün takvimi
 * dönemlerle dönüyor, takvim yılıyla değil.
 */
export function academicYear(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const start = month >= 9 ? year : year - 1;
  return `${start}–${start + 1}`;
}

/**
 * İki harfli ülke kodunu ziyaretçinin dilinde ada çevirir (`FR` → "Fransa" /
 * "France"). Tanınmayan bir değer olduğu gibi döner — elle girilmiş eski bir
 * ad ("Türkiye") sayfadan kaybolmasın.
 */
export function countryName(
  code: string | null | undefined,
  locale: Locale,
): string | null {
  if (!code) return null;
  if (!/^[A-Z]{2}$/.test(code)) return code;
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Yer satırı: "EEF D012 · İstanbul" gibi; boş parçalar atlanır. */
export function eventPlace(
  parts: (string | null | undefined)[],
): string | null {
  const filled = parts.filter((part): part is string => Boolean(part?.trim()));
  return filled.length > 0 ? [...new Set(filled)].join(' · ') : null;
}

/** Logo şeridindeki bir kurum — sunucuda dile indirgenmiş düz veri. */
export type EventOrg = {
  id: string;
  name: string;
  url: string | null;
  description: string | null;
  /** Kare logo; kartta küçük, bilgi kutusunda biraz büyük gösteriliyor. */
  logoUrl: string;
};

type OrgRecord = {
  _id: string;
  name: string | null;
  url: string | null;
  description: { tr?: string | null; en?: string | null } | null;
  logo: SanityImageSource | null;
} | null;

/**
 * "Sui Network: Move dilini…" → "Move dilini…". Bilgi kutusunda ad zaten
 * başlık olarak duruyor; açıklamaların bir kısmı adla başlıyor.
 */
function withoutNamePrefix(text: string | null | undefined, name: string) {
  if (!text) return null;
  const prefix = `${name}:`;
  return text.startsWith(prefix) ? text.slice(prefix.length).trim() : text;
}

/**
 * Etkinliğin partnerleri ve ekosistem etiketlerinin kurumları, tek liste.
 *
 * Önce partnerler (etkinliği asıl onlar yaptı), sonra ekosistemler; aynı kurum
 * iki yoldan da gelebiliyor (Sui Network hem partner hem "Sui" etiketi), o
 * yüzden kimliğe göre tekilleştiriliyor. Logosu olmayan kurum şeritte boş bir
 * daire olarak durmasın diye atlanıyor — adı "Partnerler" satırında zaten var.
 */
export function eventOrgs(
  groups: (OrgRecord[] | null | undefined)[],
  locale: Locale,
): EventOrg[] {
  const seen = new Set<string>();
  const orgs: EventOrg[] = [];
  for (const org of groups.flatMap((group) => group ?? [])) {
    if (!org?.name || !org.logo || seen.has(org._id)) continue;
    seen.add(org._id);
    orgs.push({
      id: org._id,
      name: org.name,
      url: org.url,
      description: withoutNamePrefix(org.description?.[locale], org.name),
      // 2× ölçü: şeritte 24px, bilgi kutusunda 40px, yer tutucu kapakta ~96px.
      logoUrl: imageUrlByWidth(org.logo, 192),
    });
  }
  return orgs;
}
