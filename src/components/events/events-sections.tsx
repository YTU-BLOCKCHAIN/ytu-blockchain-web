import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { type Locale, useTranslations } from 'next-intl';

import { Container, Rail } from '@/components/container';
import {
  academicYear,
  countryName,
  eventOrgs,
  eventPlace,
  formatEventDate,
  isUpcoming,
  todayInClubTimeZone,
} from '@/lib/events';
import { siteConfig } from '@/lib/site';
import { cn } from '@/lib/utils';
import { isEventType } from '@/sanity/event-types';
import { imageUrlByWidth } from '@/sanity/lib/image';
import type { EventsQueryResult } from '@/sanity/types';

import { EventCard, type EventCardData } from './event-card';
import { EventsFeed } from './events-feed';

type EventRecord = EventsQueryResult[number];

/**
 * Sanity kaydını kartın beklediği düz veriye çevirir. Adresi ya da tarihi
 * olmayan kayıt çizilemez (sorgu zaten süzüyor; bu kapı tipteki `null`ları
 * kapatmak için). Dil burada indirgeniyor — kayıt iki dili birden taşıyor.
 */
export function toCard(
  event: EventRecord,
  locale: Locale,
  onlineLabel: string,
): EventCardData | null {
  if (!event.slug || !event.date) return null;

  return {
    id: event._id,
    slug: event.slug,
    title: event.title?.[locale] ?? '',
    summary: event.summary?.[locale] ?? '',
    date: formatEventDate(event.date, event.endDate, locale),
    dateTime: event.date,
    time: event.time,
    type: isEventType(event.type) ? event.type : null,
    place: event.online
      ? onlineLabel
      : eventPlace([event.city, countryName(event.country, locale)]),
    // Kırpılmadan sığdırılıyor (bkz. `EventCover`): yalnız genişlik veriliyor,
    // 2× ölçü retina ekran için.
    coverUrl: event.cover?.asset ? imageUrlByWidth(event.cover, 800) : null,
    coverAlt: event.cover?.alt ?? '',
    academicYear: academicYear(event.date),
    lumaUrl: event.lumaUrl,
    orgs: eventOrgs([event.orgs?.partners, event.orgs?.ecosystems], locale),
  };
}

/**
 * Başlık + arşivin kısa özeti ("101 etkinlik · 12 ülke · 40 partner").
 * Sayılar kayıtlardan hesaplanıyor; elle yazılmış bir rakam ilk yeni
 * etkinlikte eskirdi.
 */
export function EventsHero({ events }: { events: EventsQueryResult }) {
  const t = useTranslations('Events');

  const countries = new Set(
    events.flatMap((event) => (event.country ? [event.country] : [])),
  ).size;
  const partners = new Set(
    events.flatMap((event) =>
      (event.partners ?? []).filter((name): name is string => Boolean(name)),
    ),
  ).size;

  const stats = [
    t('stats.events', { count: events.length }),
    countries > 0 ? t('stats.countries', { count: countries }) : null,
    partners > 0 ? t('stats.partners', { count: partners }) : null,
  ].filter(Boolean);

  return (
    <section className="surface-signal overflow-hidden">
      <Container asGrid>
        <div className="grid grid-cols-10 gap-px">
          <Rail rows={5} />
          <div
            data-grid-content
            className="@4xl:p-12 col-span-full flex flex-col gap-8 p-6 sm:col-span-8 md:flex-row md:items-end md:justify-between"
          >
            <div className="max-w-2xl">
              <span className="text-primary font-display text-xs tracking-widest uppercase">
                {'//'} {t('eyebrow')}
              </span>
              {/* Geniş ekranda ölçüler blog hero'suyla aynı. Mobilde bir kademe
              küçük: "öğrendiğimiz," piksel fontta 36px'te 390px'lik ekrana
              sığmıyor, bölünemeyen kelime bütün sayfayı yatay kaydırıyordu. */}
              <h1 className="text-foreground mt-6 text-balance text-3xl font-semibold sm:text-5xl lg:text-6xl">
                {t('title')}
              </h1>
              <p className="text-muted-foreground mt-6 text-balance text-lg">
                {t('intro')}
              </p>
              {events.length > 0 ? (
                <p className="text-foreground mt-6 text-sm font-medium">
                  {stats.join(' · ')}
                </p>
              ) : null}
            </div>

            {/* Yeni etkinlikler önce Luma'da açılıyor; buradan takip edilebilsin. */}
            <a
              href={siteConfig.social.luma}
              target="_blank"
              rel="noreferrer noopener"
              className="group border-foreground/10 hover:border-primary/40 hover:bg-muted flex shrink-0 items-center gap-4 border p-4 duration-150 md:max-w-xs"
            >
              <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center">
                <CalendarDays aria-hidden className="size-5" />
              </span>
              <span className="flex flex-col">
                <span className="text-foreground inline-flex items-center gap-1 font-medium">
                  {t('luma.label')}
                  <ArrowUpRight
                    aria-hidden
                    className="size-4 duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </span>
                <span className="text-muted-foreground text-sm">
                  {t('luma.hint')}
                </span>
              </span>
            </a>
          </div>
          <Rail rows={5} />
        </div>
      </Container>
    </section>
  );
}

/**
 * Yaklaşan ve geçmiş etkinlikler.
 *
 * Ayrım her çizimde "bugün"e göre yapılıyor; sayfa önbellekte en fazla
 * `lib/cache.ts`teki süre (bir gün) kadar kalıyor, yani webhook gelmeyen bir
 * günde biten etkinlik en geç ertesi gün geçmişe iner. Yaklaşanlar en
 * yakından uzağa dizilir (sorgu yeniden eskiye getiriyor, burada ters
 * çevriliyor).
 */
export function EventsList({
  events,
  locale,
}: {
  events: EventsQueryResult;
  locale: Locale;
}) {
  const t = useTranslations('Events');

  if (events.length === 0) {
    return (
      <section>
        <Container asGrid>
          <div>
            <div data-grid-content className="@4xl:p-12 p-6 text-center">
              <p className="text-muted-foreground">{t('empty')}</p>
            </div>
          </div>
        </Container>
      </section>
    );
  }

  const today = todayInClubTimeZone();
  const upcoming: EventCardData[] = [];
  const past: EventCardData[] = [];

  for (const event of events) {
    const card = toCard(event, locale, t('online'));
    if (!card) continue;
    if (isUpcoming(event, today)) upcoming.push(card);
    else past.push(card);
  }
  upcoming.reverse();

  return (
    <>
      {upcoming.length > 0 ? (
        <section aria-labelledby="events-upcoming">
          <Container asGrid>
            <div>
              <div data-grid-content className="@4xl:px-12 px-6 py-4">
                <h2
                  id="events-upcoming"
                  className="text-primary font-display text-sm tracking-widest uppercase"
                >
                  {t('upcoming')}
                </h2>
              </div>
            </div>
          </Container>
          {/* Sütun sayısı kart sayısına göre: üçlü ızgarada iki kart kalınca
              üçüncü hücre boş bir gri kutu olarak görünüyordu. */}
          <Container
            asGrid
            className={cn(
              upcoming.length > 1 && 'sm:grid-cols-2',
              upcoming.length > 2 && 'lg:grid-cols-3',
            )}
          >
            {upcoming.map((event) => (
              <EventCard key={event.id} event={event} upcoming />
            ))}
          </Container>
        </section>
      ) : null}

      {past.length > 0 ? (
        <EventsFeed events={past} heading={t('past')} />
      ) : null}
    </>
  );
}
