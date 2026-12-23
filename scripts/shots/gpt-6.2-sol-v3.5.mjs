// Cala di Vetra (GPT-6.2 Sol). ?verify exposes window.raceGate, the hooks of the game's own checks.
/* global window, document */
import { run } from './lib.mjs';

await run({
  id: 'gpt-6.2-sol-v3.5',
  path: '/index.html?verify',
  ready: () => document.documentElement.dataset.ready === 'true',
  // sweep() is the call that took the archive's photos: chase camera, 22 m/s, golden hour, drawn at once.
  // The opponents have no switch: a pose of the other half of the circuit leaves all of them there.
  photo: metres => {
    const far = metres < 1320 ? 'woods' : 'surface';
    if (window.opponentsAt !== far) window.raceGate.shot(far, false, 'high');
    window.opponentsAt = far;
    window.raceGate.sweep(metres, 'high');
    return window.shots.grab('canvas');
  },
  // The build keeps the camera to itself: raceGate gets a handle to it.
  patch: {
    file: '**/game-*.js',
    edit: text => {
      const cameras = /(\w+)\.overview\(\)/.exec(text)[1];
      return text.replace('window.raceGate={', `window.raceGate={cameras:${cameras},`);
    }
  },
  // The pose "hero" shows no interface and asks cameras.hero() where to stand.
  free: ({ pos, look, fov }) => {
    const { cameras } = window.raceGate;
    cameras.hero = () => {
      cameras.ready = false;
      cameras.camera.up.set(0, 1, 0);
      cameras.camera.position.set(...pos);
      cameras.camera.lookAt(...look);
      cameras.optics(fov, 0.12);
    };
    window.raceGate.shot('hero', false, 'high');
    return window.shots.grab('canvas');
  },
  covers: { village: { pos: [40, 85, -90], look: [-180, 50, -150], fov: 40 } }
});
