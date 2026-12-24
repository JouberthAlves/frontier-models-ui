// Can everything that is written be read? Walks every state of the site, in many windows and with the lamp at its ends, takes
// the picture behind each line of text (the letters hidden, the studio kept) and measures it.
//
//   npm run build && npm run preview
//   node scripts/audit/text.mjs http://localhost:4173 --out audit [--windows 1536x730,390x664] [--lights start,left]
//        [--langs pt,en] [--states '^author'] [--random 40] [--quick] [--notice] [--photos]
//
//   --quick   draws the studio at 40% of its size: enough to find where to look, some eight times faster
//   --notice  the line at the foot stays open     --photos  the version without a GPU
//   --guide on, or ask: with the hints of the guide, or with its question
//   --drag    the lamp is moved with the mouse, by the table, and not with the keys
//   --motion  the studio travels as for most visitors: slower, and the same places at rest
//   --dpr 2   density of the screen: only the pictures that are kept are larger, the measures are the same
//
// Writes lines.jsonl (every line of text with a fault), a picture of each state that has one, and a summary to the screen.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { installAudit } from './textPage.mjs';
import { faultsOf, readPicture } from './textMeasure.mjs';
import { STATES } from './states.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'audit' },
    windows: { type: 'string', default: '1536x730,1366x625,1280x585,1180x700,1100x640,1024x700,1440x789,1920x945,2560x1300,390x664,375x553,412x780,820x1106,844x340' },
    lights: { type: 'string', default: 'start' },
    langs: { type: 'string', default: 'pt' },
    states: { type: 'string', default: '.' },
    random: { type: 'string' },
    seed: { type: 'string', default: '1' },
    quick: { type: 'boolean', default: false },
    notice: { type: 'boolean', default: false },
    photos: { type: 'boolean', default: false },
    guide: { type: 'string', default: '' },
    motion: { type: 'boolean', default: false },
    drag: { type: 'boolean', default: false },
    dpr: { type: 'string', default: '1' },
    every: { type: 'boolean', default: false },
    shots: { type: 'boolean', default: true }
  }
});
const address = positionals[0] ?? 'http://localhost:4173';
const list = text => text.split(',').filter(Boolean);
const many = (key, times = 24) => Array(times).fill(key);
const LIGHTS = {
  start: [],
  left: many('ArrowLeft'),
  right: many('ArrowRight'),
  low: many('ArrowDown'),
  high: many('ArrowUp'),
  leftlow: [...many('ArrowLeft'), ...many('ArrowDown')],
  lefthigh: [...many('ArrowLeft'), ...many('ArrowUp')],
  rightlow: [...many('ArrowRight'), ...many('ArrowDown')],
  righthigh: [...many('ArrowRight'), ...many('ArrowUp')]
};
/** The same with the hand: where it takes the shadow of the globe, in shares of the window. */
const DRAGS = { left: [0.5, 0], right: [-0.5, 0], low: [0.25, -0.45], high: [-0.2, 0.45], leftlow: [0.5, -0.3], lefthigh: [0.4, 0.4], rightlow: [-0.5, -0.4], righthigh: [-0.4, 0.3] };
/** Share of the full size at which the quick audit draws. */
const SMALL = 0.4;
/** ms without a new frame after which the picture is taken as done, and the longest wait for it. */
const QUIET = 130;
const LONGEST = 25000;

let seed = Number(options.seed);
/** The same numbers for the same seed. */
const chance = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const any = items => items[Math.floor(chance() * items.length)];

mkdirSync(options.out, { recursive: true });
const log = join(options.out, 'lines.jsonl');
writeFileSync(log, '');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const all = [];
let looked = 0;

