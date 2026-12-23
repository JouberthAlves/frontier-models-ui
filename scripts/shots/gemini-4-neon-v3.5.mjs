// Costa Dorada GP (Gemini 4 Neon). window.__RACING_API__ holds the hooks of the game's own checks.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'gemini-4-neon-v3.5',
  path: '/index.html',
  ready: () => Boolean(window.__RACING_API__) && window.__RACING_API__.getScreen() === 'menu',
  // poseSweepAtS() is the call that took the archive's photos. The race ran for some frames before each of them
  // and the car got a little ahead of the camera: the same here, drawing only the last frame.
  // The opponents have no switch: a pose of the other half of the circuit leaves all of them there.
  photo: metres => {
    const far = metres < 1500 ? 's6' : 's4';
    const { game, poseForShot, poseSweepAtS } = window.__RACING_API__;
    game.pipeline.render = () => {};
    if (window.opponentsAt !== far) poseForShot(far);
    window.opponentsAt = far;
    poseSweepAtS(metres, 'high');
    window.shots.step(3, 16);
    delete game.pipeline.render;
    window.shots.step(1, 16);
    return window.shots.grab('#game-canvas');
  },
  // The build keeps the game to itself: the hooks get a handle to it.
  patch: { file: '**/app.js', edit: text => text.replace('__RACING_API__={', '__RACING_API__={game:this,') },
  free: ({ pos, look, fov }) => {
    const { game, poseForShot } = window.__RACING_API__;
    poseForShot('s6');
    const at = game.pipeline.camera.position;
    game.staticCameraOverride = { pos: at.clone().set(...pos), look: at.clone().set(...look), fov };
    window.shots.step(2, 16);
    return window.shots.grab('#game-canvas');
  },
  covers: { village: { pos: [560, 95, 60], look: [700, 50, 260], fov: 60 } }
});
