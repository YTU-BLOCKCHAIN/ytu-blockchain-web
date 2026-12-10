import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Download, Eye } from 'lucide-react';

import { Logo } from '@/components/logo';
import { ogLocales, siteConfig } from '@/lib/site';
import {
  type Deck,
  deckBySlug,
  deckCoverPath,
  deckPath,
  deckPdfPath,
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
    url: deckCoverPath(deck),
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

/** Kapak, başlık ve iki düğme: PDF'i tarayıcıda aç ya da indir. */
async function DeckCard({
  deck,
  heading: Heading,
}: {
  deck: Deck;
  heading: 'h1' | 'h2';
}) {
  /* Kart deck'in kendi dilinde: liste sayfasında EN deck'in düğmeleri de
     İngilizce. */
  const t = await getTranslations({ locale: deck.lang, namespace: 'Deck' });
  const pdf = deckPdfPath(deck);
  return (
    <div
      lang={deck.lang}
      className="border-foreground/10 flex w-full flex-col border"
    >
      <a href={pdf} target="_blank" rel="noopener" tabIndex={-1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={deckCoverPath(deck)}
          alt=""
          width={deck.width}
          height={deck.height}
          className="w-full"
          style={{ aspectRatio: `${deck.width} / ${deck.height}` }}
        />
      </a>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <Heading className="font-medium">{deck.title}</Heading>
          <span className="text-muted-foreground text-xs uppercase">
            {deck.lang}
          </span>
        </div>
        {deck.description && (
          <p className="text-muted-foreground text-sm">{deck.description}</p>
        )}
        <p className="text-muted-foreground text-sm">
          {t('slides', { count: deck.pages })}
        </p>
        <div className="mt-auto flex flex-wrap gap-2">
          <a
            href={pdf}
            target="_blank"
            rel="noopener"
            className={`${actionClass} bg-action text-action-foreground hover:bg-action/90 border-transparent`}
          >
            <Eye className="size-4" />
            {t('view')}
          </a>
          <a href={pdf} download={deck.file} className={actionClass}>
            <Download className="size-4" />
            {t('download')}
          </a>
        </div>
      </div>
    </div>
  );
}

async function DeckPage({ deck }: { deck: Deck }) {
  const t = await getTranslations({ locale: deck.lang, namespace: 'Deck' });
  const pair = deck.pair ? deckBySlug(deck.pair) : undefined;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-12 sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <a href={`/${deck.lang}`} aria-label={t('home')} className="w-fit">
          <Logo className="h-6" />
        </a>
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
      </div>
      <DeckCard deck={deck} heading="h1" />
    </main>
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
          <li key={deck.slug} className="flex">
            <DeckCard deck={deck} heading="h2" />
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
