import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { Run } from '../../data/archive';
import { useI18n } from '../../i18n/i18n';
import { compareWith } from '../../state/store';
import { Names } from '../orbitarium/Names';
import { useSlide } from './useSlide';

interface CompareProps {
  /** Everyone in the same arena, and who is open now. */
  arena: Run[];
  open: number;
  other: number | null;
  /** The list of names takes the place of the other actions for a moment. */
  onOpen: (open: boolean) => void;
}

/** Puts a second project beside the open one. */
export function Compare({ arena, open: own, other, onOpen }: CompareProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const note = useSlide(root, `${open} ${other}`);
  const show = (next: boolean) => {
    moved.current = true;
    setOpen(next);
    onOpen(next);
  };
  // What was clicked is gone: the focus goes to what came in its place.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const names = root.current?.querySelectorAll<HTMLElement>(open ? '.names button' : 'button') ?? [];
    ([...names].find(name => name.ariaPressed === 'true') ?? names[0])?.focus({ preventScroll: true });
  }, [open]);
  const leave = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    show(false);
  };
  // This button goes away: the focus stays on the one before it.
  const stop = () => {
    root.current?.querySelector('button')?.focus({ preventScroll: true });
    compareWith(null);
  };
  // A finger or a mouse has chosen; the arrow keys are still walking through the names, and press them too.
  const chosen = ({ detail, target }: MouseEvent) => {
    if (detail > 0 && (target as Element).closest('.names')) show(false);
  };

  if (!open)
    return (
      <div ref={root} className="compare" onClickCapture={note}>
        <button type="button" className="link" onClick={() => show(true)}>
          {other === null ? t.actions.compare : t.actions.compareOther}
        </button>
        {other !== null && (
          <button type="button" className="link" onClick={stop}>
            {t.actions.stop}
          </button>
        )}
      </div>
    );
  return (
    <div ref={root} className="compare is-open" onKeyDownCapture={note} onKeyDown={leave} onClickCapture={note} onClick={chosen}>
      <div className="compare__head">
        <p>{t.actions.compareWith}</p>
        <button type="button" className="link" onClick={() => show(false)}>
          {t.actions.closeList}
        </button>
      </div>
      <Names
        label={t.actions.compareWith}
        className="is-small"
        items={arena.map(({ model }, id) => ({ id, name: model })).filter(({ id }) => id !== own)}
        chosen={other}
        choose={compareWith}
      />
    </div>
  );
}
