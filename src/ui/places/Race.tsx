import { useEffect, useRef, useState } from 'react';
import { promptKeys, racingArena, archive } from '../../data/archive';
import { sceneName, scenesOf } from '../../data/scenes';
import { arenaTracks } from '../../data/tracks';
import { useI18n } from '../../i18n/i18n';
import { fractionAt, PHOTOS } from '../../lib/lap';
import { mod } from '../../lib/math';
import { lapFraction, seekLap, toggleLap, useLapFailed, useLapSound } from '../../state/lapSound';
import { formatRoute } from '../../state/routes';
import { getState, setScene, useStore } from '../../state/store';
import '../../styles/places/race.css';
import { Compare } from '../controls/Compare';
import { ExternalLink } from '../controls/ExternalLink';
import { Icon } from '../controls/Icon';
import { trackSize } from '../heading';
import { useFrame } from '../lay';
import { WayUp } from '../Navigation';
import { Prints } from '../racing/Prints';
import { Scenes } from '../racing/Scenes';
import { stage } from '../stage';
import type { PlaceProps } from './props';

/** An open game: its large print is in the studio, and here is what can be done with it. */
export function Race({ titleRef, columnRef }: PlaceProps) {
  const i18n = useI18n();
  const { t, lang } = i18n;
  const game = useStore(state => state.game);
  const other = useStore(state => state.other);
  const scene = useStore(state => state.scene);
  /** Whose list of names is open: with another game in its place, nobody's. */
  const [chooser, setChooser] = useState<number | null>(null);
  const choosing = chooser === game;
  /** The arrows say what they bring, and only they: the lap that is heard would never stop talking. */
  const [near, setNear] = useState(false);
  const [photo, setPhoto] = useState(0);
  useFrame(frame => setPhoto(frame.photo));
  const run = racingArena[game];
  const { model, liveUrl, sourceUrl, prompt, audio } = run;
  const asked = promptKeys.find(key => key === prompt) ?? archive.benchmarks.racing.currentPrompt;
  const scenes = scenesOf(run);

  /** Goes on by so many photos; the sound, if there is one, goes along. */
  function pass(photos: number) {
    if (scene !== null) return setScene(scenes[mod(scenes.indexOf(scene) + Math.sign(photos), scenes.length)]);
    stage.studio?.turnRings(photos);
    seekLap(fractionAt(arenaTracks[game].u, mod(photo + photos, PHOTOS)));
  }

  return (
    <>
      <section ref={columnRef} className={`column race arrives ${other === null ? '' : 'is-pair'} ${choosing ? 'is-choosing' : ''}`}>
        <WayUp />
        <h1 ref={titleRef} className="place-title" tabIndex={-1}>
          {model}
        </h1>
        <p className="race__track">{arenaTracks[game].name}</p>
        <p>{trackSize(i18n, game)}</p>
        <div className="race__photo" onFocus={() => setNear(true)} onBlur={() => setNear(false)}>
          <button type="button" aria-label={scene === null ? t.race.previousPhoto : t.race.previousScene} onClick={() => pass(-1)}>
            <Icon name="back" />
          </button>
          <p aria-live={near ? 'polite' : 'off'}>{scene === null ? t.sliders.at(t.racing.zoneNames[Math.floor((photo * 4) / PHOTOS)], photo + 1, PHOTOS) : sceneName(lang, scene)}</p>
          <button type="button" aria-label={scene === null ? t.race.nextPhoto : t.race.nextScene} onClick={() => pass(1)}>
            <Icon name="forward" />
          </button>
        </div>
        {!choosing && (
          <div className="actions">
            {liveUrl && <ExternalLink className="button is-strong" href={liveUrl}>{t.race.play}</ExternalLink>}
            {audio && <Listen game={game} photo={photo} />}
          </div>
        )}
        <div className="race__links">
          {!choosing && sourceUrl && <ExternalLink className="link" href={sourceUrl}>{t.actions.code}</ExternalLink>}
          {!choosing && asked && (
            <a className="link" href={formatRoute({ ...getState(), place: 'prompts', prompt: asked })}>
              {t.actions.asked}
            </a>
          )}
          <Compare key={game} arena={racingArena} open={game} other={other} onOpen={open => setChooser(open ? game : null)} />
        </div>
        <Scenes run={run} scene={scene} />
      </section>
      <Prints pass={pass} />
    </>
  );
}

/** Share of the lap past which there is too little left to hear. */
const LAST_STRETCH = 0.95;

function Listen({ game, photo }: { game: number; photo: number }) {
  const { t } = useI18n();
  const playing = useLapSound() !== null;
  const failed = useLapFailed() === game;
  /** The first photo is taken a little before the line: there the sound starts at the line. */
  const from = fractionAt(arenaTracks[game].u, photo);
  const held = useRef(false);
  useEffect(
    () =>
      stage.listen(event => {
        if (event.type === 'drag') held.current = event.piece === 'print' || event.piece === 'rings';
      }),
    []
  );
  // The rings and the prints run the lap that is being heard, unless they are in the hand.
  useEffect(() => {
    if (!playing) return;
    let request = requestAnimationFrame(function step() {
      if (!held.current) stage.studio?.follow(lapFraction());
      request = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(request);
      stage.studio?.follow(null);
    };
  }, [playing]);
  const toggle = () => {
    // The lap that is heard is the one that is seen: a fixed scene makes room for it.
    if (!playing) setScene(null);
    toggleLap(game, from > LAST_STRETCH ? 0 : from);
  };
  return (
    <button type="button" className="button" onClick={toggle}>
      {playing ? t.race.pause : failed ? t.race.retry : t.race.listen}
    </button>
  );
}
