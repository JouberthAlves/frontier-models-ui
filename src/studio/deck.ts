import type { Group, Texture } from 'three';
import { racingArena, sceneSrc } from '../data/archive';
import { photoSrc, REST } from '../data/assets';
import { clamp01, mod, type Spring } from '../lib/math';
import { loadSized } from './fine';
import { PHOTOS } from './measures';
import type { Crop, Paper } from './paper';
import type { Kit } from './places/place';
import { LIES } from './places/spots';

/** What a print shows: a photo of the lap, or one of the fixed scenes. */
export type Picture = { game: number; photo: number } | { game: number; scene: number };
const srcOf = (picture: Picture) => {
  const { id } = racingArena[picture.game];
  return 'photo' in picture ? photoSrc(id, picture.photo) : sceneSrc(id, picture.scene, 1920);
};

/** Prints in a pile: two under the one on top, one on its way and one to spare. */
const PRINTS = 5;
const SHOWN = 3;
/** Large files that stay on the GPU: the ones in the pile and the next ones to each side. */
const KEPT = 6;
/** Speed of a print that comes or goes by itself. */
const DEALT = 6.5;

export interface Print {
  paper: Paper;
  /** 0: out of the window, to the right. 1: on the pile. */
  on: Spring;
  /** How much deeper than its place in the pile it still is: one that is put under the others shows up slowly. */
  sunk: Spring;
  /** Its place in the pile: the largest is on top. */
  order: number;
  lies: (typeof LIES)[number];
  src: string;
  /** It has its large file, or that is on its way. */
  large: boolean;
}

/** A pile of large prints of one game. A new one comes from the right and lands on top; going back, the one on top
 *  leaves the way it came and the one before is under it. */
