/** ms without a byte of any picture before a download counts as lost: a dead connection does not always say so. */
const STALL = 15000;
/** ms before asking again, doubled each time, and the longest wait. */
const AGAIN = 1200;
const LONGEST = 30000;
/** Tries for a picture that is wanted now and maybe not later: with their waits they last a minute and a half. */
export const FEW = 8;

const pause = (ms: number) =>
  new Promise<void>(resolve => {
    // The browser may know that the connection is back before the wait is over.
    const go = () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', go);
      resolve();
    };
    const timer = window.setTimeout(go, ms);
    window.addEventListener('online', go);
  });

/** Does something that needs the connection until it works, or a number of times. Null: it did not. */
export async function insist<T>(work: () => Promise<T>, tries = Infinity): Promise<T | null> {
  for (let tried = 1; ; tried++) {
    try {
      return await work();
    } catch {
      if (tried >= tries) return null;
      await pause(Math.min(LONGEST, AGAIN * 2 ** (tried - 1)));
    }
  }
}

/** When the last byte came, of any of them: the server may send them one after the other. */
let heard = 0;

async function download(src: string, priority: RequestPriority): Promise<Blob | null> {
  heard = performance.now();
  const cut = new AbortController();
  const watch = window.setInterval(() => performance.now() - heard > STALL && cut.abort(), 1000);
  try {
    const answer = await fetch(src, { signal: cut.signal, priority });
    if (answer.status >= 400 && answer.status < 500) return null;
    if (!answer.ok || !answer.body) throw new Error(`${answer.status} ${src}`);
    const parts: BlobPart[] = [];
    const reader = answer.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      heard = performance.now();
      parts.push(part.value);
    }
    return new Blob(parts, { type: answer.headers.get('content-type') ?? '' });
  } finally {
    window.clearInterval(watch);
  }
}

const files = new Map<string, Promise<Blob | null>>();

/** The file of a picture, downloaded once and kept until `forgetFile`. Null: there is no such file, or the tries are over. */
export function loadFile(src: string, { tries = Infinity, priority = 'auto' as RequestPriority } = {}): Promise<Blob | null> {
  const known = files.get(src);
  if (known) return known;
  const file = insist(() => download(src, priority), tries).then(blob => {
    if (!blob) files.delete(src);
    return blob;
  });
  files.set(src, file);
  return file;
}
export const forgetFile = (src: string) => files.delete(src);

/** Downloads a list and reports each arrival. A file that does not exist counts as arrived. */
export async function loadFiles(sources: string[], onArrival: (arrived: number) => void): Promise<void> {
  let arrived = 0;
  await Promise.all(sources.map(src => loadFile(src, { priority: 'high' }).then(() => onArrival(++arrived))));
}

/** A picture decoded away from the page, so nothing stops for it, in the size it is needed. */
export async function loadBitmap(src: string, size?: { width: number; height: number }, tries = Infinity): Promise<ImageBitmap | null> {
  const file = await loadFile(src, { tries });
  // The next one who wants it asks the cache of the browser.
  forgetFile(src);
  if (!file) return null;
  const options: ImageBitmapOptions = size ? { resizeWidth: Math.round(size.width), resizeHeight: Math.round(size.height), resizeQuality: 'high' } : {};
  return createImageBitmap(file, options).catch(() => null);
}

const pictures = new Map<string, Promise<HTMLImageElement | null>>();

async function fetchImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** A picture for the page itself, downloaded and decoded once and kept. Null when it cannot be had: whoever asks again
 *  gets another try. */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  const known = pictures.get(src);
  if (known) return known;
  const picture = insist(() => fetchImage(src), FEW).then(image => {
    if (!image) pictures.delete(src);
    return image;
  });
  pictures.set(src, picture);
  return picture;
}

/** Pictures of the page that did not come, until they do. */
const lost = new WeakSet<HTMLImageElement>();
/** Nothing shows in the place of a picture that did not come, and it is asked for again for as long as it is on the page. */
export function recover(image: HTMLImageElement): void {
  if (lost.has(image)) return;
  lost.add(image);
  image.style.visibility = 'hidden';
  void insist(async () => {
    if (!image.isConnected) return;
    // The one that is wanted by now: it may not be the one that failed.
    image.setAttribute('src', image.src);
    await image.decode();
  }).then(() => {
    lost.delete(image);
    image.style.visibility = '';
  });
}
