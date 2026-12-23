import { useI18n } from '../../i18n/i18n';
import '../../styles/places/prompts.css';
import type { PlaceProps } from './props';

/** The drawer. The empty box is where the studio holds the sheet to be read; `Sheets` writes on it. */
export function Prompts({ titleRef, columnRef }: PlaceProps) {
  const { t } = useI18n();
  return (
    <section ref={columnRef} className="sheet-place">
      <h1 ref={titleRef} className="hidden" tabIndex={-1}>
        {t.places.prompts}
      </h1>
    </section>
  );
}
