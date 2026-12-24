import { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/i18n';
import { PHOTOS } from '../../lib/lap';
import { clamp, mix, smooth } from '../../lib/math';
import { useFrame } from '../lay';
import { stage } from '../stage';

const ZONES = 4;
const LONG = PHOTOS / ZONES;

/** The four stretches of the lap. The tag goes from one to the next with the rings, and around the end of the lap it
 *  leaves by one side and comes back by the other. */
export function Zones() {
  const { t } = useI18n();
  const list = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const places = useRef<{ x: number; w: number }[]>([]);
  const lap = useRef(0);
  const [zone, setZone] = useState(0);

  function slide() {
    const { style } = tag.current ?? {};
    if (!style || places.current.length < ZONES) return;
    // A zone starts between two photos: half a photo before its first one.
    const at = lap.current / LONG;
    const from = Math.floor(at) % ZONES;
    const t = smooth((lap.current % LONG) - (LONG - 1));
    const [a, b] = [places.current[from], places.current[(from + 1) % ZONES]];
    let [x, w] = [mix(a.x, b.x, t), mix(a.w, b.w, t)];
    if (from === ZONES - 1) [x, w] = t < 0.5 ? [a.x + a.w * 2 * t, a.w * (1 - 2 * t)] : [b.x, b.w * (2 * t - 1)];
    style.width = `${w}px`;
    style.transform = `translateX(${x}px)`;
  }

  useLayoutEffect(() => {
    const measure = () => {
      places.current = [...(list.current?.querySelectorAll('button') ?? [])].map(({ offsetLeft, offsetWidth }) => ({ x: offsetLeft, w: offsetWidth }));
      slide();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    // In an upright window the names keep their widths and spread over the one of the list.
    if (list.current) sizes.observe(list.current);
    list.current?.querySelectorAll('button').forEach(button => sizes.observe(button));
    return () => sizes.disconnect();
  }, []);

  useFrame(frame => {
    lap.current = frame.lap;
    setZone(frame.zone);
    slide();
    if (!list.current) return;
    const half = list.current.offsetWidth / 2 + 4;
    list.current.style.setProperty('--front', `${clamp(frame.front.x + frame.front.w / 2, half, window.innerWidth - half).toFixed(1)}px`);
  });

  return (
    <div ref={list} className="zones" data-covers="bottom">
      <span ref={tag} className="zones__tag" aria-hidden="true" />
      <ul aria-label={t.racing.zones}>
        {t.racing.zoneNames.map((name, i) => (
          <li key={name}>
            <button type="button" aria-pressed={i === zone} onClick={() => stage.studio?.turnToZone(i)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
