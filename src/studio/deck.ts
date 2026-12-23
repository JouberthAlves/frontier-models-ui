import type { Group, Texture } from 'three';
import { racingArena, sceneSrc } from '../data/archive';
import { photoSrc } from '../data/assets';
import { clamp01, mod, RAD, type Spring } from '../lib/math';
import { loadSized } from './fine';
import { PHOTOS } from './measures';
import type { Crop, Paper } from './paper';
import type { Kit } from './places/place';

/** What a print shows: a photo of the lap, or one of the fixed scenes. */
export type Picture = { game: number; photo: number } | { game: number; scene: number };
const srcOf = (picture: Picture) => {
  const { id } = racingArena[picture.game];
  return 'photo' in picture ? photoSrc(id, picture.photo) : sceneSrc(id, picture.scene, 1600);
};

/** Prints in a pile: two under the one on top, one on its way and one to spare. */
const PRINTS = 5;
const SHOWN = 3;
/** How each one lies: turn in radians, and out of the middle by a share of its width. Nobody squares a pile. */
const LIES: [turn: number, x: number, y: number][] = [
  [-0.55 * RAD, 0, 0],
  [1.15 * RAD, 0.004, -0.004],
  [-1.7 * RAD, -0.005, 0.002],
  [0.6 * RAD, 0.003, 0.004],
  [1.9 * RAD, -0.002, -0.005]
];
/** Large files that stay on the GPU: the ones in the pile and the next ones to each side. */
const KEPT = 6;
/** Speed of a print that comes or goes by itself. */
const DEALT = 6.5;

export interface Print {
  paper: Paper;
  /** 0: out of the window, to the right. 1: on the pile. */
  on: Spring;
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
    return { paper, on: kit.spring(i < SHOWN ? 1 : 0, DEALT), order: -i, lies, src: '', large: false };
  });
  /** Height of the pile, as its order: the prints under a new one sink by the thickness of a paper. */
  const level = kit.spring(0, DEALT);
  const files = new Map<string, Texture>();
  const coming = new Map<string, Promise<Texture | null>>();
  let width = 1024;
  let disposed = false;

  const pile = () => prints.filter(print => print.on.target === 1).sort((a, b) => b.order - a.order);
  const top = () => pile()[0];
  /** How far under the top a print is: 0 is the top, and from 3 on nothing of it shows. */
  const rank = (one: Print) => level.x - one.order;
  /** The one that is furthest from being seen: out of the window, or the lowest of the pile. */
  function spare() {
    const out = prints.filter(({ on }) => on.target === 0).sort((a, b) => a.on.x - b.on.x)[0];
    const under = pile();
    return out && (out.on.x < 0.02 || under.length <= SHOWN) ? out : under[under.length - 1];
  }

  function forget() {
    for (const [src, texture] of files) {
      if (files.size <= KEPT) return;
      if (prints.some(print => print.src === src)) continue;
      texture.dispose();
      files.delete(src);
    }
  }
  async function download(src: string): Promise<Texture | null> {
    const texture = await loadSized(src, width);
    // Nobody sees the pile any more.
    if (disposed || !coming.delete(src)) {
      texture?.dispose();
      return null;
    }
    if (!texture) return null;
    files.set(src, texture);
    forget();
    return texture;
  }
  function fetchFile(src: string): Promise<Texture | null> {
    const known = files.get(src);
    if (known) {
      // The last one asked for is the last one to go.
      files.delete(src);
      files.set(src, known);
      return Promise.resolve(known);
    }
    const on = coming.get(src) ?? download(src);
    coming.set(src, on);
    return on;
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
    const file = files.get(src);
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
    if (file || !large) return;
    void fetchFile(src).then(texture => {
      if (one.src !== src) return;
      if (!texture) {
        one.large = false;
        return;
      }
      if (uAppear.value) return turn(one, texture);
      one.paper.picture(texture);
      kit.show(uAppear);
    });
  }

  function put(one: Print, order: number, on: 0 | 1) {
    one.order = order;
    one.on.x = one.on.target = on;
    one.on.v = 0;
  }

  return {
    prints,
    level,
    top,
    /** How many px of the screen a print takes across. */
    size(px: number) {
      width = Math.min(1920, Math.max(640, Math.ceil(px / 256) * 256));
    },
    /** Once the print on top has its large file. */
    arrived: async () => void (await coming.get(top().src)),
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
      files.forEach(texture => texture.dispose());
      files.clear();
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
      // As the pile goes up again another one shows at the bottom of it.
      for (let under = pile(); under.length < SHOWN; under = pile()) {
        const more = prints.find(({ on: { target, x } }) => target === 0 && x < 0.02);
        if (!more) return;
        put(more, under[under.length - 1].order - 1, 1);
      }
    },
    /** Every print that is in the window, how far it is under the top and how much of it is there: the fourth from the
     *  top is on its way out of sight. */
    seen: () => prints.filter(one => one.on.x > 0.001 && rank(one) < SHOWN - 0.01).map(one => ({ one, rank: rank(one), there: clamp01(SHOWN - rank(one)) })),
    dispose() {
      disposed = true;
      prints.forEach(({ paper }) => paper.dispose());
      files.forEach(texture => texture.dispose());
      files.clear();
    }
  };
}
export type Deck = ReturnType<typeof createDeck>;

/** Photo of the lap some steps away. */
export const along = (photo: number, by: number) => mod(photo + by, PHOTOS);
