import { useI18n, type Lang } from '../i18n/i18n';

const LANGUAGES: { value: Lang; label: string; lang: string }[] = [
  { value: 'pt', label: 'PT', lang: 'pt-BR' },
  { value: 'en', label: 'EN', lang: 'en' }
];

export function Language() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="language appear" role="group" aria-label={t.language}>
      {LANGUAGES.map(({ value, label, lang: spoken }) => (
        <button key={value} type="button" lang={spoken} aria-pressed={value === lang} onClick={() => setLang(value)}>
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
