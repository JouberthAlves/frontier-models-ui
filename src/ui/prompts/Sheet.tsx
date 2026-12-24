import { useEffect, useRef } from 'react';
import { archive, promptUrl, racingArena, type Benchmark, type Run } from '../../data/archive';
import { excerpt, plainText, promptLabel, receivers, type Jump } from '../../data/prompts';
import { BATTLE_SCENE, NIGHT_SCENE } from '../../data/scenes';
import { useI18n } from '../../i18n/i18n';
import { formatRoute } from '../../state/routes';
import { getState, go, openPrompt, openScene } from '../../state/store';

/** A game that has the scene a marked word speaks of: the one the visitor was looking at, or the first. */
function gameWith(scene: number): number {
  const has = (run: Run | undefined) => run?.scenes?.some(({ n }) => n === scene) ?? false;
  const { game } = getState();
  return has(racingArena[game]) ? game : Math.max(0, racingArena.findIndex(has));
}
const JUMPS: Record<Jump, () => void> = {
  rivals: () => openScene(gameWith(BATTLE_SCENE), BATTLE_SCENE),
  night: () => openScene(gameWith(NIGHT_SCENE), NIGHT_SCENE),
  coast: () => go('racing'),
  space: () => go('orbitarium')
};
/** A longer text in smaller letters: they fill about the same part of the sheet. 1: as large as they get. */
const fitOf = (text: string) => Math.min(1, Math.max(0.78, Math.sqrt(150 / text.length)));

/** Names that stay in one piece where the line has room for them, each with the comma that follows it. */
function Names({ names }: { names: string[] }) {
  const { listParts } = useI18n();
  return listParts(names).map(({ type, value }, i, parts) => {
    if (type === 'literal') return value.replace(/^\S+/, '');
    const comma = parts[i + 1] && /^\S+/.exec(parts[i + 1].value);
    return <span key={value}>{value + (comma?.[0] ?? '')}</span>;
  });
}

const addressOf = (to: Jump) => {
  if (to === 'coast' || to === 'space') return formatRoute({ ...getState(), place: to === 'coast' ? 'racing' : 'orbitarium' });
  return formatRoute({ ...getState(), place: 'race', game: gameWith(to === 'rivals' ? BATTLE_SCENE : NIGHT_SCENE) });
};

/** One prompt, printed on its sheet: the opening in large letters, who received it, and the way to the whole text. Its
 *  name is at the top edge, the part that shows while it is behind. */
export function Sheet({ prompt, front }: { prompt: string; front: boolean }) {
  const { t, lang, number, list } = useI18n();
  const benchmark: Benchmark = prompt.startsWith('racing') ? 'racing' : 'orbitarium';
  const { prompts } = archive.benchmarks[benchmark];
  const whole = prompts.find(({ key }) => key === prompt);
  const name = `${t.places[benchmark]} ${promptLabel(prompt)}`;
  const { groups, unknown } = receivers(benchmark);
  const asked = excerpt(prompt, lang);
  const text = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** It was brought to the front by the button that its name was: the focus stays on the name. */
  const brought = useRef(false);
  useEffect(() => {
    if (!front) text.current?.scrollTo({ top: 0 });
    else if (brought.current) title.current?.focus({ preventScroll: true });
    brought.current = false;
  }, [front]);
  const bring = () => {
    brought.current = true;
    openPrompt(prompt);
  };
  return (
    <article className="sheet" lang={lang === 'pt' ? 'pt-BR' : 'en'} data-front={front}>
      <h2 ref={title} className="sheet__name" tabIndex={-1}>
        {front ? name : (
          <button type="button" aria-label={t.prompts.bring(name)} onClick={bring}>
            {name}
          </button>
        )}
      </h2>
      <div ref={text} className="sheet__body" inert={!front} onScroll={({ currentTarget }) => currentTarget.classList.toggle('is-scrolled', currentTarget.scrollTop > 2)}>
        <div className="sheet__asked">
          <p className="sheet__excerpt" style={{ '--fit': fitOf(plainText(asked)) }}>
            {asked.map(part =>
              typeof part === 'string' ? part : (
                <a
                  key={part.to}
                  href={addressOf(part.to)}
                  onClick={event => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                    event.preventDefault();
                    JUMPS[part.to]();
                  }}
                >
                  {part.text}
                </a>
              )
            )}
          </p>
          {lang !== 'en' && (
            <p className="sheet__original">
              <b>{t.prompts.original}</b>
              <span lang="en">{plainText(excerpt(prompt, 'en'))}</span>
            </p>
          )}
        </div>
        <div className="sheet__got">
          <h3>{t.prompts.received}</h3>
          <dl>
            {groups.map(({ version, names }) => (
              <div key={version}>
                <dt>{promptLabel(version)}</dt>
                <dd>
                  <Names names={names} />
                </dd>
              </div>
            ))}
          </dl>
          {unknown.length > 0 && <p>{t.prompts.unknown(list(unknown), unknown.length > 1, promptLabel(prompt))}</p>}
          {whole && (
            <a className="sheet__whole" href={promptUrl(benchmark, whole.path)} target="_blank" rel="noopener">
              <b>{t.prompts.whole}</b> <span>{t.prompts.lines(number(whole.lines))}</span>
              <span className="hidden"> {t.newTab}</span>
            </a>
          )}
        </div>
        <div className="sheet__others">
          <h3>
            {t.prompts.others} <span>{t.prompts.howLong}</span>
          </h3>
          <ul>
            {prompts.filter(({ key }) => key !== prompt).map(({ key, path, lines }) => (
              <li key={key}>
                <a href={promptUrl(benchmark, path)} target="_blank" rel="noopener">
                  <b>{promptLabel(key)}</b> <span aria-hidden="true">{number(lines)}</span>
                  <span className="hidden">
                    {t.prompts.lines(number(lines))} {t.newTab}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}
