import { DataTexture, FloatType, RedIntegerFormat, RGBAFormat, UnsignedByteType, Vector3, type Mesh } from 'three';
import { clamp, smooth } from '../lib/math';
import { DEEP, GRID } from './glsl/extras';
import { LAMP, type LightUniforms } from './lamp';
import { FLOOR, PLATES } from './measures';

/** A flat paper that throws a shadow. Its mesh says where it is; its size is in units of the mesh. */
export interface Plate {
  mesh: Mesh;
  width: number;
  height: number;
  /** How much of its shadow is there, 0 to 1. */
  strength: number;
  /** Held up in front of the camera, past the lamp: it shades the papers beside it there, and nothing on the table. */
  near?: boolean;
  /** Its shadow falls on the model alone. On the open table it would lie far from the paper, a dark box under the words,
   *  and a print on its way up would come out of the dark. */
  modelOnly?: boolean;
  /** Its place in the list, for its own shader: it throws no shadow on itself. -1: not in the list now. */
  index: { value: number };
}

/** A paper closer to the floor than this darkens it around, whatever the lamp does. */
const CLOSE = 0.5;
/** Under the lamp by this much, and over a little more, a paper still throws a shadow on the table. */
const UNDER = [0.3, 0.9] as const;

/** A patch of floor that is not there. */
const NOWHERE: [number, number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];

const shown = (mesh: Mesh) => {
  for (let o: Mesh['parent'] = mesh; o; o = o.parent) if (!o.visible) return false;
  return true;
};

/** The papers as the light sees them. A point asks only the few that lie between it and the lamp: the floor is cut in
 *  patches, each with its list, and every point of a ray of light ends on the same patch. */
export function createPlates(light: LightUniforms) {
  const papers = new Set<Plate>();
  const data = new Float32Array(PLATES * 12);
  const cells = new Uint8Array(GRID * DEEP * GRID);
  const list = new DataTexture(data, 3, PLATES, RGBAFormat, FloatType);
  const grid = new DataTexture(cells, GRID * DEEP, GRID, RedIntegerFormat, UnsignedByteType);
  grid.internalFormat = 'R8UI';
  list.needsUpdate = grid.needsUpdate = true;
  light.uPlates.value = list;
  light.uPlateGrid.value = grid;
  const [at, right, up, corner, lamp] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** What was sent last: papers at rest under a lamp at rest are not sent again. */
  let sent = '';

  /** Floor that a paper can darken: its shadow, and what is right under it. */
  function patch(): [number, number, number, number, number] {
    let [left, back, far, front, top] = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const add = (x: number, z: number, more: number) => {
      left = Math.min(left, x - more);
      far = Math.max(far, x + more);
      back = Math.min(back, z - more);
      front = Math.max(front, z + more);
    };
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      corner.copy(at).addScaledVector(right, a).addScaledVector(up, b);
      top = Math.max(top, corner.y);
      if (corner.y - FLOOR < CLOSE) add(corner.x, corner.z, 0.04 + (corner.y - FLOOR) * 1.5);
      const height = lamp.y - corner.y;
      if (height < UNDER[0]) continue;
      const past = (lamp.y - FLOOR) / height;
      add(lamp.x + (corner.x - lamp.x) * past, lamp.z + (corner.z - lamp.z) * past, 0.02 + LAMP.size * light.uPlateSoft.value * 1.6 * (past - 1));
    }
    return [left, back, far, front, top];
  }

  return {
    add(mesh: Mesh, index: Plate['index']): Plate {
      const plate = { mesh, width: 1, height: 1, strength: 1, index };
      papers.add(plate);
      return plate;
    },
    remove(plate: Plate) {
      papers.delete(plate);
    },
    /** After every paper and the lamp are where this frame wants them. */
    write() {
      lamp.copy(light.uLamp.value);
      const patches: ReturnType<typeof patch>[] = [];
      let count = 0;
      for (const plate of papers) {
        plate.index.value = -1;
        if (count === PLATES || plate.strength <= 0.001 || !shown(plate.mesh)) continue;
        const { matrixWorld } = plate.mesh;
        at.setFromMatrixPosition(matrixWorld);
        right.setFromMatrixColumn(matrixWorld, 0).multiplyScalar(plate.width / 2);
        up.setFromMatrixColumn(matrixWorld, 1).multiplyScalar(plate.height / 2);
        const area = plate.near ? NOWHERE : patch();
        const strength = plate.strength * (1 - smooth((area[4] - lamp.y + UNDER[1]) / (UNDER[1] - UNDER[0])));
        patches.push(area);
        const [wide, tall] = [right.length(), up.length()];
        right.divideScalar(wide || 1);
        up.divideScalar(tall || 1);
        data.set([at.x, at.y, at.z, plate.modelOnly ? -strength : strength, right.x, right.y, right.z, wide, up.x, up.y, up.z, tall], count * 12);
        plate.index.value = count++;
      }
      light.uPlateCount.value = count;
      if (!count) return;
      const now = `${lamp.toArray().join()} ${data.subarray(0, count * 12).join()}`;
      if (now === sent) return;
      sent = now;
      const seen = patches.filter(([left]) => left < Infinity);
      if (!seen.length) seen.push([0, 0, 1, 1, 0]);
      const [left, back] = [Math.min(...seen.map(p => p[0])), Math.min(...seen.map(p => p[1]))];
      const across = GRID / Math.max(0.01, Math.max(...seen.map(p => p[2])) - left);
      const away = GRID / Math.max(0.01, Math.max(...seen.map(p => p[3])) - back);
      light.uPlateBox.value.set(left, back, across, away);
      cells.fill(0);
      const cell = (n: number) => clamp(Math.floor(n), 0, GRID - 1);
      patches.forEach((p, i) => {
        if (p[0] === Infinity) return;
        for (let z = cell((p[1] - back) * away); z <= cell((p[3] - back) * away); z++) {
          for (let x = cell((p[0] - left) * across); x <= cell((p[2] - left) * across); x++) {
            const first = (z * GRID + x) * DEEP;
            for (let k = first; k < first + DEEP; k++) {
              if (cells[k]) continue;
              cells[k] = i + 1;
              break;
            }
          }
        }
      });
      list.needsUpdate = grid.needsUpdate = true;
    },
    dispose() {
      list.dispose();
      grid.dispose();
    }
  };
}
export type Plates = ReturnType<typeof createPlates>;
