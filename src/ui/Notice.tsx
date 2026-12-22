import { useState, type MouseEvent } from 'react';
import { useI18n } from '../i18n/i18n';
import { useReducedMotion } from '../lib/motion';
import { Icon } from './controls/Icon';
import { useLive } from './room';

const CLOSED = 'fm-notice';

function wasClosed(): boolean {
  try {
    return window.sessionStorage.getItem(CLOSED) !== null;
  } catch {
    return false;
  }
}

/** Says what changes in the still room and with reduced motion. Closed, it stays away for the session. */
export function Notice() {
  const { t } = useI18n();
  const live = useLive();
  const calm = useReducedMotion();
  const [closed, setClosed] = useState(wasClosed);
  if (closed || (live && !calm)) return null;
  const close = ({ currentTarget }: MouseEvent) => {
    // The button goes away: the focus moves on to the control after it.
    currentTarget.closest('.foot')?.querySelector<HTMLElement>('.console button')?.focus({ preventScroll: true });
    setClosed(true);
    try {
      window.sessionStorage.setItem(CLOSED, '1');
    } catch {
      /* storage blocked: it comes back on the next visit */
    }
  };
  return (
    <div className="notice" role="status">
      <p>{live ? t.notice.calm : t.notice.still}</p>
      <button type="button" aria-label={t.notice.close} onClick={close}>
        <Icon name="close" />
      </button>
    </div>
  );
}
