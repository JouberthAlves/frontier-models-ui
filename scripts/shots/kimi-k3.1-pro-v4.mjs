// Circuito Costa Azzurra (Kimi K3.1 Pro). The archive has the source and no build, so this file bundles it first,
// with esbuild and the three.js of this site: the game asked for three 0.156.1 and three-csm 4.2.1, which are not here.
// Three differences between the versions change the picture and are undone below: the shape of the shadow splits
// callback, who scales the light of the sky on each material, and the normal of the varnish. With the versions the
// game was made with, that normal is empty and the cars look silver, whatever their colour. The archive's photos
// and video have silver cars, so these do too.
/* global window */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { parseArgs, run } from './lib.mjs';

const args = parseArgs();
const source = resolve(args.src);
const build = resolve(args.out, '..', 'kimi-build');
const three = dirname(dirname(createRequire(import.meta.url).resolve('three')));

const csm = `
import { ShaderChunk } from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
export default class extends CSM {
  constructor(options) {
    const { customSplitsCallback: splits } = options;
    super({ ...options, customSplitsCallback: (n, near, far, breaks) => breaks.push(...splits(n, near, far)) });
    ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace('geometryClearcoatNormal = clearcoatNormal;', '');
  }
}`;

async function bundle() {
  const { build: esbuild } = await import('esbuild');
  mkdirSync(join(build, 'assets'), { recursive: true });
  await esbuild({
    entryPoints: [join(source, 'src/main.js')],
    outfile: join(build, 'game.js'),
    bundle: true,
    format: 'esm',
    target: 'es2022',
    logLevel: 'warning',
    plugins: [{
      name: 'versions',
      setup(b) {
        b.onResolve({ filter: /^three$/ }, () => ({ path: join(three, 'build/three.module.js') }));
        b.onResolve({ filter: /^three\/addons\// }, ({ path }) => ({ path: join(three, 'examples/jsm', path.slice(13)) }));
        b.onResolve({ filter: /^three-csm$/ }, () => ({ path: 'three-csm', namespace: 'shim' }));
        b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({ contents: csm, resolveDir: source }));
      }
    }]
  });
  for (const folder of ['assets', 'public/assets']) cpSync(join(source, folder), join(build, 'assets'), { recursive: true });
  cpSync(join(source, 'track.json'), join(build, 'track.json'));
  cpSync(join(source, 'src/styles.css'), join(build, 'styles.css'));
  writeFileSync(join(build, 'index.html'), readFileSync(join(source, 'index.html'), 'utf8')
    .replace('/src/styles.css', 'styles.css')
    .replace('/src/main.js', 'game.js'));
}

await bundle();
process.argv[process.argv.indexOf('--src') + 1] = build;

await run({
  id: 'kimi-k3.1-pro-v4',
  path: '/index.html',
  ready: () => Boolean(window.racingDebug?.ready),
  prepare: () => {
    const { racingDebug: d } = window;
    d.setLighting('Golden Hour');
    d.setQuality('High');
    // Up to r162 a material's envMapIntensity also scaled the sky of the scene; now only its own envMap.
    d.scene.traverse(({ material }) => {
      for (const m of [material].flat()) if (m?.isMeshStandardMaterial && !m.envMap) m.envMap = d.scene.environment;
    });
    // The calls that took the archive's photos: chase camera, golden hour, car stopped in the middle of the road.
    const place = (metres, car) => {
      d.setRenderEnabled(false);
      d.resetCar(metres, 0);
      d.setCameraMode('chase');
      d.pipeline.camera.fov = 65;
      d.ui.setScreen('debug');
      d.step(0);
      d.carVisuals.forEach((visual, i) => { visual.visible = i === 0 && car; });
      d.setRenderEnabled(true);
    };
    window.takeLap = metres => {
      place(metres, true);
      d.step(0);
      return window.shots.grab('#app > canvas');
    };
    window.takeView = ({ s, from, to, fov, car = false }) => {
      place(s, car);
      // Offsets are [metres along the road, metres sideways from its middle, metres above it]. The game's own
      // `right` points to the left of the road.
      const at = ([along, side, up]) => {
        const f = d.world.track.frameAt(s + along);
        return f.position.clone().addScaledVector(f.right, -side).setY(f.position.y + up);
      };
      d.setCameraMode('static');
      const { camera } = d.pipeline;
      camera.position.copy(at(from));
      camera.lookAt(at(to));
      camera.fov = fov;
      camera.updateProjectionMatrix();
      d.step(0);
      return window.shots.grab('#app > canvas');
    };
  },
  photo: metres => window.takeLap(metres),
  free: pose => window.takeView(pose),
  covers: {
    woods: { s: 2960, from: [-60, 8, 12], to: [60, 14, 1], fov: 55 },
    promenade: { s: 120, from: [-60, -25, 14], to: [80, 40, -2], fov: 50 }
  }
});
