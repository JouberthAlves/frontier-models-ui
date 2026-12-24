import { BASE, baseRadius, DRAWER, FLOOR, RING, RINGS, RINGS_OUTER } from '../measures';
import { EXTRAS } from './extras';
import { f } from './number';
import { RING_POSE, RING_SHADE } from './rings';

export { f };

/** How many capsules throw a shadow: axis, column, its arm, arm of the crank, grip. */
export const RODS = 5;

/**
 * The light of the studio, one set of functions for every surface.
 *
 * No shadow map: from each point the line to the lamp is followed, and each piece says how much of the lamp it
 * covers. The lamp has a size, so the edge of a shadow is as wide as the lamp seen past the piece: sharp next to it,
 * soft far away. The answer is exact at any resolution and while the lamp is being moved.
 *
 * Two sets of shaders come from it. The plain one knows only the model of the start, with its rings in one plane. The
 * full one (FULL) follows every ring by itself, the photos that stand, papers, the cup and flat rings around the globe:
 * the studio changes to it while any other place is there. With the pose of the start both give the same picture.
 */
export const LIGHT = /* glsl */ `
const float FLOOR = ${f(FLOOR)};
const float BASE_TOP = ${f(BASE.top)};

uniform vec3 uLamp;          // middle of the lamp
uniform float uLampSize;     // its radius
uniform vec3 uSun;           // its light on a surface that faces it, at the model
uniform float uDay;          // 0: the lamp is off, 1: on
uniform float uModel;        // 0: the model is not there yet
uniform vec3 uRingAxis, uRingCentre;
uniform vec3 uAxis;          // of the globe
uniform vec4 uRodA[${RODS}]; // one end and its radius
uniform vec4 uRodB[${RODS}];
uniform float uDrawer;       // how far the drawer came out
uniform vec4 uRingShade;     // shadow of the rings on the floor: middle x, z, radius
uniform vec3 uTableSun, uTableRoom, uFill;
uniform mat3 uWindow;        // right, up and direction of the window that the varnish reflects
uniform vec3 uWindowLight;
uniform sampler2D uGrain;    // slopes x and y, height, broad stains

// Share of the lamp on the open side of a straight edge, x in radii of the lamp.
float open(float x) { x = clamp(x, -1., 1.); return .5 + x * (.75 - .25 * x * x); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

struct Ray { vec3 dir; float spread; float power; };

// From p to the lamp. The light loses strength more slowly than a bare bulb: it comes through a window.
Ray toLamp(vec3 p) {
  vec3 way = uLamp - p;
  float d2 = dot(way, way), d = sqrt(d2);
  return Ray(way / d, uLampSize / d, pow(dot(uLamp, uLamp) / d2, .32));
}

// The same from a sun without end: for a paper held in front of the camera, closer to the visitor than the lamp is.
Ray toSun() { float d = length(uLamp); return Ray(uLamp / d, uLampSize / d, 1.); }

#ifdef FULL
uniform vec3 uBall;          // middle of the globe
uniform mat3 uBallIn;        // to where it is perfectly round: a planet may be flat
uniform mat3 uPeelView;      // right, up and front of the globe as the camera sees it
uniform float uPeel;         // what is to the left of this angle of that view is an open planet, no longer wedges
float peelAngle(vec3 p) { vec3 v = (p - uBall) * uPeelView; return atan(v.x, v.z); }
#endif

float ballLight(vec3 p, Ray ray) {
#ifdef FULL
  p = uBallIn * (p - uBall);
  vec3 way = uBallIn * ray.dir;
  float along = dot(way, way), s = -dot(p, way) / along;
  if (s <= 0.) return 1.;
  return open((length(p + way * s) - 1.) / (s * ray.spread + .004));
#endif
  float t = -dot(p, ray.dir);
  if (t <= 0.) return 1.;
  float past = sqrt(max(dot(p, p) - t * t, 0.)) - 1.;
  return open(past / (t * ray.spread + .004));
}

#ifdef FULL
${RING_POSE}
${RING_SHADE}
${EXTRAS}
#else
// Coplanar rings: only the edges and the two gaps nearest to the hit can touch the lamp.
float ringLight(vec3 p, Ray ray) {
  float lean = dot(ray.dir, uRingAxis);
  float t = -dot(p - uRingCentre, uRingAxis) / lean;
  if (t <= .0008) return 1.;
  vec3 hit = p + ray.dir * t - uRingCentre;
  float r = length(hit);
  // The lamp seen on the plane is an ellipse: its half width along the radius.
  float across = dot(hit, ray.dir - uRingAxis * lean) / (r * lean);
  float w = t * ray.spread * sqrt(1. + across * across) + .0025;
  float light = open((${f(RING.inner)} - r) / w) + open((r - ${f(RINGS_OUTER)}) / w);
  float k = floor((r - ${f(RING.inner + RING.width + (RING.pitch - RING.width) / 2)}) / ${f(RING.pitch)});
  for (float i = 0.; i < 2.; i++) {
    float j = k + i;
    if (j < 0. || j > ${f(RINGS - 2)}) continue;
    float from = ${f(RING.inner + RING.width)} + j * ${f(RING.pitch)};
    light += open((r - from) / w) - open((r - from - ${f(RING.pitch - RING.width)}) / w);
  }
  return light;
}
float extraLight(vec3 p, Ray ray) { return 1.; }
#endif

// A low cone, by the closest pass of the way to the lamp while it is still under its top. push: a slice of the side
// moved out along z, which is what the front of the drawer is.
float coneLight(vec3 p, Ray ray, float top, float push, float wide) {
  if (p.y >= top - .0005) return 1.;
  vec2 from = p.xz - vec2(0., push), way = ray.dir.xz;
  float t = clamp(-dot(from, way) / max(dot(way, way), 1e-5), 0., (top - p.y) / ray.dir.y);
  if (t <= 0.) return 1.;
  vec2 at = from + way * t;
  float y = p.y + ray.dir.y * t;
  float r = mix(${f(BASE.bottomRadius - 0.014)}, ${f(BASE.topRadius)}, (y - FLOOR) / ${f(BASE.top - FLOOR)});
  // The front of the drawer stops short of the table: at its foot the slice would show around it.
  if (push > 0.) r -= .04;
  float past = max(length(at) - r, abs(at.x) - wide);
  return open(past / (t * ray.spread + .003));
}

float rodLight(vec3 p, Ray ray, vec4 a, vec4 b) {
  vec3 rod = b.xyz - a.xyz, from = p - a.xyz;
  float m = dot(rod, rod), n = dot(rod, ray.dir), k = dot(from, ray.dir);
  float s = clamp((dot(from, rod) - n * k) / max(m - n * n, 1e-5), 0., 1.);
  float t = n * s - k;
  if (t <= 0.) return 1.;
  float away = length(from + ray.dir * t - rod * s), r = mix(a.w, b.w, s), w = t * ray.spread + .003;
  return 1. - open((r - away) / w) + open((-r - away) / w);
}

float rodsLight(vec3 p, Ray ray) {
  float light = rodLight(p, ray, uRodA[0], uRodB[0]);
  // The other four stand together over the base.
  vec3 from = p - vec3(.3, -1.68, .15);
  float t = max(-dot(from, ray.dir), 0.);
  if (length(from + ray.dir * t) < 1.45) for (int i = 1; i < ${RODS}; i++) light *= rodLight(p, ray, uRodA[i], uRodB[i]);
  return light;
}

float standLight(vec3 p, Ray ray) {
  float light = coneLight(p, ray, BASE_TOP, 0., 9.);
  if (uDrawer > .001) light *= coneLight(p, ray, ${f(DRAWER.high)}, uDrawer, ${f(baseRadius(DRAWER.high) * Math.sin(DRAWER.half))});
  return light;
}

// Everything between p and the lamp.
float lampLight(vec3 p, Ray ray) {
  float light = ballLight(p, ray);
  if (light > .002) light *= ringLight(p, ray);
  if (light > .002) light *= standLight(p, ray) * rodsLight(p, ray);
#ifdef FULL
  if (light > .002) light *= extraLight(p, ray);
#endif
  return mix(1., light, uModel);
}

/* ---------- light that comes back ---------- */

// The lit table as a lamp, seen from above by something that blurs it: soft is the width of the blur.
vec3 tableGlow(vec2 at, float soft) {
  float shade = 1. - smoothstep(-soft, soft, distance(at, uRingShade.xy) - uRingShade.z);
  float base = 1. - smoothstep(-soft * .6, soft * .6, length(at) - ${f(BASE.bottomRadius)});
  return (uTableRoom * (1. - .4 * shade) + uTableSun * (1. - .76 * shade)) * (1. - .93 * base);
}

// What a matte surface gets from the table under it and from the backdrop behind.
vec3 bounce(vec3 p, vec3 n) {
  vec3 way = normalize(n - vec3(0., .75, 0.));
  float drop = (p.y - FLOOR) / max(-way.y, .22);
  float low = .5 - .5 * n.y;
  vec3 under = tableGlow(p.xz + way.xz * drop, .35 + drop * .55) * low * sqrt(low);
  vec3 behind = (uTableRoom + uTableSun * .8) * max(0., .35 - .65 * n.z) * .2;
  return (under + behind) * .5;
}

// The even light of the room, and the soft side of the window.
vec3 fill(vec3 n) { return uFill * (.5 + .5 * n.y) + uWindowLight * (.0105 * max(dot(n, uWindow[2]), 0.)); }

/* ---------- what a shiny surface sees ---------- */

float soften(float x, float edge) { return smoothstep(-edge, edge, x); }

// The studio in direction d from p, through a surface that blurs it. The window is apart, in pane().
vec3 studio(vec3 p, vec3 d, float blur) {
  float down = soften(-d.y, .06 + blur * .5);
  float drop = (p.y - FLOOR) / max(-d.y, .06);
  vec3 table = tableGlow(p.xz + d.xz * min(drop, 14.), .15 + blur * drop);
  // The backdrop goes up behind the model; the rest of the room, towards the visitor, is dark.
  vec3 wall = (uTableRoom + uTableSun * .75) * soften(-d.z + .12, .3 + blur) * (1. - .75 * smoothstep(.15, .9, d.y));
  return mix(wall + uFill * .35, table, down);
}

// The window of the studio in the same direction: a soft pane with a faint cross.
vec3 pane(vec3 d, float blur) {
  vec3 w = d * uWindow;
  if (w.z <= 0.) return vec3(0.);
  vec2 q = w.xy / w.z;
  float edge = .035 + blur * .45;
  vec2 lit = vec2(1.) - vec2(soften(abs(q.x) - .17, edge), soften(abs(q.y) - .21, edge));
  vec2 bar = 1. - smoothstep(vec2(0.), vec2(.03 + blur * .3), abs(q - vec2(0., -.05)));
  float glow = exp(-dot(q, q) * 5.) * (.05 + blur * .5);
  return uWindowLight * (lit.x * lit.y * (1. - .2 * max(bar.x, bar.y)) + glow);
}

// f0: seen from the front. rim: at a grazing angle, which a rough coat never lets reach 1.
float fresnel(float facing, float f0, float rim) { return f0 + (rim - f0) * pow(1. - clamp(facing, 0., 1.), 5.); }

// The lamp itself on a rough shiny surface.
float glint(vec3 n, vec3 view, vec3 l, float rough) {
  vec3 h = normalize(view + l);
  float a = rough * rough, nh = max(dot(n, h), 0.), k = nh * nh * (a * a - 1.) + 1.;
  float lit = max(dot(n, l), 0.), seen = max(dot(n, view), .05);
  float d = a * a / (3.1416 * k * k);
  return d * lit / (4. * mix(lit * seen, 1., .35) + .05) * (.04 + .96 * pow(1. - max(dot(view, h), 0.), 5.));
}

/* ---------- on the film ---------- */

// Straight up to the middle tones, then a shoulder: white paper keeps its detail and the orange its colour.
vec3 develop(vec3 c) {
  vec3 bright = .5 + .5 * tanh((c - .5) / .5);
  c = mix(c, bright, step(.5, c));
  vec3 s = mix(12.92 * c, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  return s + (hash(gl_FragCoord.xy) - .5) * (2.2 / 255.);
}
`;

/** Vertex half of every material that is not the photos: position and normal in the studio, and in the piece. */
export const PLACE = /* glsl */ `
varying vec3 vAt, vNormal, vOwn, vOwnNormal;
#ifdef FULL
uniform float uGrow;         // a ring opens by this much, and stays as wide as it was
#endif
void main() {
  vec3 own = position;
#ifdef FULL
  if (uGrow > 0.) own.xz += normalize(own.xz) * uGrow;
#endif
  vec4 at = modelMatrix * vec4(own, 1.);
  vAt = at.xyz;
  vOwn = position;
  vOwnNormal = normal;
  vNormal = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

export const SEEN = /* glsl */ `
varying vec3 vAt, vNormal, vOwn, vOwnNormal;
`;
