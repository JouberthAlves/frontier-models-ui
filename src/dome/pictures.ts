import { DataTexture, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { forgetImage, loadImage } from '../lib/images';
import { mix } from './math';

/** Pictures that leave the GPU together: first screen (never), fixed scenes, other planets, maps of the open planets, large lap photos, archive. */
export type PictureGroup = 'first' | 'scene' | 'body' | 'map' | 'lap' | 'thumb';

export interface Picture {
  /** Black until the file arrives. */
  texture: Texture;
  /** The file arrived, or will never come. */
  ready: boolean;
  /** It did not come. It may still, later. */
  lost: boolean;
  /** 0 → 1: a late picture fades in instead of popping. Stays at 0 when the file never comes. */
  shown: number;
  group: PictureGroup;
}

const FADE = 0.4;
/** A picture that failed is asked for again a few times, further and further apart: the connection may come back. */
const RETRIES = 3;
const RETRY = 8000;

function photo(image: HTMLImageElement): Texture {
  const texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createPictures(renderer: WebGLRenderer, wake: () => void) {
  const black = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  black.needsUpdate = true;
  const pictures = new Map<string, Picture>();
  let disposed = false;

  async function load(src: string, picture: Picture, make: typeof photo, tried = 0) {
    const image = await loadImage(src);
    if (disposed || pictures.get(src) !== picture) return;
    if (image) {
      const texture = make(image);
      texture.needsUpdate = true;
      renderer.initTexture(texture);
      picture.texture = texture;
    } else if (tried < RETRIES) {
      forgetImage(src);
      window.setTimeout(() => !disposed && pictures.get(src) === picture && load(src, picture, make, tried + 1), RETRY * 2 ** tried);
    }
    picture.lost = !image;
    picture.ready = true;
    wake();
  }

  return {
    /** `make`: what the GPU gets, when it is not a photo. */
    get(src: string, group: PictureGroup, make = photo): Picture {
      let picture = pictures.get(src);
      if (!picture) {
        picture = { texture: black, ready: false, lost: false, shown: 0, group };
        pictures.set(src, picture);
        void load(src, picture, make);
      }
      return picture;
    },
    /** Advances the fades and says whether one is still running. */
    step(dt: number): boolean {
      let fading = false;
      for (const picture of pictures.values()) {
        if (picture.texture === black || picture.shown === 1) continue;
        picture.shown = Math.min(1, picture.shown + dt / FADE);
        fading = true;
      }
      return fading;
    },
    /** Shows at once whatever already arrived: nothing fades in under the entry. */
    settle() {
      for (const picture of pictures.values()) if (picture.texture !== black) picture.shown = 1;
    },
    /** Frees a group, all of it or all but the ones to `keep`. */
    release(group: PictureGroup, keep: (Picture | null)[] = []) {
      for (const [src, picture] of pictures) {
        if (picture.group !== group || keep.includes(picture)) continue;
        if (picture.texture !== black) picture.texture.dispose();
        pictures.delete(src);
        forgetImage(src);
      }
    },
    dispose() {
      disposed = true;
      for (const picture of pictures.values()) picture.texture.dispose();
      pictures.clear();
      black.dispose();
    }
  };
}
export type Pictures = ReturnType<typeof createPictures>;

/** Light on a picture: dark room to full projector. */
export const litBy = (light: number, dark: number, full: number, picture: Picture) => mix(dark, full, light) * picture.shown;
