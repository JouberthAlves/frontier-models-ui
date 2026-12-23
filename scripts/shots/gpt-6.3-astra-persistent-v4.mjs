// Cala d'Oro (GPT-6.3 Astra Persistent). The game calls window.__ALBA_TEST__(game) when it is ready, for its own
// checks. The checks were not in the build, so the placement of the car is repeated here from scripts/poses.js.
/* global window, innerWidth, innerHeight */
import { run } from './lib.mjs';

await run({
  id: 'gpt-6.3-astra-persistent-v4',
  path: '/index.html',
  // Its warm-up draws the whole circuit in every quality and time of day.
  boot: [320, 180],
  init: () => {
    window.__ALBA_TEST__ = game => {
      game.manual = true;
      window.app = game;
    };
  },
  ready: () => Boolean(window.app),
  prepare: () => {
    const { app: g } = window;
    const STEP = 1 / 120;
    const { w } = g;
    const r = w.r;
    // The occlusion pass works at half size, so it reads the depth exactly between two texels and, without a video
    // card, the rounding picks one or the other by rows: faint bands on the sea and the road. A quarter of a pixel
    // to the side settles which one.
    const [occlusion] = g.pipe.screen.passes;
    const read = 'texture2D(zBuffer,t)';
    if (!occlusion.fragmentShader.includes(read)) throw new Error('occlusion shader changed');
    occlusion.fragmentShader = occlusion.fragmentShader.replace(read, 'texture2D(zBuffer,t+pixel*.25)');
    occlusion.needsUpdate = true;
    Object.assign(g.config, { type: 0, livery: 0, difficulty: 1, laps: 3 });
    g.pipe.size(innerWidth, innerHeight);
    g.command('start');
    g.state('race');
    g.acc = STEP * 0.999;
    // The four wheels on the road, as contact() in the game's src/drive.js.
    const settle = c => {
      const { x, z, h, m } = c;
      const wheels = [0, 1, 2, 3].map(i => ({ along: i > 1 ? -m.rear : m.front, side: i % 2 ? m.track : -m.track }));
      const ys = wheels.map(({ along, side }) => w.ray(x + Math.sin(h) * along + Math.cos(h) * side, z - Math.cos(h) * along + Math.sin(h) * side));
      const climb = (ys[0] + ys[1] - ys[2] - ys[3]) / (2 * (m.front + m.rear));
      const lean = (ys[1] + ys[3] - ys[0] - ys[2]) / (4 * m.track);
      c.grade = Math.atan(climb);
      c.bank = Math.atan(lean);
      c.y = (ys[0] + ys[1] + ys[2] + ys[3]) / 4 - (climb * (m.front - m.rear)) / 2;
      c.travel = wheels.map(({ along, side }, i) => Math.min(0.078, Math.max(-0.078, ys[i] - c.y - climb * along - lean * side)));
    };
    const place = (metres, car) => {
      const { race } = g;
      const me = race.me;
      const v = 31;
      race.turn = Math.round((metres / 31.75 + 3.56) / STEP);
      race.time = race.turn * STEP;
      g.time = 31.435 + metres / 51;
      const pose = r.pose(metres);
      Object.assign(me, w.ground(metres, 0), {
        side: 0, bank: 0, grade: 0, pitch: 0, travel: [0, 0, 0, 0], slip: 0, slide: 0, boost: 0, brake: 0, events: [], off: 0,
        v, spin: metres / 0.35, odo: metres, valid: metres, yaw: v * pose.k, steer: Math.atan(2.65 * pose.k), axis: Math.sign(pose.k) * 0.38,
        gear: 5, rpm: 5893, tank: 0.673, throttle: 0.69, roll: Math.min(0.047, Math.max(-0.047, 0.00289 * v * v * pose.k)), contacts: 0
      });
      settle(me);
      g.camState = {};
      g.shown.forEach((actor, i) => {
        actor.root.visible = i === 0 && car;
        actor.patch.visible = i === 0 && car;
      });
      g.shown[0].sync(me, w, false, false);
      g.trackCamera(me, 0.016, true);
      g.pipe.nightRig.update(g.shown);
    };
    // The second argument of render() is the speed blur, which only softens a still picture.
    const grab = () => {
      g.pipe.render(g.time, 0);
      return window.shots.grab('#game');
    };
    window.takeLap = metres => {
      place(metres, true);
      return grab();
    };
    window.takeView = ({ s, from, to, fov, car = false }) => {
      place(s, car);
      // Offsets are [metres along the road, metres sideways from its middle, metres above it].
      const at = ([along, side, up]) => {
        const p = r.pose(s + along, side);
        return [p.x, r.pose(s + along).y + up, p.z];
      };
      g.cam.position.set(...at(from));
      g.cam.lookAt(...at(to));
      g.cam.fov = fov;
      g.cam.updateProjectionMatrix();
      return grab();
    };
  },
  photo: metres => window.takeLap(metres),
  free: pose => window.takeView(pose),
  covers: {
    coast: { s: 330, from: [-70, -50, 16], to: [110, -16, 5], fov: 55 },
    village: { s: 1735, from: [-85, -50, 34], to: [20, 0, 8], fov: 46 }
  }
});
