// The finished site with the engine open: built as for the visitor, with two lines more that let a script read where every
// photo stands and where the lamp is. Used by photos.mjs.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { build } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');

/** Each text must be found, or the engine is no longer the one this script knows. */
const CHANGES = {
  '/src/studio/studio.ts': [
    ["import { createRig } from './rig';", "import { createRig } from './rig';\nimport { photoFrame, ringPoint, writePhoto } from './rings';"],
    ['  return {\n    get live()', '  Object.assign(globalThis, { inside: { kit, scene, front, renderer, frame, pick, draw, current, photoFrame, ringPoint, writePhoto } });\n  return {\n    get live()'],
    // It poses everything and draws only when it is asked to: here each picture takes the processor a second.
    ['if (renderer && backdrop && ready) {', 'if (renderer && backdrop && ready && !(globalThis as { asleep?: boolean }).asleep) {']
  ],
  '/src/state/store.ts': [
    ['export const goUp = ', 'queueMicrotask(() => Object.assign(globalThis, { choices: { go, openGame, openAuthor, openPrompt, electGame, setAuthor, compareWith, setBody, setScene, pickOlder } }));\nexport const goUp = ']
  ]
};

const opened = {
  name: 'opened-studio',
  enforce: /** @type {'pre'} */ ('pre'),
  transform(code, id) {
    const file = Object.keys(CHANGES).find(end => id.split('?')[0].endsWith(end));
    if (!file) return null;
    let text = code;
    for (const [from, to] of CHANGES[file]) {
      if (!text.includes(from)) throw new Error(`${file} changed: scripts/audit/site.mjs looks for "${from.slice(0, 70)}"`);
      text = text.replace(from, () => to);
    }
    return text;
  }
};

export const buildSite = outDir => build({ plugins: [opened], logLevel: 'warn', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
function serve(root) {
  const server = createServer(({ url = '/' }, answer) => {
    const path = decodeURIComponent(url.split('?')[0]);
    const file = join(root, normalize(path.endsWith('/') ? `${path}index.html` : path));
    if (!existsSync(file) || statSync(file).isDirectory()) return answer.writeHead(404).end();
    answer.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(answer);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** `still`: the version of a visitor without a GPU. */
export async function openSite(dist, { width = 1536, height = 730, dpr = 1, lang = 'pt', still = false } = {}) {
  const server = await serve(dist);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
  await context.addInitScript(language => {
    sessionStorage.setItem('fm-entry', '1');
    for (const kind of ['reduced', 'still', 'stopped']) sessionStorage.setItem(`fm-notice-${kind}`, '1');
    localStorage.setItem('fm-lang', language);
    localStorage.setItem('fm-guide', '1');
    Object.assign(globalThis, { asleep: true });
    performance.setResourceTimingBufferSize(99_999);
  }, lang);
  const page = await context.newPage();
  page.setDefaultTimeout(300_000);
  page.on('pageerror', error => console.log('page error:', error.message.slice(0, 300)));
  page.on('console', message => message.type() === 'error' && console.log('console:', message.text().slice(0, 300)));
  await page.goto(`http://127.0.0.1:${server.address().port}/${still ? '' : '?3d'}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => !document.getElementById('plate'), null, { polling: 500 });
  return { page, close: () => browser.close().then(() => server.close()) };
}
