// Can the work of the models be seen well, wherever the light is? Every photo and every planet of the site, as the
// visitor sees it, against the file it comes from:
//
//   node scripts/audit/photos.mjs                        builds the site and looks at everything, in the usual lights
//   node scripts/audit/photos.mjs --only race,racing     some of: home, race, compare, racing, circuit, prompts, archive, hand, globe, planet
//   node scripts/audit/photos.mjs --still                what a visitor without a GPU gets: papers that the page draws
//   node scripts/audit/photos.mjs --lights all           also the corners and the lights in between
//   node scripts/audit/photos.mjs --at "20,45 50,30"     or these: degrees around the table and over it
//   node scripts/audit/photos.mjs --only race --pictures 2/s13,0/6     large prints: place of the game / photo or scene
//   node scripts/audit/photos.mjs --window 844x340 --dpr 2 --dist <built folder> --out <folder> --shots
//
// For each one: lightness (L* of CIELAB, over the one of the file: under 0.8 is a finding), contrast, colour cast,
// sharpness at the same size, the darkest twelfth of it, how much a reflection lifts its blacks, and the cream of its
// margin. One line per finding on the way, and everything in a JSON file in <out>. Without a GPU a picture takes a second
// or two.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../shots/lib.mjs';
import { buildSite, openSite } from './site.mjs';
import { ballAgainst, compare, creamOf } from './photoMeasure.mjs';

const args = parseArgs();
const OUT = String(args.out ?? 'node_modules/.audit');
const DIST = String(args.dist ?? join(OUT, 'dist'));
const [width, height] = String(args.window ?? '1536x730').split('x').map(Number);
const dpr = Number(args.dpr ?? 1);
const pictures = args.pictures && String(args.pictures).split(',');
const only = args.still ? ['still'] : args.only ? String(args.only).split(',') : ['home', 'race', 'compare', 'racing', 'circuit', 'prompts', 'archive', 'hand', 'globe', 'planet'];
const tag = String(args.tag ?? `${width}x${height}@${dpr}`);

/** Degrees around the table and over it. The studio keeps the lamp inside what the hand can reach. */
const LIGHTS = { rest: [-40, 45], left: [-88, 45], right: [50, 45], low: [-40, 30], high: [-40, 70] };
const MORE = { 'left-low': [-88, 30], 'left-high': [-88, 70], 'right-high': [50, 70], 'front-low': [0, 30], front: [0, 45], 'side-low': [-65, 30], side: [-65, 45] };
const AT = Object.fromEntries((args.at ? String(args.at).split(' ') : []).map(at => [at, at.split(',').map(Number)]));
const lights = Object.entries(args.at ? AT : args.lights === 'all' ? { ...LIGHTS, ...MORE } : LIGHTS).filter(([name]) => !args.light || String(args.light).split(',').includes(name));

const LEAST = { light: 0.8, contrast: 0.6, sharp: 0.6, worst: 0.55, cast: 9, veil: 9, burnt: 0.12, paper: 75 };
const { runs } = JSON.parse(await readFile('src/data/archive.json', 'utf8'));
const arena = name => runs.filter(run => run.benchmark === name && run.category === 'current').sort((a, b) => a.order - b.order).map(({ id }) => id);
const [games, authors] = [arena('racing'), arena('orbitarium')];
const older = runs.filter(run => run.category !== 'current').sort((a, b) => Number(b.thumb ?? false) - Number(a.thumb ?? false));
const BODIES = ['earth', 'moon', 'mars', 'jupiter', 'saturn'];
/** Of the 40 photos of a lap, spread over it; the darkest and the brightest of each game are added. */
const LAP = [0, 7, 13, 19, 26, 33];
const SCENES = [8, 13, 14, 15];

await mkdir(OUT, { recursive: true });
if (!args.dist) await buildSite(resolve(DIST));
const started = Date.now();
const say = text => console.log(`${((Date.now() - started) / 1000).toFixed(0)}s ${text}`);
const { page, close } = await openSite(DIST, { width, height, dpr, still: Boolean(args.still) });
await page.addScriptTag({ path: 'scripts/audit/photoPage.js' });
const rows = [];

const quiet = () => page.evaluate(() => window.audit.quiet());
const choose = (name, ...values) => page.evaluate(([what, list]) => window.choices[what](...list), [name, values]);
const ask = (name, ...values) => page.evaluate(([what, list]) => window.audit[what](...list), [name, values]);
const lightTo = name => ask('light', ...(LIGHTS[name] ?? MORE[name] ?? AT[name]));

