import { useEffect } from 'react';
import { racingArena, type Scene } from '../data/archive';
import { promptLabel } from '../data/prompts';
import { NIGHT_SCENES, sceneName } from '../data/scenes';
import { clamp } from '../dome/math';
import { useI18n } from '../i18n/i18n';
import { BODIES, pageRows, ROWS_PER_PAGE, setBody, setScene, useStore } from '../state/store';
import { Icon } from './controls/Icon';
import { Picker } from './controls/Picker';
import { Toggles } from './controls/Toggles';
import { room } from './room';

/** The four sections of the lap. On narrow screens, in racing, also the pages of three rows. */
export function Zones() {
  const { t } = useI18n();
  const zone = useStore(state => state.zone);
  const paged = useStore(state => state.place === 'racing');
  return (
    <div className="steering appear">
      <Toggles
        label={t.racing.zones}
        value={String(zone)}
        options={t.racing.zoneNames.map((label, i) => ({ value: String(i), label }))}
        onPick={value => room.dome?.turnToZone(Number(value))}
      />
      {paged && <Pages />}
    </div>
  );
}

function Pages() {
  const { t } = useI18n();
  const firstRow = useStore(state => state.firstRow);
  return (
    <div className="pages">
      <button type="button" aria-label={t.racing.above} aria-disabled={firstRow === 0} onClick={() => pageRows(-1)}>
        <Icon name="up" />
      </button>
      <button type="button" aria-label={t.racing.below} aria-disabled={firstRow >= racingArena.length - ROWS_PER_PAGE} onClick={() => pageRows(1)}>
        <Icon name="down" />
      </button>
    </div>
  );
}

/** Fixed scenes of the open game: list, arrows and keyboard. The hand drags the photo itself. */
export function Scenes({ scene }: { scene: number }) {
  const { t, lang } = useI18n();
  const { scenes = [], prompt } = racingArena[useStore(state => state.game)];
  const at = scenes.findIndex(({ n }) => n === scene);

  useEffect(() => {
    const turn = (event: globalThis.KeyboardEvent) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (step && !event.defaultPrevented) setScene(scenes[clamp(at + step, 0, scenes.length - 1)].n);
    };
    window.addEventListener('keydown', turn);
    return () => window.removeEventListener('keydown', turn);
  }, [scenes, at]);

  const isNight = ({ n }: Scene) => NIGHT_SCENES.includes(n);
  const option = ({ n }: Scene) => ({ value: String(n), label: sceneName(lang, n) });
  const night = scenes.filter(isNight);
  const groups = [{ label: t.race.day, options: scenes.filter(item => !isNight(item)).map(option) }];
  if (night.length) groups.push({ label: t.race.night, options: night.map(option) });

  const arrow = (step: 1 | -1) => (
    <button type="button" className="button" aria-label={step < 0 ? t.race.previous : t.race.following} aria-disabled={!scenes[at + step]} onClick={() => scenes[at + step] && setScene(scenes[at + step].n)}>
      <Icon name={step < 0 ? 'back' : 'forward'} />
    </button>
  );
  return (
    <div className="steering is-scenes appear">
      {!night.length && prompt && <p>{t.race.noNight(promptLabel(prompt))}</p>}
      <div className="scenes">
        {arrow(-1)}
        <Picker label={t.race.scene} value={String(scene)} groups={groups} onPick={value => setScene(Number(value))} />
        {arrow(1)}
      </div>
    </div>
  );
}

export function Bodies() {
  const { t } = useI18n();
  const body = useStore(state => state.body);
  return (
    <div className="steering appear">
      <Toggles label={t.author.bodies} value={body} options={BODIES.map(value => ({ value, label: t.author.bodyNames[value] }))} onPick={setBody} />
    </div>
  );
}
