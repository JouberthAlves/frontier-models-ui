import type { Texture } from 'three';
import { racingArena } from '../data/archive';
import { lapSrc, largeLapSrc, SHEET } from '../data/assets';
import type { Model } from './model';
import type { Pictures } from './pictures';

/** px across a photo of the small sheet: from here on it would look soft. */
const SMALL = SHEET.small / 5;

/** The photos of the rings. Lying down they are small, and so are their files; a row that stands is read from close and
 *  gets the larger sheet, for as long as somebody is there: each of those takes up to 27 MB of the GPU. */
export function createSheets(model: Model, pictures: Pictures, show: (appear: { value: number }) => void) {
  const small: (Texture | null)[] = racingArena.map(() => null);
  const large = new Set<number>();

  return {
    load: (ring: number) =>
      pictures.load(lapSrc(racingArena[ring].id), texture => {
        const { uSheet, uAppear } = model.rings[ring].uniforms;
        small[ring] = texture;
        uSheet.value ??= texture;
        show(uAppear);
      }),
    /** How many px of the screen a photo of a ring takes across. Asked every frame, and answered after the small one. */
    want(ring: number, px: number) {
      const src = largeLapSrc(racingArena[ring].id);
      if (!src || px < SMALL || !small[ring] || large.has(ring)) return;
      large.add(ring);
      void pictures.load(src, texture => {
        const { uSheet, uAppear } = model.rings[ring].uniforms;
        uSheet.value = texture;
        show(uAppear);
      });
    },
    /** The rows are gone. */
    release() {
      for (const ring of large) {
        model.rings[ring].uniforms.uSheet.value = small[ring];
        pictures.release(largeLapSrc(racingArena[ring].id) ?? '');
      }
      large.clear();
    }
  };
}
export type Sheets = ReturnType<typeof createSheets>;
