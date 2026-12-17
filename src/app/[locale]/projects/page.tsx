import type { Metadata } from 'next';
import type { Locale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import {
  ProjectsGrid,
  ProjectsHeader,
} from '@/components/projects/projects-grid';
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
    pathname: '/projects',
    title: t('projects.title'),
    description: t('projects.description'),
    // Sayfanın başlıklı kartı — bu segmentteki `opengraph-image.tsx`.
    ogImagePath: `/${locale}/projects/opengraph-image`,
  });
}

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <ProjectsHeader />
      <ProjectsGrid />
    </>
  );
}
