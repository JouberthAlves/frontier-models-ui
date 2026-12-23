// Prints for Arquivo of the racing games that left no picture of the track, or none in good light.
//
//   node scripts/shots/early.mjs <runId> --src <copy of the game's source folder> --three <a folder of three 0.187>
//     --out <folder of the masters> [--size 2560x1440] [--publish]
//
// The game is bundled here with our own esbuild: its build files are never run. --publish turns the master into
// public/thumbs/<runId>.webp; after it, scripts/sync.mjs --only thumbs writes the small file.

import { build } from 'esbuild';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseArgs, run } from './lib.mjs';

// `reach` is the change in the main file that lets this script hold the game.
const GAMES = {
  'gpt-6.1-sol': {
    main: 'src/main.js',
    reach: code => `${code}\nglobalThis.game = app;`,
    path: '/index.html?harness=1&testcase=prints',
    ready: () => Boolean(window.__solsticeTest),
    prepare: () => {
      const { game } = window;
      game.prefs.quality = 'High';
      game.renderer.setQuality(game.prefs);
    },
    photo: async ({ setup, time }) => {
      // It waits for a frame, and they are held.
      const started = window.__solsticeTest.begin(setup);
      window.shots.step(1, 16);
      await started;
      window.game.sim.countdown = 0.01;
      // Its own test driver takes the car there. More than this in one go would wait for a frame too.
      for (let left = time; left > 0; left -= 8) await window.__solsticeTest.advance(Math.min(left, 8));
      window.shots.step(2, 40);
      return window.shots.grab('#world');
    },
    pose: { setup: { course: 'coastal', car: 'tern', weather: 0, daylight: 1 }, time: 26 }
  },
  'gpt-6-astra': {
    main: 'src/main.js',
    reach: code => `${code}\nglobalThis.game = { get world() { return world; } };`,
    path: '/index.html?harness=1&case=prints',
    ready: () => Boolean(window.__mareHarness),
    prepare: () => {
      const { world } = window.game;
      world.quality({ ...world.settings, quality: 'high' });
    },
    photo: ({ setup, time }) => {
      window.__mareHarness.start(setup);
      window.__mareHarness.advance(time);
      window.game.world.lastView = '';
      window.shots.step(2, 20);
      return window.shots.grab('#world');
    },
    pose: { setup: { mode: 'race', car: 'mare', weather: 'sunny', daylight: 'day' }, time: 23 }
  },
  'gemini-3.8-flash': {
    // Its road faces down and the game does not draw it: what is seen there is the sea under it, as whoever plays sees it.
    main: 'src/main.ts',
    style: 'src/ui/styles.css',
    reach: code => code.replace('  new GameApp();', '  globalThis.game = new GameApp();'),
    path: '/index.html',
    // It draws lots for its houses: the same ones every time, here.
    init: () => {
      let seed = 4;
      Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    },
    ready: () => Boolean(window.game),
    prepare: () => {},
    photo: ({ mode, course, car, light, at, side, others }) => {
      const { game } = window;
      game.startNewRace(mode, course, car, 'normal', 'sunny', light);
      const track = game.currentTrack;
      const place = (vehicle, metres, aside) => {
        const { position, rotation } = track.getSpawnTransform(0);
        const ahead = track.getTangentAtDistance(metres);
        const right = ahead.clone().cross(ahead.clone().set(0, 1, 0)).normalize();
        position.copy(track.getPointAtDistance(metres)).addScaledVector(right, aside);
        position.y += 0.4;
        rotation.setFromUnitVectors(ahead.clone().set(0, 0, -1), ahead);
        vehicle.reset(position, rotation);
      };
      place(game.playerCar, at, side);
      game.raceManager.aiControllers.forEach(({ vehicle }, i) => place(vehicle, at + (others[i]?.[0] ?? -60), others[i]?.[1] ?? 0));
      // The cars settle on their wheels.
      for (let i = 0; i < 6; i += 1) game.fixedPhysicsStep(1 / 60);
      game.chaseCamera.reset(game.playerCar);
      window.shots.step(2, 1);
      return window.shots.grab('#game-canvas');
    },
    pose: { mode: 'race', course: 'riviera_gp', car: 'riviera_spyder', light: 'daytime', at: 2950, side: 2, others: [[14, -3], [26, 2], [40, -2], [55, 3], [70, 0]] }
  },
  'gemini-3.8-v3.4': {
    main: 'src/main.js',
    assets: ['assets', 'track.json'],
    style: 'styles.css',
    reach: code => code,
    path: '/index.html',
    ready: () => window.isReady === true,
    prepare: () => window.gameApp.setupGrid(),
    photo: ({ at, side, speed, others }) => {
      const app = window.gameApp;
      const put = (car, metres, aside) => {
        car.spawnAt(metres, aside);
        car.velocity.set(0, 0, speed).applyQuaternion(car.quaternion);
      };
      put(app.playerPhysics, at, side);
      app.aiDrivers.forEach(({ physics }, i) => put(physics, at + (others[i]?.[0] ?? 900 + 40 * i), others[i]?.[1] ?? 0));
      app.cameraController.setMode('chase');
      app.cameraController.snap();
      // Its loop would move the camera again, so the light follows the car here.
      const { position } = app.playerPhysics;
      app.sunLight.position.copy(position).addScaledVector(position.clone().set(-0.85, 0.35, 0.4).normalize(), 250);
      app.sunLight.target.position.copy(position);
      app.sunLight.target.updateMatrixWorld();
      app.renderer.render(app.scene, app.camera);
      return window.shots.grab('#game-canvas');
    },
    pose: { at: 1900, side: -1.5, speed: 25, others: [[9, 2.4], [20, -1.8], [34, 2]] }
  }
};

