import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { forgetFile, loadBitmap, loadFile } from '../lib/images';

interface PictureOptions {
  /** It goes around something: its right edge meets its left one. */
  around?: boolean;
  /** Seen at a grazing angle, or read closely: 8 costs a little more than the usual 4. */
  sharp?: boolean;
}

/** A photo or a map as the shaders read them. Once it is on the GPU the copy in memory goes. */
export function textureOf(bitmap: ImageBitmap): Texture {
  const texture = new Texture(bitmap);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.flipY = false;
  texture.needsUpdate = true;
  texture.onUpdate = () => bitmap.close();
  return texture;
}

/** Pictures on their way to the GPU. With no renderer nothing ever arrives, and nobody waits. */
export function createPictures(getRenderer: () => WebGLRenderer | null) {
  const textures = new Map<string, Promise<Texture | null>>();
  let disposed = false;

  async function bring(src: string, options: PictureOptions, wanted: () => boolean): Promise<Texture | null> {
    const bitmap = await loadBitmap(src);
    const renderer = getRenderer();
    if (!bitmap) return null;
    // Everybody who wanted it left in the meantime.
    if (disposed || !renderer || !wanted()) {
      bitmap.close();
      return null;
    }
    const texture = textureOf(bitmap);
    texture.wrapS = options.around ? RepeatWrapping : ClampToEdgeWrapping;
    texture.anisotropy = Math.min(options.sharp ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
    // Sent now, one at a time: the first frame does not have to carry all of them at once.
    renderer.initTexture(texture);
    return texture;
  }

  return {
    /** Resolves when the picture is on the GPU, however often the connection fails, or when there is no such file. */
    async load(src: string, arrived: (texture: Texture) => void, options: PictureOptions = {}): Promise<void> {
      if (!getRenderer()) return;
      let coming = textures.get(src);
      const wanted = () => !disposed && textures.get(src) === coming;
      if (!coming) {
        coming = bring(src, options, wanted);
        textures.set(src, coming);
      }
      const texture = await coming;
      if (texture && wanted()) arrived(texture);
      else if (wanted()) textures.delete(src);
    },
    /** Downloads a file that will be wanted soon, with nothing else in its way. */
    expect(src: string) {
      if (!textures.has(src)) void loadFile(src, { priority: 'low' });
    },
    /** Frees a large picture that nothing shows any more. */
    release(src: string) {
      void textures.get(src)?.then(texture => texture?.dispose());
      textures.delete(src);
      forgetFile(src);
    },
    dispose() {
      disposed = true;
      textures.forEach(coming => void coming.then(texture => texture?.dispose()));
      textures.clear();
    }
  };
}
export type Pictures = ReturnType<typeof createPictures>;
