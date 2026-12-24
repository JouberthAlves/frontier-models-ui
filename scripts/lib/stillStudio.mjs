/* global inside */
// The studio of the site, opened from the inside: scripts/still.mjs asks it for pictures that no page shows.
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');

/** What is changed in the engine on its way to this browser, and only there. Each text must be found, or the engine is
 *  no longer the one these pictures know. */
const CHANGES = {
  '/src/studio/studio.ts': [
    // Everything inside the engine, for the functions of stillPage.mjs.
    ['  return {\n    get live()', '  Object.assign(globalThis, { inside: { kit, scene, front, table, renderer, backdrop, frame, of, plates, draw, density } });\n  return {\n    get live()'],
    // It poses everything and draws nothing until it is asked to.
    ['if (renderer && backdrop && ready) {', 'if (renderer && backdrop && ready && !(globalThis as { asleep?: boolean }).asleep) {']
  ],
  // The dark pieces that a place keeps out of the words of the page, and what it keeps in the window.
  '/src/studio/shots.ts': [
    [
      'dark: Vector3[][], kept: Vector3[]): Shot {\n',
      'dark: Vector3[][], kept: Vector3[]): Shot {\n  Object.assign(globalThis, { cleared: { dark, kept } });\n'
    ]
  ],
  // The ring that a planet rests on, to have a picture without it.
  '/src/studio/model.ts': [['    leaning,\n    globe,', '    leaning, cup,\n    globe,']],
  '/src/studio/glsl/prints.ts': [
    // Of the elected row the photos in front leave no picture, only their shadow: the page has them as HTML.
    ['if (index == uRow[uIndex].y) it.size = vec2(0.);', 'if (index == uRow[uIndex].y || (uWhole > 1.5 && uRow[uIndex].x > .5 && abs(slot) < 3.5)) it.size = vec2(0.);'],
    ['uniform vec2 uRow[', 'uniform float uWhole;\nuniform vec2 uRow['],
    ['mix(CLOSE, 1., uWhole)', 'mix(CLOSE, 1., min(uWhole, 1.))'],
    ['mix(.52, .5, uWhole)', 'mix(.52, .5, min(uWhole, 1.))']
  ],
  '/src/studio/glsl/planet.ts': [
    // By `uText`, the light on the paper of the planet taken apart: 2 from the lamp, 3 from the room, 4 what the varnish
    // mirrors. 5 and 6: a black ball and a white one, that say what stands in front of it.
    [
      '  gl_FragColor = vec4(develop(colour), 1.);\n}\n`;\n\n/** The rings of a planet',
      `  gl_FragColor = vec4(develop(colour), 1.);
  if (uText > 1.5) {
    vec3 bare = varnished(vec3(0.), sun + room, mirror, rough, view, skin.z, dip, ray, shade);
    vec3 lit = varnished(vec3(1.), uText < 2.5 ? sun : room, vec3(0.), rough, view, skin.z, dip, ray, 0.);
    gl_FragColor = vec4(uText > 4.5 ? vec3(step(5.5, uText)) : sqrt((uText > 3.5 ? bare : lit) * .5), 1.);
  }
}
\`;

/** The rings of a planet`
    ],
    ['uniform sampler2D uWas,', 'uniform float uText;\nuniform sampler2D uWas,']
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
      if (!text.includes(from)) throw new Error(`${file} changed: scripts/lib/stillStudio.mjs looks for "${from.slice(0, 70)}"`);
      text = text.replace(from, () => to);
    }
    return text;
  }
};

/** Serves the site with an open engine and opens it in a browser. */
export async function openStudio({ port = 5690, cacheDir = 'node_modules/.vite-still' } = {}) {
  const server = await createServer({ cacheDir, plugins: [opened], logLevel: 'warn', server: { port, strictPort: false, hmr: false, fs: { strict: false } } });
  await server.listen();
  const url = server.resolvedUrls?.local[0] ?? '';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    sessionStorage.setItem('fm-entry', '1');
    for (const kind of ['reduced', 'still', 'stopped']) sessionStorage.setItem(`fm-notice-${kind}`, '1');
    localStorage.setItem('fm-lang', 'pt');
    Object.assign(globalThis, { asleep: true });
    performance.setResourceTimingBufferSize(9999);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(600_000);
  page.on('pageerror', error => console.log('page error:', error.message.slice(0, 300)));
  page.on('console', message => message.type() === 'error' && console.log('console:', message.text().slice(0, 600)));
  await page.goto(`${url}?3d`, { waitUntil: 'commit' });
  await page.waitForFunction(() => !document.getElementById('plate'), null, { polling: 500 });
  return {
    page,
    /** The page in another window and place, with everything posed and nothing moving. */
    async go(width, height, hash) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async to => {
        if (location.hash !== to) location.hash = to;
        await new Promise(resolve => setTimeout(resolve, 60));
        window.dispatchEvent(new Event('resize'));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, hash);
    },
    /** Waits for the last file to come, and for what it brings to come up. */
    quiet: () =>
      page.evaluate(async () => {
        const files = () => performance.getEntriesByType('resource').length;
        for (let same = 0, before = files(); same < 12; ) {
          inside.draw(0.05);
          await new Promise(resolve => setTimeout(resolve, 60));
          same = files() === before ? same + 1 : 0;
          before = files();
        }
      }),
    close: () => browser.close().then(() => server.close())
  };
}
