import data from '../data/archive.json';
import { en } from '../i18n/en';
import { pt } from '../i18n/pt';

// What search engines and chat apps read, written into index.html by vite.config.ts: nobody of theirs runs the page.
// Each language has its own address, so that a link sent in English is also shown in English.

export type PageLang = 'pt' | 'en';
const SITE = 'https://frontier-models-ui.vercel.app';
export const TEXTS = { pt, en };
export const TAGS: Record<PageLang, string> = { pt: 'pt-BR', en: 'en' };
export const PATHS: Record<PageLang, string> = { pt: '/', en: '/en/' };
const SHARED: Record<PageLang, { image: string; locale: string; other: string }> = {
  pt: { image: 'og.jpg', locale: 'pt_BR', other: 'en_US' },
  en: { image: 'og-en.jpg', locale: 'en_US', other: 'pt_BR' }
};

export const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** The projects of today, of one kind, in the order of the archive. */
export const currentRuns = (benchmark: string) =>
  data.runs.filter(run => run.benchmark === benchmark && run.category === 'current').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** The same facts for machines. No position on any of them: this list is not a ranking. */
function facts(lang: PageLang): string {
  const { meta, places } = TEXTS[lang];
  const parts = (['racing', 'orbitarium'] as const).flatMap(benchmark =>
    currentRuns(benchmark)
      .filter(run => run.liveUrl)
      .map(run => ({ '@type': 'CreativeWork', name: `${places[benchmark]}, ${run.model}`, url: run.liveUrl }))
  );
  const site = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Frontier Models',
    url: SITE + PATHS[lang],
    description: meta.description,
    inLanguage: TAGS[lang],
    image: `${SITE}/${SHARED[lang].image}`,
    hasPart: parts
  };
  return JSON.stringify(site).replace(/</g, '\\u003c');
}

export function headHtml(lang: PageLang): string {
  const { meta } = TEXTS[lang];
  const { image, locale, other } = SHARED[lang];
  const named = (name: string, content: string) => `<meta name="${name}" content="${escape(content)}" />`;
  const property = (name: string, content: string) => `<meta property="${name}" content="${escape(content)}" />`;
  return [
    `<title>${escape(meta.title)}</title>`,
    named('description', meta.description),
    `<link rel="canonical" href="${SITE}${PATHS[lang]}" />`,
    ...(['pt', 'en'] as const).map(each => `<link rel="alternate" hreflang="${TAGS[each]}" href="${SITE}${PATHS[each]}" />`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}${PATHS.pt}" />`,
    property('og:type', 'website'),
    property('og:url', SITE + PATHS[lang]),
    property('og:site_name', 'Frontier Models'),
    property('og:locale', locale),
    property('og:locale:alternate', other),
    property('og:title', meta.title),
    property('og:description', meta.description),
    property('og:image', `${SITE}/${image}`),
    property('og:image:type', 'image/jpeg'),
    property('og:image:width', '1200'),
    property('og:image:height', '630'),
    property('og:image:alt', meta.image(currentRuns('orbitarium').length, currentRuns('racing').length)),
    named('twitter:card', 'summary_large_image'),
    named('twitter:title', meta.title),
    named('twitter:description', meta.description),
    named('twitter:image', `${SITE}/${image}`),
    `<script type="application/ld+json">${facts(lang)}</script>`
  ].join('\n    ');
}
