// Costa Dourada (Fable 5.2). window.__game is the game; the photos repeat what its tools/verify.mjs did.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'fable-5.2-v4',
  path: '/index.html?q=high',
  // The sun of the sky photo goes past what a half float holds. The graphics cards the game was made on stop at the
  // largest value; the software renderer goes to infinity and the bloom spreads it as black. So the light is kept
  // under the limit in the sky photo and at the entrance of each pass.
  patch: {
    file: '**/{src/render,vendor/postprocessing/index}.js',
    edit: text => {
      const sane = 'vec4 sane(vec4 c) { return vec4(c.r >= 0.0 ? min(c.r, 6e4) : 0.0, c.g >= 0.0 ? min(c.g, 6e4) : 0.0, c.b >= 0.0 ? min(c.b, 6e4) : 0.0, 1.0); }';
      const changes = text.includes('class Gfx') ? [
        ['MODES[k].sun = findSun(t);', ''],
        ['t.mapping =', 'MODES[k].sun = findSun(t); { const d = t.image.data; for (let i = 0; i < d.length; i++) if (d[i] > 6e4) d[i] = 6e4; } t.mapping ='],
        ['void mainImage(', `${sane}\nvoid mainImage(`],
        ['vec4 acc = inputColor;', 'vec4 acc = sane(inputColor);'],
        ['acc += texture2D(inputBuffer, suv) * w;', 'acc += sane(texture2D(inputBuffer, suv)) * w;'],
        ['outputColor = acc / wsum;', 'outputColor = sane(acc / wsum);']
      ] : [
        ['varying vec2 vUv;void main(){vec4 texel=texture2D(inputBuffer,vUv);float l=luminance(texel.rgb);', `varying vec2 vUv;${sane}void main(){vec4 texel=sane(texture2D(inputBuffer,vUv));float l=luminance(texel.rgb);`],
        ['FRAGMENT_HEAD void main(){', `${sane.replace('sane', 'saneInput')}FRAGMENT_HEAD void main(){`],
        ['vec4 color0=texture2D(inputBuffer,UV);', 'vec4 color0=saneInput(texture2D(inputBuffer,UV));']
      ];
      return changes.reduce((code, [from, to]) => {
        if (!code.includes(from)) throw new Error(`not in the game: ${from}`);
        return code.replace(from, to);
      }, text);
    }
  },
  ready: () => Boolean(window.__game?.ready),
  prepare: async () => {
    const { G } = window.__game;
    G.forceAutopilot = true;
    await G.startRace({ sel: { car: 'gt', livery: 0, laps: 3, difficulty: 'normal', mode: 'golden' }, autopilot: true, skipIntro: true });
    G.timeScale = 0;
    // The opponents have no switch: taken out of the picture and of its shadows.
    G.cullCars = () => {
      for (const view of G.views) view.root.visible = view.isPlayer;
    };
  },
  photo: metres => {
    const { G, T } = window.__game;
    G.race.player.car.place(Math.round(metres / T.ds), 0, 0);
    for (const view of G.views) view.update(1, 0.2, view.isPlayer);
    G.rig.snap();
    // The camera looks for the road around the place of the photo before this one: too far for it to find.
    G.rig.hint = -1;
    G.camOverride = null;
    // The far shadow cascades take turns: three frames refresh them all and end the motion blur of the jump.
    window.shots.step(3, 16);
    return window.shots.grab('#view');
  },
  free: ({ pos, look, fov }) => {
    window.__game.G.camOverride = window.__game.pose.fixed(pos, look, fov);
    window.shots.step(5, 16);
    return window.shots.grab('#view');
  },
  covers: { cliff: { pos: [-640, 60, -330], look: [-560, 10, 60], fov: 50 } }
});
