// Costa Brisa (Opus 5.6). window.app and window.game are the game; the photos repeat what its src/test/shots.ts did.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'opus-5.6-v4',
  path: '/index.html?quality=high&tod=golden',
  boot: [320, 180],
  ready: () => window.ready === true,
  prepare: () => {
    const { app, game } = window;
    game.manual = true;
    game.resize();
    // The contact shadows are computed at half size, so each point falls on the border of two pixels of the depth.
    // Graphics cards always pick the same one; the software renderer alternates, and the road gets bands.
    for (const material of [game.pipe.mAO, game.pipe.mBlur]) {
      const steady = material.fragmentShader.replace(/tDepth, (\w+),/g, 'tDepth, $1 + uPx * 0.05,');
      if (steady === material.fragmentShader) throw new Error('contact shadows: nothing to steady');
      material.fragmentShader = steady;
      material.needsUpdate = true;
    }
    // The tip of a sunshade can come out as not a number, which the bloom turns into a white flash: take the pixel beside.
    const { mResolve } = game.pipe;
    const read = 'vec4 c = textureLod( tColor, vUv, 0.0 );';
    if (!mResolve.fragmentShader.includes(read)) throw new Error('resolve shader changed');
    mResolve.fragmentShader = mResolve.fragmentShader.replace(read, `${read}
      for ( int i = 1; i < 5 && ! ( dot( c.rgb, vec3( 1.0 ) ) < 2000.0 ); i ++ ) c = textureLod( tColor, vUv + float( i ) * uPx * vec2( 1.0, -1.0 ), 0.0 );`);
    mResolve.needsUpdate = true;
    // The menu has six cars driven by the computer behind it. One car with the same driver is all a photo needs:
    // the coupe in red, at the pace of the archive's photos.
    const Driver = app.bg[0].constructor;
    app.hold = true;
    game.clearCars();
    game.addCar('coupe', 0, 0, 0);
    app.bg = [Driver.autopilot(game.physics, game.line, 0, 0.88)];
    window.draw = () => {
      // Paused, the game draws without moving the world and without motion blur. A cleared shadow map and a new
      // reflection around the car leave nothing of the photo before.
      game.paused = true;
      game.effects.reset();
      game.pipe.csm.staticDirty = true;
      game.refl.primed = false;
      game.pipe.cut();
      game.frame(1 / 60);
      game.frame(1 / 60);
      return window.shots.grab('#view');
    };
  },
  // The car enters 45 m before the mark, on the racing line, and drives to it with the camera behind, as in the
  // archive's photos. Only the last frame is drawn.
  photo: metres => {
    const { game } = window;
    const { physics, line, world } = game;
    const { length } = world.track;
    const from = metres - 45;
    game.freeCam = null;
    game.paused = false;
    game.models[0].chassis.visible = game.models[0].clear.visible = true;
    physics.spawn(0, from, line.offset(from), line.speed(from) * 0.88);
    physics.cars[0].nitro = 0;
    game.acc = 0;
    game.resetCamera();
    const left = () => ((metres - physics.state[0].s) % length + length) % length;
    for (let i = 0; i < 600 && left() < length / 2; i += 1) {
      for (let k = 0; k < 2; k += 1) {
        for (const drive of game.frameHook) drive(1 / 120);
        physics.step();
      }
      game.updateCamera(1 / 60);
    }
    return window.draw();
  },
  // Offsets are [metres along the road, metres sideways from its middle (right is positive), metres above the ground].
  free: ({ s, from, to, fov, car }) => {
    const { app, game } = window;
    const at = ([along, side, up]) => app.cams.at(s + along, side, up);
    game.models[0].chassis.visible = game.models[0].clear.visible = Boolean(car);
    // Wide views get the trees that are drawn near the car, with their shadows.
    const { flora } = game.view;
    const keep = { lodNear: flora.lodNear, lodFar: flora.lodFar };
    Object.assign(flora, { lodNear: 220, lodFar: 500 });
    game.freeCam = { pos: at(from), look: at(to), fov };
    const png = window.draw();
    Object.assign(flora, keep);
    game.freeCam = null;
    return png;
  },
  covers: { cliff: { s: 1012, from: [0, -6.4, 6.5], to: [-107, 0, -2], fov: 60 } }
});