async function open(lang) {
  // Reduced motion: no journeys, and the same places at rest.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: Number(options.dpr), reducedMotion: options.photos || options.motion ? 'no-preference' : 'reduce' });
  await context.addInitScript(({ lang, notice, small, guide }) => {
    localStorage.setItem('fm-lang', lang);
    if (guide !== 'ask') localStorage.setItem('fm-guide', '1');
    if (guide === 'on') sessionStorage.setItem('fm-guide-done', 'on');
    sessionStorage.setItem('fm-entry', '1');
    if (!notice) for (const kind of ['still', 'stopped', 'reduced']) sessionStorage.setItem(`fm-notice-${kind}`, '1');
    if (small) window.auditDensity = small;
  }, { lang, notice: options.notice, small: options.quick ? SMALL : 0, guide: options.guide });
  await context.addInitScript(installAudit);
  const page = await context.newPage();
  page.on('pageerror', error => console.log('PAGE ERROR', error.message));
  if (options.quick)
    await page.route(/\/assets\/studio-.*\.js/, async route => {
      const answer = await route.fetch();
      const code = await answer.text();
      const small = code.replace(/Math\.min\(Math\.max\(window\.devicePixelRatio\|\|1,[\w$]+\),2\)/, 'window.auditDensity');
      if (small === code) throw new Error('The density of the studio is no longer where --quick looks for it');
      await route.fulfill({ response: answer, body: small });
    });
  let pending = 0;
  page.on('request', () => pending++);
  for (const end of ['requestfinished', 'requestfailed']) page.on(end, () => pending--);
  const rest = async () => {
    const until = Date.now() + LONGEST;
    let calm = 0;
    await page.evaluate(() => window.audit.turn());
    while (Date.now() < until) {
      calm = pending <= 0 && (await page.evaluate(ms => window.audit.quiet(ms), QUIET)) ? calm + 1 : 0;
      if (calm === 2) return true;
      await page.waitForTimeout(40);
    }
    return false;
  };
  await page.goto(`${address}/${options.photos ? '' : '?3d'}`);
  await page.waitForFunction(() => !document.getElementById('plate') && document.querySelector('.home'), null, { timeout: 180000 });
  await rest();
  return { page, rest, context };
}

async function enter({ page, rest }, state) {
  await page.mouse.move(2, 2);
  // By way of the opening: whatever was open in the state before is closed.
  await page.evaluate(() => (location.hash = '#/'));
  await page.waitForTimeout(60);
  await page.evaluate(hash => (location.hash = hash), state.hash);
  await rest();
  for (const step of state.steps) {
    if (step.hover) continue;
    const problem = await page.evaluate(one => window.audit.step(one), step);
    if (problem) console.log(`${state.name}: ${problem}`);
    await rest();
  }
}

/** A point of the open table, where no text and no piece answers, with room for a drag. */
async function drag({ page, rest }, [across, down]) {
  const { width, height } = page.viewportSize();
  for (const [x, y] of [[0.5, 0.2], [0.42, 0.3], [0.5, 0.12], [0.94, 0.25], [0.4, 0.75], [0.96, 0.6], [0.3, 0.2], [0.5, 0.5], [0.04, 0.3], [0.97, 0.12], [0.5, 0.45], [0.03, 0.6]]) {
    const from = [Math.round(x * width), Math.round(y * height)];
    await page.mouse.move(...from);
    await rest();
    const open = await page.evaluate(([px, py]) => {
      const canvas = document.elementFromPoint(px, py);
      return canvas?.matches('.studio') && !canvas.classList.contains('is-over-piece');
    }, from);
    if (!open) continue;
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(...from);
      await page.mouse.down();
      for (const share of [0.3, 0.7, 1]) await page.mouse.move(from[0] + across * width * share, from[1] + down * height * share);
      await rest();
      await page.mouse.up();
    }
    await page.mouse.move(2, 2);
    await rest();
    return true;
  }
  console.log('no open table to drag');
  return false;
}

