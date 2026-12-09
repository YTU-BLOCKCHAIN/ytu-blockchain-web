import { notFound } from 'next/navigation';

import { Analytics } from '@/components/analytics';
import { bodyFont, displayFont } from '@/fonts';
import { deckBySlug, INDEX_LOCALE } from '@/lib/sunum';

import '../../globals.css';

/**
 * `/sunum` kendi kök layout'u (bkz. `app/links` — projede `app/layout.tsx`
 * yok). Sayfa bilerek site kabuğunun dışında: deck linki bir sponsora mail ya
 * da mesajla gidiyor, açılan ekranda yalnızca deck olsun diye.
 *
 * Dil next-intl'den değil deck'in kendisinden geliyor: `/sunum/partnership-deck`
 * İngilizce bir deck, adresinde dil öneki yok. Liste sayfası (`/sunum`) Türkçe.
 */
export default async function SunumLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const [first] = slug ?? [];
  const deck = slug?.length === 1 && first ? deckBySlug(first) : undefined;
  if (slug?.length && !deck) notFound();
  const locale = deck?.lang ?? INDEX_LOCALE;

  return (
    <html
      lang={locale}
      className={`${displayFont.variable} ${bodyFont.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground flex min-h-full flex-col">
        {children}
        <Analytics locale={locale} />
      </body>
    </html>
  );
}
