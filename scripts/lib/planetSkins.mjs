// The shader of each project with its last step changed: instead of a globe in space, the whole planet on a sheet, at noon
// everywhere, with the light and the eye straight above each point. Colour, clouds, haze and shade stay the project's own.
// `slant` moves the light to the north-west of each point (1: 45 degrees), as the relief of a printed map is lit.
const VERTEX = `
struct FlatV { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) id: u32 };
@vertex fn flatV(@builtin(vertex_index) i: u32, @builtin(instance_index) id: u32) -> FlatV {
  let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return FlatV(vec4f(q * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), id);
}
fn flatLonLat(p: vec2f) -> vec2f { return vec2f((p.x / FLATW - 0.5) * 6.28318530717959, (0.5 - p.y / FLATH) * 3.14159265358979); }
fn flatSun(n: vec3f, east: vec3f, north: vec3f) -> vec3f { return normalize(n + SLANT * (north - east) * 0.70710678); }
`;
const head = ({ width, height, slant = 0 }) =>
  VERTEX.replaceAll('FLATW', width.toFixed(1)).replaceAll('FLATH', height.toFixed(1)).replaceAll('SLANT', slant.toFixed(4));
const swap = (code, from, to) => {
  if (!code.includes(from)) throw new Error(`the shader has changed, not found: ${from}`);
  return code.replaceAll(from, to);
};

// The glint of the sea lives in the eye, not on a paper: every project loses it here.
export const opus = (code, o) => swap(code, '(s.albedo * d + sp) * horizon', '(s.albedo * d) * horizon') + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  var B = bodies[v.id]; let at = flatLonLat(v.pos.xy); let c = cos(at.y);
  let X = vec3f(c * cos(at.x), c * sin(at.x), sin(at.y));
  let dx = vec3f(-X.y, X.x, 0.0) * (2.0 * PI / ${o.width}.0);
  let dy = vec3f(sin(at.y) * cos(at.x), sin(at.y) * sin(at.x), -c) * (PI / ${o.height}.0);
  let M = mat3x3f(qrot(B.q, vec3f(1., 0., 0.)), qrot(B.q, vec3f(0., 1., 0.)), qrot(B.q, vec3f(0., 0., 1.)));
  let N = normalize(M * (X / vec3f(1.0, 1.0, B.shape.x)));
  let east = M * vec3f(-sin(at.x), cos(at.x), 0.0);
  let L = flatSun(N, east, cross(N, east));
  B.light[0].dir = L; B.light[1].color = vec3f(0.0); B.bounce.w = 0.0; B.ringN.w = 0.0; B.shape.z = 0.0;
  for (var i = 0; i < 4; i++) { B.occ[i].w = 0.0; }
  var col = shadeBody(B, M * (X * vec3f(1.0, 1.0, B.shape.x)), X, N, N, geoOf(X, dx, dy, 0.0), M);
  if (B.atmo.x > 0.5) {
    var a = atmoOf(u32(B.atmo.x)); let st = B.atmo.y;
    a.Hr *= st; a.Hm *= st; a.top = 1.0 + (a.top - 1.0) * st; a.ray /= st; a.mie /= st; a.absorb /= st;
    let air = scatter(a, X * 1.5, -X, 0.5, X, 1.0, 18, 0.5);
    col = col * clamp(dot(air.T, vec3f(0.33, 0.34, 0.33)), 0.0, 1.0) + air.L * B.light[0].color;
  }
  return vec4f(col * F.exposure, 1.0);
}`;

const sonnetBody = code => {
  const c = swap(swap(code, 'B.sunDir.xyz', 'pSun'), 'B.camObj.xyz', 'pCam');
  return swap(c, '@fragment fn fs(in: V) -> @location(0) vec4f {', 'var<private> pSun: vec3f;\nvar<private> pCam: vec3f;\nfn shaded(in: V) -> vec4f {');
};
export const sonnet = (code, o) => {
  const alone = swap(swap(sonnetBody(code), 'let n = u32(B.info.x);', 'let n = 0u;'), 'B.shine.w', '0.0');
  return swap(alone, 'let spec = ggx(', 'let spec = 0.0 * ggx(') + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  let at = flatLonLat(v.pos.xy); let c = cos(at.y); let X = vec3f(c * cos(at.x), c * sin(at.x), sin(at.y));
  let k = 1.0 - B.shape.y; let n = normalize(vec3f(X.xy, X.z / max(k, 0.5))); let east = vec3f(-sin(at.x), cos(at.x), 0.0);
  var p: V; p.pos = v.pos; p.obj = X * vec3f(1.0, 1.0, k); p.dir = X; p.rot = vec4f(0.0, 0.0, 0.0, 1.0); p.heat = 0.0; p.tear = 0.0; p.cut = -1.0;
  pSun = flatSun(n, east, cross(n, east)); pCam = p.obj + n * 8.0;
  return shaded(p);
}`;
};
export const sonnetAir = (code, o) => sonnetBody(code) + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  let at = flatLonLat(v.pos.xy); let c = cos(at.y); let X = vec3f(c * cos(at.x), c * sin(at.x), sin(at.y));
  let k = vec3f(1.0, 1.0, 1.0 - B.shape.y);
  var p: V; p.pos = v.pos; p.obj = X * 0.5 * k; pCam = X * 3.0 * k; pSun = X * k;
  return shaded(p);
}`;

export const astraMax = (code, o) =>
  swap(code, 'extra+=vec3f(1.,.89,.69)*pow(gloss,148.)', 'extra+=0.*vec3f(1.,.89,.69)*pow(gloss,148.)') + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  var b = worlds[v.id]; let at = flatLonLat(v.pos.xy); let c = cos(at.y);
  let t = vec3f(c * sin(at.x), -c * cos(at.x), sin(at.y));
  let k = b.pole.xyz; let e = normalize(cross(vec3f(0., 1., 0.), k)); let u = turn(e, k, b.pole.w); let w = cross(k, u);
  let n = u * t.x + w * t.y + k * t.z; let east = u * cos(at.x) + w * sin(at.x);
  let L = flatSun(n, east, cross(n, east)); b.light = vec4f(L, b.light.w); b.attr.z = 0.; b.attr.w = 700.;
  return vec4f(surf(b, v.id, n, -n, t, 1.), 1.);
}`;