export function createDeck(kit: Kit, group: Group) {
  const prints: Print[] = LIES.slice(0, PRINTS).map((lies, i) => {
    const paper = kit.paper();
    group.add(paper.mesh);
    return { paper, on: kit.spring(i < SHOWN ? 1 : 0, DEALT), sunk: kit.spring(0, DEALT), order: -i, lies, src: '', large: false };
  });
  /** Height of the pile, as its order: the prints under a new one sink by the thickness of a paper. */
  const level = kit.spring(0, DEALT);
  /** Each one in the size that was asked for: a window that grows needs them again. */
  const files = new Map<string, { texture: Texture; width: number }>();
  const coming = new Map<string, { file: Promise<Texture | null>; width: number }>();
  /** Files that got a larger one in their place, while a print still shows them. */
  const worn = new Set<Texture>();
  let width = 1024;
  let timer = 0;
  let disposed = false;

  const pile = () => prints.filter(print => print.on.target === 1).sort((a, b) => b.order - a.order);
  const top = () => pile()[0];
  /** How far under the top a print is: 0 is the top, and from 3 on nothing of it shows. */
  const rank = (one: Print) => level.x - one.order + one.sunk.x;
  /** The one that is furthest from being seen: out of the window, or the lowest of the pile. */
  function spare() {
    const out = prints.filter(({ on }) => on.target === 0).sort((a, b) => a.on.x - b.on.x)[0];
    const under = pile();
    return out && (out.on.x < 0.02 || under.length <= SHOWN) ? out : under[under.length - 1];
  }

  /** The file of a picture, if it has the px that a print shows now. */
  function fileOf(src: string): Texture | null {
    const file = files.get(src);
    return file && file.width >= width ? file.texture : null;
  }
  function drop() {
    for (const texture of [...worn, ...[...files.values()].map(file => file.texture)]) texture.dispose();
    worn.clear();
    files.clear();
  }
  const inUse = (texture: Texture) => prints.some(({ paper: { uniforms } }) => uniforms.uPicture.value === texture || uniforms.uNext.value === texture);
  function forget() {
    for (const texture of worn) {
      if (inUse(texture)) continue;
      texture.dispose();
      worn.delete(texture);
    }
    for (const [src, { texture }] of files) {
      if (files.size <= KEPT) return;
      if (inUse(texture) || prints.some(print => print.src === src)) continue;
      texture.dispose();
      files.delete(src);
    }
  }
  async function download(src: string, size: number): Promise<Texture | null> {
    const texture = await loadSized(src, size);
    // Nobody sees the pile any more, or a larger one is on its way.
    if (disposed || coming.get(src)?.width !== size) {
      texture?.dispose();
      return null;
    }
    coming.delete(src);
    if (!texture) return null;
    const before = files.get(src)?.texture;
    files.set(src, { texture, width: size });
    if (before) worn.add(before);
    forget();
    return texture;
  }
  function fetchFile(src: string): Promise<Texture | null> {
    const known = files.get(src);
    const texture = fileOf(src);
    if (known && texture) {
      // The last one asked for is the last one to go.
      files.delete(src);
      files.set(src, known);
      return Promise.resolve(texture);
    }
    const on = coming.get(src);
    if (on && on.width >= width) return on.file;
    const file = download(src, width);
    coming.set(src, { file, width });
    return file;
  }

  /** The sheet of the ring has every photo, small: a print is never empty while its file comes. */
  function smallOf(picture: Picture): [Texture | null, Crop] {
    const sheet = kit.model.rings[picture.game].uniforms.uSheet.value as Texture | null;
    if (!('photo' in picture)) return [null, [0, 0, 1, 1]];
    return [sheet, [(picture.photo % 5) / 5, Math.floor(picture.photo / 5) / 8, 1 / 5, 1 / 8]];
  }

  /** From what a print shows to another picture, without a blow. */
  function turn(one: Print, texture: Texture, crop?: Crop) {
    const { src, paper } = one;
    const { uTurn } = paper.uniforms;
    uTurn.value = 0;
    paper.next(texture, crop);
    kit.show({
      get value() {
        return one.src === src && paper.uniforms.uNext.value === texture ? uTurn.value : 1;
      },
      set value(much) {
        if (one.src !== src || paper.uniforms.uNext.value !== texture) return;
        uTurn.value = much;
        if (much < 1) return;
        paper.picture(texture, crop);
        // With no next one the turn is over, and nothing asks for more frames.
        paper.next(null);
        uTurn.value = 0;
      }
    });
  }
  /** `seen`: the print is in sight, so its picture may not change at once. `large`: it will be looked at. */
  function print(one: Print, picture: Picture, { seen = false, large = true } = {}) {
    const src = srcOf(picture);
    const same = one.src === src;
    if (same && (one.large || !large)) return;
    one.src = src;
    const { uAppear, uTurn } = one.paper.uniforms;
    const file = fileOf(src);
    one.large = large || Boolean(file);
    if (!same || file) {
      const [small, crop] = file ? [file, undefined] : smallOf(picture);
      if (seen && small) turn(one, small, crop);
      else {
        uTurn.value = 0;
        one.paper.picture(small, crop);
        uAppear.value = small ? 1 : 0;
      }
    }
    if (!file && large) ask(one);
  }
  /** The large file of what a print shows, over what it has now. */
  function ask(one: Print) {
    const { src, paper } = one;
    const { uAppear, uPicture } = paper.uniforms;
    void fetchFile(src).then(texture => {
      if (one.src !== src || uPicture.value === texture) return;
      if (!texture) {
        one.large = coming.has(src);
        return;
      }
      if (uAppear.value) return turn(one, texture);
      paper.picture(texture);
      kit.show(uAppear);
    });
  }
  /** The window grew: the print on top may need more px than its file has. */
  function sharpen() {
    const one = top();
    if (!disposed && one.src && one.large && !fileOf(one.src)) ask(one);
  }

  function put(one: Print, order: number, on: 0 | 1) {
    one.order = order;
    one.on.x = one.on.target = on;
    one.on.v = 0;
    one.sunk.x = one.sunk.target = 0;
  }

  return {
    prints,
    level,
    top,
    /** How many px of the screen a print takes across. */
    size(px: number) {
      const before = width;
      width = Math.min(1920, Math.max(640, Math.ceil(px / 256) * 256));
      if (width <= before) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(sharpen, REST * 2);
    },
    /** Once the print on top has its large file. */
    arrived: async () => void (await coming.get(top().src)?.file),
    /** Nobody sees the pile any more: all its files go. */
    release() {
      coming.clear();
      for (const one of prints) {
        one.src = '';
        one.large = false;
        one.paper.picture(null);
        one.paper.next(null);
        one.paper.uniforms.uAppear.value = 0;
      }
      window.clearTimeout(timer);
      drop();
    },
    /** The files a hand may ask for next. */
    expect(pictures: Picture[]) {
      for (const picture of pictures) void fetchFile(srcOf(picture));
    },
    /** This print and nothing over it, at once. `before`: what lies under it. */
    set(picture: Picture, before: Picture[]) {
      prints.forEach((one, i) => {
        put(one, -i, i < SHOWN ? 1 : 0);
        // Of the ones under the first only an edge shows.
        if (i < SHOWN) print(one, i ? before[Math.min(i, before.length) - 1] : picture, { large: i === 0 });
      });
      level.x = level.target = 0;
    },
    /** Another picture on the print on top, without moving it. */
    change(picture: Picture) {
      print(top(), picture, { seen: true });
    },
    /** A new print, out of the window and over the pile: whoever asked for it brings it in with its `on`. */
    bring(picture: Picture): Print {
      const one = spare();
      put(one, top().order + 1, 0);
      print(one, picture);
      return one;
    },
    /** Lets the one on top go, with the picture that is found under it. */
    lift(under: Picture): Print {
      const [first, next] = pile();
      // Several went in a row and all the others are still on their way out: the furthest one comes back under it.
      const second = next ?? prints.filter(one => one !== first).sort((a, b) => a.on.x - b.on.x)[0];
      if (!next) put(second, first.order - 1, 1);
      print(second, under);
      return first;
    },
    /** Where a print is going: on the pile or out. */
    send(one: Print, on: 0 | 1) {
      one.on.speed = DEALT;
      one.on.target = on;
      level.target = top().order;
    },
    /** As the pile goes up again another one shows at the bottom of it. Asked every frame: after a few quick steps back
     *  the ones to put there are still on their way out. */
    fill() {
      for (let under = pile(); under.length && under.length < SHOWN; under = pile()) {
        const more = prints.find(({ on: { target, x } }) => target === 0 && x < 0.02);
        if (!more) return;
        put(more, under[under.length - 1].order - 1, 1);
        more.sunk.x = Math.max(0, SHOWN - rank(more));
        more.sunk.target = 0;
      }
    },
    /** Every print that is in the window, how far it is under the top and how much of it is there: the fourth from the
     *  top is on its way out of sight. */
    seen: () => prints.filter(one => one.on.x > 0.001 && rank(one) < SHOWN - 0.01).map(one => ({ one, rank: rank(one), there: clamp01(SHOWN - rank(one)) })),
    dispose() {
      disposed = true;
      window.clearTimeout(timer);
      prints.forEach(({ paper }) => paper.dispose());
      drop();
    }
  };
}
export type Deck = ReturnType<typeof createDeck>;

/** Photo of the lap some steps away. */
export const along = (photo: number, by: number) => mod(photo + by, PHOTOS);
