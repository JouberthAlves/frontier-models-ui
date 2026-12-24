import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { olderRuns, type Benchmark, type Run } from '../../data/archive';
import { largeThumbSrc, thumbSrc } from '../../data/assets';
import { versionOf } from '../../data/prompts';
import { useI18n } from '../../i18n/i18n';
import { clamp01 } from '../../lib/math';
import { pickOlder, useStore } from '../../state/store';
import { MARGIN, SHAPES } from '../../studio/places/table';
import type { Frame, Slab } from '../../studio/types';
import '../../styles/places/archive.css';
import { Icon } from '../controls/Icon';
import { around, layOn, useFrame } from '../lay';
import { stage, useLive } from '../stage';
import { Picked } from './Picked';

const GROUPS: Benchmark[] = ['racing', 'orbitarium'];
/** ms without the wheel after which it is another push. */
const SAME = 180;
/** Shares of a paper that its picture takes, with the cream over it: down, for the ink under it, and across, for the ink
 *  beside it. A slip has none. */
function pictureOf({ thumb, benchmark }: Run, { w, h, picture = w * (1 - 2 * MARGIN), side = 0 }: { w: number; h: number; picture?: number; side?: number }) {
  if (!thumb) return ['0%', '0px'];
  const margin = side ? (side - picture) / 2 : (w - picture) / 2;
  return side ? ['0%', `${(side / w) * 100}%`] : [`${((margin + picture / SHAPES[benchmark]) / h) * 100}%`, '0px'];
}
/** Ink on the table itself, under whatever paper is over it. */
const move = (element: HTMLElement | null, x: number, y: number, there: number, over: Slab | null) => {
  if (!element) return;
  element.style.opacity = String(there);
  element.style.visibility = there ? '' : 'hidden';
  element.style.transform = `translate(${x}px, ${y}px)`;
  element.style.clipPath = over ? around(over, x, y) : '';
};
function fit(element: HTMLElement, run: Run, size: { w: number; h: number; picture?: number; side?: number }) {
  const now = `${size.w} ${size.h}`;
  if (element.dataset.size === now) return;
  element.dataset.size = now;
  element.style.width = `${size.w}px`;
  element.style.height = `${size.h}px`;
  const [down, across] = pictureOf(run, size);
  element.style.setProperty('--picture', down);
  element.style.setProperty('--side', across);
  element.classList.toggle('is-side', Boolean(size.side));
}

/** What is written on the old prints and beside them, on the table. The papers are in the studio; the ink stays on them
 *  while they are dealt, lifted and put away. */
