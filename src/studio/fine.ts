import type { IUniform, Texture, Vector2 } from 'three';
import { racingArena } from '../data/archive';
import { photoSrc, REST, SHEET } from '../data/assets';
import { FEW, loadBitmap } from '../lib/images';
import { PHOTOS } from '../lib/lap';
import { mod } from '../lib/math';
import { textureOf } from './pictures';
import type { Kit } from './places/place';

/** How many photos of a ring show their large file at the same time: the ones in front, two to each side. */
export const FINE = 5;
/** Up to how many px across the photo of the sheet still looks sharp: a little under what it has. */
const ENOUGH = (SHEET.large / 5) * 0.7;

/** A large picture in the size it is needed. Null: it could not be had. */
export async function loadSized(src: string, width: number, shape = 16 / 9): Promise<Texture | null> {
  const bitmap = await loadBitmap(src, { width, height: width / shape }, FEW);
  return bitmap && textureOf(bitmap);
}

/** Gives the photos in front of the elected row their large files, once the lap rests. The others keep the sheet, which
 *  has all the px they can show. */
export function createFine(kit: Kit) {
  /** How many px each file that is up has across: a window that grows needs it again. */
  const wide = Array<number>(FINE).fill(0);
  let wanted = '';
  let timer = 0;
  let disposed = false;

  function clear(ring: number, k: number) {
    const { uFine, uFineOf } = kit.model.rings[ring].uniforms as unknown as { uFine: IUniform<(Texture | null)[]>; uFineOf: IUniform<Vector2[]> };
    uFine.value[k]?.dispose();
    uFine.value[k] = null;
    uFineOf.value[k].set(-1, 0);
    wide[k] = 0;
    return { uFine, of: uFineOf.value[k] };
  }

  async function bring(ring: number, photo: number, width: number, key: string) {
    const k = photo % FINE;
    const { uFineOf } = kit.model.rings[ring].uniforms;
    const same = () => (uFineOf.value as Vector2[])[k].x === photo;
    if (same() && wide[k] >= width) return;
    const texture = await loadSized(photoSrc(racingArena[ring].id, photo), width);
    if (!texture) return;
    if (disposed || key !== wanted) return texture.dispose();
    const sharper = same();
    const { uFine, of } = clear(ring, k);
    uFine.value[k] = texture;
    wide[k] = width;
    of.set(photo, sharper ? 1 : 0);
    if (sharper) return kit.wake();
    kit.show({
      get value() {
        return of.x === photo ? of.y : 1;
      },
      set value(much) {
        if (of.x === photo) of.y = much;
      }
    });
  }

  return {
    /** The photo in front, and how many px of the screen it takes across. Asked every frame. */
    want(ring: number, photo: number, px: number) {
      const width = px > ENOUGH ? Math.min(1920, Math.ceil(px / 128) * 128) : 0;
      const key = `${ring} ${photo} ${width}`;
      if (key === wanted) return;
      wanted = key;
      window.clearTimeout(timer);
      if (!width) return;
      timer = window.setTimeout(() => {
        for (const by of [0, 1, -1, 2, -2]) void bring(ring, mod(photo + by, PHOTOS), width, key);
      }, REST);
    },
    /** A game that is no longer the elected one lets its files go. */
    release(ring: number) {
      window.clearTimeout(timer);
      wanted = '';
      for (let k = 0; k < FINE; k++) clear(ring, k);
    },
    dispose() {
      disposed = true;
      window.clearTimeout(timer);
      kit.model.rings.forEach((_, ring) => this.release(ring));
    }
  };
}
