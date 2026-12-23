import { clamp01 } from '../../lib/math';
import { cross, dot, flip, unit, type Turn, type Vec } from './planetMath';

// An open planet with no GPU: a ball drawn px by px, with the light that the 3D studio puts on it. That light comes from
// a photo of its white ball (public/still/planet-light.webp), taken apart into what the lamp gives, what the room gives
// and what the varnish mirrors, so that both versions are lit by the same lamp. The loops here run for every px of
// every frame of a turn: plain numbers only, nothing made on the way.

const TAU = Math.PI * 2;
/** Steps of the tables. Light goes up to 2: more than white, as in the studio. */
const FILM = 4096;
const BRIGHT = 2;
const TO_FILM = FILM / BRIGHT;
/** An albedo of 1 in the maps, which keep more steps in the dark than a byte has. */
export const WHITE = 40000;
/** The black rib that stands between two planets, in radians, and its paint. */
const RIB = { half: 0.0165, paint: 0.012 };
const [LAMP_SIZE, SUN] = [0.08, [1.07, 1, 0.92]];

/** From light to a px of the screen: `develop` of studio/glsl/light.ts. */
const film = Uint8Array.from({ length: FILM + 1 }, (_, i) => {
  const c = i / TO_FILM;
  const soft = c < 0.5 ? c : 0.5 + 0.5 * Math.tanh((c - 0.5) / 0.5);
  return Math.round(255 * (soft < 0.0031308 ? 12.92 * soft : 1.055 * soft ** (1 / 2.4) - 0.055));
});
const develop = (light: number) => film[light >= BRIGHT ? FILM : (light * TO_FILM) | 0];

/** Within a tenth of a px of the largest map, and several times faster than the exact one. */
function angle(y: number, x: number): number {
  const a = y < 0 ? -y : y;
  const b = x < 0 ? -x : x;
  const steep = a > b;
  const z = steep ? b / a : a / (b + 1e-12);
  const s = z * z;
  let t = z * (0.999866 + s * (-0.3302995 + s * (0.180141 + s * (-0.085133 + 0.0208351 * s))));
  if (steep) t = Math.PI / 2 - t;
  if (x < 0) t = Math.PI - t;
  return y < 0 ? -t : t;
}

/** A surface laid flat: longitude 0 in the middle, north up. Three numbers and a spare one for each px. */
export interface Skin {
  ink: Uint16Array;
  w: number;
  h: number;
  /** Polar radius over the one at the equator. */
  flat: number;
}

/** Rings from the inner edge to the outer, as sums from the first step on: the middle of any stretch is one subtraction.
 *  Colour on the side of the lamp and on the other, three numbers each, and how much they cover. */
export interface Film {
  lit: Float32Array;
  dark: Float32Array;
  cover: Float32Array;
  inner: number;
  outer: number;
}

/** The photo of the white ball goes past its edge by this much. */
const MARGIN = 1.06;
/** The photo of the white ball, eight numbers for each px: what the lamp gives, the three of the room, the three of the
 *  varnish, and a spare one. */
interface Light {
  size: number;
  data: Float32Array;
  /** From the middle of the ball, in the axes of the camera: the lens it was taken from, and the lamp. */
  eye: Vec;
  lamp: Vec;
}

/** Where the ball is on a canvas: its middle, px per unit at its distance, and the lens. */
interface Seat {
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
  eye: Vec;
}

/** What there is to draw. */
export interface Subject {
  /** From the axes of the planet to those of the camera, and how flat it is. */
  turn: Turn;
  flat: number;
  skin: Skin;
  film: Film | null;
  /** The second planet, to the right of a rib that stands at an angle from the middle of the picture. */
  other: { turn: Turn; skin: Skin; film: Film | null } | null;
  cut: number;
}

