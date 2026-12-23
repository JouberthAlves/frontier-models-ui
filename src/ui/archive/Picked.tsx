import type { Run } from '../../data/archive';
import { promptLabel } from '../../data/prompts';
import { useI18n } from '../../i18n/i18n';
import { pickOlder } from '../../state/store';
import { ExternalLink } from '../controls/ExternalLink';

/** What is written under the picture of the print in the hand: what it is, and where it leads. */
export function Picked({ run }: { run: Run }) {
  const { t } = useI18n();
  const { benchmark, model, prompt, liveUrl, sourceUrl, recordUrl } = run;
  return (
    <div className="picked__ink">
      <h3 aria-live="polite">
        {model} {prompt && <span>{promptLabel(prompt)}</span>}
      </h3>
      <div className="picked__ways">
        {liveUrl && <ExternalLink className="button is-strong" href={liveUrl}>{benchmark === 'racing' ? t.race.play : t.actions.open}</ExternalLink>}
        {sourceUrl && <ExternalLink className="ink-link" href={sourceUrl}>{t.actions.code}</ExternalLink>}
        {recordUrl && <ExternalLink className="ink-link" href={recordUrl}>{t.actions.record}</ExternalLink>}
        <button type="button" className="ink-link" aria-label={t.archive.backLabel(model)} onClick={() => pickOlder(null)}>
          {t.archive.back}
        </button>
      </div>
    </div>
  );
}
