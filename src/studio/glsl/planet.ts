import { CUP } from '../measures';
import { f, LIGHT, SEEN } from './light';
import { VARNISH } from './varnish';

/** Narrow slices that the paper of an open planet is cut in, like that of any globe: only its grain shows them. */
const GORES = 12;

/** A whole planet on the stand, printed on the same paper as the wedges. A rib that crosses it changes what is printed
 *  (WAS, NOW), and another one may stand in the middle, with a second author to its right. */
export const PLANET = /* glsl */ `
${LIGHT}
${SEEN}
${VARNISH}
uniform sampler2D uWas, uWasOther, uNow, uNowOther;
uniform sampler2D uNowLarge, uNowOtherLarge;
uniform vec2 uLarge;                  // how much of those two shows: they come up over the usual ones
uniform mat3 uWasTurn, uNowTurn;      // from the studio to the planet: y is its north, z the middle of its map
uniform vec2 uWasInk, uWasOtherInk, uNowInk, uNowOtherInk;  // how light and how contrasted each one is printed
uniform float uSweep;                 // angle the rib reached: to its left it is NOW
uniform float uDivide;                // angle of the rib between two authors

const float TAU = 6.2831853;

// A map around the planet. s: from its middle, sx and sy: how that changes from one px to the next. The size of the
// step on the map comes from those, so that the edge of the map meets its start with no seam.
vec3 surface(sampler2D map, mat3 turn, vec2 inked, vec3 s, vec3 sx, vec3 sy) {
  vec3 q = turn * s, qx = turn * sx, qy = turn * sy;
  float round2 = max(q.x * q.x + q.z * q.z, 1e-5), parallel = sqrt(round2);
  vec2 at = vec2(.5 + atan(q.x, q.z) / TAU, .5 - asin(clamp(q.y, -1., 1.)) * 2. / TAU);
  vec2 dx = vec2((q.z * qx.x - q.x * qx.z) / round2, -2. * qx.y / parallel) / TAU;
  vec2 dy = vec2((q.z * qy.x - q.x * qy.z) / round2, -2. * qy.y / parallel) / TAU;
  vec2 size = vec2(textureSize(map, 0));
  float stride = max(length(dx * size), length(dy * size));
  vec3 ink = vec3(0.);
  if (stride > .7) ink = textureGrad(map, at, dx, dy).rgb;
  if (stride < .82) {
    // Closer than the map is fine: a curve through its px instead of straight lines keeps the coasts crisp.
    vec2 p = at * size, mid = floor(p - .5) + .5, t = p - mid;
    vec2 w0 = t * (-.5 + t * (1. - .5 * t)), w1 = 1. + t * t * (-2.5 + 1.5 * t), w2 = t * (.5 + t * (2. - 1.5 * t)), w3 = t * t * (-.5 + .5 * t);
    vec2 w12 = w1 + w2, a = (mid - 1.) / size, b = (mid + w2 / w12) / size, c = (mid + 2.) / size;
    vec4 sum = vec4(textureLod(map, b, 0.).rgb, 1.) * (w12.x * w12.y);
    sum += vec4(textureLod(map, vec2(b.x, a.y), 0.).rgb, 1.) * (w12.x * w0.y) + vec4(textureLod(map, vec2(a.x, b.y), 0.).rgb, 1.) * (w0.x * w12.y);
    sum += vec4(textureLod(map, vec2(c.x, b.y), 0.).rgb, 1.) * (w3.x * w12.y) + vec4(textureLod(map, vec2(b.x, c.y), 0.).rgb, 1.) * (w12.x * w3.y);
    ink = mix(max(sum.rgb / sum.a, 0.), ink, smoothstep(.7, .82, stride));
  }
  return inked.x * pow(ink, vec3(inked.y));
}

void main() {
  float at = peelAngle(vAt);
  vec3 s = normalize(vOwn), sx = dFdx(vOwn), sy = dFdy(vOwn);
  if (at > uPeel) discard;
  vec3 n = normalize(uBallIn * s);
  vec3 view = normalize(cameraPosition - vAt);
  Ray ray = toLamp(vAt);

  bool now = at < uSweep, other = at > uDivide;
  vec3 ink;
  if (now) {
    ink = other ? surface(uNowOther, uNowTurn, uNowOtherInk, s, sx, sy) : surface(uNow, uNowTurn, uNowInk, s, sx, sy);
    float large = other ? uLarge.y : uLarge.x;
    if (large > 0.) ink = mix(ink, other ? surface(uNowOtherLarge, uNowTurn, uNowOtherInk, s, sx, sy) : surface(uNowLarge, uNowTurn, uNowInk, s, sx, sy), large);
  }
  else ink = other ? surface(uWasOther, uWasTurn, uWasOtherInk, s, sx, sy) : surface(uWas, uWasTurn, uWasInk, s, sx, sy);

  // The nearest rib, positive when it stands to the right of the picture.
  float parallel = length(s - uPeelView[1] * dot(s, uPeelView[1]));
  float moving = min(uSweep, uPeel) - at, still = uDivide - at;
  float rib = (abs(moving) < abs(still) ? moving : still) * parallel;

  /* ---------- paper ---------- */
  vec3 q = (now ? uNowTurn : uWasTurn) * s;
  vec3 east = normalize(vec3(q.z, 0., -q.x) + vec3(1e-5)) * (now ? uNowTurn : uWasTurn), north = cross(n, east);
  float around = atan(q.x, q.z) * ${f(GORES)} / TAU, low = length(q.xz);
  vec2 local = vec2((fract(around) - .5) * TAU / ${f(GORES)} * low, asin(clamp(q.y, -1., 1.))) + floor(around) * vec2(.37, .19);
  vec2 dx = vec2(length(sx), 0.), dy = vec2(0., length(sy));
  vec4 fibre = textureGrad(uGrain, local * 2.6, dx * 2.6, dy * 2.6), skin = textureGrad(uGrain, local * 3.4 + .4, dx * 3.4, dy * 3.4);
  // The broad waves of the varnish show in what it mirrors: they have to go around without a cut.
  vec4 wave = texture(uGrain, vec2(q.x + q.z * .6, q.y - q.z * .5 + q.x * .3) * .2);
  ink = printed(ink, fibre, wave);

  /* ---------- lamp ---------- */
  float facing = dot(n + (east * (fibre.x - .5) + north * (fibre.y - .5)) * .13, ray.dir);
  float shade = rodLight(vAt, ray, uRodA[0], uRodB[0]) * extraLight(vAt, ray);
  shade *= ribLight(rib, dot(ray.dir, cross(uPeelView[1], n)), facing);
  // Next to the ring it rests on the room does not reach the paper.
  float foot = length(vec2(length(vAt.xz) - ${f(CUP.radius)}, vAt.y - ${f(CUP.y)}));
  float dip = groove(rib) * (1. - uCup.z * .55 * exp(-foot * 13.));
  vec3 sun = uSun * (ray.power * uDay * reached(facing) * shade);
  vec3 room = fill(n) + bounce(vAt, n) * 1.12 + cardLight(n);

  /* ---------- varnish ---------- */
  vec3 rough = roughened(n, east, north, skin, wave);
  vec3 back = reflect(-view, rough);
  vec3 mirror = studio(vAt, back, .13) * .5 + pane(back, .13);

  vec3 colour = varnished(ink, sun + room, mirror, rough, view, skin.z, dip, ray, shade);
  gl_FragColor = vec4(develop(colour), 1.);
}
`;