async function take(name) {
  const picture = await page.screenshot();
  if (args.shots) await writeFile(join(OUT, `${name}.png`), picture);
  await ask('take', picture.toString('base64'));
}
async function keep(name) {
  if (!args.shots) return;
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}
const save = () => writeFile(join(OUT, `photos-${tag}-${only.join('-')}.json`), JSON.stringify(rows));
function note(row) {
  rows.push({ window: tag, ...row });
  if (rows.length % 40 === 0) void save();
  const wrong = [];
  if (row.light < LEAST.light) wrong.push(`lightness ${row.light}`);
  if (row.contrast < LEAST.contrast) wrong.push(`contrast ${row.contrast}`);
  if (row.sharp < LEAST.sharp) wrong.push(`sharpness ${row.sharp}`);
  if (row.worst < LEAST.worst) wrong.push(`darkest part ${row.worst}`);
  if (row.veil > LEAST.veil) wrong.push(`blacks lifted by ${row.veil}`);
  if (row.burnt > LEAST.burnt) wrong.push(`plain white over ${row.burnt} of it`);
  if (row.cast && Math.hypot(...row.cast) > LEAST.cast) wrong.push(`cast ${row.cast}`);
  if (wrong.length) say(`${row.what} ${row.of} ${row.lamp}: ${wrong.join(', ')}`);
}

/** A photo of the picture against its file. */
async function photo(what, of, lamp, patch, file) {
  const { cream, corners } = patch;
  note({ what, of, lamp, ...(await compare(patch, join(DIST, file))), paper: creamOf(cream), wide: patch.w, share: Number(patch.share.toFixed(2)), corners });
}
const lapFile = (game, n) => `laps/${games[game]}/${n}.webp`;

/** Mean lightness of a small copy, to find the darkest and the brightest photo of a lap. */
async function extremes(game) {
  const means = await Promise.all(
    Array.from({ length: 40 }, async (_, n) => {
      const { channels } = await sharp(join(DIST, lapFile(game, n))).resize(32, 18).stats();
      return channels[0].mean * 0.3 + channels[1].mean * 0.6 + channels[2].mean * 0.1;
    })
  );
  return [means.indexOf(Math.min(...means)), means.indexOf(Math.max(...means))];
}

