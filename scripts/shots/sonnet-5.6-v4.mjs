// Costa Dourada (Sonnet 5.6). window.__game is the game; the photos repeat what its tools/verify/sweep.mjs did.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'sonnet-5.6-v4',
  path: '/index.html?quality=high&time=golden',
  boot: [320, 180],
  ready: () => window.__ready === true,
  prepare: () => {
    const g = window.__game;
    window.dispatchEvent(new Event('resize'));
    Object.assign(g.state, { manual: true, autopilot: true });
    g.game.startRace({ intro: false });
    g.race.phase = 'racing';
    // The numbers over the picture live in a canvas of their own, which is not photographed.
    window.place = metres => {
      g.state.freeCamera = false;
      // Same phase of the sea and of the leaves in every photo.
      g.game.time = g.stage.night.time.value = 100;
      g.teleport(metres, 0, 20);
      const rivals = g.race.entries.filter(e => !e.player);
      rivals.forEach((e, i) => e.car.place(g.world.track.wrapS(metres - 260 - i * 14), 0, 20));
      g.race.entries.forEach((e, i) => { g.fleet.rigs[i].group.visible = e.player; });
      g.race.player.autopilot.restart();
      g.state.skipRender = true;
      g.advance(9);
      g.fleet.particles.clear();
    };
    window.draw = () => {
      g.state.skipRender = false;
      // The shadows are placed by where the camera was in the frame before, and only the near ones are drawn in
      // every frame: with a single frame, both have to be told.
      g.stage.camera.updateMatrixWorld();
      g.stage.atmosphere.refit();
      g.stage.atmosphere.stale = 2;
      // Without a frame before it, the picture has no motion blur.
      g.stage.post.cut();
      g.advance(1);
      return window.shots.grab('#view');
    };
  },
  photo: metres => {
    window.place(metres);
    return window.draw();
  },
  // Offsets are [metres along the road, metres sideways from its middle (right is positive), metres above the ground].
  free: ({ s, from, to, fov, car }) => {
    const g = window.__game;
    window.place(s);
    g.fleet.rigs.forEach(rig => { rig.group.visible = false; });
    if (car) g.fleet.rigs[g.fleet.player].group.visible = true;
    const at = ([along, side, up]) => {
      const f = g.world.track.at(g.world.track.wrapS(s + along));
      const x = f.x + f.rx * side;
      const z = f.z + f.rz * side;
      return [x, (Math.abs(side) <= f.halfW + 1 ? f.y : g.world.terrain.height(x, z)) + up, z];
    };
    g.look(at(from), at(to), fov);
    return window.draw();
  },
  covers: { front: { s: 560, from: [40, -80, 14], to: [-90, 10, 6], fov: 36 } }
});
