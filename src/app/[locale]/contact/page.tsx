import type { Metadata } from 'next';
import type { Locale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import {
  ContactSection,
  SponsorshipSection,
} from '@/components/contact/contact-sections';
import { buildMetadata } from '@/lib/metadata';

// Bilinmeyen dil ISR önbelleğine yazılmadan 404 alır; gerekçe ve neden
// layout'ta olmadığı: `[locale]/layout.tsx`.
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Meta' });
  return buildMetadata({
    locale,
    pathname: '/contact',
    title: t('contact.title'),
    description: t('contact.description'),
    // Sayfanın başlıklı kartı — bu segmentteki `opengraph-image.tsx`.
    ogImagePath: `/${locale}/contact/opengraph-image`,
  });
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <ContactSection />
      <SponsorshipSection />
    </>
  );
}
