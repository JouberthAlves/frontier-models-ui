// Porto Lume (GPT-6.3 Astra Max). ?dev exposes window.dev, the hooks of the game's own checks; &still stops its clock.
/* global window */
import { run } from './lib.mjs';

await run({
  id: 'gpt-6.3-astra-max-v4',
  path: '/index.html?dev&still',
  ready: () => Boolean(window.dev),
  prepare: () => {
    const { dev } = window;
    const { pipe, cam, t } = dev.live;
    // Placing the car draws it too: only the last drawing counts, and without the radial speed blur (the
    // argument of show), which only softens a still picture.
    const { show } = pipe;
    pipe.show = () => {};
    const grab = () => {
      show(0);
      return window.shots.grab('body > canvas:not(#hud)');
    };
    const place = metres => {
      // shot(1, …) is the call that took the archive's photos: chase camera, 27 m/s, golden hour.
      dev.shot(1, false, metres, false);
      const { cars } = dev.live.r.state;
      for (let i = 1; i < cars.length; i += 1) cars[i].x += 1e5;
      dev.compose(1);
    };
    window.takeLap = metres => {
      place(metres);
      return grab();
    };
    window.takeView = ({ s, from, to, fov, car = false }) => {
      place(s);
      if (!car) for (const model of dev.live.models) model.car.visible = false;
      // Offsets are [metres along the road, metres sideways from its middle (right is positive), metres above it].
      const at = ([along, side, up]) => {
        const p = t.at(s + along, side);
        return [p.x, t.at(s + along, 0).y + up, p.z];
      };
      cam.position.set(...at(from));
      cam.lookAt(...at(to));
      cam.fov = fov;
      cam.updateProjectionMatrix();
      for (const section of dev.live.props.sections) section.visible = true;
      return grab();
    };
  },
  photo: metres => window.takeLap(metres),
  free: pose => window.takeView(pose),
  covers: {
    lighthouse: { s: 1340, from: [-70, 40, 20], to: [4, -26, 7], fov: 50 },
    coast: { s: 350, from: [-40, 62, 22], to: [130, -6, 4], fov: 56 }
  }
});