export const astraPersistent = (code, o) => swap(code, 'specular*vec3f(1.,.88,.73)', '0.*specular*vec3f(1.,.88,.73)') + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  var b = bodies[v.id]; let at = flatLonLat(v.pos.xy); let c = cos(at.y);
  let d = vec3f(c * cos(at.x), sin(at.y), c * sin(at.x));
  let n = b.prime.xyz * d.x + b.pole.xyz * d.y + b.east.xyz * d.z;
  let east = b.east.xyz * cos(at.x) - b.prime.xyz * sin(at.x); let north = normalize(b.pole.xyz - dot(b.pole.xyz, n) * n + vec3f(1e-9));
  let L = flatSun(n, east, north); b.light = vec4f(L, b.light.w); b.east.w = 0.; b.pole.w = 700.;
  let k = layer(b); let lod = max(0., log2(f32(textureDimensions(albedo).x) / ${o.width}.));
  return vec4f(material(geoUV(d), n, b, k, lod, 1., dot(n, L), 1., n) + atmosphere(n, 1., b), 1.);
}`;

// The rings: one row per side, from the inner to the outer edge. In full light, as the ground: the sun high over them. The
// eye is 24 degrees over the side it looks at, as low as the projects themselves place it, and across the light.
const RING = `
fn flatEye(n: vec3f, L: vec3f, row: f32) -> vec3f {
  let up = n * select(1.0, -1.0, dot(n, L) < 0.0) * select(1.0, -1.0, row > 1.0);
  return normalize(up * 0.4 + 0.65 * normalize(L - n * dot(n, L)) + 0.65 * normalize(cross(n, L)));
}
fn flatHigh(n: vec3f, L: vec3f) -> vec3f { return normalize(n * sign(dot(n, L)) * 0.9 + 0.44 * normalize(L - n * dot(n, L))); }
`;
// Each half of the rings is an instance of its own, behind the planet and in front of it.
export const opusRings = (code, o) => code + head(o) + RING + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  let B = bodies[v.id >> 1u]; let n = B.ringN.xyz; let L = flatHigh(n, B.light[0].dir); let V = flatEye(n, L, v.pos.y);
  let p = ringProfile(mix(B.ringR.x, B.ringR.y, v.pos.x / ${o.width}.0), B.ringR.x, B.ringR.y, B.ringR.z, log2(8192.0 / ${o.width}.0));
  let s = ringLight(p, B.ringN.w, dot(n, V), dot(n, L), dot(-V, L));
  return vec4f(B.light[0].color * s.rgb * F.exposure / max(s.a, 1e-3), s.a);
}`;
export const sonnetRings = (code, o) => sonnetBody(code) + head(o) + RING + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  let L = flatHigh(vec3f(0.0, 0.0, 1.0), B.sunDir.xyz); let out = normalize(vec3f(L.xy, 0.0));
  var p: V; p.pos = v.pos; p.obj = out * mix(B.ring.x, B.ring.y, v.pos.x / ${o.width}.0);
  pSun = L; pCam = p.obj + 6.0 * flatEye(vec3f(0.0, 0.0, 1.0), L, v.pos.y);
  let c = shaded(p); return vec4f(c.rgb / max(c.a, 1e-3), c.a);
}`;
export const astraMaxRings = (code, o) => code + head(o) + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  let b = worlds[v.id]; let c = ringColor(b, mix(b.ring.x, b.ring.y, v.pos.x / ${o.width}.0));
  let brightness = (.21 + .67 * sqrt(.9)) * select(1., .54 + 1.2 * (1. - c.a), v.pos.y > 1.);
  return vec4f(c.rgb * c.rgb * brightness, min(.96, c.a * 1.1));
}`;
export const astraPersistentRings = (code, o) => code + head(o) + RING + `
@fragment fn flatF(v: FlatV) -> @location(0) vec4f {
  var b = bodies[v.id]; b.pole.w = 1250.; let tex = ringMap(mix(b.ring.x, b.ring.y, v.pos.x / ${o.width}.0), b);
  let sun = flatHigh(b.pole.xyz, b.light.xyz); let ray = -flatEye(b.pole.xyz, sun, v.pos.y);
  let scatter = select(.93, .27 + .42 * pow(max(0., dot(sun, ray)), 4.), v.pos.y > 1.);
  let lum = .012 + (abs(dot(sun, b.pole.xyz)) * .57 + .39) * scatter;
  return vec4f(tex.rgb * tex.rgb * lum, 1. - pow(1. - min(.993, tex.w), min(3., .37 / .4)));
}`;
