// Where each point of a turning planet shows in the picture, and back. Used by scripts/planet-maps.mjs;
// the shader of the dome does the same. Unit: equatorial radius of the globe. View axes: x right, y up,
// z to the viewer. Poses are 3 x 3, row major, planet to view. u is the picture: |u| = 1 is the limb.

const RAD = Math.PI / 180;

export const multiply = (a, b) =>
  Array.from({ length: 9 }, (_, i) => {
    const row = 3 * Math.floor(i / 3);
    return a[row] * b[i % 3] + a[row + 1] * b[(i % 3) + 3] + a[row + 2] * b[(i % 3) + 6];
  });

/** Rx(tilt) * Ry(turn) * rest, in degrees: what the hand does to the pose of the photo. */
export function turned(rest, turn, tilt) {
  const c = Math.cos(turn * RAD);
  const s = Math.sin(turn * RAD);
  const d = Math.cos(tilt * RAD);
  const t = Math.sin(tilt * RAD);
  return multiply(multiply([1, 0, 0, 0, d, -t, 0, t, d], [c, 0, s, 0, 1, 0, -s, 0, c]), rest);
}

/** Where a round globe has the normal n: the place of the picture whose light this ground gets. */
export function lightAt(nx, ny, nz, distance) {
  const scale = nz * distance < 1 ? 1 / Math.max(1e-9, Math.hypot(nx, ny)) : Math.sqrt(distance * distance - 1) / (distance - nz);
  return [nx * scale, ny * scale];
}

/**
 * The ray through u. Fills out with [hit, qx, qy, qz, vx, vy, facing]:
 * q: unit vector that reads the map (y of the planet divided by flat);
 * v: where the light is read. It is the place where a round globe has the same normal, so the light of a
 *    flattened planet keeps following its edge while it tilts. On a round globe v = u;
 * facing: cosine between the surface and the eye. Outside the globe hit is 0 and |v| > 1.
 */
export function trace(out, R, distance, flat, ux, uy) {
  const reach = Math.sqrt(distance * distance - 1);
  const ox = distance * R[6];
  const oy = (distance * R[7]) / flat;
  const oz = distance * R[8];
  const dx = R[0] * ux + R[3] * uy - R[6] * reach;
  const dy = (R[1] * ux + R[4] * uy - R[7] * reach) / flat;
  const dz = R[2] * ux + R[5] * uy - R[8] * reach;
  const a = dx * dx + dy * dy + dz * dz;
  const b = ox * dx + oy * dy + oz * dz;
  const root = b * b - a * (ox * ox + oy * oy + oz * oz - 1);
  const hit = root >= 0;
  const s = (-b - (hit ? Math.sqrt(root) : 0)) / a;
  const qx = ox + s * dx;
  const qy = oy + s * dy;
  const qz = oz + s * dz;
  // normal of the ellipsoid, in view axes
  const ny0 = qy / flat;
  let nx = R[0] * qx + R[1] * ny0 + R[2] * qz;
  let ny = R[3] * qx + R[4] * ny0 + R[5] * qz;
  let nz = R[6] * qx + R[7] * ny0 + R[8] * qz;
  const size = Math.hypot(nx, ny, nz);
  nx /= size;
  ny /= size;
  nz /= size;
  let [vx, vy] = lightAt(nx, ny, nz, distance);
  if (!hit) {
    const miss = Math.hypot(qx, qy, qz);
    const scale = (miss * reach) / Math.sqrt(distance * distance - miss * miss) / Math.max(1e-9, Math.hypot(nx, ny));
    [vx, vy] = [nx * scale, ny * scale];
  }
  out[0] = hit ? 1 : 0;
  out[1] = qx;
  out[2] = qy;
  out[3] = qz;
  out[4] = vx;
  out[5] = vy;
  out[6] = hit ? -(nx * ux + ny * uy - nz * reach) / Math.hypot(ux, uy, reach) : 0;
}

/** The other way: where the point q of the map shows. Fills out with [facing, ux, uy, nx, ny, nz],
 *  n the normal in view axes; hidden when facing <= 0. */
export function project(out, R, distance, flat, qx, qy, qz) {
  const reach = Math.sqrt(distance * distance - 1);
  const ey = qy * flat;
  const sy = qy / flat;
  const x = R[0] * qx + R[1] * ey + R[2] * qz;
  const y = R[3] * qx + R[4] * ey + R[5] * qz;
  const z = R[6] * qx + R[7] * ey + R[8] * qz;
  let nx = R[0] * qx + R[1] * sy + R[2] * qz;
  let ny = R[3] * qx + R[4] * sy + R[5] * qz;
  let nz = R[6] * qx + R[7] * sy + R[8] * qz;
  const size = Math.hypot(nx, ny, nz);
  nx /= size;
  ny /= size;
  nz /= size;
  out[0] = (nz * distance - (nx * x + ny * y + nz * z)) / Math.hypot(x, y, distance - z);
  const near = reach / (distance - z);
  out[1] = x * near;
  out[2] = y * near;
  out[3] = nx;
  out[4] = ny;
  out[5] = nz;
}
