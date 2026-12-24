import { START } from '../lamp';
import { f, LIGHT } from './light';

/** A sheet: x to the right, y up, z out of the printed face. It is as large as uSize says, and bent around its upright
 *  axis. */
export const PAPER_VERTEX = /* glsl */ `
varying vec3 vAt, vNormal;
varying vec3 vFlat;        // where it would be if the paper were not bent: the light knows papers as flat
varying vec2 vPlace;       // from the top left corner, in units of the studio
varying float vFace;       // 1: the printed side, 0: an edge, -1: the back
uniform vec3 uSize;        // width, height, thickness
uniform float uBend;       // radians from the left edge to the right one: the middle comes forward

void main() {
  vec3 own = position * uSize, side = normal;
  if (abs(uBend) > .0005) {
    float r = uSize.x / uBend, a = own.x / r, c = cos(a), s = sin(a);
    own = vec3((r + own.z) * s, own.y, (r + own.z) * c - r);
    side = vec3(normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s);
  }
  vec4 at = modelMatrix * vec4(own, 1.);
  vAt = at.xyz;
  vFlat = (modelMatrix * vec4(position * uSize, 1.)).xyz;
  vNormal = mat3(modelMatrix) * side;
  vPlace = (vec2(position.x, -position.y) + .5) * uSize.xy;
  vFace = normal.z;
  gl_Position = projectionMatrix * viewMatrix * at;
}
`;