/** The rings of a planet: a thin printed film, clear where they let the light through. Half of one when two authors
 *  share the planet. */
export const VEIL_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal, vOwn, vOwnNormal;
varying float vAcross;
uniform vec2 uSize;        // inner and outer radius
void main() {
  // The corners of a circle made of straight lines cut into it a little.
  vec4 at = modelMatrix * vec4(position * mix(uSize.x * .9995, uSize.y * 1.0005, uv.x), 1.);
  vAt = at.xyz;
  vOwn = position;
  vNormal = vOwnNormal = mat3(modelMatrix) * vec3(0., 1., 0.);
  vAcross = uv.x;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;
export const VEIL = /* glsl */ `
${LIGHT}
${SEEN}
varying float vAcross;
uniform sampler2D uLit, uDark;   // from the inner edge to the outer: colour and cover, on the side of the lamp and behind
uniform vec2 uSize;
uniform float uHalf;             // 0: all of it. 1: right of the cut, -1: left of it

void main() {
  vec3 from = vAt - uBall;
  if (uHalf * (dot(from, uVeilCut.xyz) - uVeilCut.w) < 0.) discard;
  float r = length(from), wide = uSize.y - uSize.x, t = (r - uSize.x) / wide;
  float px = max(length(vec2(dFdx(r), dFdy(r))), 1e-5);
  vec2 along = vec2(px / wide, 0.);
  vec4 lit = textureGrad(uLit, vec2(t, .5), along, vec2(0.)), dark = textureGrad(uDark, vec2(t, .5), along, vec2(0.));
  float edge = clamp(min(r - uSize.x, uSize.y - r) / px + .5, 0., 1.);
  // Under the paper of the globe it has not come out yet.
  float cover = lit.a * edge;
  if (cover < .003) discard;

  vec3 view = normalize(cameraPosition - vAt), n = normalize(vNormal);
  if (dot(n, view) < 0.) n = -n;
  Ray ray = toLamp(vAt);
  // Nothing but its own globe ever stands between it and the lamp.
  float facing = dot(n, ray.dir), light = ballLight(vAt, ray);
  vec4 fibre = texture(uGrain, vec2(atan(vOwn.x, vOwn.z) * 1.6, r * 2.6));
  // A film scatters: it stays bright when the lamp only grazes it, and some of it comes through to the other side.
  vec3 ink = facing > 0. ? lit.rgb : mix(lit.rgb * .72, dark.rgb, .25);
  float sun = pow(abs(facing), .6) * (facing > 0. ? 1. : .74);
  vec3 colour = ink * (1. + (fibre.z - .5) * .12) * (uSun * uDay * ray.power * sun * light + fill(n) * 1.4 + bounce(vAt, n));

  vec3 seen = reflect(-view, normalize(n + vec3(fibre.x - .5, 0., fibre.y - .5) * .05));
  float gloss = fresnel(dot(n, view), .03, .22);
  vec3 shine = (studio(vAt, seen, .16) * .5 + pane(seen, .16)) * gloss * cover;
  // Laid over what is behind in the colours of the screen.
  vec3 whole = develop(colour * (1. - gloss) + shine);
  gl_FragColor = vec4(whole * cover, cover);
}
`;
