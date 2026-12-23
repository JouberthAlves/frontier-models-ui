import { LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { forgetImage, loadImage } from '../lib/images';

/** A picture that failed is asked for again a few times, further and further apart: the connection may come back. */
const RETRIES = 3;
const RETRY = 8000;

/** Pictures on their way to the GPU. */
export function createPictures(renderer: WebGLRenderer) {
  const textures = new Map<string, Texture>();
  let disposed = false;

  async function load(src: string, arrived: (texture: Texture) => void, tried = 0): Promise<void> {
    const image = await loadImage(src);
    if (disposed) return;
    if (!image) {
      forgetImage(src);
      if (tried < RETRIES) window.setTimeout(() => void load(src, arrived, tried + 1), RETRY * 2 ** tried);
      return;
    }
    const texture = new Texture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.flipY = false;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    // Sent now, one at a time: the first frame does not have to carry all of them at once.
    renderer.initTexture(texture);
    textures.set(src, texture);
    arrived(texture);
  }

  return {
    /** Resolves when the picture is on the GPU, or could not be had: then it keeps trying by itself. */
    load: (src: string, arrived: (texture: Texture) => void) => load(src, arrived),
    release(src: string) {
      textures.get(src)?.dispose();
      textures.delete(src);
      forgetImage(src);
    },
    dispose() {
      disposed = true;
      textures.forEach(texture => texture.dispose());
      textures.clear();
    }
  };
}
export type Pictures = ReturnType<typeof createPictures>;
