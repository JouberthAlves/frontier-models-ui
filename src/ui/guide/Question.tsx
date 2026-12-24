import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/i18n';
import { declineGuide, startGuide } from '../../state/guide';
import { subscribe } from '../../state/store';
import type { Frame } from '../../studio/types';
import { stage } from '../stage';
import { findOpen, measureRoom, type Point } from './room';
import { namesOf } from './teller';

/** ms that nothing moves and nobody touches anything before the question comes. */
const STILL = 2000;
/** px at the foot of a button under its line. */
const UNSEEN = 11;
/** px to the sides that keep it apart from any other words, besides the air that they always have. */
const APART = 14;
/** Keys that do something, and not only look around. */
const DOES = /^(Enter| |Arrow|Page|Home|End)/;

const where = ({ globe, light }: Frame) => [globe.x, globe.y, globe.r, light.around, light.height].map(value => value.toFixed(1)).join();

/** Asks once whether the visitor wants the guide: a line of ink where the table is open. To go on with anything else is
 *  a "not now". */
export function Question() {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const frame = useRef<Frame | null>(null);

  // The model may be turning by itself: what has to rest is the camera, the light and the hand.
  useEffect(() => {
    if (asking) return stage.follow(next => void (frame.current = next));
    let timer = 0;
    let before = '';
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAsking(true), STILL);
    };
    const leave = stage.follow(next => {
      frame.current = next;
      const now = where(next);
      if (now !== before) arm();
      before = now;
    });
    const events = new AbortController();
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'wheel']) window.addEventListener(type, arm, { signal: events.signal, capture: true, passive: true });
    arm();
    return () => {
      window.clearTimeout(timer);
      leave();
      events.abort();
    };
  }, [asking]);

  useLayoutEffect(() => {
    if (!asking) return;
    const place = () => {
      const box = line.current;
      const words = box?.querySelector('p');
      if (!box || !words || !frame.current) return;
      const open = measureRoom('home', frame.current);
      // Beside other words on the same line it would read as a part of them.
      const room = { ...open, ink: open.ink.map(({ x, y, w, h }) => ({ x: x - APART, y, w: w + 2 * APART, h })) };
      const [switcher, title] = ['.language', '.title'].map(selector => document.querySelector(selector)?.getBoundingClientRect());
      // Its buttons are higher than what is seen of them.
      const [top, foot] = [words.offsetTop, box.offsetHeight - UNSEEN];
      const size = { w: box.offsetWidth, h: foot - top };
      const y = (switcher ? switcher.top + switcher.height / 2 : 0) - words.offsetHeight / 2 - 1;
      // On the line of the switch that it speaks of; or at the other end of it, over the name, where a phone has room.
      const corners: Point[] = [{ x: (switcher?.left ?? room.page.w) - size.w - APART - 8, y }, { x: title?.left ?? 0, y }];
      const spot = findOpen(size, size.h > 2 * words.offsetHeight ? corners.reverse() : corners, room);
      box.style.transform = spot ? `translate(${spot.x}px, ${spot.y - top}px)` : '';
      box.classList.toggle('is-lost', !spot);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [asking, t]);

  useEffect(() => {
    if (!asking) return;
    const start = window.setTimeout(() => setSpoken(true), 60);
    const events = new AbortController();
    const outside = ({ target }: Event) => !(target instanceof Element && target.closest('.guide-ask, .language'));
    window.addEventListener('pointerdown', event => outside(event) && declineGuide(), { signal: events.signal, capture: true });
    window.addEventListener('keydown', event => DOES.test(event.key) && outside(event) && declineGuide(), { signal: events.signal, capture: true });
    const choices = subscribe(declineGuide);
    return () => {
      window.clearTimeout(start);
      events.abort();
      choices();
    };
  }, [asking]);

  const answer = (yes: boolean) => {
    // The buttons go: whoever uses the keyboard goes on from the switch of the guide.
    document.querySelector<HTMLElement>('.guide-switch')?.focus({ preventScroll: true });
    if (yes) startGuide(namesOf('home'));
    else declineGuide();
  };
  return (
    <>
      <p className="hidden" role="status">
        {spoken ? t.guide.ask : ''}
      </p>
      {asking && (
        <div ref={line} className="guide-ask is-lost" role="group" aria-label={t.guide.name}>
          <p>{t.guide.ask}</p>
          <button type="button" className="link" onClick={() => answer(true)}>
            {t.guide.show}
          </button>
          <button type="button" className="link" onClick={() => answer(false)}>
            {t.guide.later}
          </button>
        </div>
      )}
    </>
  );
}
