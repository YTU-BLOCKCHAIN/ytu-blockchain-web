import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Download } from 'lucide-react';

import { Logo } from '@/components/logo';
import { DeckViewer } from '@/components/deck/deck-viewer';
import { ogLocales, siteConfig } from '@/lib/site';
import {
  type Deck,
  deckBySlug,
  deckPath,
  deckPdfPath,
  deckSlidePath,
  deckSlideSrcSet,
  decks,
  INDEX_LOCALE,
} from '@/lib/decks';

/**
 * `/deck` (liste) ve `/deck/<slug>` (tek deck). Hepsi build'de üretiliyor;
 * kayıtlı olmayan bir adres 404. Deck eklemek: `docs/deck.md`.
 */
export function generateStaticParams(): { slug: string[] }[] {
  return [{ slug: [] }, ...decks.map((deck) => ({ slug: [deck.slug] }))];
}

export const dynamicParams = false;

type Params = Promise<{ slug?: string[] }>;

/** `undefined` → liste sayfası; `null` → bilinmeyen adres. */
async function resolve(params: Params): Promise<Deck | undefined | null> {
  const { slug } = await params;
  if (!slug?.length) return undefined;
  const [first] = slug;
  if (slug.length !== 1 || !first) return null;
  return deckBySlug(first) ?? null;
}

/** Diğer dildeki karşılığın düğme yazısı: hedef dilin kendi adıyla. */
const languageName = { tr: 'Türkçe', en: 'English' } as const;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const deck = await resolve(params);
  if (deck === null) notFound();

  /* Deck'ler linkle paylaşılmak için burada; arama sonuçlarında çıkmaları
     gerekmiyor. Paylaşım önizlemesi (WhatsApp, LinkedIn, mail) yine çalışır:
     o botlar `noindex`e bakmaz. */
  const robots = { index: false, follow: false };

  if (!deck) {
    const t = await getTranslations({
      locale: INDEX_LOCALE,
      namespace: 'Deck',
    });
    return {
      metadataBase: new URL(siteConfig.url),
      title: { absolute: `${t('indexTitle')} · ${siteConfig.name}` },
      description: t('indexIntro'),
      alternates: { canonical: '/deck' },
      robots,
    };
  }

  const title = `${deck.title} · ${siteConfig.name}`;
  const image = {
    url: deckSlidePath(deck, 1),
    width: deck.width,
    height: deck.height,
    alt: deck.title,
  };
  const pair = deck.pair ? deckBySlug(deck.pair) : undefined;

  return {
    metadataBase: new URL(siteConfig.url),
    title: { absolute: title },
    description: deck.description || undefined,
    alternates: {
      canonical: deckPath(deck),
      languages: pair
        ? { [deck.lang]: deckPath(deck), [pair.lang]: deckPath(pair) }
        : undefined,
    },
    robots,
    openGraph: {
      type: 'website',
      siteName: siteConfig.name,
      locale: ogLocales[deck.lang],
      title,
      description: deck.description || undefined,
      url: deckPath(deck),
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, images: [image] },
  };
}

const actionClass =
  'focus-visible:ring-ring inline-flex h-9 items-center gap-2 border border-foreground/15 px-3 text-sm font-medium transition-colors hover:bg-foreground/10 focus-visible:ring-2 focus-visible:outline-none';

async function DeckPage({ deck }: { deck: Deck }) {
  const t = await getTranslations({ locale: deck.lang, namespace: 'Deck' });
  const pair = deck.pair ? deckBySlug(deck.pair) : undefined;
  const slides = Array.from({ length: deck.pages }, (_, i) => ({
    src: deckSlidePath(deck, i + 1),
    srcSet: deckSlideSrcSet(deck, i + 1),
    alt: t('slideAlt', {
      title: deck.title,
      current: i + 1,
      total: deck.pages,
    }),
  }));

  return (
    <div className="surface-void flex h-dvh flex-col">
      <header className="border-foreground/10 flex items-center justify-between gap-4 border-b px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <a href={`/${deck.lang}`} aria-label={t('home')} className="shrink-0">
            <Logo className="h-5" />
          </a>
          <h1 className="truncate text-sm font-medium max-sm:hidden">
            {deck.title}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {pair && (
            <a
              href={deckPath(pair)}
              lang={pair.lang}
              hrefLang={pair.lang}
              className={actionClass}
            >
              {languageName[pair.lang]}
            </a>
          )}
          <a
            href={deckPdfPath(deck)}
            download={deck.file}
            className={`${actionClass} bg-action text-action-foreground hover:bg-action/90 border-transparent`}
          >
            <Download className="size-4" />
            {t('download')}
          </a>
        </div>
      </header>
      <DeckViewer
        slides={slides}
        width={deck.width}
        height={deck.height}
        labels={{
          prev: t('prev'),
          next: t('next'),
          fullscreen: t('fullscreen'),
          viewer: t('viewerLabel'),
        }}
      />
    </div>
  );
}

async function IndexPage() {
  const t = await getTranslations({ locale: INDEX_LOCALE, namespace: 'Deck' });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12 sm:px-6">
      <a href={`/${INDEX_LOCALE}`} aria-label={t('home')} className="w-fit">
        <Logo className="h-6" />
      </a>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl uppercase">{t('indexTitle')}</h1>
        <p className="text-muted-foreground">{t('indexIntro')}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {decks.map((deck) => (
          <li
            key={deck.slug}
            lang={deck.lang}
            className="border-foreground/10 flex flex-col border"
          >
            <a href={deckPath(deck)} className="group block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={deckSlidePath(deck, 1)}
                alt=""
                width={deck.width}
                height={deck.height}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            </a>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-medium">{deck.title}</h2>
                <span className="text-muted-foreground text-xs uppercase">
                  {deck.lang}
                </span>
              </div>
              <p className="text-muted-foreground text-sm">
                {t('slides', { count: deck.pages })}
              </p>
              <div className="mt-auto flex gap-2">
                <a href={deckPath(deck)} className={actionClass}>
                  {t('open')}
                  <ArrowUpRight className="size-4" />
                </a>
                <a
                  href={deckPdfPath(deck)}
                  download={deck.file}
                  className={actionClass}
                >
                  <Download className="size-4" />
                  PDF
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default async function DeckRoute({ params }: { params: Params }) {
  const deck = await resolve(params);
  if (deck === null) notFound();
  return deck ? <DeckPage deck={deck} /> : <IndexPage />;
}
