const pictures = new Map<string, Promise<HTMLImageElement | null>>();

async function fetchImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Downloads and decodes a picture once, with one retry, and keeps it. Resolves to null when it cannot be had. */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let picture = pictures.get(src);
  if (!picture) {
    picture = fetchImage(src)
      .catch(() => fetchImage(src))
      .catch(() => null);
    pictures.set(src, picture);
  }
  return picture;
}

/** Lets a picture go: the next request asks the browser again. */
export const forgetImage = (src: string) => pictures.delete(src);

/** Loads a list and reports each arrival. A file that fails counts as arrived. */
export async function loadImages(sources: string[], onArrival: (arrived: number) => void): Promise<void> {
  let arrived = 0;
  await Promise.all(sources.map(src => loadImage(src).then(() => onArrival(++arrived))));
}
