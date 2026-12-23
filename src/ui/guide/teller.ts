import { finishHint, getGuide } from '../../state/guide';
import { getState, subscribe, type Place } from '../../state/store';
import { getVersion } from '../../state/version';
import type { Frame } from '../../studio/types';
import { stage } from '../stage';
import { draw } from './draw';
import { HINTS, type Hint, type Sign } from './list';
import { wordsIn } from '../useStage';
import { measureRoom, pin, type Aim, type Mark, type Pinned, type Size } from './room';

// Which hint is said, when, and where its words stand. The component only shows what this decides.

/** ms before a hint comes: after the gesture that answered the one before, after a journey, after a touch of anything
 *  else, and when the visitor is waiting for it. */
const REST = { done: 1500, place: 900, touch: 700, asked: 220 };
/** With no piece in sight, the hand on one or the journey not over, it looks again this often. */
const AGAIN = 400;
/** ms that the page has to be still after a change, before the words look for another place. */
const CALM = 140;
/** ms of changes without a pause after which they look anyway. */
const LONGEST = 1200;
/** px that a piece may go with its words, before they look for another place too. */
const STRAYED = 12;
/** A drag that is shorter than both is a click that slipped: nobody saw what the gesture does. */
const SLIP = { px: 14, ms: 450 };
/** ms of the fade of one that goes. */
const LEAVES = 160;
/** px from the words to a mark: a line fits between them; to an arrow on the table they stand close. */
const GAP = { line: 26, close: 6 };

const works = ({ live }: Hint) => !live || getVersion() === '3d';
export const hintsOf = (place: Place) => HINTS[place].filter(works);
export const namesOf = (place: Place) => hintsOf(place).map(({ name }) => name);
const everywhere = () => (Object.keys(HINTS) as Place[]).flatMap(hintsOf);
const isDone = ({ name }: Hint) => getGuide().done.includes(name);

/** `turn`: the same hint may come back, after the hand did something else. */
export interface Shown {
  hint: Hint;
  turn: number;
}
/** What is on the page of the hint that is shown. */
export interface Parts {
  root: HTMLElement;
  tag: HTMLElement;
  drawing: SVGSVGElement;
}

/** Widths that the words may take: the one of the style sheet, narrower ones on two or three lines, and at last all of
 *  them on one line, for a small window with room for nothing higher. */
const SHAPES = ['', '9.4em', '7.6em', 'none'];
/** What each one costs over the one before, over the longer side of the page: worth it to leave the model in sight. */
const FOLD = 0.06;
/** Gives the words a width. On more than one line the tag is as wide as they are, not as the room they were given. Null
 *  where they would pile up on more lines than a label has. */
function shape(tag: HTMLElement, widest: string): Size | null {
  const words = tag.firstElementChild;
  if (words instanceof HTMLElement) {
    Object.assign(words.style, { width: '', maxWidth: widest, whiteSpace: widest && 'normal', textWrap: widest && 'balance' });
    const lines = wordsIn([words]);
    const { paddingLeft, paddingRight } = getComputedStyle(words);
    if (lines.length > 3) return null;
    if (lines.length > 1) words.style.width = `${Math.ceil(Math.max(...lines.map(({ w }) => w)) + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 1}px`;
  }
  return { w: tag.offsetWidth, h: tag.offsetHeight };
}

/** Texts still on their way in are not seen yet, and the words would lie down where they are about to be. */
const isArriving = () => document.querySelector('.ui main')?.getAnimations({ subtree: true }).some(({ playState }) => playState === 'running') ?? false;
/** Away from its piece, only words that name the gesture and the piece still say something. */
const isLoose = ({ gesture }: Hint, { far, spot }: Pinned) => far && (gesture === 'point' || (gesture === 'click' && spot < 0));

