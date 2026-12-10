import type { Metadata } from 'next';
import type { Locale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { LandingEvents } from '@/components/landing/landing-events';
import { LandingHackathons } from '@/components/landing/landing-hackathons';
import { LandingPosts } from '@/components/landing/landing-posts';
import {
  LandingCta,
  LandingFeatures,
  LandingHero,
  LandingManifesto,
  LandingRoadmap,
  LandingStats,
  LandingTicker,
  LandingValues,
  LandingVision,
  // Sponsorlar & Partnerler bölümü şimdilik yayında değil (aşağıya bakın).
  // LandingSponsors,
} from '@/components/landing/landing-sections';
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
    pathname: '/',
    title: t('home.title'),
    description: t('home.description'),
    titleAbsolute: true,
  });
}

export default async function LandingPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <LandingHero />
      <LandingManifesto />
      <LandingFeatures />
      <LandingVision />
      <LandingValues />
      <LandingRoadmap />
      <LandingStats />
      <LandingTicker />
      <LandingEvents />
      <LandingHackathons />
      {/* Gerçek sponsor/partner logoları hazır olana kadar gizlendi; bileşen
          `landing-sections.tsx` içinde duruyor, geri açmak için yorumu kaldırın. */}
      {/* <LandingSponsors /> */}
      <LandingPosts />
      <LandingCta />
    </>
  );
}
