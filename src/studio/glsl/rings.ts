import { SOFT } from '../fan';
import { PHOTOS, PRINT, ringInner, RING, RINGS } from '../measures';
import { EDGE, GAP, LEANS_BACK, SETBACK, WAVE } from '../rings';
import { f } from './number';

/** Pose of the rings on the GPU, the same as in `studio/rings.ts` and `studio/fan.ts`: the photos stand by it and the
 *  light is stopped by it. Only in the full set of shaders: at the start they all lie in one plane. */
export const RING_POSE = /* glsl */ `
uniform vec4 uRing[${RINGS}];  // height over the middle one, radius offset, how much the photos stand, their height then
uniform vec4 uFan[${RINGS}];   // how the photos share the ring, see studio/fan.ts
uniform vec2 uArc;             // angles between which they may stand
uniform float uLap, uRingTurn;

float hinge(int i) { return ${f(ringInner(0) + RING.width / 2 + PRINT.height / 2)} + float(i) * ${f(RING.pitch)} + uRing[i].y; }

float standing(float whole, float angle) {
  float along = clamp((angle - uArc.x) / (uArc.y - uArc.x), 0., 1.);
  float inside = smoothstep(-.5, .5, (angle - uArc.x) / ${f(EDGE)}) * (1. - smoothstep(-.5, .5, (angle - uArc.y) / ${f(EDGE)}));
  return smoothstep(0., 1., whole * ${f(1 + WAVE)} - along * ${f(WAVE)}) * inside;
}

// Angle from the front of the photo that is so many photos away from it, and back.
float fanAngle(vec4 fan, float slot) {
  float x = abs(slot) / ${f(PHOTOS / 2)}, t = x - fan.y;
  return sign(slot) * 3.14159265 * (fan.x * x + fan.z * (t + sqrt(t * t + ${f(SOFT ** 2)})) - fan.w);
}
// The same for the edge of a photo, which at the very back lies past the half of the lap.
float fanEdge(vec4 fan, float slot) {
  float side = sign(slot);
  return abs(slot) > ${f(PHOTOS / 2)} ? side * 6.2831853 + fanAngle(fan, slot - side * ${f(PHOTOS)}) : fanAngle(fan, slot);
}
float fanSlot(vec4 fan, float angle) {
  float q = abs(angle) / 3.14159265 - fan.x * fan.y + fan.w, m = fan.x + fan.z, n = m * m - fan.z * fan.z;
  float t = (q * m + sqrt(max(q * q * m * m - n * (q * q - fan.z * fan.z * ${f(SOFT ** 2)}), 0.))) / n;
  return sign(angle) * (t + fan.y) * ${f(PHOTOS / 2)};
}
`;

/** Light that the rings stop once they left their plane: each one with its own height and radius, and the photos that
 *  stand on it as a thin wall with gaps. Needs LIGHT. The photos of a ring define OWN as that ring: they shade each other
 *  by themselves. */
