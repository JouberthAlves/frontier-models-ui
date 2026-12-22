import { CURB_Y, DOME_RADIUS, GAMES, WATER_RADIUS, WATER_Y } from './geometry';

// One set of uniforms for every part of the water. Lights go from 0 to 1.
export const RIPPLES = 6;
/** Seconds a ripple lives. */
export const RIPPLE_LIFE = 2.8;
/** Width of a thread of light, radius of a bead, and how much a wave carries both. */
const THREAD = 0.015;
const BEAD = 0.052;
const SWAY = 0.5;
/** How high the light of the strip climbs the wall. */
export const WASH = 3.4;

const float = (n: number) => n.toFixed(4);

// Linear colours. A tube is almost white inside and its colour shows around it.
const NEON = /* glsl */ `const vec3 TUBE = vec3(1., .34, .07), TUBE_CORE = vec3(1., .78, .5), COVE = vec3(.16, .46, 1.), COVE_CORE = vec3(.72, .88, 1.);`;

const COMMON = /* glsl */ `
  uniform float uLight, uDay, uLamp, uProject, uRoom, uTime, uReach, uSource, uStrip;
  uniform sampler2D uNoise;
  const vec3 WARM = vec3(.871, .716, .479);
  ${NEON}
  // 1 where the ring of light has already passed.
  float lit(float r) { return smoothstep(0., .08, uLight) * (1. - smoothstep(uReach - 2.2, uReach, r)); }
  // Light broken by the surface, almost still.
  float caustics(vec2 p) {
    float a = texture2D(uNoise, p * .075 + uTime * vec2(.0021, .0013)).r, b = texture2D(uNoise, p * .068 - uTime * vec2(.0016, .0024) + .37).r;
    float v = 1. - abs(a - b) * 5.;
    return v * v * step(0., v);
  }`;

// The surface: the water uses the slope (xy) for the reflection, threads and beads use the height (z) to go up and down with it.
const WAVES = /* glsl */ `
  uniform vec4 uRipples[${RIPPLES}];
  vec3 ring(vec2 d, float front, float width, float pace) {
    float r = length(d) + .001, x = r - front, q = x / width;
    return vec3(d / r * cos(x * pace), sin(x * pace)) * exp(-q * q);
  }
  vec3 waves(vec2 p) {
    vec3 w = ring(p, uReach - .5, .55, 7.) * sqrt(1. - uLight) * smoothstep(0., .12, uLight) * .075 / (1. + length(p) * .1);
    for (int i = 0; i < ${RIPPLES}; i++) {
      float age = uTime - uRipples[i].z;
      if (age > 0. && age < ${float(RIPPLE_LIFE)}) w += ring(p - uRipples[i].xy, age * 1.05, .16 + age * .1, 15. - age * 2.) * uRipples[i].w * smoothstep(0., .15, age) * pow(1. - age / ${float(RIPPLE_LIFE)}, 1.6);
    }
    return w;
  }`;

const FLOATING = /* glsl */ `${COMMON}${WAVES}
  vec3 floating(vec3 p) { return p + waves(p.xz).xzy * ${float(SWAY)}; }`;