const id = process.argv[2];
const game = GAMES[id];
if (!game) throw new Error(`Which game? ${Object.keys(GAMES).join(', ')}`);
const args = parseArgs(process.argv.slice(3));
const source = resolve(args.src);

async function bundle() {
  const folder = mkdtempSync(join(tmpdir(), 'fm-early-'));
  const main = join(source, game.main);
  await build({
    entryPoints: [main],
    outfile: join(folder, 'game.js'),
    bundle: true,
    format: 'esm',
    target: 'es2022',
    tsconfigRaw: {},
    // The test driver of the older games is only there in development.
    define: { 'import.meta.env.DEV': 'true' },
    alias: { three: resolve(args.three) },
    plugins: [{
      name: 'reach',
      setup: ({ onLoad }) => onLoad({ filter: /main\.[jt]s$/ }, ({ path }) => path === main ? { contents: game.reach(readFileSync(path, 'utf8')), loader: main.endsWith('ts') ? 'ts' : 'js' } : null)
    }]
  });
  if (game.style) cpSync(join(source, game.style), join(folder, 'game.css'));
  for (const name of game.assets ?? []) cpSync(join(source, name), join(folder, name), { recursive: true });
  const page = readFileSync(join(source, 'index.html'), 'utf8')
    .replace(/<link rel="stylesheet"[^>]*>/, '')
    .replace(/<script type="module"[^>]*><\/script>/, '<script type="module" src="./game.js"></script>')
    .replace('</head>', '<link rel="stylesheet" href="./game.css"></head>');
  writeFileSync(join(folder, 'index.html'), page);
  return folder;
}

await run({ ...game, id, folder: await bundle(), covers: { [id]: { fn: game.photo, arg: game.pose } } });

if (args.publish) {
  const thumbs = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/thumbs');
  mkdirSync(thumbs, { recursive: true });
  const { size } = await sharp(join(resolve(args.out), `cover-${id}.png`))
    .flatten({ background: '#000' })
    .resize(1600, 900, { fit: 'cover', kernel: 'lanczos3' })
    .webp({ quality: 88, effort: 6 })
    .toFile(join(thumbs, `${id}.webp`));
  console.log(`${id}: ${Math.round(size / 1000)} KB`);
}
