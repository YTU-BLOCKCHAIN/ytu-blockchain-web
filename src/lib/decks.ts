import type { Locale } from 'next-intl';

import rawDecks from '../../content/decks.json';

/**
 * `/deck` altındaki deck'ler. Kayıtlar `content/decks.json`da, dosyalar
 * `public/deck/<slug>/` altında; ikisini de `scripts/deck-ekle.mjs` üretir
 * (bkz. `docs/deck.md`). Dosya elle düzenlenebildiği için burada doğrulanıyor:
 * sayfalar statik üretildiğinden hatalı bir kayıt build'i kırar ve canlıya
 * çıkamaz.
 */
export type Deck = {
  slug: string;
  lang: Locale;
  title: string;
  description: string;
  /** `public/deck/<slug>/` altındaki PDF'in adı. */
  file: string;
  pages: number;
  /** Slayt görsellerinin piksel boyutu. */
  width: number;
  height: number;
  /** Diğer dildeki karşılığın slug'ı. */
  pair: string | null;
};

function invalid(index: number, field: string): never {
  throw new Error(
    `content/decks.json: ${index + 1}. kayıtta "${field}" alanı eksik ya da hatalı.`,
  );
}

function parse(raw: unknown): Deck[] {
  if (!Array.isArray(raw))
    throw new Error('content/decks.json bir liste olmalı.');

  const decks = raw.map((item, index): Deck => {
    const d = item as Record<string, unknown>;
    const text = (key: string) => {
      if (typeof d[key] !== 'string' || d[key] === '') invalid(index, key);
      return d[key] as string;
    };
    const count = (key: string) => {
      if (!Number.isInteger(d[key]) || (d[key] as number) < 1)
        invalid(index, key);
      return d[key] as number;
    };
    const slug = text('slug');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) invalid(index, 'slug');
    const lang = text('lang');
    if (lang !== 'tr' && lang !== 'en') invalid(index, 'lang');
    const pair = d.pair ?? null;
    if (pair !== null && typeof pair !== 'string') invalid(index, 'pair');

    return {
      slug,
      lang,
      title: text('title'),
      description: typeof d.description === 'string' ? d.description : '',
      file: text('file'),
      pages: count('pages'),
      width: count('width'),
      height: count('height'),
      pair,
    };
  });

  const slugs = new Set(decks.map((deck) => deck.slug));
  if (slugs.size !== decks.length)
    throw new Error('content/decks.json: aynı slug iki kez kullanılmış.');
  decks.forEach((deck, index) => {
    if (deck.pair && !slugs.has(deck.pair)) invalid(index, 'pair');
  });

  return decks;
}

export const decks: Deck[] = parse(rawDecks);

/** Liste sayfasının (`/deck`) dili. Kulübün kendi dili; deck sayfaları kendi dilinde. */
export const INDEX_LOCALE: Locale = 'tr';

export function deckBySlug(slug: string): Deck | undefined {
  return decks.find((deck) => deck.slug === slug);
}

export function deckPath(deck: Deck): string {
  return `/deck/${deck.slug}`;
}

export function deckPdfPath(deck: Deck): string {
  return `/deck/${deck.slug}/${deck.file}`;
}

/** 1'den başlayan sayfa numarasının görsel adresi (`/deck/x/03.jpg`). */
export function deckSlidePath(deck: Deck, page: number): string {
  return `/deck/${deck.slug}/${String(page).padStart(2, '0')}.jpg`;
}

/**
 * Aynı sayfanın iki genişliği (`scripts/deck-ekle.mjs` üretiyor). Tarayıcı
 * ekran genişliği ve piksel yoğunluğuna göre seçiyor.
 */
export function deckSlideSrcSet(deck: Deck, page: number): string {
  const name = String(page).padStart(2, '0');
  return `/deck/${deck.slug}/${name}.jpg ${deck.width}w, /deck/${deck.slug}/${name}-2400.jpg 2400w`;
}