export function createTeller(show: (shown: Shown | null) => void) {
  let hint: Hint | null = null;
  let parts: Parts | null = null;
  let aim: Aim | null = null;
  let pinned: Pinned | null = null;
  /** Where the mark was when the words found their place beside it. */
  let origin = { x: 0, y: 0 };
  let size: Size = { w: 0, h: 0 };
  let frame: Frame | null = null;
  /** Hints that found no room on the page as it is. */
  const lost = new Set<Hint['name']>();
  /** The hand holds a piece. */
  let held = false;
  let turn = 0;
  let written = '';
  let [timer, leaving, calm] = [0, 0, 0];
  /** When the page began to change. */
  let since = 0;

  function write() {
    if (!pinned || !aim || !parts || !hint) return;
    const spot: Mark | undefined = aim.spots[pinned.spot];
    if (!spot && !pinned.far) return;
    const [x, y] = pinned.far ? [pinned.x, pinned.y] : [spot.x + pinned.x, spot.y + pinned.y];
    const now = [x, y, spot?.x ?? 0, spot?.y ?? 0, spot?.turn ?? 0].map(value => value.toFixed(1)).join();
    if (now === written) return;
    written = now;
    const { tag, drawing } = parts;
    tag.style.transform = `translate(${x}px, ${y}px)`;
    draw(drawing, hint.gesture, spot, { x, y, ...size }, pinned.far);
  }
  /** Looks for the side with room. */
  function settle() {
    if (!hint || !parts || !frame) return;
    aim = hint.aim(frame);
    pinned = null;
    if (aim) {
      const [{ tag }, room] = [parts, measureRoom(getState().place, frame)];
      const gap = aim.spots.some(({ table }) => table) ? GAP.close : GAP.line;
      let [least, chosen] = [Infinity, SHAPES[0]];
      for (const [i, widest] of SHAPES.entries()) {
        const fold = i * FOLD * Math.max(room.page.w, room.page.h);
        const tried = fold < least && shape(tag, widest);
        const found = tried && pin(aim, tried, room, gap);
        if (found && found.cost + fold < least) [pinned, least, chosen] = [found, found.cost + fold, widest];
      }
      size = shape(tag, chosen) ?? size;
    }
    if (pinned && isLoose(hint, pinned)) pinned = null;
    if (aim && pinned) origin = aim.spots[pinned.spot] ?? origin;
    written = '';
    parts.root.classList.toggle('is-lost', !pinned);
    if (pinned) return write();
    // The others may have room: this one waits for the page to change.
    lost.add(hint.name);
    hint = null;
    next(REST.asked);
  }
  const again = () => {
    // A lap that is heard moves the model on every frame: there the page never gets calm.
    const now = performance.now();
    if (!calm) since = now;
    else if (now - since > LONGEST) return;
    window.clearTimeout(calm);
    calm = window.setTimeout(() => {
      calm = 0;
      lost.clear();
      if (hint) settle();
      else if (!timer) next(REST.asked);
    }, CALM);
  };

  function hide() {
    window.clearTimeout(timer);
    timer = 0;
    if (!hint) return;
    hint = null;
    parts?.root.classList.add('is-away');
    window.clearTimeout(leaving);
    leaving = window.setTimeout(() => show(null), LEAVES);
  }
  function next(wait: number) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      look();
    }, wait);
  }
  /** Shows the first hint that was not answered and whose piece is in sight. */
  function look() {
    const { place } = getState();
    const left = hintsOf(place).filter(one => !isDone(one) && !lost.has(one.name));
    if (!left.length) return show(null);
    const still = frame && frame.there[place] > 0.995 && !held && !document.hidden && !isArriving();
    const found = still && left.find(one => frame && one.aim(frame));
    if (!found) return next(AGAIN);
    window.clearTimeout(leaving);
    hint = found;
    pinned = null;
    show({ hint, turn: ++turn });
  }

  const finish = (hints: Hint[]) =>
    finishHint(
      hints.map(({ name }) => name),
      everywhere().map(({ name }) => name)
    );
  /** Tells some hints what happened, and says whether it was what one of them asked for. */
  function hear(sign: Sign, hints = hintsOf(getState().place)): boolean {
    const made = hints.filter(one => !isDone(one) && one.done(sign));
    if (!made.length) return false;
    finish(made);
    if (!hint || made.includes(hint)) {
      hide();
      if (getGuide().on) next(REST.done);
    }
    return true;
  }

  return {
    /** From now on it sees what the visitor does. */
    open(): () => void {
      const frames = stage.follow(now => {
        frame = now;
        // Whatever was still on its way may leave room once it stops.
        if (!hint && lost.size) again();
        if (!hint?.follows || !pinned) return;
        const was = aim?.spots[pinned.spot];
        aim = hint.aim(now);
        if (!aim) {
          // Turned out of sight: the next one that can be seen takes its turn.
          hide();
          return next(REST.touch);
        }
        const is = aim.spots[pinned.spot];
        const strayed = pinned.spot >= 0 && (!is || Math.hypot(is.x - origin.x, is.y - origin.y) > STRAYED);
        // Once it rests, whatever else goes on moving.
        if (strayed && (!calm || !is || !was || Math.hypot(is.x - was.x, is.y - was.y) > 0.5)) again();
        write();
      });
      let last: Sign | null = null;
      /** Where and when the pointer went down, and whether what it did since was more than a slip. */
      let down = { x: 0, y: 0, at: 0 };
      let meant = false;
      const events = stage.listen(event => {
        if (event.type === 'hover' || event.type === 'live') return;
        // The store heard it first, and the page may already be in another place.
        if (event.type !== 'drag') return void hear({ by: 'studio', event }, everywhere());
        held = event.piece !== null;
        if (event.piece) {
          last = { by: 'drop', piece: event.piece };
          hide();
        } else if (!last || !meant || !hear(last)) next(REST.touch);
      });
      let before = getState();
      const choices = subscribe(() => {
        const [was, now] = [before, getState()];
        before = now;
        hear({ by: 'page', now, was }, hintsOf(was.place));
        if (now.place === was.place) return again();
        lost.clear();
        hide();
        if (getGuide().on) next(REST.place);
      });

      const listening = new AbortController();
      const early = { signal: listening.signal, capture: true };
      window.addEventListener('click', ({ target }) => void (target instanceof Element && hear({ by: 'press', on: target })), early);
      window.addEventListener('keydown', ({ key }) => void (document.activeElement && hear({ by: 'key', key, on: document.activeElement })), early);
      // Heard before the studio hears that the piece was let go.
      window.addEventListener('pointerdown', ({ clientX: x, clientY: y, timeStamp }) => void ([down, meant] = [{ x, y, at: timeStamp }, false]), early);
      window.addEventListener('pointerup', ({ clientX, clientY, timeStamp }) => void (meant = Math.hypot(clientX - down.x, clientY - down.y) > SLIP.px || timeStamp - down.at > SLIP.ms), early);
      window.addEventListener('resize', again, early);
      const main = document.querySelector('.ui main');
      const changes = new MutationObserver(again);
      if (main) changes.observe(main, { childList: true, characterData: true, subtree: true });
      next(REST.asked);
      return () => {
        frames();
        events();
        choices();
        listening.abort();
        changes.disconnect();
        for (const one of [timer, leaving, calm]) window.clearTimeout(one);
      };
    },
    /** The words changed, and are on the page: they can be measured, and get their place. Says whether there was one. */
    lay(now: Parts | null): boolean {
      parts = now;
      settle();
      return hint !== null && pinned !== null;
    },
    /** The visitor passes over the one that is shown. Says whether another one comes. */
    pass(): boolean {
      if (hint) finish([hint]);
      hide();
      if (!getGuide().on || hintsOf(getState().place).every(isDone)) return false;
      next(REST.asked);
      return true;
    }
  };
}
