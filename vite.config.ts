import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { plateHtml } from './src/entry/plate';
import { headHtml, TAGS } from './src/entry/head';
import { readableHtml } from './src/entry/readable';

/** Writes into index.html what must be there before any script or style file arrives: the entry and the project list. */
const inlineEntry = (): Plugin => ({
  name: 'inline-entry',
  transformIndexHtml: {
    order: 'pre',
    handler: html =>
      html
        .replace('<!--head-->', () => headHtml('pt'))
        .replace('<!--plate-style-->', () => `<style>${readFileSync('src/entry/plate.css', 'utf8')}</style>`)
        .replace('<!--plate-->', () => plateHtml)
        .replace('<!--readable-->', () => readableHtml('pt'))
  }
});

/** File name of the sheet that is written into index.html. */
let written = '';

/** The entry is the first thing on screen: the style sheet goes inside index.html, so nothing holds it back,
 *  and its letters start to download with the page instead of after the style. So does the code of the page. The one of
 *  the studio does not: only src/main.tsx knows if there is a GPU to draw it. */
const firstPaint = (): Plugin => ({
  name: 'first-paint',
  apply: 'build',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle = {} }) {
      const link = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/);
      const name = link && Object.keys(bundle).find(file => link[1].endsWith(file));
      const sheet = name ? bundle[name] : undefined;
      if (!link || !name || sheet?.type !== 'asset') return html;
      const folder = link[1].slice(0, link[1].lastIndexOf('/') + 1);
      // With a relative base the sheet names its files from its own folder.
      const css = String(sheet.source).replaceAll('url(./', `url(${folder}`);
      const font = Object.keys(bundle).find(file => file.endsWith('.woff2'));
      delete bundle[name];
      written = basename(name);
      const base = link[1].slice(0, -name.length);
      const letters = font ? `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${font}" />` : '';
      const page = Object.values(bundle).find(file => file.type === 'chunk' && file.name === 'page');
      const code = page?.type === 'chunk' ? [page.fileName, ...page.imports].filter(file => !html.includes(file)) : [];
      const preloads = letters + code.map(file => `<link rel="modulepreload" crossorigin href="${base}${file}" />`).join('');
      return html.replace(link[0], () => `<style>${css}</style>`).replace('<style>', () => `${preloads}<style>`);
    }
  },
  /** The code still lists that sheet among what to have before a part of the page. The page itself, which is always there,
   *  takes its place in the list. */
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const chunks = Object.values(bundle).filter(file => file.type === 'chunk');
      const page = chunks.find(({ name }) => name === 'page');
      if (page && written) for (const chunk of chunks) chunk.code = chunk.code.replaceAll(written, basename(page.fileName));
    }
  }
});

/** The same page at /en/, for whoever reads it without running it: chat apps and search engines. Only a site that knows
 *  it stands at the root of its address can name its files from another folder. */
const english = (): Plugin => {
  let rooted = false;
  return {
    name: 'english',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      rooted = config.base === '/';
    },
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (!rooted || page?.type !== 'asset') return;
      let source = String(page.source);
      const pairs = [
        [`<html lang="${TAGS.pt}">`, `<html lang="${TAGS.en}">`],
        [headHtml('pt'), headHtml('en')],
        [readableHtml('pt'), readableHtml('en')]
      ];
      for (const [portuguese, translated] of pairs) {
        if (!source.includes(portuguese)) return this.error(`index.html has no ${portuguese.slice(0, 40)}`);
        source = source.replace(portuguese, () => translated);
      }
      this.emitFile({ type: 'asset', fileName: 'en/index.html', source });
    }
  };
};

export default defineConfig({
  plugins: [inlineEntry(), react(), firstPaint(), english()],
  build: {
    target: 'es2022',
    cssTarget: 'chrome111',
    // three.js and nothing else: it stays in the cache of the visitor when the site changes.
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks: id => (id.includes('/node_modules/three/') ? 'three' : undefined) } }
  }
});
