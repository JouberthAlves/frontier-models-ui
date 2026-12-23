import { useEffect } from 'react';
import { useI18n } from '../i18n/i18n';
import { declineGuide, endGuide, getGuide, startGuide, useGuide } from '../state/guide';
import { useStore } from '../state/store';
import '../styles/guide.css';
import { Hints } from './guide/Hints';
import { Question } from './guide/Question';
import { namesOf } from './guide/teller';

/** The switch of the guide, beside the languages: in every place, at any time. */
export function GuideSwitch() {
  const { t } = useI18n();
  const { on } = useGuide();
  const place = useStore(state => state.place);
  return (
    <button type="button" className="guide-switch" aria-pressed={on} onClick={() => (on ? endGuide() : startGuide(namesOf(place)))}>
      <span>{t.guide.name}</span>
    </button>
  );
}

/** What the hand can do, said beside each piece: only to a visitor who said yes. Off, it is nothing but the switch. */
export function Guide({ arrived }: { arrived: boolean }) {
  const { answered, on } = useGuide();
  const home = useStore(state => state.place === 'home');

  // Escape ends the guide before anything else hears it: this listener is here first, for the whole visit.
  useEffect(() => {
    const stop = (event: KeyboardEvent) => {
      const asking = document.querySelector('.guide-ask') !== null;
      if (event.key !== 'Escape' || (!getGuide().on && !asking)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (document.activeElement?.closest('.guide, .guide-ask')) document.querySelector<HTMLElement>('.guide-switch')?.focus({ preventScroll: true });
      if (asking) declineGuide();
      else endGuide();
    };
    window.addEventListener('keydown', stop, { capture: true });
    return () => window.removeEventListener('keydown', stop, { capture: true });
  }, []);

  if (!arrived) return null;
  if (on) return <Hints />;
  return !answered && home ? <Question /> : null;
}
