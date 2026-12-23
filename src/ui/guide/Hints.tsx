import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { HintName, Press } from '../../i18n/guide';
import { useI18n } from '../../i18n/i18n';
import { endGuide } from '../../state/guide';
import { Icon } from '../controls/Icon';
import { createTeller, type Shown } from './teller';

/** ms the spoken copy stays: read once, and then only the visible one is there to be found. */
const SPOKEN = 6000;

/** The hints of the place, one at a time: each one beside the piece it speaks of, until the visitor does what it says. */
export function Hints() {
  const { t } = useI18n();
  const [shown, setShown] = useState<Shown | null>(null);
  const [teller] = useState(() => createTeller(setShown));
  const [press, setPress] = useState<Press>(() => (window.matchMedia('(pointer: coarse)').matches ? 'finger' : 'mouse'));
  /** The keyboard is on the piece that the hint speaks of. */
  const [keys, setKeys] = useState(false);
  const [spoken, setSpoken] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const told = useRef(new Set<HintName>());
  const placed = useRef(false);
  /** The keyboard was on the tag that went: it goes on to the next one. */
  const follow = useRef(false);

  const said = shown && t.guide.hints[shown.hint.name];
  const text = !said ? '' : keys && said.keys ? said.keys : typeof said.hand === 'string' ? said.hand : said.hand(press);

  useEffect(() => teller.open(), [teller]);
  useLayoutEffect(() => {
    placed.current = teller.lay(root.current && tag.current && drawing.current && { root: root.current, tag: tag.current, drawing: drawing.current });
    if (!shown || !follow.current) return;
    follow.current = false;
    tag.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [teller, shown, text]);

  // Said aloud once, whatever the words become under the hand or the keyboard.
  const words = useRef(text);
  useEffect(() => {
    words.current = text;
  }, [text]);
  useEffect(() => {
    if (!shown || !placed.current || told.current.has(shown.hint.name)) return;
    told.current.add(shown.hint.name);
    const start = window.setTimeout(() => setSpoken(words.current), 60);
    const end = window.setTimeout(() => setSpoken(''), SPOKEN);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
      setSpoken('');
    };
  }, [shown]);

  useEffect(() => {
    const read = () => {
      const on = document.activeElement;
      setKeys(Boolean(shown?.hint.handle && on?.matches(shown.hint.handle) && on.matches(':focus-visible')));
    };
    const touch = ({ pointerType }: PointerEvent) => setPress(pointerType === 'touch' ? 'finger' : 'mouse');
    read();
    window.addEventListener('focusin', read);
    window.addEventListener('focusout', read);
    window.addEventListener('pointerdown', touch, { capture: true });
    return () => {
      window.removeEventListener('focusin', read);
      window.removeEventListener('focusout', read);
      window.removeEventListener('pointerdown', touch, { capture: true });
    };
  }, [shown]);

  /** The control that was pressed is gone: whoever uses the keyboard goes on from the switch of the guide. */
  const toSwitch = () => {
    if (tag.current?.contains(document.activeElement)) document.querySelector<HTMLElement>('.guide-switch')?.focus({ preventScroll: true });
  };
  const pass = () => {
    const keyboard = Boolean(document.activeElement?.matches('.guide__tag :focus-visible'));
    if (teller.pass()) follow.current = keyboard;
    else toSwitch();
  };
  const end = () => {
    toSwitch();
    endGuide();
  };

  return (
    <>
      <p className="hidden" role="status">
        {spoken}
      </p>
      {shown && (
        <div key={shown.turn} ref={root} className="guide is-lost">
          <svg ref={drawing} aria-hidden="true">
            <path className="guide__line" pathLength={1} />
            <path className="guide__ink" />
            <rect className="guide__paper" />
            <path className="guide__ink" />
          </svg>
          <div ref={tag} className="guide__tag" role="group" aria-label={t.guide.name}>
            <span>{text}</span>
            <button type="button" aria-label={t.guide.next} onClick={pass}>
              <Icon name="forward" />
            </button>
            <button type="button" aria-label={t.guide.end} onClick={end}>
              <Icon name="close" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