export function Prints() {
  const { t } = useI18n();
  const here = useStore(state => state.place === 'archive');
  const older = useStore(state => state.older);
  const live = useLive();
  const [out, setOut] = useState(here);
  /** The one picked, and the one before it: its ink stays until the paper is back. */
  const [shown, setShown] = useState<Run[]>([]);
  const run = olderRuns.find(({ key }) => key === older);
  if (run && run !== shown[0]) setShown([run, ...shown.filter(other => other !== run)].slice(0, 2));

  const items = useRef<(HTMLLIElement | null)[]>([]);
  const picked = useRef(new Map<string, HTMLDivElement>());
  const heads = useRef<(HTMLElement | null)[]>([]);
  const others = useRef<(HTMLElement | null)[]>([]);
  const notes = useRef<(HTMLElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  /** The part of the table in the picture, of how many, and where each group starts. */
  const now = useRef({ part: 0, parts: 1 });
  const firsts = useRef([0, 0]);

  useEffect(() => stage.follow(frame => setOut(frame.there.archive > 0)), []);

  useFrame((frame: Frame) => {
    const { older: prints, olderOnTop: top, piles, pitch, part, parts, there } = frame;
    now.current = { part, parts };
    const under = top < 0 ? '' : around(prints[top]);
    items.current.forEach((item, i) => {
      const button = item?.firstElementChild;
      if (!item || !(button instanceof HTMLElement)) return;
      const { small, near, x, w, part: on } = prints[i];
      fit(button, olderRuns[i], small);
      layOn(button, prints[i], small.w, small.h);
      item.style.clipPath = i === top ? '' : under;
      button.dataset.part = String(on);
      // Of a paper at the edge of the window only the picture says that the table goes on: half a name says nothing.
      const past = Math.max(w / 2 - x, x + w / 2 - window.innerWidth);
      button.style.setProperty('--inked', String(clamp01(1 - 4 * near) * clamp01(1.5 - past / 10)));
    });
    for (const run of shown) {
      const index = olderRuns.indexOf(run);
      const ink = picked.current.get(run.key);
      if (!ink || index < 0) continue;
      const { near, large } = prints[index];
      fit(ink, run, large);
      layOn(ink, prints[index], large.w, large.h);
      ink.style.opacity = String(clamp01(near * 2.2 - 1));
      ink.style.clipPath = index === top ? '' : 'inset(100%)';
    }
    piles.forEach(({ title, end, there: own }, k) => {
      const over = top < 0 ? null : prints[top];
      const seen = clamp01(there.archive * 3 - 2) * own;
      move(heads.current[k], title.x, title.y, seen, over);
      move(others.current[k], title.x + pitch - 16 - (others.current[k]?.offsetWidth ?? 0), title.y, seen, over);
      move(notes.current[k], title.x, end.y, seen, over);
    });
    firsts.current = piles.map(({ first }) => first);
    root.current?.toggleAttribute('data-parts', pitch > 0);
  });

  // The focus follows the paper: to its links when it comes, back to its place on the table when it goes.
  const before = useRef<string | null>(null);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = older;
    if (was === older) return;
    const focused = document.activeElement;
    if (older && focused && items.current.some(item => item?.contains(focused))) picked.current.get(older)?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    if (!older && was && picked.current.get(was)?.contains(focused)) items.current[olderRuns.findIndex(({ key }) => key === was)]?.querySelector('button')?.focus({ preventScroll: true });
  }, [older]);

  useEffect(() => {
    if (!older) return;
    const putBack = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      pickOlder(null);
    };
    window.addEventListener('keydown', putBack, { capture: true });
    return () => window.removeEventListener('keydown', putBack, { capture: true });
  }, [older]);

  useEffect(() => {
    if (!here) return;
    let last = 0;
    const wheel = ({ deltaX, deltaY, timeStamp }: WheelEvent) => {
      const by = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
      // One push of the fingers is many of these: it takes the table on by one part.
      const same = timeStamp - last < SAME;
      last = timeStamp;
      if (!same && Math.abs(by) > 2) stage.studio?.slide(Math.round(now.current.part) + Math.sign(by));
    };
    window.addEventListener('wheel', wheel, { passive: true });
    return () => window.removeEventListener('wheel', wheel);
  }, [here]);

  if (!here && !out) return null;
  return (
    <div ref={root} className={`prints ${live ? '' : 'is-flat'}`} inert={!here}>
      {GROUPS.map((benchmark, k) => (
        <section key={benchmark} aria-labelledby={`pile-${benchmark}`}>
          <h2 id={`pile-${benchmark}`} ref={element => void (heads.current[k] = element)} className="pile__title">
            <span className="is-lying">{t.places[benchmark]}</span>
            <span className="is-upright">{t.archive.piles[benchmark]}</span>
          </h2>
          <button type="button" ref={element => void (others.current[k] = element)} className="pile__other" hidden={older !== null} onClick={() => stage.studio?.slide(firsts.current[1 - k])}>
            {k ? <Icon name="back" /> : null}
            {t.places[GROUPS[1 - k]]}
            {k ? null : <Icon name="forward" />}
          </button>
          <ul>
            {olderRuns.map((item, i) =>
              item.benchmark !== benchmark ? null : (
                <li key={item.key} ref={element => void (items.current[i] = element)}>
                  <button
                    type="button"
                    className={item.thumb ? 'print' : 'print is-slip'}
                    data-older={i}
                    aria-label={t.archive.pick(`${item.model} ${versionOf(item, t.archive.before)}`, t.places[benchmark])}
                    inert={older !== null}
                    onClick={() => pickOlder(item.key)}
                    onFocus={event => {
                      if (!event.currentTarget.matches(':focus-visible')) return;
                      stage.studio?.slide(Number(event.currentTarget.dataset.part));
                      stage.studio?.point({ kind: 'older', index: i });
                    }}
                    onBlur={() => stage.studio?.point(null)}
                  >
                    {!live && item.thumb && <img src={thumbSrc(item.id)} alt="" />}
                    <span className="print__ink">
                      <span>
                        <b>{item.model}</b> <i>{versionOf(item, t.archive.before)}</i>
                      </span>
                    </span>
                  </button>
                </li>
              )
            )}
          </ul>
          <p ref={element => void (notes.current[k] = element)} className="pile__note" aria-hidden="true">
            {t.archive.where[benchmark]}
          </p>
        </section>
      ))}
      {shown.map(item => (
        <div
          key={item.key}
          ref={element => {
            if (element) picked.current.set(item.key, element);
            else picked.current.delete(item.key);
          }}
          className="picked"
          inert={item.key !== older}
        >
          {!live && item.thumb && <img src={largeThumbSrc(item.id)} alt="" />}
          <Picked run={item} />
        </div>
      ))}
    </div>
  );
}
