// Costa Dourada (Opus 5.5). window.__game.harness holds the hooks of the game's own checks.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'opus-5.5-v3.4',
  path: '/index.html?test&quality=alta',
  ready: () => Boolean(window.__game?.ready),
  prepare: () => {
    const game = window.__game;
    game.harness.quickRace({ laps: 3, difficulty: 'normal', spec: 'gt', livery: 0 });
    game.harness.goNow();
    game.setAutopilot(true);
    // The opponents have no switch: taken out of the picture. Physics runs without drawing.
    const views = game._updateCarViews.bind(game);
    game._updateCarViews = alpha => {
      views(alpha);
      for (const view of game.carViews.slice(1)) view.root.visible = view.contact.visible = false;
    };
    const draw = game.R.render.bind(game.R);
    game.draws = true;
    game.R.render = (...args) => game.draws && draw(...args);
  },
  // Same as harness.sweepAt(): the car enters 18 m before the mark and drives for a third of a second.
  photo: metres => {
    const game = window.__game;
    const { harness } = game;
    const line = game.world.racingLine;
    const from = metres - 18;
    game.sim.cars.forEach((_, i) => i && harness.place(i, metres + game.world.track.length / 2 + i * 15, 0, 20));
    harness.place(0, from, line.offsetAt(from) * 0.6, Math.min(30, line.speedAt(metres) * 0.8));
    game.draws = false;
    window.shots.step(40, 1000 / 120);
    game.particles.clear();
    game.draws = true;
    game.R.post.snapExposure();
    window.shots.step(3, 7);
    return window.shots.grab('#gl');
  },
  free: ({ pos, look, fov }) => {
    const game = window.__game;
    game.setCam(...pos, ...look, fov);
    game.scatterR.field.distScale = 3;
    window.shots.step(2, 7);
    game.R.post.snapExposure();
    window.shots.step(3, 7);
    return window.shots.grab('#gl');
  },
  covers: { coast: { pos: [-300, 40, 180], look: [200, 26, 122], fov: 30 } }
});