const VISITS = {
  async home() {
    await choose('go', 'home');
    await quiet();
    for (const [lamp] of lights) {
      await lightTo(lamp);
      await ask('draw');
      await keep(`home-${lamp}`);
      for (const patch of await ask('rings', 24)) await photo('home', `${games[patch.game]}/${patch.photo}`, lamp, patch, lapFile(patch.game, patch.photo));
    }
  },
  async race() {
    for (const [game, id] of games.entries()) {
      const asked = pictures?.filter(one => one.startsWith(`${game}/`)).map(one => one.split('/')[1]);
      if (asked?.length === 0) continue;
      await choose('openGame', game);
      const lap = [...new Set([...(await extremes(game)), ...LAP])].slice(0, args.fast ? 2 : 8).map(String);
      const { scenes } = runs.find(run => run.id === id);
      const fixed = SCENES.filter(n => scenes.some(scene => scene.n === n)).map(n => `s${n}`);
      for (const name of asked ?? [...lap, ...fixed]) {
        const scene = name.startsWith('s') ? Number(name.slice(1)) : null;
        await choose('setScene', scene);
        if (scene === null) await ask('turn', Number(name));
        await quiet();
        for (const [lamp] of lights) {
          await lightTo(lamp);
          await ask('draw');
          await keep(`race-${game}-${name}-${lamp}`);
          for (const patch of await ask('prints')) await photo('race', `${id}/${name}`, lamp, patch, scene ? `scenes/${id}/s${scene}-1920.webp` : lapFile(game, Number(name)));
        }
      }
    }
  },
  async compare() {
    for (const [game, other] of [[0, 1], [2, 3], [4, 5], [6, 0]]) {
      await choose('openGame', game);
      await choose('compareWith', other);
      await ask('turn', 5 * game + 3);
      await quiet();
      for (const [lamp] of lights) {
        await lightTo(lamp);
        await ask('draw');
        await keep(`compare-${game}-${other}-${lamp}`);
        for (const patch of await ask('prints')) {
          const own = [game, other][patch.index];
          await photo('compare', `${games[own]} ${patch.index ? 'right' : 'left'}`, lamp, patch, lapFile(own, 5 * game + 3));
        }
      }
    }
  },
  async racing() {
    for (const game of args.fast ? [0, 6] : games.keys()) {
      await choose('go', 'racing');
      await choose('electGame', game);
      await ask('turn', 6 * game);
      await quiet();
      for (const [lamp] of lights) {
        await lightTo(lamp);
        await ask('draw');
        await keep(`racing-${game}-${lamp}`);
        for (const patch of await ask('rings', 30, 8)) {
          const row = patch.game === game ? 'elected' : 'row';
          await photo(`racing ${row}`, `${games[patch.game]}/${patch.photo} at ${patch.slot}`, lamp, patch, lapFile(patch.game, patch.photo));
        }
      }
    }
  },
  /** The page draws this one: no lamp on it. */
  async circuit() {
    await choose('go', 'racing');
    for (const game of games.keys()) {
      await choose('electGame', game);
      await quiet();
      await page.waitForTimeout(700);
      await take(`circuit-${game}`);
      const patch = await ask('circuit');
      await photo('circuit', games[game], 'page', patch, new URL(patch.href, 'http://site').pathname);
    }
  },
  async prompts() {
    await choose('go', 'prompts');
    await quiet();
    for (const [lamp] of lights) {
      await lightTo(lamp);
      await ask('draw');
      await keep(`prompts-${lamp}`);
      const paper = creamOf(await ask('sheet'));
      if (paper.least < LEAST.paper) say(`prompts ${lamp}: the paper goes down to L* ${paper.least}`);
      rows.push({ window: tag, what: 'prompts', of: 'sheet', lamp, paper });
    }
  },
  async archive() {
    await choose('go', 'archive');
    await quiet();
    for (const [lamp] of lights) {
      await lightTo(lamp);
      await ask('draw');
      await keep(`archive-${lamp}`);
      for (const patch of await ask('older')) await photo('archive', older[patch.index].id, lamp, patch, `thumbs/${older[patch.index].id}-small.webp`);
    }
  },
  async hand() {
    const picked = older.filter(({ thumb }) => thumb);
    for (const run of args.fast ? picked.slice(0, 2) : picked) {
      await choose('go', 'archive');
      await choose('pickOlder', run.key);
      await quiet();
      for (const [lamp] of lights) {
        await lightTo(lamp);
        await ask('draw');
        await keep(`hand-${run.id}-${lamp}`);
        for (const patch of await ask('older')) if (patch.near > 0.9) await photo('hand', run.id, lamp, patch, `thumbs/${run.id}.webp`);
      }
    }
    await choose('pickOlder', null);
  },
  /** The photos under everything come from this engine, in the light of the start: here only what is laid on them. */
  async still() {
    const settle = () => page.waitForLoadState('networkidle').then(() => page.waitForTimeout(1200));
    const look = async (what, name, selector) => {
      await settle();
      await take(`still-${name}`);
      for (const patch of await ask('pictures', selector)) await photo(what, `${patch.src.replace(/^\//, '')} ${patch.corners[0]}`, 'page', patch, patch.src);
    };
    for (const game of args.fast ? [0] : games.keys()) {
      await choose('go', 'racing');
      await choose('electGame', game);
      await look('still racing', `racing-${game}`, '.still__print:not([hidden]) img');
      await choose('openGame', game);
      await look('still race', `race-${game}`, '.still__held:last-child img:last-child');
    }
    await choose('compareWith', 0);
    await look('still compare', 'compare', '.still__held:last-child img:last-child');
    await choose('go', 'archive');
    await look('still archive', 'archive', '.print img');
    for (const run of older.filter(({ thumb }) => thumb).slice(0, args.fast ? 2 : 99)) {
      await choose('pickOlder', run.key);
      await look('still hand', `hand-${run.id}`, '.picked > img');
    }
  },
  async globe() {
    for (const [author, id] of authors.entries()) {
      await choose('go', 'orbitarium');
      await choose('setAuthor', author);
      await ask('face', author);
      await quiet();
      for (const [lamp] of lights) {
        await lightTo(lamp);
        await ask('draw');
        await keep(`globe-${author}-${lamp}`);
        if (!author) for (const patch of await ask('rings', 40)) await photo('rings on the table', `${games[patch.game]}/${patch.photo}`, lamp, patch, lapFile(patch.game, patch.photo));
        note({ what: 'globe', of: id, lamp, ...(await ballAgainst(await ask('ball'), [join(DIST, 'globe/earth-2048.webp')], { wedge: true })) });
      }
    }
  },
  async planet() {
    for (const [author, id] of authors.entries()) for (const body of args.fast ? ['earth'] : BODIES) {
      await choose('openAuthor', author);
      await choose('setBody', body);
      await quiet();
      for (const [lamp] of lights) {
        await lightTo(lamp);
        await ask('draw');
        await keep(`planet-${author}-${body}-${lamp}`);
        note({ what: 'planet', of: `${id} ${body}`, lamp, ...(await ballAgainst(await ask('ball'), [join(DIST, `planets/${id}/${body}-map-2048.webp`)])) });
      }
    }
  }
};

for (const name of only) {
  await VISITS[name]();
  await save();
  say(`${name}: ${rows.length} measured`);
}
await close();