export const RING_SHADE = /* glsl */ `
#ifndef OWN
#define OWN -1
#endif
uniform float uApart;          // 0: the rings share a plane and no two overlap. 1: far from each other
uniform float uReach;          // radius of a ball around all of them

// The wall of photos of a ring, which a straight line meets at most twice. way: along the plane of the rings.
// flat3: length of way squared, how much it goes outwards from p, and the radius of p squared.
float wallLight(int i, vec3 from, vec3 way, float high, float lean, vec3 flat3, float spread) {
  // They lean back from their foot: the wall stands under their middle.
  float foot = hinge(i) - uRing[i].z * (${f(SETBACK)} + ${f(Math.sin(LEANS_BACK) / 2)} * uRing[i].w), low = uRing[i].x;
  float near = -flat3.y / flat3.x, miss = sqrt(max(flat3.z - flat3.y * flat3.y / flat3.x, 0.));
  float edge = open((foot - miss) / (max(near, 0.) * spread + .003));
  if (edge <= 0.) return 1.;
  float reach = sqrt(max(flat3.y * flat3.y - flat3.x * (flat3.z - foot * foot), 0.)) / flat3.x;
  // How squarely the line meets the wall: the lamp seen on it is an ellipse.
  float square = max(flat3.x * reach / foot, .15), light = 1.;
  for (float side = -1.; side < 2.; side += 2.) {
    float t = near + side * reach;
    if (t < .004) continue;
    float y = high + lean * t - low, w = t * spread + .003, tall = w * sqrt(1. + lean * lean / (square * square));
    if (y < -tall || y > uRing[i].w + tall) continue;
    vec3 at = from + way * t;
    float angle = atan(at.x * uRingAxis.y - at.y * uRingAxis.x, at.z) - uRingTurn;
    angle -= 6.2831853 * floor(angle / 6.2831853 + .5);
    float up = standing(uRing[i].z, angle);
    if (up < .02) continue;
    float cover = open(y / tall) - open((y - uRing[i].w * sin(up * ${f(Math.PI / 2 - LEANS_BACK)})) / tall);
    // Between two photos the light goes through.
    float slot = fanSlot(uFan[i], angle) + uLap;
    float seam = (.5 - abs(fract(slot + .5) - .5)) * uFan[i].x * ${f((Math.PI * 2) / PHOTOS)} * foot, wide = w / square;
    float gap = mix(${f(PRINT.seam / 2)}, ${f(GAP / 2)}, up);
    cover *= open((seam - gap) / wide) + open((-seam - gap) / wide);
    light *= 1. - cover * edge;
  }
  return light;
}

float ringLight(vec3 p, Ray ray) {
  vec3 from = p - uRingCentre;
  float along = max(-dot(from, ray.dir), 0.);
  if (length(from + ray.dir * along) > uReach) return 1.;
  float lean = dot(ray.dir, uRingAxis), high = dot(from, uRingAxis);
  vec3 way = ray.dir - uRingAxis * lean;
  from -= uRingAxis * high;
  vec3 flat3 = vec3(max(dot(way, way), 1e-4), dot(from, way), dot(from, from));
  float sum = 0., product = 1., walls = 1.;
  for (int i = 0; i < ${RINGS}; i++) {
    float t = (uRing[i].x - high) / lean;
    if (t > .0008) {
      float r = sqrt(max(flat3.z + (2. * flat3.y + flat3.x * t) * t, 1e-6));
      float across = (flat3.y + flat3.x * t) / (r * lean);
      float w = t * ray.spread * sqrt(1. + across * across) + .0025;
      float past = r - ${f(RING.inner)} - float(i) * ${f(RING.pitch)} - uRing[i].y;
      float cover = open(past / w) - open((past - ${f(RING.width)}) / w);
      sum += cover;
      product *= 1. - cover;
    }
    if (uRing[i].z > 0. && i != OWN) walls *= wallLight(i, from, way, high, lean, flat3, ray.spread);
  }
  // In one plane what two rings cover adds up; one behind the other it does not.
  return mix(max(1. - sum, 0.), product, uApart) * walls;
}
`;

/** What the room loses under a ring that came down to the table. Needs RING_POSE. */
export const RINGS_ON_TABLE = /* glsl */ `
float ringsContact(vec3 p) {
  float gap = max(dot(uRingCentre - p, uRingAxis) - ${f(RING.thickness)}, 0.);
  if (gap > .5 || uApart > .5) return 1.;
  float r = length(p - uRingCentre) - uRing[0].y - ${f(RING.inner)};
  float k = clamp(floor(r / ${f(RING.pitch)} + ${f((1 - RING.width / RING.pitch) / 2)}), 0., ${f(RINGS - 1)});
  float away = abs(r - k * ${f(RING.pitch)} - ${f(RING.width / 2)}) - ${f(RING.width / 2)};
  return 1. - .45 * exp(-gap * 9.) * (1. - smoothstep(-.02, .035 + gap * 1.5, away));
}
`;
