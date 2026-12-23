import { BASE, FLOOR } from '../measures';
import { f, LIGHT, SEEN } from './light';
import { RINGS_ON_TABLE } from './rings';

/** Paper coordinates of the sweep: x, and the way back along the floor and up the curve. */
export const TABLE_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal, vOwn, vOwnNormal;
varying vec2 vPaper;
void main() {
  vAt = vOwn = position;
  vNormal = vOwnNormal = normal;
  vPaper = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}
`;

export const TABLE = /* glsl */ `
#define OFF_MODEL
${LIGHT}
${SEEN}
#ifdef FULL
${RINGS_ON_TABLE}
uniform float uText;      // 1: the text of an inner place lies over the stain, small letters too
uniform float uHover;     // 1: the rings hang over the table and hide the room from it. 0: they lie on it
#endif
varying vec2 vPaper;
uniform vec3 uTint;       // the orange, as it answers to the lamp
uniform vec2 uCanopy;     // middle of the part of the table that the model hides from the room
uniform vec2 uStain;      // how far the lamp carried the stains of the window

// What a window lets through is never even: a soft bar crosses the left, with a brighter pool over it, and the top
// right fades.
float windowStain(vec2 at) {
  at -= uStain;
  float bar = smoothstep(1.4, 4.4, at.y) * (1. - smoothstep(9.2, 12., at.y)) * (1. - smoothstep(-6.6, -3.1, at.x));
  float corner = smoothstep(.25, .85, at.x * .06 + (at.y - 8.) * .1);
  float pool = smoothstep(8.6, 12., at.y) * (1. - smoothstep(-7.5, -1.5, at.x));
  return (1. - .97 * bar) * (1. - .52 * corner) * (1. + .3 * pool);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 back = vec3(0., n.z, -n.y);
  Ray ray = toLamp(vAt);

  vec4 fibre = texture(uGrain, vPaper * 1.35), felt = texture(uGrain, vPaper * .37 + .3), cloud = texture(uGrain, vPaper * .045);
  // The grain shows at the feet of the visitor and melts away with the distance.
  float grain = mix(1.7, .5, smoothstep(-3.2, 3.5, vPaper.y));
  vec2 slope = ((fibre.xy - .5) * .16 + (felt.xy - .5) * .1) * grain;
  vec3 bumped = normalize(n + vec3(slope.x, 0., 0.) + back * slope.y);

  // As from a sun: this far from the lamp its angle would drop over the table, and the mockup shows it even.
  float facing = max(dot(bumped, normalize(uLamp)), 0.);
  // The curve of the backdrop is far from the lamp: the room evens it out, whatever the lamp does.
  float curve = 1. - n.y;
  facing = mix(facing, max(facing, .62), curve);
  float stain = windowStain(vPaper), light = lampLight(vAt, ray) * stain;

  // The room lights the table less under the model, most of all on the side away from the lamp, and at the foot
  // of the base.
  float away = length(vAt.xz);
  float foot = max(away - ${f(BASE.bottomRadius - 0.014)}, 0.);
  // Once the lamp leaves its place its shadows go under the words: there the room gives a little more. 0 at the start.
  float moved = smoothstep(0., .7, max(abs(uStain.x), .6 * abs(uStain.y)));
  float canopy = (1. - smoothstep(.7, 3.1, length(vAt.xz - uCanopy))) * .46 * (1. - .9 * moved);
  float contact = .5 * (1. - foot / sqrt(foot * foot + ${f((BASE.top - FLOOR) ** 2)})) + .4 * exp(-foot * 34.);
#ifdef FULL
  // Rings that stand apart let the room in between them, and there are words on the table under them.
  canopy *= mix(.55, 1., uHover) * (1. - uApart);
#endif
  float room = (1. - uModel * (1. - (1. - canopy) * (1. - contact))) * (1. + .03 * moved);
#ifdef FULL
  room *= platesLight(vAt, ray).y * ringsContact(vAt) * (1. + .075 * uApart);
#endif

  float tone = 1. + ((felt.z - .5) * .07 + (fibre.z - .5) * .06) * grain + (cloud.w - .5) * .07;
  // Far light bounced on more orange before it arrived.
  vec3 aged = mix(vec3(1.), vec3(1., .96, .66), smoothstep(3., 11., vPaper.y));
  // The stain lies beside the text. Carried over it by the lamp it has to leave the ink readable.
  float deep = mix(.88, .97, moved);
#ifdef FULL
  deep = max(deep, .97 * uText);
#endif
  vec3 colour = uTint * uSun * aged * (facing * ray.power * light * uDay) + uTableRoom * room * mix(1., mix(deep, 1., stain), uDay);
  gl_FragColor = vec4(develop(colour * tone), 1.);
}
`;
