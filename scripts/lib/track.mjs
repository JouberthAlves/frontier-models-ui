// Each racing run ships its circuit in its own track.json, and every model chose its own format.
// This module turns all of them into the same thing:
//   { name, len, climb, zones: [z1, z2, z3, z4, end], p: 240 × [x, z, height] }
// `p` is evenly spaced along the real lap, in metres; `zones` are fractions of the lap
// (the first can be negative and the last above 1 when Z1 wraps around the start line).

const SAMPLES = 240;
const STEPS = 24;

// Runs whose control points are a uniform cubic B-spline (the lap length only matches that way).
const B_SPLINE = new Set(['gpt-6.3-astra-persistent-v4', 'gpt-6.3-astra-max-v4']);

/** Control points as [x, z, height], whatever the source format is. */
function controlPoints(json) {
  const list = json.controlPoints ?? json.points ?? json.controls;
  if (!Array.isArray(list)) throw new Error('no control points found');
  return list.map(point => {
    if (Array.isArray(point)) return [point[0], point[2], point[1]]; // [x, y, z, width, bank]
    const xyz = point.position ?? point.p;
    if (xyz) return [xyz[0], xyz[2], xyz[1]];
    return [point.x, point.z, point.y];
  });
}

const lerp = (a, b, t0, t1, t) => a.map((v, k) => ((t1 - t) * v + (t - t0) * b[k]) / (t1 - t0));

function catmullRom(P) {
  const out = [];
  const n = P.length;
  const gap = (a, b) => Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5);
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    const t1 = gap(p0, p1);
    const t2 = t1 + gap(p1, p2);
    const t3 = t2 + gap(p2, p3);
    for (let j = 0; j < STEPS; j += 1) {
      const t = t1 + ((t2 - t1) * j) / STEPS;
      const a = lerp(p0, p1, 0, t1, t);
      const b = lerp(p1, p2, t1, t2, t);
      const c = lerp(p2, p3, t2, t3, t);
      out.push(lerp(lerp(a, b, 0, t2, t), lerp(b, c, t1, t3, t), t1, t2, t));
    }
  }
  return out;
}

function bSpline(P) {
  const out = [];
  const n = P.length;
  for (let i = 0; i < n; i += 1) {
    const q = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    for (let j = 0; j < STEPS; j += 1) {
      const u = j / STEPS;
      const w = [(1 - u) ** 3, 3 * u ** 3 - 6 * u * u + 4, -3 * u ** 3 + 3 * u * u + 3 * u + 1, u ** 3].map(v => v / 6);
      out.push([0, 1, 2].map(k => w.reduce((sum, v, m) => sum + v * q[m][k], 0)));
    }
  }
  return out;
}

/** Zone starts as control-point indexes (or metres), in the shape each model used. */
function zoneStarts(json, points, len, at) {
  const zones = json.zones;
  if (!zones) {
    // Every control point carries its zone name.
    return ['Z1', 'Z2', 'Z3', 'Z4'].map(z => at(json.controlPoints.findIndex(p => p.zone === z)));
  }
  if (zones.length === 5) {
    // Z1 is split around the start line: starts at the 5th entry, one lap earlier.
    return [at(zones[4].u0) - 1, ...zones.slice(1, 4).map(z => at(z.u0))];
  }
  if (zones[0].from !== undefined) {
    // Z1 may start before the start line: one lap earlier.
    return zones.map(({ from }, i) => at(from) - (i === 0 && from > zones[1].from ? 1 : 0));
  }
  return zones.map(z => {
    if (typeof z === 'number') return at(z);
    if (Array.isArray(z)) return at(z[1]);
    if (z.startS !== undefined) return z.startS / len;
    return at(z.fromPoint ?? z.control);
  });
}

export function readTrack(runId, text) {
  const json = JSON.parse(text.replace(/^\uFEFF/, ''));
  const points = controlPoints(json);
  const line = B_SPLINE.has(runId) ? bSpline(points) : catmullRom(points);

  const s = [0];
  line.forEach((a, i) => {
    const b = line[(i + 1) % line.length];
    s.push(s[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  });
  const len = s[line.length];
  const at = index => s[Math.min(line.length, Math.round(index * STEPS))] / len;

  const starts = zoneStarts(json, points, len, at);
  if (starts.length !== 4 || starts.some(v => !Number.isFinite(v))) throw new Error(`${runId}: could not read the 4 zones`);

  const p = [];
  for (let m = 0, j = 0; m < SAMPLES; m += 1) {
    const t = (len * m) / SAMPLES;
    while (s[j + 1] < t) j += 1;
    const f = (t - s[j]) / (s[j + 1] - s[j]);
    const a = line[j];
    const b = line[(j + 1) % line.length];
    p.push(a.map((v, k) => Math.round((v + (b[k] - v) * f) * 10) / 10));
  }
  const heights = p.map(q => q[2]);
  return {
    name: json.name,
    len: Math.round(len),
    climb: Math.round(Math.max(...heights) - Math.min(...heights)),
    zones: [...starts, starts[0] + 1].map(v => Math.round(v * 1e4) / 1e4),
    p
  };
}

/** Lap fractions of the photos on a ring: `perZone` in each of the 4 zones, so all runs line up by zone. */
export function photoStops(track, perZone = 10) {
  const z = track.zones;
  return Array.from({ length: perZone * 4 }, (_, i) => {
    const q = Math.floor(i / perZone);
    const t = ((i % perZone) + 0.35) / perZone;
    return (((z[q] + (z[q + 1] - z[q]) * t) % 1) + 1) % 1;
  });
}
