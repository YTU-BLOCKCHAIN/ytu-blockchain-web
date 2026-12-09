#!/usr/bin/env node
/**
 * Bir PDF deck'i `ytublockchain.com/deck/<slug>` adresinde yayına hazırlar.
 *
 *   npm run deck:ekle -- <dosya.pdf> --slug is-birligi-dosyasi --lang tr \
 *     --title "İş Birliği Dosyası 2026–2027" [--description "..."] \
 *     [--pair partnership-deck]
 *
 * Yaptıkları:
 *   1. PDF'i `public/deck/<slug>/` altına kopyalar (indirme düğmesi bunu verir).
 *   2. Her sayfayı JPEG'e çevirir (`01.jpg`, `02.jpg`, ...). Tarayıcıdaki
 *      slayt görünümü bu görselleri gösterir; PDF gömmek telefonlarda (iOS)
 *      yalnızca ilk sayfayı gösteriyordu.
 *   3. `content/decks.json` içindeki kaydı ekler ya da günceller. Aynı slug
 *      ile tekrar çalıştırmak eski görselleri silip yenisini koyar, adres
 *      değişmez: paylaşılmış linkler güncel deck'i açmaya devam eder.
 *
 * `--pair`: deck'in diğer dildeki karşılığı. İki kayıt birbirini işaret eder,
 * sayfadaki dil düğmesi oradan gelir. Karşılık henüz eklenmemişse sorun yok;
 * eklendiğinde aynı `--pair` ile bağ kurulur.
 *
 * Gereksinim: poppler (`pdfinfo`, `pdftoppm`). macOS'ta `brew install poppler`.
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'content', 'decks.json');

/**
 * Her sayfa iki genişlikte üretilir: `01.jpg` (1600 px, telefon ve normal
 * ekran) ve `01-2400.jpg` (büyük ve yüksek yoğunluklu ekranlar). Tarayıcı
 * `srcset` ile ekranına uyanı seçer; tek 1600 px görsel 2560 px'lik bir
 * ekranda büyütülüp bulanıklaşıyordu.
 */
const IMAGE_WIDTH = 1600;
const LARGE_WIDTH = 2400;

function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    slug: { type: 'string' },
    lang: { type: 'string' },
    title: { type: 'string' },
    description: { type: 'string' },
    pair: { type: 'string' },
  },
});

const [pdfArg] = positionals;
if (!pdfArg)
  fail('PDF dosyasının yolu eksik. Kullanım için betiğin başına bak.');
const pdfPath = resolve(pdfArg);
if (!existsSync(pdfPath)) fail(`Dosya bulunamadı: ${pdfPath}`);

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const { slug, lang, title, description = '', pair } = values;
if (!slug || !slugPattern.test(slug))
  fail('--slug küçük harf, rakam ve tire içermeli (ör. is-birligi-dosyasi).');
if (lang !== 'tr' && lang !== 'en') fail('--lang "tr" ya da "en" olmalı.');
if (!title) fail('--title eksik.');
if (pair !== undefined && (!slugPattern.test(pair) || pair === slug))
  fail('--pair geçerli ve farklı bir slug olmalı.');

const fileName = basename(pdfPath);
if (!/^[A-Za-z0-9._-]+\.pdf$/.test(fileName))
  fail(
    `Dosya adı adreste kullanılacak: yalnız harf, rakam, nokta, tire ve alt çizgi olabilir (şu an: "${fileName}").`,
  );

function run(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8' });
  } catch (error) {
    if (error.code === 'ENOENT')
      fail(`"${command}" bulunamadı. Poppler kur: brew install poppler`);
    throw error;
  }
}

// Sayfa sayısı ve boyutu.
const info = run('pdfinfo', [pdfPath]);
const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
const size = /^Page size:\s+([\d.]+) x ([\d.]+)/m.exec(info);
if (!pages || !size) fail('PDF okunamadı (sayfa sayısı ya da boyutu yok).');
const height = Math.round((IMAGE_WIDTH * Number(size[2])) / Number(size[1]));

// Klasörü sıfırdan kur: eski sürümün fazla sayfaları ortada kalmasın.
const outDir = join(root, 'public', 'deck', slug);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
copyFileSync(pdfPath, join(outDir, fileName));

for (const [width, suffix, quality] of [
  [IMAGE_WIDTH, '', 82],
  [LARGE_WIDTH, `-${LARGE_WIDTH}`, 78],
]) {
  run('pdftoppm', [
    '-jpeg',
    '-jpegopt',
    `quality=${quality},optimize=y,progressive=y`,
    '-scale-to-x',
    String(width),
    '-scale-to-y',
    '-1',
    pdfPath,
    join(outDir, 'sayfa'),
  ]);

  // pdftoppm sıfır dolgusunu sayfa sayısına göre seçiyor (`sayfa-1`,
  // `sayfa-01`); adresler her zaman iki haneli olsun.
  const rendered = readdirSync(outDir)
    .filter((name) => name.startsWith('sayfa-') && name.endsWith('.jpg'))
    .sort((a, b) => Number(/\d+/.exec(a)[0]) - Number(/\d+/.exec(b)[0]));
  if (rendered.length !== pages)
    fail(`${pages} sayfa bekleniyordu, ${rendered.length} görsel üretildi.`);
  rendered.forEach((name, i) => {
    renameSync(
      join(outDir, name),
      join(outDir, `${String(i + 1).padStart(2, '0')}${suffix}.jpg`),
    );
  });
}

// Kayıt.
const decks = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8'))
  : [];
const previous = decks.find((deck) => deck.slug === slug);
const entry = {
  slug,
  lang,
  title,
  description: description || previous?.description || '',
  file: fileName,
  pages,
  width: IMAGE_WIDTH,
  height,
  updated: new Date().toISOString().slice(0, 10),
  pair: pair ?? previous?.pair ?? null,
};

const next = decks.filter((deck) => deck.slug !== slug);
next.push(entry);
if (entry.pair) {
  const partner = next.find((deck) => deck.slug === entry.pair);
  if (partner) partner.pair = slug;
}
next.sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`);

console.log(
  `\n✓ /deck/${slug} hazır: ${pages} slayt, PDF ${fileName}.\n` +
    `  Yerelde bak: npm run dev → http://localhost:3000/deck/${slug}\n` +
    `  Yayına almak için dalı commit'leyip dev'e PR aç (CONTRIBUTING.md).\n`,
);
