import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/i18n';
import { useLowWindow, useReducedMotion } from '../lib/motion';
import { hasStopped, useVersion } from '../state/version';
import '../styles/notice.css';
import { Icon } from './controls/Icon';

type Kind = 'still' | 'stopped' | 'reduced';
const closedKey = (kind: Kind) => `fm-notice-${kind}`;
/** ms the spoken copy stays: read once, and then only the visible one is there to be found. */
const SPOKEN = 6000;
/** ms the line itself stays in a low window. */
const BRIEF = 9000;

function wasClosed(kind: Kind): boolean {
  try {
    return window.sessionStorage.getItem(closedKey(kind)) !== null;
  } catch {
    return false;
  }
}

/** One line at the foot that says which version this is, until it is closed or the visit ends. The page and the engine
 *  take the window as that much shorter, so it never covers anything. A low window has no height to give: there it lies
 *  over the corner of the model, and goes by itself, or as soon as the visitor touches anything else. */
export function Notice({ arrived }: { arrived: boolean }) {
  const { t } = useI18n();
  const version = useVersion();
  const reduced = useReducedMotion();
  const low = useLowWindow();
  const kind: Kind | null = version === 'still' ? (hasStopped() ? 'stopped' : 'still') : reduced ? 'reduced' : null;
  const [closed, setClosed] = useState<Kind | null>(null);
  const [spoken, setSpoken] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const open = kind !== null && closed !== kind && !wasClosed(kind);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!open || low || !line.current) return;
    const row = line.current;
    // A turn of the window or another language may break the line in two.
    const measure = () => {
      const height = `${row.offsetHeight}px`;
      if (root.style.getPropertyValue('--notice') === height) return;
      root.style.setProperty('--notice', height);
      window.dispatchEvent(new Event('resize'));
    };
    root.classList.add('has-notice');
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(row);
    return () => {
      sizes.disconnect();
      root.classList.remove('has-notice');
      root.style.removeProperty('--notice');
      window.dispatchEvent(new Event('resize'));
    };
  }, [open, low]);

  // A live region only speaks when its text changes: it is there, empty, before the page arrives.
  useEffect(() => {
    if (!arrived || !open) return;
    const start = window.setTimeout(() => setSpoken(true), 300);
    const end = window.setTimeout(() => setSpoken(false), SPOKEN);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
      setSpoken(false);
    };
  }, [arrived, open, kind]);

  const close = useCallback(() => {
    if (!kind) return;
    // The button is about to go: the focus moves on to the title of the place.
    if (line.current?.contains(document.activeElement)) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
    setClosed(kind);
    try {
      window.sessionStorage.setItem(closedKey(kind), '1');
    } catch {
      /* storage blocked: closed until the next load */
    }
  }, [kind]);

  useEffect(() => {
    if (!arrived || !open || !low) return;
    const isOn = () => line.current?.matches(':hover, :focus-within') ?? false;
    let timer = 0;
    const wait = (ms: number) => {
      timer = window.setTimeout(() => (isOn() ? wait(1000) : close()), ms);
    };
    wait(BRIEF);
    const elsewhere = ({ target }: Event) => !(target instanceof Node && line.current?.contains(target)) && close();
    window.addEventListener('pointerdown', elsewhere, { capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', elsewhere, { capture: true });
    };
  }, [arrived, open, low, close]);

  return (
    <>
      <p className="hidden" role="status">
        {spoken && kind ? t.notice[kind] : ''}
      </p>
      {open && (
        <div ref={line} className="notice" data-covers={low ? undefined : 'bottom'}>
          <p>{t.notice[kind]}</p>
          <button type="button" aria-label={t.notice.close} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </>
  );
}