/** A photo printed on heavy paper with a cream margin, or a bare sheet. */
export const PAPER = /* glsl */ `
uniform int uSelf;         // its place among the papers that throw a shadow: it throws none on itself
#define SELF uSelf
uniform int uRingOf;       // the ring it stands on, or -1: it takes no shade from the row it is part of
#define OWN uRingOf
#define OFF_MODEL
${LIGHT}
varying vec3 vAt, vNormal, vFlat;
varying vec2 vPlace;
varying float vFace;
uniform vec3 uSize;
uniform vec4 uMargin;      // cream around the picture: left, top, right, bottom
uniform vec3 uCream;       // the paper itself
uniform sampler2D uPicture, uNext;
uniform vec4 uCrop, uNextCrop; // part of each file that shows: left, top, width, height, from 0 to 1
uniform float uAppear;     // 0: bare paper, 1: printed
uniform float uTurn;       // 0: the picture, 1: the next one
uniform float uBlur;       // out of focus: width of the blur over the width of the picture
uniform float uNear;       // 0: it lies by the model. 1: it is held up in front, where the lamp counts as a sun
uniform float uBright;     // 1: as white as the lamp makes it. Lying on the table it is held against the orange, which is not
uniform float uGloss;      // lamination of the picture
uniform float uGrip;

const vec3 LAMP_START = vec3(${START.lamp.toArray().map(f).join()}), WINDOW_START = vec3(${START.window.toArray().map(f).join()});

vec3 look(sampler2D file, vec4 crop, vec2 q) {
  vec2 dx = dFdx(q), dy = dFdy(q);
  dx *= 1. + uBlur / max(length(dx), 1e-5);
  dy *= 1. + uBlur / max(length(dy), 1e-5);
  return textureGrad(file, crop.xy + clamp(q, .002, .998) * crop.zw, dx * crop.zw, dy * crop.zw).rgb;
}

// Ink on paper: a little deeper and fuller than on a screen, and a white that is not quite one.
vec3 ink(vec3 c) {
  c = pow(c, vec3(1.1)) * 1.2;
  return max(mix(vec3(dot(c, vec3(.3, .6, .1))), c, 1.1), 0.) * vec3(1.05, 1.04, 1.02);
}

// Held up in front, the floor under it says nothing about what is between it and the sun: it asks the first papers. One
// that close covers a part of the whole window, not only of the lamp, so its shadow is soft from the start. y: the room
// that is left beside the edge of a paper that lies over this one.
vec2 papersInFront(vec3 p, Ray ray) {
  vec2 light = vec2(1.);
  ray.spread = max(ray.spread, .3);
  for (int i = 0; i < min(uPlateCount, 6); i++) {
    if (i == SELF) continue;
    light.x *= plateLight(i, p, ray).x;
    vec4 at = texelFetch(uPlates, ivec2(0, i), 0), right = texelFetch(uPlates, ivec2(1, i), 0), up = texelFetch(uPlates, ivec2(2, i), 0);
    vec3 to = at.xyz - p;
    float over = dot(to, cross(right.xyz, up.xyz));
    if (over < .001 || over > .4) continue;
    vec2 past = abs(vec2(dot(to, right.xyz), dot(to, up.xyz))) - vec2(right.w, up.w);
    float away = length(max(past, 0.)) + min(max(past.x, past.y), 0.);
    light.y *= 1. - max(at.w, 0.) * exp(-over * 6.) * exp(-max(away, 0.) / (.012 + over * .55));
  }
  return light;
}

void main() {
  vec3 n = normalize(vNormal), view = normalize(cameraPosition - vAt);
  if (dot(n, view) < 0.) n = -n;
  Ray lamp = toLamp(vAt), sun = toSun();
  Ray ray = Ray(normalize(mix(lamp.dir, sun.dir, uNear)), mix(lamp.spread, sun.spread, uNear), mix(lamp.power, sun.power, uNear));

  vec4 fibre = texture(uGrain, vPlace * 2.3), wave = texture(uGrain, vPlace * .11 + .37);
  vec3 sheet = uCream * (1. + (fibre.z - .5) * .07 + (wave.w - .5) * .04), colour = sheet;
  float printed = 0., inside = 1.;
  if (vFace > .5 && uAppear > 0.) {
    vec2 room = uSize.xy - uMargin.xy - uMargin.zw, q = (vPlace - uMargin.xy) / room;
    vec2 past = (abs(q - .5) - .5) * room, soft = fwidth(vPlace) * .7 + uBlur * room.x * .5;
    vec2 edge = 1. - smoothstep(-soft, soft, past);
    inside = edge.x * edge.y;
    printed = inside * uAppear;
    vec3 photo = look(uPicture, uCrop, q);
    if (uTurn > 0.) photo = mix(photo, look(uNext, uNextCrop, q), uTurn);
    colour = mix(sheet, ink(photo), printed);
  }
  // The cut of the paper shows its core.
  if (abs(vFace) < .5) colour *= vec3(.86, .82, .76);

  // On its way up one answer turns into the other.
  float held = smoothstep(.15, .7, uNear);
  vec2 papers = vec2(1.);
  float light = 1.;
  if (held < 1.) {
    papers = platesLight(vAt, ray);
    light = lampLight(vAt, ray);
  }
  if (held > 0.) {
    vec2 front = papersInFront(vFlat, ray);
    papers = mix(papers, vec2(front.x, mix(.4, 1., front.y)), held);
    // The edge that lies over it takes a little of the sun too.
    light = mix(light, front.x * mix(.62, 1., front.y), held);
  }
  // A picture, or a page to read, is exposed as with the lamp and the window where they stand at the start, wherever on
  // the table it is, and a shadow on it is no darker than one on the table. Around a photo in the hand the margin still
  // answers to the lamp.
  float read = 1. - uAppear * (1. - inside), level = max(uNear, .75);
  vec3 way = LAMP_START - vAt;
  float good = mix(max(pow(dot(LAMP_START, LAMP_START) / dot(way, way), .32), .92), 1., uNear) * max(dot(n, normalize(mix(way, LAMP_START, level))), 0.);
  float sunlit = mix(ray.power * max(dot(n, normalize(mix(uLamp - vAt, uLamp, level))), 0.), good, mix(.7, 1., read));
  // The shadow that runs over a photo on the table goes on from the table over its margin. On the picture only a trace
  // of it is left: the work of the models is seen under any light.
  sunlit *= mix(mix(mix(.3, .8, printed), mix(.25, .42, read), uNear), 1., light);
  vec3 room = uFill * (.5 + .5 * n.y) + uWindowLight * (.0105 * max(dot(n, mix(uWindow[2], WINDOW_START, read)), 0.));
  // On the table its shadows are filled by all that lies lit around it: ink on it still reads there.
  colour *= uSun * uDay * sunlit * uBright + (room * 1.5 + bounce(vAt, n)) * papers.y * pow(uBright, 3.2);

  float gloss = 0.;
  if (vFace > .5) {
    vec3 side = normalize(cross(vec3(0., 1., 0.01), n)), up = cross(n, side);
    vec3 skin = normalize(n + (side * (wave.x - .5) + up * (wave.y - .5)) * .05);
    vec3 back = reflect(-view, skin);
    // The window in the lamination may shine on a picture, not lay a mist over it.
    gloss = fresnel(dot(skin, view), .022, .16) * mix(.25, 1., printed) * uGloss;
    colour = colour * (1. - gloss) + (studio(vAt, back, .2) * .25 + pane(back, .2) * mix(1., .16, read)) * gloss * papers.y;
    colour += uSun * uDay * ray.power * light * glint(skin, view, ray.dir, .42) * .1 * uGloss * printed;
  }
  colour *= 1. + uGrip * .1;
  gl_FragColor = vec4(develop(mix(uTableRoom, colour, uModel)), 1.);
}
`;
