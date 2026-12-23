import { RING, RINGS_OUTER, WEDGE, WEDGES } from '../measures';
import { f, LIGHT, SEEN } from './light';
import { VARNISH } from './varnish';

/** The globe of the authors: one slice of paper each, with a black rib over every cut. */
export const GLOBE = /* glsl */ `
${LIGHT}
${SEEN}
${VARNISH}
uniform sampler2D uPaper;
uniform vec3 uTops;        // the photos on the rings, blurred into one colour
uniform float uAppear;     // 1 once the paper is there

#ifdef FULL
uniform float uBand;       // 1: the rings are around the middle of the globe. 0: they went away
uniform sampler2D uFine;   // the same paper at twice the size, for a globe that fills the picture
uniform float uFineThere;
#endif

const float WEDGE = ${f(WEDGE)};

// Colour of the paper at a longitude and latitude of the globe itself.
vec3 paper(float lon, float lat) {
  vec2 at = vec2(.5 + lon / 6.2831853, .5 - lat / 3.1415927);
#ifdef FULL
  if (uFineThere > 0.) return mix(texture(uPaper, at).rgb, texture(uFine, at).rgb, uFineThere);
#endif
  return texture(uPaper, at).rgb;
}

void main() {
#ifdef FULL
  // The moving rib wipes the wedges from the left; its neighbour here is to the west.
  float ahead = peelAngle(vAt) - uPeel;
  if (ahead < 0.) discard;
#endif
  vec3 n = normalize(vNormal), own = normalize(vOwn);
  vec3 view = normalize(cameraPosition - vAt);
  Ray ray = toLamp(vAt);
  float lat = asin(clamp(own.y, -1., 1.)), lon = atan(own.x, own.z);
  float parallel = sqrt(max(1. - own.y * own.y, 0.));
  vec3 east = normalize(cross(uAxis, n) + 1e-5), north = cross(n, east);

  vec3 ink = paper(lon, lat);
  // Distance to the nearest rib, positive when it stands to the east.
  float across = lon / WEDGE + ${f(WEDGES / 2)};
  float rib = (floor(across + .5) - across) * WEDGE * parallel;
#ifdef FULL
  if (uPeel > -9. && ahead * parallel < abs(rib)) rib = -ahead * parallel;
#endif
  vec2 local = vec2(fract(across) * WEDGE * parallel, lat);

  vec4 fibre = texture(uGrain, local * 2.6), skin = texture(uGrain, local * 3.4 + .4), wave = texture(uGrain, local * .24);
  ink = mix(vec3(.05), printed(ink, fibre, wave), uAppear);

  /* ---------- lamp ---------- */
  float facing = dot(n + (east * (fibre.x - .5) + north * (fibre.y - .5)) * .13, ray.dir);
  float shade = ringLight(vAt, ray) * rodLight(vAt, ray, uRodA[0], uRodB[0]) * extraLight(vAt, ray);
  shade *= ribLight(rib, dot(ray.dir, east), facing);
  float dip = groove(rib);
  vec3 sun = uSun * (ray.power * uDay * reached(facing) * mix(1., shade, uModel));

  /* ---------- room ---------- */
  float high = dot(vAt - uRingCentre, uRingAxis);
  float above = smoothstep(-.12, .2, high);
  // Over the rings the floor is mostly hidden; under them the ceiling is.
  float sky = mix(.4, 1., above);
  float floorSeen = mix(1.5, .62, smoothstep(.02, .45, high));
#ifdef FULL
  sky = mix(1., sky, uBand);
  floorSeen = mix(1.12, floorSeen, uBand);
  above *= uBand;
#endif
  vec3 room = fill(n) * sky + bounce(vAt, n) * floorSeen;
  room += uTops * .35 * above * exp(-high * 2.6) * (1. - n.y * .5);
  room += cardLight(n);

  /* ---------- varnish ---------- */
  vec3 rough = roughened(n, east, north, skin, wave);
  vec3 seen = reflect(-view, rough);
  vec3 mirror = studio(vAt, seen, .13) * .5;
  float fall = dot(seen, uRingAxis), t = -high / fall;
  if (t > 0.) {
    float r = length(vAt + seen * t - uRingCentre), edge = .03 + .16 * t;
    float band = smoothstep(${f(RING.inner)} - edge, ${f(RING.inner)} + edge, r) * (1. - smoothstep(${f(RINGS_OUTER)} - edge, ${f(RINGS_OUTER)} + edge, r));
#ifdef FULL
    band *= uBand;
#endif
    mirror = mix(mirror, high > 0. ? uTops * .6 : uTops * .05, band * .85);
  }
  mirror += pane(seen, .13);

  vec3 colour = varnished(ink, sun + room, mirror, rough, view, skin.z, dip, ray, shade);
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
