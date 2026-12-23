import { RIB } from '../measures';
import { f } from './number';

/** Printed paper on a ball, under a satin varnish: what the wedges and an open planet have in common. Needs LIGHT. */
export const VARNISH = /* glsl */ `
// What the press left on the paper: its fibres, its broad stains, and inks a little fuller than on a screen.
vec3 printed(vec3 ink, vec4 fibre, vec4 wave) {
  ink = pow(ink, vec3(1.1)) * (1. + (fibre.z - .5) * .1 + (wave.w - .5) * .06);
  return max(mix(vec3(dot(ink, vec3(.3, .6, .1))), ink, 1.1), 0.) * vec3(1.15, 1.1, 1.05);
}

// The lamp has a size: it sets over the edge little by little. And low light slides off the varnish instead of reaching
// the paper: the ball turns dark sooner than bare paper would.
float reached(float facing) {
  float lit = facing > .05 ? facing : 5. * pow(max(facing + .05, 0.), 2.);
  return 1.13 * pow(min(lit, 1.), 1.6);
}

// What the lit table gives to the side that the lamp leaves in the dark. With the lamp in its place it is nothing.
uniform vec4 uCard;        // the way it comes from, and how much
vec3 cardLight(vec3 n) { float open = .5 + .5 * dot(n, uCard.xyz); return vec3(1.08, .94, .72) * (uCard.w * open * open); }

// Shadow of a rib at a distance along the paper, positive to the side where side, the way to the lamp, is positive.
float ribLight(float rib, float side, float facing) {
  float reach = ${f(RIB.height)} * abs(side) / max(facing, .12);
  float past = rib * sign(side);
  float thrown = past > 0. ? 1. - smoothstep(reach * .55, reach * 1.1 + .006, past - ${f(RIB.half)}) : 0.;
  return 1. - thrown * .85;
}
float groove(float rib) { return 1. - .42 * exp(-max(abs(rib) - ${f(RIB.half)}, 0.) * 42.); }

vec3 roughened(vec3 n, vec3 east, vec3 north, vec4 skin, vec4 wave) {
  return normalize(n + (east * (skin.x - .5) + north * (skin.y - .5)) * .12 + (east * (wave.x - .5) + north * (wave.y - .5)) * .018);
}

// The paper in its light, and what the varnish over it mirrors.
vec3 varnished(vec3 ink, vec3 light, vec3 mirror, vec3 rough, vec3 view, float grain, float dip, Ray ray, float shade) {
  float gloss = fresnel(dot(rough, view), .034, .15) * (.8 + .5 * (grain - .5));
  vec3 colour = ink * light * dip * (1. - gloss);
  colour += mirror * gloss * mix(.72, 1., dip);
  return colour + uSun * uDay * ray.power * glint(rough, view, ray.dir, .4) * shade * .05;
}
`;
