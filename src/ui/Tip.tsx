import { useEffect, useRef } from 'react';
import { orbitArena, racingArena } from '../data/archive';
import { clamp } from '../dome/math';
import type { Tip as TipData } from '../dome/types';
import { useI18n } from '../i18n/i18n';
import { room } from './room';

/** Writes a pointer label and keeps it inside the screen. A finger gets it higher, clear of the hand. */
export function showTip(element: HTMLElement, text: string, { x, y, touch }: Pick<TipData, 'x' | 'y' | 'touch'>) {
  element.hidden = false;
  if (element.textContent !== text) element.textContent = text;
  const half = element.offsetWidth / 2 + 8;
  element.style.transform = `translate(${clamp(x, half, window.innerWidth - half)}px, ${Math.max(44, y - (touch ? 54 : 20))}px) translate(-50%, -100%)`;
}

/** What is under the pointer, or in the hand. */
export function Tip() {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      room.follow(({ tip }) => {
        if (!box.current) return;
        if (!tip) {
          box.current.hidden = true;
          return;
        }
        const texts = {
          author: () => orbitArena[tip.index].model,
          game: () => racingArena[tip.index].model,
          zone: () => t.racing.zoneNames[tip.index],
          planet: () => t.home.seeEarth
        };
        showTip(box.current, texts[tip.kind](), tip);
      }),
    [t]
  );
  return <div ref={box} className="tip" aria-hidden="true" hidden />;
}
