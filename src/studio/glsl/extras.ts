import { f } from './number';

/** The floor is cut in this many patches to a side, and each one knows the few papers between it and the lamp. */
export const GRID = 40;
/** How many papers a patch can know. */
export const DEEP = 8;

/** What stops the light besides the model of the start: papers, the cup on the column, flat rings around the globe.
 *  Needs LIGHT. A material that is one of the papers defines SELF as its place in the list. */
export const EXTRAS = /* glsl */ `
#ifndef SELF
#define SELF -1
#endif
// A paper is three texels: middle and strength, right and half width, up and half height. Strength under 0: for the model alone.
uniform sampler2D uPlates;
uniform usampler2D uPlateGrid;    // papers over each patch of the floor, counted from 1
uniform vec4 uPlateBox;           // the patches: left, back, and how many of them in a unit across and away
uniform int uPlateCount;
uniform float uPlateSoft;         // 1: their shadow has the edge of the lamp. More: softer with the distance
uniform vec3 uCup;                // height and radius of the ring on the column, and how much of it is there
uniform vec4 uVeilAt;             // flat rings that let some light through: middle, and how much they are there
uniform vec3 uVeilAxis;
uniform vec4 uVeilSize;           // inner and outer radius, and the same of the other half
uniform vec4 uVeilCut;            // where the other half starts, when two authors share a planet: to its side, and how far
uniform sampler2D uVeil;          // how much they stop from the inner radius to the outer, 256 wide. Green: the other half

// x: share of the lamp that passes paper i on its way to p. y: share of the room, less next to a paper that lies there.
vec2 plateLight(int i, vec3 p, Ray ray) {
  vec4 at = texelFetch(uPlates, ivec2(0, i), 0), right = texelFetch(uPlates, ivec2(1, i), 0), up = texelFetch(uPlates, ivec2(2, i), 0);
  vec3 face = cross(right.xyz, up.xyz), to = at.xyz - p;
  vec2 size = vec2(right.w, up.w), light = vec2(1.);
#ifdef OFF_MODEL
  if (at.w < 0.) return light;
#endif
  at.w = abs(at.w);
  float lean = dot(ray.dir, face), t = dot(to, face) / (abs(lean) < .01 ? .01 : lean);
  if (t > .0012 && abs(lean) >= .01) {
    vec3 hit = ray.dir * t - to;
    vec2 way = vec2(dot(ray.dir, right.xyz), dot(ray.dir, up.xyz)) / lean;
    vec2 past = (size - abs(vec2(dot(hit, right.xyz), dot(hit, up.xyz)))) / ((t * ray.spread * uPlateSoft + .0025) * sqrt(1. + way * way));
    light.x = 1. - open(past.x) * open(past.y) * at.w;
  }
  if (to.y > -.002 && to.y < .5) {
    vec2 past = abs(vec2(dot(to, right.xyz), dot(to, up.xyz))) - size;
    float away = length(max(past, 0.)) + min(max(past.x, past.y), 0.);
    light.y = 1. - .5 * at.w * exp(-max(to.y, 0.) * 9.) * (1. - smoothstep(-.02 - to.y, .035 + to.y * 1.5, away));
  }
  return light;
}

// Only the papers over the patch of floor that the same ray of light would reach can be in its way.
vec2 platesLight(vec3 p, Ray ray) {
  vec2 light = vec2(1.);
  if (uPlateCount == 0) return light;
  vec2 cell = (p.xz + ray.dir.xz * ((FLOOR - p.y) / ray.dir.y) - uPlateBox.xy) * uPlateBox.zw;
  if (min(cell.x, cell.y) < 0. || max(cell.x, cell.y) >= ${f(GRID)}) return light;
  for (int k = 0; k < ${DEEP}; k++) {
    int i = int(texelFetch(uPlateGrid, ivec2(int(cell.x) * ${DEEP} + k, int(cell.y)), 0).r) - 1;
    if (i < 0) break;
    if (i != SELF) light *= plateLight(i, p, ray);
  }
  return light;
}

// The cup, a flat black disc for the light.
float cupLight(vec3 p, Ray ray) {
  float t = (uCup.x - p.y) / ray.dir.y;
  // Over the lamp, high on the backdrop, the way to it goes down: nothing of the cup is there.
  if (uCup.z < .01 || ray.dir.y < .01 || t < .002) return 1.;
  vec2 hit = p.xz + ray.dir.xz * t;
  float r = length(hit), across = dot(hit, ray.dir.xz) / max(r * ray.dir.y, 1e-4);
  return 1. - uCup.z * open((uCup.y - r) / (t * ray.spread * sqrt(1. + across * across) + .003));
}

// How much a flat ring stops at r, blurred over w: the blur is taken from the smaller copies of the picture.
vec2 veilStop(float r, float w, vec2 size) {
  float wide = size.y - size.x;
  return textureLod(uVeil, vec2((r - size.x) / wide, .5), log2(max(w / wide * 256., 1.))).rg * open((r - size.x) / w) * open((size.y - r) / w);
}

float veilLight(vec3 p, Ray ray) {
  if (uVeilAt.w < .01) return 1.;
  float lean = dot(ray.dir, uVeilAxis);
  float t = dot(uVeilAt.xyz - p, uVeilAxis) / (abs(lean) < .01 ? .01 : lean);
  if (t < .002) return 1.;
  vec3 hit = p + ray.dir * t - uVeilAt.xyz;
  float r = length(hit), across = dot(hit, ray.dir - uVeilAxis * lean) / (r * lean);
  float w = t * ray.spread * sqrt(1. + across * across) + .0025;
  if (r > max(uVeilSize.y, uVeilSize.w) + w || r < min(uVeilSize.x, uVeilSize.z) - w) return 1.;
  // Where one half ends and the other starts the lamp sees some of both.
  float other = open((dot(hit, uVeilCut.xyz) - uVeilCut.w) / (t * ray.spread * 1.6 + .0025)), stop = 0.;
  if (other < 1.) stop += (1. - other) * veilStop(r, w, uVeilSize.xy).r;
  if (other > 0.) stop += other * veilStop(r, w, uVeilSize.zw).g;
  return 1. - stop * uVeilAt.w;
}

float extraLight(vec3 p, Ray ray) { return platesLight(p, ray).x * cupLight(p, ray) * veilLight(p, ray); }
`;