async function look({ page, rest }, state, where) {
  for (const step of state.steps) if (step.hover) await page.locator(step.hover).nth(step.at).hover({ force: true }).catch(() => {});
  // The guide speaks once nothing has moved for a while.
  if (options.guide) await page.waitForTimeout(2800);
  const still = await rest();
  looked++;
  const picture = async how => {
    await page.evaluate(paint => window.audit.paint(paint), how);
    return page.screenshot({ timeout: 60000, scale: 'css' });
  };
  // Before the letters change colour.
  const { found, tags, presses, spills } = await page.evaluate(() => {
    window.audit.paint('seen');
    return window.audit.pieces();
  });
  const hidden = await readPicture(await picture('hidden'));
  const marked = await readPicture(await picture('marked'));
  const faults = faultsOf({ hidden, marked, found, tags, presses });
  if (spills > 0) faults.push({ kind: 'page', text: '', where: 'page', worst: spills, much: spills });
  if (!still) faults.push({ kind: 'restless', text: '', where: 'page', worst: 0, much: 0 });
  const lamp = await page.evaluate(() => {
    window.audit.paint('seen');
    return document.querySelector('[data-piece="light"]')?.getAttribute('aria-valuetext') ?? '';
  });
  const name = `${state.name} ${where.window} ${where.light} ${where.lang}`.replaceAll(' ', '_');
  if (options.shots && (faults.length || options.every)) {
    await page.screenshot({ path: join(options.out, `${name}.jpg`), type: 'jpeg', quality: 86 });
  }
  await page.evaluate(() => window.audit.paint(''));
  for (const fault of faults) {
    const line = { ...fault, state: state.name, place: state.place, ...where, lamp, shot: `${name}.jpg` };
    all.push(line);
    appendFileSync(log, `${JSON.stringify(line)}\n`);
  }
}

const states = STATES.filter(({ name }) => new RegExp(options.states).test(name));
const sizeOf = text => {
  const [width, height] = text.split('x').map(Number);
  return { width, height };
};
for (const lang of list(options.langs)) {
  const visit = await open(lang);
  const { page } = visit;
  /** The lamp is not where it starts. */
  let moved = false;
  const see = async (state, window, light) => {
    await page.setViewportSize(sizeOf(window));
    if (!options.photos && (light !== 'start' || moved)) {
      moved = light !== 'start';
      await visit.rest();
      await page.evaluate(pushes => window.audit.light(pushes), options.drag ? [] : LIGHTS[light]);
      if (options.drag && DRAGS[light]) await drag(visit, DRAGS[light]);
    }
    await look(visit, state, { window, light, lang });
  };
  if (options.random) {
    for (let i = 0; i < Number(options.random); i++) {
      const upright = chance() < 0.3;
      const width = Math.round(upright ? 375 + chance() * 600 : 800 + chance() * 1200);
      const height = Math.round(upright ? width * (1.1 + chance() * 0.9) : Math.max(330, width * (0.38 + chance() * 0.45)));
      const state = any(states);
      await enter(visit, state);
      await see(state, `${width}x${height}`, any(Object.keys(LIGHTS)));
    }
  } else
    for (const state of states) {
      await enter(visit, state);
      for (const window of list(options.windows)) for (const light of list(options.lights)) await see(state, window, light);
    }
  await visit.context.close();
}
await browser.close();

/* ---------- the families, worst first ---------- */
const families = new Map();
for (const line of all) {
  const key = `${line.kind} | ${line.place} | ${line.where}${line.with ? ` x ${line.with}` : ''}`;
  const family = families.get(key) ?? { key, times: 0, worst: line };
  family.times++;
  if (line.much > family.worst.much) family.worst = line;
  families.set(key, family);
}
console.log(`${looked} pictures, ${all.length} faults`);
for (const { key, times, worst } of [...families.values()].sort((a, b) => b.worst.much - a.worst.much))
  console.log(`${key} | ${times} | worst ${JSON.stringify(worst.worst)} "${worst.text}" in ${worst.shot}`);
