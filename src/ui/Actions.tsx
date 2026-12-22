import { useEffect } from 'react';
import { olderRuns, orbitArena, promptKeys, racingArena, type Run } from '../data/archive';
import { useI18n } from '../i18n/i18n';
import { lapFraction, toggleLap, useLapSound } from '../state/lapSound';
import { compareWith, openPrompt, setScene, useStore } from '../state/store';
import { ExternalLink } from './controls/ExternalLink';
import { Picker } from './controls/Picker';
import { room } from './room';

const [RACING_PROMPT, ORBIT_PROMPT] = promptKeys;
const STOP = 'stop';

/** The live project and its code in the archive. A run without code links to its record. */
function Links({ run }: { run: Run }) {
  const { t } = useI18n();
  const code = run.sourceUrl ?? run.recordUrl;
  return (
    <>
      {run.liveUrl && (
        <ExternalLink className="button is-strong" href={run.liveUrl}>
          {run.benchmark === 'racing' ? t.race.play : t.actions.open}
        </ExternalLink>
      )}
      {code && <ExternalLink href={code}>{run.sourceUrl ? t.actions.code : t.actions.record}</ExternalLink>}
    </>
  );
}

function Asked({ prompt }: { prompt: string }) {
  const { t } = useI18n();
  return (
    <button type="button" className="button" onClick={() => openPrompt(prompt)}>
      {t.actions.asked}
    </button>
  );
}

function Compare({ arena, open }: { arena: Run[]; open: number }) {
  const { t } = useI18n();
  const other = useStore(state => state.other);
  const runs = arena.map((run, i) => ({ value: String(i), label: run.model })).filter((_, i) => i !== open);
  const stop = { value: STOP, label: t.actions.stop };
  return (
    <Picker
      label={t.actions.compare}
      value={other === null ? '' : String(other)}
      groups={[{ options: other === null ? runs : [stop, ...runs] }]}
      onPick={value => compareWith(value === STOP ? null : Number(value))}
    />
  );
}

export function RaceActions() {
  const { t } = useI18n();
  const game = useStore(state => state.game);
  const scene = useStore(state => state.scene);
  const playing = useLapSound() !== null;
  const run = racingArena[game];

  // The rings run the lap that is being heard.
  useEffect(() => {
    if (!playing) return;
    room.dome?.followLap(lapFraction);
    return () => room.dome?.followLap(null);
  }, [playing]);

  const listen = () => {
    setScene(null);
    toggleLap(game);
  };
  const showScenes = () => {
    if (playing) toggleLap(game);
    setScene(scene === null ? (run.scenes?.[0]?.n ?? null) : null);
  };
  return (
    <div className="actions is-race appear">
      <Links run={run} />
      <Asked prompt={RACING_PROMPT} />
      {run.audio && (
        <button type="button" className="button" onClick={listen}>
          {playing ? t.race.pause : t.race.listen}
        </button>
      )}
      <button type="button" className="button" onClick={showScenes}>
        {scene === null ? t.race.scenes : t.race.lap}
      </button>
      <Compare arena={racingArena} open={game} />
    </div>
  );
}

export function AuthorActions() {
  const author = useStore(state => state.author);
  return (
    <div className="actions appear">
      <Links run={orbitArena[author]} />
      <Asked prompt={ORBIT_PROMPT} />
      <Compare arena={orbitArena} open={author} />
    </div>
  );
}

/** Links of the older run picked in the archive. */
export function OlderActions() {
  const older = useStore(state => state.older);
  const run = olderRuns.find(({ key }) => key === older);
  if (!run) return null;
  return (
    <div className="actions appear">
      <Links run={run} />
    </div>
  );
}
