import { FINE } from '../fine';
import { START } from '../lamp';
import { PHOTO, PHOTOS, PRINT, RING, RINGS } from '../measures';
import { CREAM, FIRST, GAP, HAND, LEANS_BACK, LIFT, SETBACK, TURNS } from '../rings';
import { f, LIGHT } from './light';
import { RING_POSE } from './rings';

/** How thick a photo is once it stands: heavy paper on a ledge, not a skin of the ring. */
const THICK = 0.011;

/** Sun on the front photo of the first row with the lamp in its place, and the share of it that no other goes under: with
 *  the light of the room, 85% of its lightness. */
const FRONT = 0.58;
const LEAST = 0.68;
/** The same for the photos of rings that went down to the table. */
const SHADED = 0.3;

/** Where one photo is, the same as `writePhoto` in studio/rings.ts, in the frame of its ring. */
const CARD = /* glsl */ `
struct Card { vec3 foot, right, high, face; vec2 size; float angle, up; };

uniform vec2 uRow[${RINGS}];   // 1: the elected row; the photo that left it, or -1
uniform vec4 uLifts[${RINGS}]; // two photos that the hand raises, each with how much

float chance(float index, float a, float b) { return fract(index * a + float(uIndex) * b) * 2. - 1.; }

Card card(float index) {
  Card it;
  vec4 fan = uFan[uIndex];
  float slot = mod(index - uLap + ${f(PHOTOS / 2)}, ${f(PHOTOS)}) - ${f(PHOTOS / 2)};
  it.angle = fanAngle(fan, slot);
  it.up = standing(uRing[uIndex].z, it.angle);
  float first = uRow[uIndex].x * it.up * smoothstep(0., 1., 1. - abs(slot)), free = it.up * (1. - first);
  float one = chance(index, .618, .354), two = chance(index, .755, .57);
  float r = uRadius + ${f(PRINT.height / 2)} + uRing[uIndex].y;
  float room = fanEdge(fan, slot + .5) - fanEdge(fan, slot - .5);
  it.size = vec2(max(r * room - mix(${f(PRINT.seam)} * r / uRadius, ${f(GAP)}, it.up), 0.), mix(${f(PRINT.height)}, uRing[uIndex].w, it.up)) * (1. + ${f(FIRST.larger)} * first);
  float turn = it.angle * (1. - ${f(TURNS)} * it.up) + ${f(HAND.turn)} * one * free;
  float rise = it.up * ${f(Math.PI / 2 - LEANS_BACK)} - ${f(HAND.lean)} * two * free;
  float c = cos(rise), s = sin(rise), x = sin(turn), z = cos(turn);
  vec3 right = vec3(z, 0., -x), high = vec3(-x * c, s, -z * c);
  it.face = cross(right, high);
  float tilt = ${f(HAND.tilt)} * two * free;
  it.right = right * cos(tilt) + high * sin(tilt);
  it.high = high * cos(tilt) - right * sin(tilt);
  it.foot = vec3(sin(it.angle), 0., cos(it.angle)) * (r - ${f(SETBACK)} * it.up + ${f(FIRST.forward)} * first) + vec3(0., ${f(RING.y)}, 0.);
  vec4 lifts = uLifts[uIndex];
  it.foot += it.high * ${f(LIFT)} * it.up * ((index == lifts.x ? lifts.y : 0.) + (index == lifts.z ? lifts.w : 0.));
  if (index == uRow[uIndex].y) it.size = vec2(0.);
  return it;
}
`;

/** Forty photos of a ring. One box, drawn once per photo: x along the ring, y up, z to the outside. Lying they are bent
 *  along the ring; in the full set of shaders each one can stand up on the ring as a flat print of its own. */
export const PRINTS_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal;
varying vec2 vPhoto;       // 0 to 1, from the top left corner of the photo
flat varying float vIndex;
varying float vTop;
uniform float uRadius;
#ifdef FULL
${RING_POSE}
uniform int uIndex;        // which ring
uniform vec3 uLamp;
flat varying vec3 vCard;   // width and height of this photo, and how much it stands
flat varying vec4 vSideAt, vSideRight, vSideUp; // the photo beside it towards the lamp: middle, right and half width, up and half height
${CARD}
#else
uniform float uLap;
#endif

