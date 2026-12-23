import { RepeatWrapping, type Texture } from 'three';
import { REST } from '../../data/assets';
import { loadSized } from '../fine';
import type { Kit } from './place';

const WIDTH = 4096;

export interface LargeMap {
  /** Null while it is on its way, or if it could not be had. */
  texture: Texture | null;
  /** How much of it shows, over the usual map. 0 to 1. */
  shown: { value: number };
}

/** The maps of an open planet at twice the size. Each takes 43 MB of the GPU, so only the ones that are being looked at
 *  are here: one, or two when two authors are side by side. */
export function createLargeMaps(kit: Kit) {
  const maps = new Map<string, LargeMap>();
  let timer = 0;

  function keep(files: string[]) {
    for (const [src, { texture }] of maps)
      if (!files.includes(src)) {
        texture?.dispose();
        maps.delete(src);
      }
  }

  async function bring(src: string) {
    const map: LargeMap = { texture: null, shown: { value: 0 } };
    maps.set(src, map);
    const texture = await loadSized(src, WIDTH, 2);
    if (!texture) return;
    // Another planet was opened in the meantime.
    if (maps.get(src) !== map) return texture.dispose();
    texture.wrapS = RepeatWrapping;
    map.texture = texture;
    kit.show(map.shown);
  }

  return {
    of: (src: string) => maps.get(src) ?? null,
    /** Lets go of all the others. */
    keep,
    /** Called every frame: once they stop coming, asks for the files that are wanted then. Null: not now. */
    settle(wanted: () => string[] | null) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const files = wanted();
        if (!files) return;
        keep(files);
        for (const src of files) if (!maps.has(src)) void bring(src);
      }, REST * 2);
    },
    dispose() {
      window.clearTimeout(timer);
      keep([]);
    }
  };
}