/** How much a ring stops from one radius to another: the middle of that stretch. */
function stopped({ cover, inner, outer }: Film, from: number, to: number): number {
  const steps = cover.length - 1;
  const k = steps / (outer - inner);
  const a = (from - inner) * k;
  const b = Math.max(a + 1, (to - inner) * k);
  return (sumTo(cover, b < 0 ? 0 : b > steps ? steps : b, 1, 0) - sumTo(cover, a < 0 ? 0 : a > steps ? steps : a, 1, 0)) / (b - a);
}
/** A sum up to a place between two steps. */
function sumTo(sums: Float32Array, at: number, of: number, k: number): number {
  const i = at | 0;
  const low = sums[i * of + k];
  return at > i ? low + (sums[(i + 1) * of + k] - low) * (at - i) : low;
}

export function createPainter(light: Light) {
  const { data: lights, size, lamp } = light;
  const lamp2 = dot(lamp, lamp);
  const [lx, ly, lz] = light.eye;
  const facing = unit(light.eye);
  // The last few px of that photo have the background in them: what lies there takes the light from a little further in.
  const rim = 1 / Math.hypot(lx, ly, lz) + 0.24;
  const span = Math.sqrt(1 - rim * rim);
  const half = size / 2;
  const reach = (half / MARGIN) * Math.sqrt(lz * lz - 1);
  /** Where the light on a surface that faces this way is in the table. */
  function lit(nx: number, ny: number, nz: number): number {
    const front = nx * facing[0] + ny * facing[1] + nz * facing[2];
    if (front < rim) {
      const k = span / Math.sqrt(1 - front * front);
      nx = (nx - front * facing[0]) * k + rim * facing[0];
      ny = (ny - front * facing[1]) * k + rim * facing[1];
      nz = (nz - front * facing[2]) * k + rim * facing[2];
    }
    const deep = 1 / (lz - nz);
    const u = half + reach * ((nx - lx) * deep + lx / lz);
    const v = half - reach * ((ny - ly) * deep + ly / lz);
    return ((v | 0) * size + (u | 0)) * 8;
  }

  /** Share of the lamp that gets through the rings to a point of the ball: `veilLight` of studio/glsl/extras.ts. */
  function through(rings: Film, nx: number, ny: number, nz: number, x: number, y: number, z: number): number {
    let wx = lamp[0] - x;
    let wy = lamp[1] - y;
    let wz = lamp[2] - z;
    const far = Math.sqrt(wx * wx + wy * wy + wz * wz);
    wx /= far;
    wy /= far;
    wz /= far;
    const lean = wx * nx + wy * ny + wz * nz;
    const t = -(x * nx + y * ny + z * nz) / lean;
    if (!(t > 0.002)) return 1;
    const hx = x + wx * t;
    const hy = y + wy * t;
    const hz = z + wz * t;
    const r = Math.sqrt(hx * hx + hy * hy + hz * hz);
    if (r > rings.outer + 0.3 || r < rings.inner - 0.3) return 1;
    const across = (hx * wx + hy * wy + hz * wz) / (r * lean);
    const w = ((t * LAMP_SIZE) / far) * Math.sqrt(1 + across * across) * 0.7 + 0.002;
    return 1 - stopped(rings, r - w, r + w);
  }

  let image: ImageData | null = null;
  let screen = new Uint32Array(0);
  /** The part of the rings that is closer than the ball: the stand is between the two. */
  let nearer: ImageData | null = null;
  let veil = new Uint32Array(0);
  /** How much of each px the ball has: what is behind it and what is in front of it have to know. */
  let taken = new Float32Array(0);

  function drawBall(seat: Seat, { turn, flat, skin, film: rings, other, cut }: Subject, north: Vec) {
    const { width, height, x, y, scale } = seat;
    const [ex, ey, ez] = seat.eye;
    const focal = scale * ez;
    const px = Math.hypot(ex, ey, ez) / focal;
    const [ox, oy] = [ex / ez, ey / ez];
    const [nx, ny, nz] = north;
    const press = 1 / flat - 1;
    const long0 = ex * nx + ey * ny + ez * nz;
    // Where its axis is as long as the others a flat planet is a perfect ball.
    const [px0, py0, pz0] = [ex + press * long0 * nx, ey + press * long0 * ny, ez + press * long0 * nz];
    const eye2 = px0 * px0 + py0 * py0 + pz0 * pz0;
    const front = unit(seat.eye);
    const side = unit(cross([0, 1, 0], front));
    const edge = side.map((s, k) => s * Math.cos(cut) - front[k] * Math.sin(cut));
    const [cx, cy, cz] = edge;
    const shared = other !== null;
    const [a, b] = [flip(turn), flip(other?.turn ?? turn)];
    const m = Float64Array.of(...a[0], ...a[1], ...a[2], ...b[0], ...b[1], ...b[2]);
    const skins = [skin, other?.skin ?? skin];
    const [left, right] = [Math.max(0, Math.floor(x - scale * 1.06 - 2)), Math.min(width, Math.ceil(x + scale * 1.06 + 2))];
    const [top, bottom] = [Math.max(0, Math.floor(y - scale * 1.06 - 2)), Math.min(height, Math.ceil(y + scale * 1.06 + 2))];
    const inside = (1 - px) ** 2;
    const outside = (1 + px) ** 2;

    for (let j = top; j < bottom; j++) {
      const dy = (y - j - 0.5) / focal - oy;
      for (let i = left; i < right; i++) {
        const dx = (i + 0.5 - x) / focal - ox;
        // From the lens through this px, in the space where the planet is a ball: eye + t (vx, vy, vz).
        const dn = press === 0 ? 0 : press * (dx * nx + dy * ny - nz);
        const vx = dx + dn * nx;
        const vy = dy + dn * ny;
        const vz = dn * nz - 1;
        const vv = vx * vx + vy * vy + vz * vz;
        const near = -(px0 * vx + py0 * vy + pz0 * vz) / vv;
        const pass = eye2 - near * near * vv;
        if (pass > outside) continue;
        const t = pass < 1 ? near - Math.sqrt((1 - pass) / vv) : near;
        let bx = px0 + t * vx;
        let by = py0 + t * vy;
        let bz = pz0 + t * vz;
        let on = 1;
        if (pass > inside) {
          const r = Math.sqrt(pass);
          on = clamp01((1 - r) / px + 0.5);
          if (on <= 0) continue;
          if (r > 1) {
            bx /= r;
            by /= r;
            bz /= r;
          }
        }
        let sx = bx;
        let sy = by;
        let sz = bz;
        if (press !== 0) {
          const lean = press * (bx * nx + by * ny + bz * nz);
          sx += lean * nx;
          sy += lean * ny;
          sz += lean * nz;
          const k = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz);
          sx *= k;
          sy *= k;
          sz *= k;
        }
        const at = lit(sx, sy, sz);
        const apart = shared ? bx * cx + by * cy + bz * cz : 1;
        const rib = apart < 0 ? -apart : apart;
        let r = RIB.paint;
        let g = RIB.paint;
        let blue = RIB.paint;
        if (rib >= RIB.half) {
          const k = shared && apart > 0 ? 9 : 0;
          const qx = m[k] * bx + m[k + 1] * by + m[k + 2] * bz;
          const qy = m[k + 3] * bx + m[k + 4] * by + m[k + 5] * bz;
          const qz = m[k + 6] * bx + m[k + 7] * by + m[k + 8] * bz;
          const { ink, w, h } = k ? skins[1] : skins[0];
          const flatness = 1 - qy * qy;
          let u = (0.5 + angle(qx, qz) / TAU) * w - 0.5;
          let v = (0.5 - angle(qy, flatness > 0 ? Math.sqrt(flatness) : 0) / Math.PI) * h - 0.5;
          if (u < 0) u += w;
          if (v < 0) v = 0;
          else if (v > h - 1.01) v = h - 1.01;
          const u0 = u | 0;
          const v0 = v | 0;
          const fx = u - u0;
          const fy = v - v0;
          const p0 = (v0 * w + u0) * 4;
          const p1 = u0 + 1 < w ? p0 + 4 : v0 * w * 4;
          const down = w * 4;
          const w3 = (fx * fy) / WHITE;
          const w2 = fy / WHITE - w3;
          const w1 = fx / WHITE - w3;
          const w0 = 1 / WHITE - w1 - w2 - w3;
          let sun = lights[at];
          if (rings !== null) {
            const over = k ? (other as { film: Film | null }).film : rings;
            if (over !== null) sun *= through(over, nx, ny, nz, bx, by, bz);
          }
          const dip = rib < 0.12 ? 1 - 0.42 * Math.exp((RIB.half - rib) * 42) : 1;
          r = (ink[p0] * w0 + ink[p1] * w1 + ink[p0 + down] * w2 + ink[p1 + down] * w3) * (sun * SUN[0] + lights[at + 1]) * dip;
          g = (ink[p0 + 1] * w0 + ink[p1 + 1] * w1 + ink[p0 + down + 1] * w2 + ink[p1 + down + 1] * w3) * (sun * SUN[1] + lights[at + 2]) * dip;
          blue = (ink[p0 + 2] * w0 + ink[p1 + 2] * w1 + ink[p0 + down + 2] * w2 + ink[p1 + down + 2] * w3) * (sun * SUN[2] + lights[at + 3]) * dip;
        }
        const put = j * width + i;
        taken[put] = on;
        screen[put] = (((on * 255) | 0) << 24) | (develop(blue + lights[at + 6]) << 16) | (develop(g + lights[at + 5]) << 8) | develop(r + lights[at + 4]);
      }
    }
  }

  function drawRings(seat: Seat, rings: Film, north: Vec, part: 0 | -1 | 1) {
    const { width, height, x, y, scale } = seat;
    const [ex, ey, ez] = seat.eye;
    const [nx, ny, nz] = north;
    const focal = scale * ez;
    const [ox, oy] = [ex / ez, ey / ez];
    const high = ex * nx + ey * ny + ez * nz;
    const seen = high < 0 ? -1 : 1;
    const side = unit(cross([0, 1, 0], unit(seat.eye)));
    const { lit: bright, dark, cover, inner, outer } = rings;
    const steps = cover.length - 1;
    const perUnit = steps / (outer - inner);
    const room = lit(nx * seen, ny * seen, nz * seen);
    const [r0, g0, b0] = [lights[room + 1] * 1.1, lights[room + 2] * 1.1, lights[room + 3] * 1.1];
    /** The lamp from the middle: what changes from there to the edge of a ring is small. */
    const first = Math.abs(dot(north, unit(lamp)));
    const size = scale * outer * 1.25 + 2;
    const [left, right] = [Math.max(0, Math.floor(x - size * Math.sqrt(1 - nx * nx * 0.98))), Math.min(width, Math.ceil(x + size * Math.sqrt(1 - nx * nx * 0.98)))];
    const [top, bottom] = [Math.max(0, Math.floor(y - size * Math.sqrt(1.02 - ny * ny))), Math.min(height, Math.ceil(y + size * Math.sqrt(1.02 - ny * ny)))];
    const above = new Float32Array(right - left + 1);

    for (let j = top; j < bottom; j++) {
      const dy = (y - j - 0.5) / focal - oy;
      let before = 0;
      for (let i = left; i < right; i++) {
        const dx = (i + 0.5 - x) / focal - ox;
        const t = -high / (dx * nx + dy * ny - nz);
        const hx = ex + t * dx;
        const hy = ey + t * dy;
        const hz = ez - t;
        const r = t > 0 ? Math.sqrt(hx * hx + hy * hy + hz * hz) : 99;
        // How much the radius changes from one px to the next.
        const wide = Math.max(Math.abs(r - before), Math.abs(r - above[i - left]));
        before = r;
        above[i - left] = r;
        if (r < inner - 0.03 || r > outer + 0.03 || wide > 0.5) continue;
        if (part && (hx * side[0] + hy * side[1] + hz * side[2]) * part < 0) continue;
        const put = j * width + i;
        const behind = hx * ex + hy * ey + hz * ez < 0;
        const ball = taken[put];
        if (behind && ball >= 1) continue;
        const a = (r - wide / 2 - inner) * perUnit;
        const b = Math.max(a + 1, a + wide * perUnit);
        const low = a < 0 ? 0 : a > steps ? steps : a;
        const up = b < 0 ? 0 : b > steps ? steps : b;
        if (up <= low) continue;
        const much = (sumTo(cover, up, 1, 0) - sumTo(cover, low, 1, 0)) / (b - a);
        if (much < 0.004) continue;

        const wx = lamp[0] - hx;
        const wy = lamp[1] - hy;
        const wz = lamp[2] - hz;
        const far2 = wx * wx + wy * wy + wz * wz;
        const far = Math.sqrt(far2);
        const lean = (wx * nx + wy * ny + wz * nz) / far;
        const s = -(hx * wx + hy * wy + hz * wz) / far;
        let free = 1;
        if (s > 0) {
          const past = (Math.sqrt(Math.max(0, r * r - s * s)) - 1) / ((s * LAMP_SIZE) / far + 0.004);
          free = past <= -1 ? 0 : past >= 1 ? 1 : 0.5 + past * (0.75 - 0.25 * past * past);
        }
        const day = lean * seen > 0;
        // Powers near 1, by their first terms.
        const f = Math.abs(lean) / first - 1;
        const p = lamp2 / far2 - 1;
        const sun = first ** 0.6 * (1 + f * (0.6 - 0.12 * f)) * (1 + p * (0.32 - 0.11 * p)) * free * (day ? 1 : 0.74);
        const k = 1 / (up - low);
        let red = (sumTo(bright, up, 3, 0) - sumTo(bright, low, 3, 0)) * k;
        let green = (sumTo(bright, up, 3, 1) - sumTo(bright, low, 3, 1)) * k;
        let blue = (sumTo(bright, up, 3, 2) - sumTo(bright, low, 3, 2)) * k;
        if (!day) {
          red = red * 0.54 + (sumTo(dark, up, 3, 0) - sumTo(dark, low, 3, 0)) * k * 0.25;
          green = green * 0.54 + (sumTo(dark, up, 3, 1) - sumTo(dark, low, 3, 1)) * k * 0.25;
          blue = blue * 0.54 + (sumTo(dark, up, 3, 2) - sumTo(dark, low, 3, 2)) * k * 0.25;
        }
        red = develop(red * (sun * SUN[0] + r0));
        green = develop(green * (sun * SUN[1] + g0));
        blue = develop(blue * (sun * SUN[2] + b0));

        const paint = (blue << 16) | (green << 8) | red;
        if (!behind) {
          veil[put] = ((much * 255) << 24) | paint;
          continue;
        }
        // Under what the ball leaves free, which is all of it but for the px of its edge.
        const over = ball > 0 ? screen[put] : 0;
        const mine = much * (1 - ball);
        const all = mine + ball;
        screen[put] =
          ((all * 255) << 24) |
          (((blue * mine + ((over >> 16) & 255) * ball) / all) << 16) |
          (((green * mine + ((over >> 8) & 255) * ball) / all) << 8) |
          ((red * mine + (over & 255) * ball) / all);
      }
    }
  }

  /** Draws the planet on a canvas and, on another one as large, the part of its rings that goes over the stand. */
  return (context: CanvasRenderingContext2D, front: CanvasRenderingContext2D, seat: Seat, subject: Subject) => {
    const { width, height } = seat;
    const { turn, film: rings, other } = subject;
    if (!image || image.width !== width || image.height !== height) {
      image = context.createImageData(width, height);
      screen = new Uint32Array(image.data.buffer);
      taken = new Float32Array(width * height);
      nearer = null;
    } else {
      screen.fill(0);
      taken.fill(0);
    }
    if (rings && !nearer) {
      nearer = front.createImageData(width, height);
      veil = new Uint32Array(nearer.data.buffer);
    } else if (rings) veil.fill(0);
    const north: Vec = [turn[0][1], turn[1][1], turn[2][1]];
    drawBall(seat, subject, north);
    if (rings) drawRings(seat, rings, north, other?.film ? -1 : 0);
    if (other?.film) drawRings(seat, other.film, north, 1);
    context.putImageData(image, 0, 0);
    if (rings && nearer) front.putImageData(nearer, 0, 0);
  };
}
export type Painter = ReturnType<typeof createPainter>;
