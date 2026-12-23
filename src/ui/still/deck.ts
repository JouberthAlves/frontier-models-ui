import { loadImage } from '../../lib/images';
import { RAD } from '../../lib/math';
import type { Spot } from '../../studio/places/spots';
import { layOn } from '../lay';
import { heldAt, tallOf } from './report';

/** What a print shows: a small file that comes at once, and the large one. */
export interface Picture {
  key: string;
  small: string;
  large: string;
}

/** Prints in the pile that can be seen: the one on top and an edge of the others. */
const SHOWN = 3;
/** How each one lies, as in studio/deck.ts: radians to the left, and out of the middle by a share of its width. */
const LIES = [
  [-0.55 * RAD, 0, 0],
  [1.15 * RAD, 0.004, -0.004],
  [-1.7 * RAD, -0.005, 0.002],
  [0.6 * RAD, 0.003, 0.004],
  [1.9 * RAD, -0.002, -0.005]
];
/** px of the screen past which a print needs its large file. */
const SMALL = 700;

interface Card {
  root: HTMLDivElement;
  key: string;
  lies: number[];
  /** 1: on the pile. 0: out of the window, to the right. */
  on: number;
}

interface Hold {
  spot: Spot;
  /** px to the right that take a print out of the window. */
  way: number;
  page: { width: number; height: number };
  /** How far the hand pulls, -1 to 1, or null: to the left the next one comes, to the right the one on top goes. */
  pull: number | null;
  shown: Picture;
  /** What the hand finds to each side. */
  after: Picture;
  before: Picture;
  /** A change of picture brings a new one, or takes the one on top away. */
  forward: boolean;
}

/** A pile of large prints: a new one comes from the right and lands on top; going back, the one on top leaves the way it
 *  came and the one before is under it. Written once a frame. */
export function createPile(root: HTMLElement) {
  let cards: Card[] = [];
  let made = 0;
  let seat = '';
  /** What the hand is moving, and to which side. */
  let hand: { card: Card; forward: boolean } | null = null;

  function show(card: Card, picture: Picture, wide: number) {
    if (card.key === picture.key) return;
    card.key = picture.key;
    const put = (src: string, late: boolean) =>
      loadImage(src).then(image => {
        if (!image || card.key !== picture.key || card.root.dataset.large === picture.key) return;
        if (src === picture.large) card.root.dataset.large = picture.key;
        const element = new Image();
        element.src = src;
        element.alt = '';
        element.draggable = false;
        if (late) element.className = 'is-late';
        const old = [...card.root.children];
        card.root.append(element);
        // The one under it stays until this one covers it.
        window.setTimeout(() => old.forEach(each => each.remove()), 300);
      });
    void put(picture.small, false).then(() => (wide > SMALL ? put(picture.large, true) : undefined));
  }
  function make(on: number, at: 'top' | 'bottom'): Card {
    const element = document.createElement('div');
    element.className = 'still__held';
    const card: Card = { root: element, key: '', lies: LIES[made++ % LIES.length], on };
    if (at === 'top') {
      root.append(element);
      cards.push(card);
    } else {
      root.prepend(element);
      cards.unshift(card);
    }
    return card;
  }
  const remove = (card: Card) => {
    cards = cards.filter(other => other !== card);
    card.root.remove();
  };
  /** The ones on the pile, from the lowest up. */
  const pile = () => cards.filter(({ on }) => on === 1);
  const top = () => pile()[pile().length - 1];

  return {
    write({ spot, way, page, pull, shown, after, before, forward }: Hold) {
      const wide = spot.w * Math.min(2, window.devicePixelRatio || 1);
      const settle = (card: Card) => {
        const [angle, dx, dy] = card.lies;
        const [w, h] = [Math.round(spot.w), Math.round(tallOf(spot.w))];
        card.root.style.width = `${w}px`;
        card.root.style.height = `${h}px`;
        layOn(card.root, { x: 0, y: 0, w, h, turn: 0, there: 1, corners: heldAt(spot.x + dx * spot.w, spot.y + dy * spot.w, spot.w, angle, page) }, w, h);
      };
      /** Where a card is on its way: the style sheet takes it there, unless it is in the hand. */
      const move = (card: Card, on: number, held: boolean) => {
        card.on = on > 0.999 ? 1 : on;
        card.root.classList.toggle('is-held', held);
        card.root.style.translate = `${((1 - on) * way).toFixed(1)}px ${(-Math.min(1, (1 - on) * 5) * 0.012 * spot.w).toFixed(1)}px`;
      };
      const leave = (card: Card) => {
        move(card, 0, false);
        window.setTimeout(() => card.on === 0 && remove(card), 600);
      };
      const enter = (picture: Picture, on: number) => {
        const card = make(0, 'top');
        settle(card);
        show(card, picture, wide);
        move(card, on, true);
        void card.root.offsetWidth;
        return card;
      };
      /** Another one under the pile, for as long as its edge shows. */
      const fill = () => {
        while (pile().length < SHOWN) {
          const card = make(1, 'bottom');
          settle(card);
          show(card, before, 0);
        }
        for (const card of pile().slice(0, -SHOWN)) window.setTimeout(() => pile().indexOf(card) < pile().length - SHOWN && remove(card), 500);
      };

      const now = `${page.width} ${page.height} ${spot.x} ${spot.y} ${spot.w}`;
      if (now !== seat) {
        seat = now;
        cards.forEach(settle);
      }
      if (!cards.length) {
        enter(shown, 1).root.classList.remove('is-held');
        fill();
      }

      if (pull !== null) {
        const side = pull < 0;
        if (!hand || hand.forward !== side) {
          if (hand?.forward) leave(hand.card);
          else if (hand) move(hand.card, 1, false);
          if (side) hand = { card: enter(after, 0.001), forward: true };
          else {
            const card = top();
            const under = pile()[pile().length - 2];
            if (under) show(under, before, wide);
            hand = { card, forward: false };
          }
        }
        move(hand.card, Math.min(0.999, Math.max(0.001, side ? -pull : 1 - pull)), true);
        return;
      }
      if (hand) {
        // Let go: what the page shows now says whether it went.
        const { card, forward: came } = hand;
        hand = null;
        if (came) {
          if (shown.key === card.key) move(card, 1, false);
          else leave(card);
        } else if (shown.key !== card.key) leave(card);
        else move(card, 1, false);
        fill();
      }
      const first = top();
      if (first.key === shown.key) return;
      if (forward) {
        const card = enter(shown, 0.001);
        move(card, 1, false);
      } else {
        const under = pile()[pile().length - 2];
        show(under, shown, wide);
        leave(first);
      }
      fill();
    },
    dispose() {
      cards.forEach(({ root: element }) => element.remove());
      cards = [];
    }
  };
}
