import type { RefObject } from 'react';
import { archive, orbitArena, promptKeys, promptUrl, racingArena, type Benchmark } from '../data/archive';
import { excerpt, plainText, promptLabel, type Jump, type Segment } from '../data/prompts';
import { BATTLE_SCENE, NIGHT_SCENE } from '../data/scenes';
import { useI18n } from '../i18n/i18n';
import { getState, go, openPrompt, openScene, useStore } from '../state/store';
import { ExternalLink } from './controls/ExternalLink';
import { Toggles } from './controls/Toggles';
import { room } from './room';

const hasScene = (game: number, n: number) => racingArena[game].scenes?.some(scene => scene.n === n) ?? false;
/** The elected game when it has the scene, or the first one that does. */
function showScene(n: number) {
  const { game } = getState();
  const chosen = hasScene(game, n) ? game : racingArena.findIndex((_, i) => hasScene(i, n));
  if (chosen >= 0) openScene(chosen, n);
}

/** Each marked word leads to the place where it happened. */
const JUMPS: Record<Jump, () => void> = {
  rivals: () => showScene(BATTLE_SCENE),
  night: () => showScene(NIGHT_SCENE),
  space: () => go('orbitarium'),
  coast() {
    go('racing');
    room.dome?.turnToZone(0);
  }
};

const PUNCTUATION = /^[,.]*/;
/** The text, with a button for each marked word. The punctuation after it goes along, or it could open the next line. */
const Marked = ({ segments }: { segments: Segment[] }) =>
  segments.map((part, i) => {
    if (typeof part === 'string') return i ? part.replace(PUNCTUATION, '') : part;
    const after = segments[i + 1];
    return (
      <span key={part.to} className="prompt__marked">
        <button type="button" onClick={JUMPS[part.to]}>
          {part.text}
        </button>
        {typeof after === 'string' && PUNCTUATION.exec(after)}
      </span>
    );
  });

/** Which games got which version, from the archive. */
function useReceived() {
  const { t, list } = useI18n();
  const versions = new Map<string, string[]>();
  for (const { model, prompt } of racingArena) {
    if (prompt) versions.set(prompt, [...(versions.get(prompt) ?? []), model]);
  }
  return [...versions].map(([key, models]) => t.prompts.received(list(models), models.length > 1, promptLabel(key))).join(' ');
}

export function Prompts({ blockRef }: { blockRef: RefObject<HTMLElement | null> }) {
  const { t, lang, number } = useI18n();
  const key = useStore(state => state.prompt);
  const received = useReceived();
  const benchmark: Benchmark = key === archive.benchmarks.racing.currentPrompt ? 'racing' : 'orbitarium';
  const { prompts } = archive.benchmarks[benchmark];
  const current = prompts.find(prompt => prompt.key === key);
  const others = prompts.filter(prompt => prompt.key !== key);
  const nameOf = (item: Benchmark, version: string) => `${item === 'racing' ? 'Racing' : 'Orbitarium'} ${promptLabel(version)}`;
  return (
    <section ref={blockRef} className="prompt appear">
      <Toggles
        label={t.prompts.choose}
        value={key}
        options={promptKeys.map((value, i) => ({ value, label: nameOf(i ? 'orbitarium' : 'racing', value) }))}
        onPick={openPrompt}
      />
      <blockquote>
        <p className="prompt__text">
          <Marked segments={excerpt(key, lang)} />
        </p>
      </blockquote>
      {lang !== 'en' && (
        <p>
          {t.prompts.original} <q lang="en">{plainText(excerpt(key, 'en'))}</q>
        </p>
      )}
      <p>{benchmark === 'racing' ? received : t.prompts.generation(orbitArena.length)}</p>
      {current && <ExternalLink href={promptUrl(benchmark, current.path)}>{t.prompts.whole}</ExternalLink>}
      <h2>{t.prompts.others}</h2>
      <ul className="versions">
        {others.map(({ key: version, path, lines, status }) => (
          <li key={version}>
            <ExternalLink className="versions__link" href={promptUrl(benchmark, path)}>
              {promptLabel(version)}
            </ExternalLink>
            <span>
              {t.prompts.lines(number(lines))}
              {status.startsWith('approved') && `, ${t.prompts.waiting}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
