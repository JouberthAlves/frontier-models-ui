import { PHOTO, PRINT, RING } from '../measures';
import { f, LIGHT } from './light';

/** Forty photos of a ring, bent along it. One box, drawn once per photo: x along the ring, y up, z to the outside. */
export const PRINTS_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal;
varying vec2 vPhoto;       // 0 to 1, from the top left corner of the photo
flat varying float vIndex;
varying float vTop;
uniform float uLap, uRadius;

void main() {
  float index = float(gl_InstanceID);
  float turn = (index - uLap) * ${f(PHOTO)} + position.x * (${f(PHOTO)} - ${f(PRINT.seam)} / uRadius);
  float r = uRadius + position.z * ${f(PRINT.height)};
  vec3 out3 = vec3(sin(turn), 0., cos(turn)), along = vec3(cos(turn), 0., -sin(turn));
  vec3 own = out3 * r + vec3(0., ${f(RING.y)} + (position.y + .5) * ${f(PRINT.thickness)}, 0.);
  vec4 at = modelMatrix * vec4(own, 1.);
  vAt = at.xyz;
  vNormal = mat3(modelMatrix) * (along * normal.x + vec3(0., normal.y, 0.) + out3 * normal.z);
  vPhoto = vec2(position.x + .5, position.z + .5);
  vIndex = index;
  vTop = step(.5, normal.y);
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

/** A print with a light lamination. */
export const PRINTS = /* glsl */ `
${LIGHT}
varying vec3 vAt, vNormal;
varying vec2 vPhoto;
flat varying float vIndex;
varying float vTop;
uniform sampler2D uSheet;
uniform float uShape;      // width over height of a photo on this ring
uniform float uAppear, uGrip;
uniform vec2 uFocus;       // distance in focus, and how fast it blurs away from it

const float CLOSE = .66;   // share of the height of a photo that a print shows

// Photo of the sheet: 5 columns, 8 rows. The print is a close-up of it, with the car in the lower third and the
// place it drives through above: centred on the car, a print this small reads as a stripe of road.
vec3 photo(vec2 p) {
  vec2 shown = vec2(uShape / 1.7778, 1.) * min(CLOSE, 1.7778 / uShape);
  vec2 q = vec2(.5, .52) + (p - .5) * shown;
  vec2 grid = vec2(5., 8.), cell = vec2(mod(vIndex, 5.), floor(vIndex / 5.));
  float blur = 1. + uFocus.y * max(length(cameraPosition - vAt) - uFocus.x, 0.);
  vec2 dx = dFdx(vPhoto) * shown / grid * blur, dy = dFdy(vPhoto) * shown / grid * blur;
  return textureGrad(uSheet, (cell + clamp(q, .012, .988)) / grid, dx, dy).rgb;
}

// Ink on paper: deeper darks than a screen, a little more colour, and a white that is not quite one.
vec3 print(vec3 c) {
  c = pow(c, vec3(1.22)) * 1.3;
  float grey = dot(c, vec3(.3, .6, .1));
  return max(mix(vec3(grey), c, 1.3), 0.) * vec3(1.06, 1.05, 1.03);
}

void main() {
  vec3 n = normalize(vNormal), view = normalize(cameraPosition - vAt);
  Ray ray = toLamp(vAt);
  vec3 ink = mix(vec3(.03, .028, .026), print(photo(vPhoto)), uAppear);
  // The paper shows in the cut, along the ring.
  float rim = min(vPhoto.y, 1. - vPhoto.y) * ${f(PRINT.height)}, wide = fwidth(vPhoto.y) * ${f(PRINT.height)};
  float cut = clamp(.0022 / max(wide, .0022), 0., 1.) * (1. - smoothstep(.0022, .0022 + wide, rim));
  ink = mix(vec3(.24, .17, .09), ink, vTop * (1. - .35 * cut));

  float light = ballLight(vAt, ray) * rodLight(vAt, ray, uRodA[0], uRodB[0]);
  float facing = max(dot(n, ray.dir), 0.);
  float globe = 1. / dot(vAt, vAt);
  vec3 colour = ink * (uSun * uDay * ray.power * facing * light + fill(n) * (1. - .45 * globe) + bounce(vAt, n));

  // The lamination reflects the backdrop, the window and the globe, in waves.
  vec4 wave = texture(uGrain, vec2(vIndex * .37 + vPhoto.x * .16, vPhoto.y * .07 + vIndex * .11));
  vec3 skin = normalize(n + vec3(wave.x - .5, 0., wave.y - .5) * .06);
  vec3 seen = reflect(-view, skin);
  vec3 mirror = studio(vAt, seen, .16) * .25 + pane(seen, .16);
  float t = -dot(vAt, seen);
  if (t > 0.) {
    float past = sqrt(max(dot(vAt, vAt) - t * t, 0.)) - 1.;
    mirror *= 1. - .82 * (1. - smoothstep(-.05 - .1 * t, .05 + .1 * t, past));
  }
  float gloss = fresnel(dot(skin, view), .02, .17);
  colour = colour * (1. - gloss) + mirror * gloss;
  colour += uSun * uDay * ray.power * light * glint(skin, view, ray.dir, .4) * .12;
  colour *= 1. + uGrip * .16;
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
