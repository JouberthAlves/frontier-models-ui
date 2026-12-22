import { AdditiveBlending, BufferAttribute, ShaderMaterial, type IUniform } from 'three';
import type { Core } from './core';
import type { Caster } from './framing';
import { createSheet, gridIndex, ORDER, PASS_AT } from './sheet';

const SIDE = 24;
const VERTICES = (SIDE + 1) ** 2;
/** How far the light of the planet reaches on the dome, in planet radii. */
const REACH = 1.75;

// Each side of the halo takes the colour of the edge next to it: the lit side shines, the night side does not.
const HALO = /* glsl */ `
  varying vec2 vAt;
  uniform sampler2D uTo;
  uniform vec2 uToScale;
  uniform float uLight;
  void main() {
    float d = length(vAt);
    // A wide stretch of the edge, or each cloud would throw a ray of its own.
    float side = atan(vAt.y, vAt.x);
    vec3 edge = vec3(0.);
    for (int i = -3; i <= 3; i++) {
      float a = side + float(i) * .3;
      edge += textureLod(uTo, .5 + vec2(cos(a), sin(a)) * .74 * uToScale, 6.).rgb * (4. - abs(float(i))) / 16.;
    }
    float fall = (exp(-(d - 1.) * 11.) * .5 + exp(-(d - 1.) * 2.8) * .2) * smoothstep(${REACH.toFixed(2)}, 1.2, d) * smoothstep(.97, 1.01, d);
    gl_FragColor = vec4(edge * fall * uLight, 1.);
    #include <colorspace_fragment>
  }`;

/** Light that leaves the projected planet and falls on the dome around it. It reads the picture of the planet itself. */
export function createHalo(planet: Record<string, IUniform>, caster: Caster) {
  const { uTo, uToScale, uLight } = planet;
  const material = new ShaderMaterial({
    uniforms: { uTo, uToScale, uLight }, vertexShader: PASS_AT, fragmentShader: HALO, transparent: true, depthWrite: false, blending: AdditiveBlending
  });
  const { mesh, position, points } = createSheet(VERTICES, gridIndex(SIDE, SIDE), material, ORDER.planet);
  const at = new Float32Array(VERTICES * 2);
  for (let n = 0; n < VERTICES; n++) {
    at[n * 2] = (((n % (SIDE + 1)) / SIDE) * 2 - 1) * REACH;
    at[n * 2 + 1] = (1 - (Math.floor(n / (SIDE + 1)) / SIDE) * 2) * REACH;
  }
  mesh.geometry.setAttribute('at', new BufferAttribute(at, 2));
  return {
    mesh,
    /** Call after the planet was drawn. Saturn brings its rings: no halo there. */
    draw({ shot, view }: Core) {
      mesh.visible = uLight.value > 0.01 && !(view.place === 'author' && view.body === 'saturn');
      if (!mesh.visible) return;
      const radius = shot.planetSize / 2;
      for (let n = 0; n < VERTICES; n++) caster.cast(shot.planetX + at[n * 2] * radius, shot.planetY - at[n * 2 + 1] * radius, points, n * 3);
      position.needsUpdate = true;
    }
  };
}