void main() {
  float index = float(gl_InstanceID);
#ifdef FULL
  Card it = card(index);
  vCard = vec3(it.size, it.up);
  // How far up the picture, and out of the paper.
  float high = (.5 - position.z) * it.size.y, thick = (position.y + .5) * mix(${f(PRINT.thickness)}, ${f(THICK)}, it.up);
  vec3 own = it.foot + it.right * position.x * it.size.x + it.high * high + it.face * thick;
  vec3 side = it.right * normal.x + it.face * normal.y - it.high * normal.z;
  if (it.up < 1.) {
    float turn = it.angle + position.x * it.size.x / length(it.foot.xz), c = length(it.high.xz), s = it.high.y;
    vec3 away = vec3(sin(turn), 0., cos(turn)), along = vec3(cos(turn), 0., -sin(turn));
    vec3 bent = away * (length(it.foot.xz) - high * c + thick * s) + vec3(0., it.foot.y + high * s + thick * c, 0.);
    own = mix(bent, own, it.up);
    side = normalize(mix(along * normal.x + (away * s + vec3(0., c, 0.)) * normal.y + (away * c - vec3(0., s, 0.)) * normal.z, side, it.up));
  }
  vec4 at = modelMatrix * vec4(own, 1.);
  vNormal = mat3(modelMatrix) * side;
  vSideAt = vec4(0.);
  if (it.up > .01) {
    vec3 right = mat3(modelMatrix) * it.right;
    Card by = card(mod(index + (dot(right, uLamp - at.xyz) > 0. ? 1. : -1.), ${f(PHOTOS)}));
    vSideAt = vec4((modelMatrix * vec4(by.foot + by.high * by.size.y * .5 + by.face * ${f(THICK)}, 1.)).xyz, by.up * it.up);
    vSideRight = vec4(mat3(modelMatrix) * by.right, by.size.x * .5);
    vSideUp = vec4(mat3(modelMatrix) * by.high, by.size.y * .5);
  }
#else
  float turn = (index - uLap) * ${f(PHOTO)} + position.x * (${f(PHOTO)} - ${f(PRINT.seam)} / uRadius);
  float r = uRadius + position.z * ${f(PRINT.height)};
  vec3 out3 = vec3(sin(turn), 0., cos(turn)), along = vec3(cos(turn), 0., -sin(turn));
  vec3 own = out3 * r + vec3(0., ${f(RING.y)} + (position.y + .5) * ${f(PRINT.thickness)}, 0.);
  vec4 at = modelMatrix * vec4(own, 1.);
  vNormal = mat3(modelMatrix) * (along * normal.x + vec3(0., normal.y, 0.) + out3 * normal.z);
#endif
  vAt = at.xyz;
  vPhoto = vec2(position.x + .5, position.z + .5);
  vIndex = index;
  vTop = step(.5, normal.y);
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

/** A few photos of the ring from their large files, over the ones of the sheet. */
const FINE_PHOTOS = /* glsl */ `
uniform sampler2D uFine[${FINE}];
uniform vec2 uFineOf[${FINE}];   // which photo each one is, and how much of it has come up

vec4 fine(int k, vec2 q, vec2 dx, vec2 dy) {
  float there = uFineOf[k].x == vIndex ? uFineOf[k].y : 0.;
  if (there <= 0.) return vec4(0.);
${Array.from({ length: FINE }, (_, k) => `  if (k == ${k}) return vec4(textureGrad(uFine[${k}], q, dx, dy).rgb, there);`).join('\n')}
  return vec4(0.);
}
`;

/** A print with a light lamination. */
export const PRINTS = /* glsl */ `
#ifdef FULL
uniform int uIndex;
#define OWN uIndex
#endif
${LIGHT}
varying vec3 vAt, vNormal;
varying vec2 vPhoto;
flat varying float vIndex;
varying float vTop;
uniform sampler2D uSheet;
uniform float uShape;      // width over height of a photo on this ring
uniform float uAppear, uGrip;
uniform vec2 uFocus;       // distance in focus, and how fast it blurs away from it
uniform float uExposed;    // how much more of the lamp a photo that lies gets than its slant to it says

const float CLOSE = .66;   // share of the height of a photo that a print shows

#ifdef FULL
const vec3 LAMP_START = vec3(${START.lamp.toArray().map(f).join()});
uniform float uWhole;      // 1: a print shows the whole scene
uniform float uBand;       // 1: the rings are around the middle of the globe. 0: they went away
uniform vec3 uCream;
flat varying vec3 vCard;
flat varying vec4 vSideAt, vSideRight, vSideUp;
${FINE_PHOTOS}

// The photo beside this one, between it and the lamp.
float besideLight(vec3 p, Ray ray) {
  if (vSideAt.w < .01) return 1.;
  vec3 face = cross(vSideRight.xyz, vSideUp.xyz), to = vSideAt.xyz - p;
  float lean = dot(ray.dir, face), t = dot(to, face) / (abs(lean) < .01 ? .01 : lean);
  if (t < .002) return 1.;
  vec3 hit = ray.dir * t - to;
  vec2 way = vec2(dot(ray.dir, vSideRight.xyz), dot(ray.dir, vSideUp.xyz)) / max(abs(lean), .01);
  vec2 past = (vec2(vSideRight.w, vSideUp.w) - abs(vec2(dot(hit, vSideRight.xyz), dot(hit, vSideUp.xyz)))) / ((t * ray.spread + .003) * sqrt(1. + way * way));
  return 1. - open(past.x) * open(past.y) * vSideAt.w;
}
#endif

// Photo of the sheet: 5 columns, 8 rows. The print is a close-up of it, with the car in the lower third and the
// place it drives through above: centred on the car, a print this small reads as a stripe of road.
vec3 photo(vec2 p) {
#ifdef FULL
  vec2 room = vCard.xy - 2. * ${f(CREAM)} * vCard.y * vCard.z;
  // Lying it is cropped as the plain set does it, by the middle of its ring.
  float shape = max(mix(uShape, room.x / room.y, vCard.z), .01), close = mix(CLOSE, 1., uWhole);
  vec2 stretch = vCard.xy / room;
  p = .5 + (p - .5) * stretch;
#else
  float shape = uShape, close = CLOSE;
  const vec2 stretch = vec2(1.);
#endif
  vec2 shown = vec2(shape / 1.7778, 1.) * min(close, 1.7778 / shape);
#ifdef FULL
  vec2 q = vec2(.5, mix(.52, .5, uWhole)) + (p - .5) * shown;
#else
  vec2 q = vec2(.5, .52) + (p - .5) * shown;
#endif
  vec2 grid = vec2(5., 8.), cell = vec2(mod(vIndex, 5.), floor(vIndex / 5.));
  float blur = 1. + uFocus.y * max(length(cameraPosition - vAt) - uFocus.x, 0.);
  vec2 dx = dFdx(vPhoto) * stretch * shown / grid * blur, dy = dFdy(vPhoto) * stretch * shown / grid * blur;
  vec3 seen = textureGrad(uSheet, (cell + clamp(q, .012, .988)) / grid, dx, dy).rgb;
#ifdef FULL
  if (vCard.z > .5) {
    vec4 sharp = fine(int(mod(vIndex, ${f(FINE)})), clamp(q, .002, .998), dx * grid, dy * grid);
    seen = mix(seen, sharp.rgb, sharp.a);
  }
#endif
  return seen;
}

// Ink on paper: deeper darks than a screen, a little more colour, and a white that is not quite one.
vec3 print(vec3 c) {
#ifdef FULL
  // A print that stands is a photo to look at, not a band of a ring: it keeps the greys of the file.
  float eye = vCard.z;
  c = pow(c, vec3(mix(1.22, 1.08, eye))) * mix(1.3, 1.24, eye);
  float grey = dot(c, vec3(.3, .6, .1));
  return max(mix(vec3(grey), c, mix(1.3, 1.1, eye)), 0.) * mix(vec3(1.06, 1.05, 1.03), vec3(1.04, 1.03, 1.02), eye);
#else
  c = pow(c, vec3(1.22)) * 1.3;
  float grey = dot(c, vec3(.3, .6, .1));
  return max(mix(vec3(grey), c, 1.3), 0.) * vec3(1.06, 1.05, 1.03);
#endif
}

void main() {
  vec3 n = normalize(vNormal), view = normalize(cameraPosition - vAt);
  Ray ray = toLamp(vAt);
  vec3 ink = mix(vec3(.03, .028, .026), print(photo(vPhoto)), uAppear);
  // The paper shows in the cut, along the ring.
#ifdef FULL
  float tall = vCard.y;
#else
  float tall = ${f(PRINT.height)};
#endif
  float rim = min(vPhoto.y, 1. - vPhoto.y) * tall, wide = fwidth(vPhoto.y) * tall;
  float cut = clamp(.0022 / max(wide, .0022), 0., 1.) * (1. - smoothstep(.0022, .0022 + wide, rim));
#ifdef FULL
  // Standing, it has the cream margin of a print, and its cut shows the core of the paper.
  vec2 past = (abs(vPhoto - .5) - .5) * vCard.xy + ${f(CREAM)} * vCard.y * vCard.z, soft = fwidth(vPhoto) * vCard.xy * .7;
  vec2 inside = 1. - smoothstep(-soft, soft, past);
  ink = mix(ink, uCream, vCard.z * (1. - inside.x * inside.y));
  ink = mix(mix(vec3(.24, .17, .09), uCream * vec3(.86, .82, .76), vCard.z), ink, vTop * (1. - .35 * cut * (1. - vCard.z)));
  // Upright it takes the lamp at a slant and the orange of the table from below: the picture is exposed for the prints.
  ink *= mix(vec3(1.), vec3(1.3, 1.38, 1.46), vCard.z);
#else
  ink = mix(vec3(.24, .17, .09), ink, vTop * (1. - .35 * cut));
#endif

#ifdef FULL
  float light = lampLight(vAt, ray);
  if (light > .002) light *= besideLight(vAt, ray);
  // Down on the table the rings are photos to look at too: the shadow of the globe leaves them a part of the sun.
  light = mix(${f(SHADED)} * (1. - uBand) * (1. - vCard.z), 1., light);
#else
  float light = ballLight(vAt, ray) * rodLight(vAt, ray, uRodA[0], uRodB[0]);
#endif
  float facing = max(dot(n, ray.dir), 0.);
  vec3 sun = uSun * uDay * ray.power * facing * light * uExposed;
#ifdef FULL
  // A print that stands is there to be looked at, wherever it is on the ring and the lamp around it: it is exposed as
  // with the lamp at the start, and the white cards that a photographer puts around never let it lose more than a part
  // of the sun, by its slant or in a shadow.
  vec3 way = LAMP_START - vAt;
  float whole = mix(ray.power * facing, pow(dot(LAMP_START, LAMP_START) / dot(way, way), .32) * max(dot(n, normalize(way)), 0.), .85) * light / ${f(FRONT)};
  float over = whole - ${f(LEAST)};
  sun = mix(sun, uSun * uDay * ${f(FRONT / 2)} * (whole + ${f(LEAST)} + sqrt(over * over + .0225)), vCard.z);
#endif
  float globe = 1. / dot(vAt, vAt);
  vec3 room = fill(n) * (1. - .45 * globe) + bounce(vAt, n);
#ifdef FULL
  // Down on the ledge the paper sees less of the room.
  room *= (1. + .5 * vCard.z) * (1. - .5 * vCard.z * exp(-(1. - vPhoto.y) * tall * 22.));
#endif
  vec3 colour = ink * (sun + room);

  // The lamination reflects the backdrop, the window and the globe, in waves.
  vec4 wave = texture(uGrain, vec2(vIndex * .37 + vPhoto.x * .16, vPhoto.y * .07 + vIndex * .11));
  vec3 skin = normalize(n + vec3(wave.x - .5, 0., wave.y - .5) * .06);
  vec3 seen = reflect(-view, skin);
  vec3 window = pane(seen, .16);
#ifdef FULL
  // On a print that stands the window may shine, not lay a mist over the picture.
  window *= 1. - .84 * vCard.z;
#endif
  vec3 mirror = studio(vAt, seen, .16) * .25 + window;
  float t = -dot(vAt, seen);
  if (t > 0.) {
    float past = sqrt(max(dot(vAt, vAt) - t * t, 0.)) - 1.;
    mirror *= 1. - .82 * (1. - smoothstep(-.05 - .1 * t, .05 + .1 * t, past));
  }
  float gloss = fresnel(dot(skin, view), .02, .17);
#ifdef FULL
  gloss *= 1. - .72 * vCard.z;
#endif
  colour = colour * (1. - gloss) + mirror * gloss;
  float shine = .12;
#ifdef FULL
  // The wide shine of the lamp too: where the stands turn to it, it would wash the first photos out.
  shine *= 1. - .7 * vCard.z;
#endif
  colour += uSun * uDay * ray.power * light * glint(skin, view, ray.dir, .4) * shine;
  colour *= 1. + uGrip * .16;
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