export const SURFACE_VERTEX = /* glsl */ `
  varying vec3 vPoint, vNormalWorld;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    vPoint = p.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;

/** Bottom, wall and curb of the basin: a single piece of stone slabs. */
export const BASIN = /* glsl */ `${COMMON}
  varying vec3 vPoint, vNormalWorld;
  float joint(float d, float halfWidth, float px) { return 1. - smoothstep(halfWidth - px, halfWidth + px, abs(d)); }
  void main() {
    float r = length(vPoint.xz), angle = atan(vPoint.z, vPoint.x) / 6.2831853;
    float wedge = fract(angle + 1. / 12.) * 6., cut = r * sin((fract(wedge + .5) - .5) * 1.0471976); // distance to the closest cut
    float c0 = 2.84, c1 = 4.02, c2 = 5.36, c3 = 6.86, wet = 1. - step(${float(WATER_Y)}, vPoint.y), ground = step(.5, vNormalWorld.y) * wet;
    float course = step(c0, r) + step(c1, r) + step(c2, r) + step(c3, r) + (1. - wet) * 3.;
    float circle = min(min(abs(r - c0), abs(r - c1)), min(abs(r - c2), abs(r - c3)));
    // In the middle of a slab the distance changes side and fwidth blows up: no line there.
    float px = fwidth(cut) + .0001, near = step(abs(cut), .3);
    float line = max(joint(cut, .016, px) * near, joint(circle, .016, fwidth(r) + .0001) * ground);
    float slab = fract(sin(floor(wedge) * 12.99 + course * 78.2) * 437.58);
    // Each slab has its own grain, along the circle, with the fine mark of the saw.
    float axis = floor(wedge) * 1.0471976;
    vec2 q = vec2(dot(vPoint.xz, vec2(cos(axis), sin(axis))) + vPoint.y, dot(vPoint.xz, vec2(-sin(axis), cos(axis))));
    float grain = texture2D(uNoise, q * vec2(3.1, .5) + slab).r * .4 + texture2D(uNoise, q * 2.3 + slab).r * .4 + texture2D(uNoise, q * .21 + slab).r * .2;
    vec3 stone = vec3(.052, .058, .064) * (.68 + slab * .55) * (.3 + grain * 1.45);
    // Worn edge: the border of each slab takes a little more light.
    float edge = max(smoothstep(.07, .02, abs(cut)), smoothstep(.07, .02, circle) * ground);
    stone *= 1. + edge * .35;
    stone *= 1. - line * .82;

    // Day and house lights come from above, and the maquette throws a wide shadow on the bottom.
    float shadow = mix(1., .3 + .7 * smoothstep(1.6, 3.7, r), ground);
    vec3 light = vec3(.86, .93, 1.) * max(uDay, uRoom) * (.35 + 1.75 * max(vNormalWorld.y, 0.)) * shadow * (1. + .35 * caustics(vPoint.xz) * ground);
    // The lamp sits under the foot of the maquette and runs close to the bottom.
    float fall = 1. / (1. + r * r * .055);
    vec3 low = normalize(vec3(-vPoint.x, .9, -vPoint.z));
    float caught = mix(max(dot(vNormalWorld, low), 0.), 1., .25);
    light += WARM * lit(r) * caught * fall * mix(1.9, 4.2, wet) * (.75 + .6 * caustics(vPoint.xz) * ground);
    // And what is left of the light of the photos, on the curb.
    light += WARM * uProject * .3 * (1. - wet) + COVE * lit(9.) * (1. - wet) * smoothstep(${float(WATER_RADIUS)}, ${float(DOME_RADIUS)}, r) * 3.4 * (1. - uRoom) + vec3(.02);
    vec3 color = stone * light;
    color *= 1. - .94 * smoothstep(${float(DOME_RADIUS - 0.24)}, ${float(DOME_RADIUS - 0.21)}, r); // shadow gap: the curb does not touch the wall
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`;

export const WATER = /* glsl */ `${COMMON}${WAVES}
  uniform sampler2D uReflection;
  uniform mat4 uMirror;
  uniform float uSeated;
  varying vec3 vPoint;
  void main() {
    float r = length(vPoint.xz), glow = lit(r), day = max(uDay, uRoom);
    // Breath: four long waves that never repeat together. Calmer with the house lights on.
    vec4 s = cos(vec4(dot(vPoint.xz, vec2(1.9, .7)), dot(vPoint.xz, vec2(-1.1, 2.6)), dot(vPoint.xz, vec2(3.4, -2.3)), dot(vPoint.xz, vec2(-4.1, -3.7))) + uTime * vec4(.31, -.43, .58, .71));
    vec2 n = (vec2(.9, .35) * s.x + vec2(-.4, .9) * s.y + vec2(.7, -.5) * s.z + vec2(-.6, -.55) * s.w) * .0026 * (1. - .6 * uRoom);
    vec2 stir = waves(vPoint.xz).xy;
    n += stir;

    vec3 v = normalize(cameraPosition - vPoint);
    vec2 away = -v.xz / max(length(v.xz), .02);
    float cosv = max(v.y, .02), fresnel = .03 + .72 * pow(clamp(1. - cosv - dot(n, v.xz), 0., 1.), 2.8);
    vec4 e = uMirror * vec4(vPoint, 1.);
    vec2 uv = e.xy / e.w + vec2(dot(n, vec2(-away.y, away.x)) * .5, dot(n, away) * 1.5);
    // Blur taller than wide, as in real water.
    vec3 reflection = vec3(0.);
    for (int i = -3; i <= 3; i++) {
      float k = float(i);
      reflection += texture2D(uReflection, uv + vec2(0., k * .0048), 1.4).rgb * exp(-k * k * .22);
    }
    // Darker than in pure water, so the threads can breathe. With the house lights on, it mirrors the lit dome.
    reflection *= smoothstep(.05, .3, uSeated) * mix(.27 * mix(.2, .62, max(glow, smoothstep(0., .3, uDay))), .3, uRoom);
    // The open roof shows whole in the water: a disc of sky that moves with the camera.
    float sky = 1. - smoothstep(6.9, 7.9, length(vPoint.xz - (v.xz / cosv - n * 3.) * 9.));

    vec3 color = (reflection + vec3(.6, .7, .77) * uDay * sky * (1. - uSeated * .6)) * fresnel;
    // The crest of a wave takes the warm light of the lamp.
    color += WARM * max(dot(stir, normalize(vPoint.xz)), 0.) * (.35 + glow) * uLamp * 2.2;
    float deep = 1. - exp(-.62 / cosv); // the lower the eye, the blacker the water
    color += mix(vec3(.0035, .005, .0058) * (day + uLamp), vec3(.075, .1, .112), uRoom) * deep;
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
    gl_FragColor.a = 1. - (1. - fresnel) * (1. - deep);
  }`;

/** Threads: a ribbon lying on the water, with its width given on screen, so it never vanishes nor thickens. */
export const THREAD_VERTEX = /* glsl */ `${FLOATING}
  attribute vec3 along;
  attribute vec3 mark; // fraction of the lap, side (-1 or 1), circuit
  uniform vec2 uScreen;
  uniform float uThin, uAnyFocus, uFocus[${GAMES}], uLaps[${GAMES}];
  varying float vSide, vHalf, vBehind, vStrength, vFine;
  void main() {
    int i = int(mark.z + .5);
    float focus = uFocus[i];
    vec3 p = floating(position), r = normalize(floating(position + along * .02) - p) * .02;
    vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(p + r, 1.), c = projectionMatrix * viewMatrix * vec4(p + vec3(-r.z, 0., r.x), 1.);
    vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uScreen + 1e-6), across = vec2(-d.y, d.x);
    float real = abs(dot((c.xy / c.w - a.xy / a.w) * uScreen, across)) / .02 * ${float(THREAD / 2)};
    vHalf = max(real, uThin) * (1. + .4 * focus);
    vFine = min(1., real / uThin);
    float reach = vHalf * 9. + 2.;
    vSide = mark.y * reach;
    vBehind = mark.x - uLaps[i];
    // The film of water over it does not let the light through evenly.
    vStrength = (mix(1., .45, uAnyFocus * (1. - focus)) + .7 * focus) * (.45 + 1.1 * texture2D(uNoise, p.xz * .22 + uTime * .004).r);
    a.xy += across * mark.y * reach / uScreen * a.w;
    gl_Position = a;
  }`;

export const THREAD_FRAGMENT = /* glsl */ `
  uniform float uDay, uLamp, uRoom, uHead, uSource;
  varying float vSide, vHalf, vBehind, vStrength, vFine;
  ${NEON}
  void main() {
    float d = abs(vSide), u = fract(vBehind), left = uHead - u;
    // It lights up from where the bead is; behind the bead the thread stays a little warmer, like a trail.
    float on = uHead >= 1. ? 1. : smoothstep(0., .012, left);
    float tip = uHead >= 1. ? 0. : on * exp(-max(0., left) * 14.) * (1. - smoothstep(.75, 1., uHead));
    float trail = on * exp((u - 1.) * 36.) * smoothstep(.75, 1., uHead);
    float strength = vStrength + .5 * trail + tip;
    float core = smoothstep(vHalf + .6, vHalf - .6, d) * mix(.5, 1., vFine);
    float power = on * (.35 + .65 * strength);
    // For the glow: a thick line of pure light.
    if (uSource > .5) {
      gl_FragColor = vec4(mix(TUBE, TUBE_CORE, .2) * core * power * 3.6 * (1. - uRoom), core);
      return;
    }
    vec3 off = vec3(.75, .82, .88) * uDay * .3 + TUBE_CORE * (uLamp * .02 + .004);
    vec3 color = mix(off, mix(TUBE, TUBE_CORE, .8) * (.6 + .5 * strength), on);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
    vec3 tube = gl_FragColor.rgb;
    // The light of the tube on the water beside it.
    float near = exp(-d / (vHalf * 1.7)) * smoothstep(vHalf * 9. + 2., vHalf * 3., d) * power;
    gl_FragColor = vec4(tube * core + vec3(1., .42, .13) * near * .42 * (1. - core), core) * (1. - uRoom);
  }`;

export const BEAD_VERTEX = /* glsl */ `${FLOATING}
  attribute float circuit;
  uniform vec2 uScreen;
  uniform float uThin, uFocus[${GAMES}];
  varying float vRadius;
  void main() {
    gl_Position = projectionMatrix * viewMatrix * vec4(floating(position), 1.);
    vRadius = max(${float(BEAD)} * projectionMatrix[1][1] * uScreen.y / gl_Position.w, uThin * 4.6) * (1. + .3 * uFocus[int(circuit + .5)]);
    gl_PointSize = 2. * vRadius + 2.;
  }`;

export const BEAD_FRAGMENT = /* glsl */ `
  uniform float uDay, uLamp, uLight, uRoom, uSource;
  varying float vRadius;
  void main() {
    vec2 p = (gl_PointCoord - .5) * (2. * vRadius + 2.) / vRadius;
    float d = length(p), cover = smoothstep(1., 1. - 1.4 / vRadius, d), volume = .62 + .38 * sqrt(max(0., 1. - d * d)) - .25 * p.y;
    float on = min(1., uLight * 5.);
    if (uSource > .5) {
      gl_FragColor = vec4(vec3(1., .07, .006) * 30. * on * (1. - uRoom), cover);
      return;
    }
    vec3 cold = vec3(.807, .175, .054) * volume * (.03 + .5 * uDay + .2 * uLamp);
    vec3 hot = mix(vec3(1., .74, .5), vec3(1., .07, .006), smoothstep(.3, .9, d));
    gl_FragColor = vec4(mix(cold, hot, on), cover * (1. - uRoom));
    #include <colorspace_fragment>
  }`;

/** The strip of light at the foot of the wall: it climbs the dome and goes out behind the photos. */
export const WALL_GLOW = /* glsl */ `${COMMON}
  varying vec3 vPoint;
  void main() {
    float h = max(vPoint.y - ${float(CURB_Y)}, 0.), a = atan(vPoint.z, vPoint.x) * 9.;
    float wave = .9 + .2 * caustics(vec2(a * 1.3, vPoint.y * 2.));
    float px = fwidth(h), strip = smoothstep(.04 + px, .04 - px, h) * uStrip;
    float wash = (exp(-h * 5.5) * .34 + exp(-h * 1.5) * .075) * smoothstep(${float(WASH)}, ${float(WASH * 0.5)}, h) * wave;
    vec3 color = COVE * wash + COVE_CORE * strip * 1.1;
    if (uSource > .5) color = mix(COVE, COVE_CORE, .2) * smoothstep(.13, .06, h) * 2.6 * uStrip;
    gl_FragColor = vec4(color * lit(9.) * (1. - uRoom), 1.);
    #include <colorspace_fragment>
  }`;
