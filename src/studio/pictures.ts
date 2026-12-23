import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { forgetImage, loadImage } from '../lib/images';

/** A picture that failed is asked for again a few times, further and further apart: the connection may come back. */
const RETRIES = 3;
const RETRY = 8000;

interface PictureOptions {
  /** It goes around something: its right edge meets its left one. */
  around?: boolean;
  /** Seen at a grazing angle, or read closely: 8 costs a little more than the usual 4. */
  sharp?: boolean;
}

/** Pictures on their way to the GPU. With no renderer nothing ever arrives, and nobody waits. */
export function createPictures(getRenderer: () => WebGLRenderer | null) {
  const textures = new Map<string, Texture>();
  let disposed = false;

  async function load(src: string, arrived: (texture: Texture) => void, options: PictureOptions, tried = 0): Promise<void> {
    if (!getRenderer()) return;
    const known = textures.get(src);
    if (known) return arrived(known);
    const image = await loadImage(src);
    const renderer = getRenderer();
    if (disposed || !renderer) return;
    // Somebody else asked for the same one in the meantime.
    const twin = textures.get(src);
    if (twin) return arrived(twin);
    if (!image) {
      forgetImage(src);
      if (tried < RETRIES) window.setTimeout(() => void load(src, arrived, options, tried + 1), RETRY * 2 ** tried);
      return;
    }
    const texture = new Texture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.flipY = false;
    texture.wrapS = options.around ? RepeatWrapping : ClampToEdgeWrapping;
    texture.anisotropy = Math.min(options.sharp ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    // Sent now, one at a time: the first frame does not have to carry all of them at once.
    renderer.initTexture(texture);
    textures.set(src, texture);
    arrived(texture);
  }

  return {
    /** Resolves when the picture is on the GPU, or could not be had: then it keeps trying by itself. */
    load: (src: string, arrived: (texture: Texture) => void, options: PictureOptions = {}) => load(src, arrived, options),
    /** Frees a large picture that nothing shows any more. */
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
