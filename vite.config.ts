import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { plateHtml } from './src/entry/plate';
import { readableHtml } from './src/entry/readable';

/** Writes into index.html what must be there before any script or style file arrives: the entry plate and the project list. */
const inlineEntry = (): Plugin => ({
  name: 'inline-entry',
  transformIndexHtml: {
    order: 'pre',
    handler: html =>
      html
        .replace('<!--plate-style-->', () => `<style>${readFileSync('src/entry/plate.css', 'utf8')}</style>`)
        .replace('<!--plate-->', () => plateHtml)
        .replace('<!--readable-->', () => readableHtml)
  }
});

/** The plate is the first thing on screen: the style sheet goes inside index.html, so nothing holds the plate back,
 *  and its letters start to download with the page instead of after the style. */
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
      const preload = font ? `<link rel="preload" as="font" type="font/woff2" crossorigin href="${link[1].slice(0, -name.length)}${font}" />` : '';
      return html.replace(link[0], () => `<style>${css}</style>`).replace('<style>', `${preload}<style>`);
    }
  }
});

export default defineConfig({
  plugins: [inlineEntry(), react(), firstPaint()],
  build: {
    target: 'es2022',
    cssTarget: 'chrome111'
  }
});
