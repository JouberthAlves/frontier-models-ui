import { BackSide, Color, DirectionalLight, HemisphereLight, Mesh, PointLight, ShaderMaterial, SphereGeometry, type Scene } from 'three';
import { DOME_RADIUS } from './geometry';
import { mix, TAU } from './math';

/** Levels of light, 0 to 1. */
export interface Light {
  /** Daylight through the open roof (entry only). */
  day: number;
  lamp: number;
  floor: number;
  /** What the projector throws on the dome. */
  project: number;
  /** House lights: the archive. */
  room: number;
}

const colors = (...hex: string[]) => hex.map(value => new Color(value));

/** The dome from inside and the three lights: the day from the open roof, the warm lamp of the
 *  projector and a remainder of cold light, so the edge of the maquette never vanishes. */
export function createRoom(scene: Scene) {
  const uniforms = {
    uLamp: { value: 0 },
    uDay: { value: 0 },
    uRoom: { value: 0 },
    // Horizon and top: unlit, with the projector on, with the house lights on.
    uColors: { value: colors('#030507', '#020304', '#101517', '#15191a', '#9aa6ad', '#8e9ba3') }
  };
  const dome = new Mesh(
    new SphereGeometry(DOME_RADIUS, 72, 40, 0, TAU, 0, Math.PI / 2 + 0.24),
    new ShaderMaterial({
      side: BackSide,
      uniforms,
      vertexShader: 'varying vec3 vPoint; void main() { vPoint = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vPoint;
        uniform float uLamp, uDay, uRoom;
        uniform vec3 uColors[6];
        float seam(float a) { float f = fract(a + .5) - .5; return 1. - smoothstep(.4, 1.3, abs(f) / max(fwidth(a), 1e-5)); }
        // Panels of 15 degrees, as in a planetarium: twice as wide near the top, which is a single round one.
        float seams(vec3 d) {
          float high = asin(clamp(d.y, -1., 1.)) / .2617994, around = atan(d.x, -d.z) / (high < 4. ? .2617994 : .5235988);
          return high > 5.5 ? 0. : max(seam(high), seam(around) * step(high, 5.));
        }
        void main() {
          vec3 d = normalize(vPoint);
          float high = smoothstep(-.05, .85, d.y);
          vec3 c = mix(mix(uColors[0], uColors[1], high), mix(uColors[2], uColors[3], high), max(uLamp, uDay * .35));
          c = mix(c, mix(uColors[4], uColors[5], high), uRoom);
          c *= 1. + uDay * (1. - high) * .6;
          // The seams catch a little light in the dark room, and are grooves in the lit one.
          float line = seams(d);
          c = mix(c + vec3(.0035, .0053, .006) * line * uLamp, c * (1. - .14 * line), uRoom);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
        }`
    })
  );
  const sky = new HemisphereLight(0xdfe8ee, 0x3a424a, 1);
  const day = new DirectionalLight(0xe8eef2, 1);
  const lamp = new PointLight(0xf0dcb8, 12, 14, 1.6);
  day.position.set(0.6, 10, 1.2);
  lamp.position.set(0.4, 2.4, 1.6);
  scene.add(dome, sky, day, lamp);

  return {
    dome,
    /** `seated`: 0 seen from above, 1 from the visitor's place, where the lamp is closer to the eye. */
    light(level: Light, seated: number) {
      uniforms.uLamp.value = level.lamp;
      uniforms.uDay.value = level.day;
      uniforms.uRoom.value = level.room;
      sky.intensity = 0.1 + 0.55 * level.day + 0.32 * level.lamp + 0.7 * level.room;
      day.intensity = 1.5 * level.day;
      lamp.intensity = 26 * mix(1.6, 1, seated) * level.lamp;
    }
  };
}
