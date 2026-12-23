import { useEffect, useRef, useState } from 'react';
import { promptKeys } from '../../data/archive';
import { useStore } from '../../state/store';
import '../../styles/places/prompts.css';
import { around, layOn, useFrame } from '../lay';
import { stage, useLive } from '../stage';
import { Sheet } from './Sheet';

/** A sheet that did not move for this long, in ms, gets its sharpest letters back. */
const STILL = 160;

/** What is written on the sheets of the drawer. The papers are in the studio; the ink follows them from the drawer to
 *  the hand and back, so it stays for as long as they are out, whatever the page shows by then. */
export function Sheets() {
  const here = useStore(state => state.place === 'prompts');
  const prompt = useStore(state => state.prompt);
  const live = useLive();
  const [out, setOut] = useState(here);
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const seen = useRef('');
  const timer = useRef(0);

  // Mounted with the place, gone with the last frame that has it.
  useEffect(() => stage.follow(frame => setOut(frame.there.prompts > 0)), []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useFrame(({ sheets, sheetOnTop }) => {
    const now = sheets.map(({ corners }) => corners.join()).join();
    if (now !== seen.current) {
      seen.current = now;
      layers.current.forEach(layer => layer?.classList.add('is-moving'));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => layers.current.forEach(layer => layer?.classList.remove('is-moving')), STILL);
    }
    layers.current.forEach((layer, i) => {
      const sheet = layer?.firstElementChild;
      if (!layer || !(sheet instanceof HTMLElement)) return;
      layOn(sheet, sheets[i], sheet.offsetWidth, sheet.offsetHeight);
      // The ink shows once the paper is out of the drawer and large enough to have any.
      layer.style.opacity = String(Math.min(1, Math.max(0, (sheets[i].there - 0.08) * 5)));
      layer.style.clipPath = i === sheetOnTop ? '' : around(sheets[sheetOnTop]);
    });
  });

  if (!here && !out) return null;
  return promptKeys.map((key, i) => (
    <div
      key={key}
      ref={element => {
        layers.current[i] = element;
      }}
      className={`sheet-layer ${live ? '' : 'is-flat'}`}
      inert={!here}
    >
      <Sheet prompt={key} front={key === prompt} />
    </div>
  ));
}
