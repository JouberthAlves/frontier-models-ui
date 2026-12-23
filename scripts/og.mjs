// The picture chat apps show with a link: the opening as the engine draws it, in the shape they use, with only its name.
//
//   npm run dev
//   node scripts/og.mjs [http://localhost:5173]
//
//   public/og.jpg      1200 x 630, in Portuguese, for /
//   public/og-en.jpg   the same, for /en/
//
// It works without a GPU, slowly. Remake both when the opening, the light, the photos of the rings or a number changes.
import { createRequire } from 'node:module';
import sharp from 'sharp';

const { chromium } = createRequire(import.meta.url)('playwright');

const [WIDTH, HEIGHT] = [1200, 630];
/** Drawn larger and brought down: the thin seams of the rings come out clean. */
const DENSITY = 2;
const FILES = { pt: 'og.jpg', en: 'og-en.jpg' };
/** Seen 400 px wide, only the name and one line can be read. They take the height that the menu leaves. */
const STYLE = `
  .home .menu, .home__helper, .language, .crank, .guide-ask { display: none !important; }
  .home::before, .home::after { flex: 1 0 0 !important; }
  .title { font-size: 134px !important; }
  .home__line { margin: 22px 0 0 4px !important; font-size: 34px !important; font-weight: 480 !important; }
  * { animation: none !important; }`;

const address = process.argv[2] ?? 'http://localhost:5173';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [lang, file] of Object.entries(FILES)) {
  // Reduced motion: the model stands exactly as it opens.
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DENSITY, reducedMotion: 'reduce' });
  await context.addInitScript(chosen => {
    localStorage.setItem('fm-lang', chosen);
    for (const key of ['fm-entry', 'fm-notice-reduced']) sessionStorage.setItem(key, '1');
  }, lang);
  const page = await context.newPage();
  await page.goto(`${address}/?3d`);
  await page.addStyleTag({ content: STYLE });
  await page.waitForFunction(() => !document.getElementById('plate') && document.querySelector('.home'), null, { timeout: 120000 });
  // The text changed size after the page was measured.
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(6000);
  const picture = await page.screenshot({ timeout: 120000 });
  const { size } = await sharp(picture)
    .resize(WIDTH, HEIGHT, { kernel: 'lanczos3' })
    .jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toFile(`public/${file}`);
  console.log(`public/${file} ${Math.round(size / 1024)} KB`);
  await context.close();
}
await browser.close();
