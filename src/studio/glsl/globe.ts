import { RIB, RING, RINGS_OUTER, WEDGE, WEDGES } from '../measures';
import { f, LIGHT, SEEN } from './light';

/** Printed paper on a ball, under a satin varnish. */
export const GLOBE = /* glsl */ `
${LIGHT}
${SEEN}
uniform sampler2D uPaper;
uniform vec3 uTops;        // the photos on the rings, blurred into one colour
uniform float uAppear;     // 1 once the paper is there

const float WEDGE = ${f(WEDGE)};

// Colour of the paper at a longitude and latitude of the globe itself.
vec3 paper(float lon, float lat) {
  vec2 at = vec2(.5 + lon / 6.2831853, .5 - lat / 3.1415927);
  return texture(uPaper, at).rgb;
}

void main() {
  vec3 n = normalize(vNormal), own = normalize(vOwn);
  vec3 view = normalize(cameraPosition - vAt);
  Ray ray = toLamp(vAt);
  float lat = asin(clamp(own.y, -1., 1.)), lon = atan(own.x, own.z);
  float parallel = sqrt(max(1. - own.y * own.y, 0.));
  vec3 east = normalize(cross(uRingAxis, n) + 1e-5), north = cross(n, east);

  vec3 ink = paper(lon, lat);
  // Distance to the nearest rib, positive when it stands to the east.
  float across = lon / WEDGE + ${f(WEDGES / 2)};
  float rib = (floor(across + .5) - across) * WEDGE * parallel;
  vec2 local = vec2(fract(across) * WEDGE * parallel, lat);

  vec4 fibre = texture(uGrain, local * 2.6), skin = texture(uGrain, local * 3.4 + .4), wave = texture(uGrain, local * .24);
  ink = pow(ink, vec3(1.1)) * (1. + (fibre.z - .5) * .1 + (wave.w - .5) * .06);
  ink = max(mix(vec3(dot(ink, vec3(.3, .6, .1))), ink, 1.1), 0.) * vec3(1.15, 1.1, 1.05);
  ink = mix(vec3(.05), ink, uAppear);

  /* ---------- lamp ---------- */
  float facing = dot(n + (east * (fibre.x - .5) + north * (fibre.y - .5)) * .13, ray.dir);
  // The lamp has a size: it sets over the edge little by little.
  float lit = facing > .05 ? facing : 5. * pow(max(facing + .05, 0.), 2.);
  // Low light slides off the varnish instead of reaching the paper: the ball turns dark sooner than bare paper would.
  lit = 1.13 * pow(min(lit, 1.), 1.6);
  float shade = ringLight(vAt, ray) * rodLight(vAt, ray, uRodA[0], uRodB[0]);
  float side = dot(ray.dir, east);
  float reach = ${f(RIB.height)} * abs(side) / max(facing, .12);
  float past = rib * sign(side);
  float thrown = past > 0. ? 1. - smoothstep(reach * .55, reach * 1.1 + .006, past - ${f(RIB.half)}) : 0.;
  shade *= 1. - thrown * .85;
  float groove = 1. - .42 * exp(-max(abs(rib) - ${f(RIB.half)}, 0.) * 42.);
  vec3 sun = uSun * (ray.power * uDay * lit * mix(1., shade, uModel));

  /* ---------- room ---------- */
  float high = dot(vAt - uRingCentre, uRingAxis);
  float above = smoothstep(-.12, .2, high);
  // Over the rings the floor is mostly hidden; under them the ceiling is.
  float sky = mix(.4, 1., above);
  float floorSeen = mix(1.5, .62, smoothstep(.02, .45, high));
  vec3 room = fill(n) * sky + bounce(vAt, n) * floorSeen;
  room += uTops * .35 * above * exp(-high * 2.6) * (1. - n.y * .5);

  /* ---------- varnish ---------- */
  vec3 rough = normalize(n + (east * (skin.x - .5) + north * (skin.y - .5)) * .12 + (east * (wave.x - .5) + north * (wave.y - .5)) * .018);
  vec3 seen = reflect(-view, rough);
  vec3 mirror = studio(vAt, seen, .13) * .5;
  float fall = dot(seen, uRingAxis), t = -high / fall;
  if (t > 0.) {
    float r = length(vAt + seen * t - uRingCentre), edge = .03 + .16 * t;
    float band = smoothstep(${f(RING.inner)} - edge, ${f(RING.inner)} + edge, r) * (1. - smoothstep(${f(RINGS_OUTER)} - edge, ${f(RINGS_OUTER)} + edge, r));
    mirror = mix(mirror, high > 0. ? uTops * .6 : uTops * .05, band * .85);
  }
  mirror += pane(seen, .13);
  float gloss = fresnel(dot(rough, view), .034, .15) * (.8 + .5 * (skin.z - .5));

  vec3 colour = ink * (sun + room) * groove * (1. - gloss);
  colour += mirror * gloss * mix(.72, 1., groove);
  colour += uSun * uDay * ray.power * glint(rough, view, ray.dir, .4) * shade * .05;
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
