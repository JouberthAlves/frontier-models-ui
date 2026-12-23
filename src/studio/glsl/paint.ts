import { BASE, COLUMN, DRAWER } from '../measures';
import { f, LIGHT, SEEN } from './light';

/** Painted metal: base, column, axis, ribs, plates of the rings, crank. */
export const PAINT = /* glsl */ `
${LIGHT}
${SEEN}
uniform vec3 uPaint;
uniform float uRough;    // 0: varnish, 1: chalk
uniform float uSheen;    // how much of the lamp it gives back
uniform float uMirror;   // how much of the studio shows in it
uniform float uRoom;     // how much it catches of the light that comes from everywhere: the room and the window
uniform float uPowder;   // height of the grain of a powder coat
uniform float uGrip;     // 1: the piece answers to the hand
#ifdef FULL
uniform float uSwept;    // 1: a rib of the globe, gone once the moving one passed over it
#endif
uniform float uHollow;   // 1: the side of the base, with the hole of the drawer. 2: its front, with the slot

void main() {
#ifdef FULL
  if (uSwept > .5 && peelAngle(vAt) < uPeel) discard;
#endif
  vec3 n = normalize(vNormal);
  vec3 view = normalize(cameraPosition - vAt);
  if (dot(n, view) < 0.) n = -n;
  Ray ray = toLamp(vAt);

  // Two flat looks at the same grain, by the side the surface faces.
  vec3 w = abs(vOwnNormal);
  float around = atan(vOwn.x, vOwn.z) * 1.3;
  vec2 sheet = w.y > .7 ? vOwn.xz : vec2(around, vOwn.y);
  vec4 fine = texture(uGrain, sheet * 10.5), broad = texture(uGrain, sheet * 4.6 + .17);
  vec3 side = normalize(cross(abs(n.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), n)), up = cross(n, side);
  vec2 slope = ((fine.xy - .5) + (broad.xy - .5) * .35) * uPowder;
  vec3 bumped = normalize(n + side * slope.x + up * slope.y);

  float light = lampLight(vAt, ray);
  float facing = max(dot(bumped, ray.dir), 0.) * smoothstep(-.02, .06, dot(n, ray.dir));

  // The room: little under the rings, less in the corners where two pieces meet.
  float under = 1. - smoothstep(-.7, .1, dot(vAt - uRingCentre, uRingAxis));
  float sky = 1. - .3 * under;
  float axis = length(vAt.xz);
  float corner = 1.;
  if (vAt.y < BASE_TOP + .02 && n.y > .5) corner -= .6 * exp(-max(axis - ${f(COLUMN.bottomRadius)}, 0.) * 11.);
  if (axis < ${f(BASE.topRadius)} && vAt.y > BASE_TOP + .003) corner -= .45 * exp(-(vAt.y - BASE_TOP) * 14.);
  vec3 back = bounce(vAt, bumped);
  vec3 colour = uPaint * (uSun * uDay * ray.power * facing * light + (fill(bumped) * sky * uRoom + back) * corner);

  // A matte paint shines wide and weak, a glossy one narrow and strong.
  float shine = fresnel(dot(bumped, view), .02, mix(.27, .03, uRough));
  vec3 seen = reflect(-view, bumped);
  // Flat on its back a piece would turn white under the window: only what stands takes all of it.
  float share = mix(.5 + .5 * uRoom, .6, smoothstep(.5, .95, n.y));
  colour += (studio(vAt, seen, .08 + uRough * .75) * uMirror + pane(seen, .08 + uRough * .75) * share) * shine * corner * (1. - .5 * under * smoothstep(-.1, .6, seen.y));
  colour += uSun * uDay * ray.power * light * glint(bumped, view, ray.dir, mix(.24, .62, uRough)) * uSheen;

  if (uHollow > .5 && uHollow < 1.5 && abs(atan(vOwn.x, vOwn.z)) < ${f(DRAWER.half - 0.004)} && vOwn.y > ${f(DRAWER.low + 0.004)} && vOwn.y < ${f(DRAWER.high - 0.004)} && vOwn.z > 0.)
    colour = vec3(.0025, .002, .0015);
  // The seam around the front of the drawer: a hair of shade, on both sides of the cut.
  if (uHollow > .5 && vOwn.z > 0.) {
    vec2 e = abs(vec2(atan(vOwn.x, vOwn.z), vOwn.y - ${f((DRAWER.low + DRAWER.high) / 2)})) - vec2(${f(DRAWER.half)}, ${f((DRAWER.high - DRAWER.low) / 2)});
    float seam = abs(length(max(e * vec2(1.31, 1.), 0.)) + min(max(e.x * 1.31, e.y), 0.)), wide = max(fwidth(seam), .0035);
    colour *= 1. - .6 * min(.0035 / wide, 1.) * (1. - smoothstep(0., 1.5 * wide, seam)) * step(w.y, .7) * float(gl_FrontFacing);
  }
  if (uHollow > 1.5 && w.y < .7 && gl_FrontFacing) {
    // The slot is a real recess: what shows is its floor, below, and its dark back wall.
    vec2 q = vec2(atan(vOwn.x, vOwn.z) * 1.31 - .03, vOwn.y + 2.052);
    vec2 e = abs(q) - vec2(.165, .02);
    float hole = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .017, soft = min(fwidth(hole), .01);
    float ledge = smoothstep(-.006, -.03, q.y) * smoothstep(-.042, -.03, q.y);
    vec3 inside = vec3(.0012) + uPaint * (uFill * .5 + uSun * uDay * light * .35) * ledge;
    float lip = smoothstep(.007 + soft, 0., abs(hole - .003)) * smoothstep(.0, -.03, q.y);
    colour = mix(colour, inside, 1. - smoothstep(-soft, soft, hole)) + (colour * .5 + uFill * .12) * lip;
  }
  colour *= 1. + uGrip * .22;
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
