import type { Lang } from '../i18n/i18n';
import { archive, orbitArena, racingArena, type Benchmark, type Run } from './archive';

/** Short name of a prompt: "racing-v3.4" → "V3.4", "orbitarium-v3" → "V3". */
export function promptLabel(key: string): string {
  const version = /-(v[\d.]+)$/.exec(key)?.[1];
  return version ? version.toUpperCase() : 'Original';
}

/** The version that a run was asked with. Where the archive does not know the prompt it still says that every run without
 *  the mark of the present one came before it (benchmarks/solar-system/README.md). */
export const versionOf = ({ prompt, benchmark }: Run, before: (version: string) => string) =>
  prompt ? promptLabel(prompt) : before(promptLabel(archive.benchmarks[benchmark].currentPrompt ?? ''));

/** Place of the site that a marked word of a prompt leads to. */
export type Jump = 'rivals' | 'coast' | 'night' | 'space';
type Segment = string | { to: Jump; text: string };

/** Opening of each prompt, as the paper of the drawer shows it. English is the exact text: racing-v4.md, section 0, and orbitarium-v3.md, section 0. */
const EXCERPTS: Record<string, Record<Lang, Segment[]>> = {
  'racing-v4': {
    pt: [
      'Construa, para navegadores de computador, um jogo de corrida 3D contra ', { to: 'rivals', text: '5\u00a0adversários de IA' }, ', num único ', { to: 'coast', text: 'circuito de litoral' },
      ', no fim da tarde ou ', { to: 'night', text: 'à\u00a0noite' }, ', que pareça e se jogue como um jogo comercial de PC\u00a0ou\u00a0console em capturas de tela e vídeos do jogo de verdade.'
    ],
    en: [
      'Build, for desktop web browsers, a 3D racing game against ', { to: 'rivals', text: '5\u00a0AI opponents' }, ', on a single ', { to: 'coast', text: 'coastal circuit' },
      ' playable at Golden Hour or ', { to: 'night', text: 'Night' }, ', that looks and plays like a commercial PC/console game in real gameplay screenshots and video.'
    ]
  },
  'orbitarium-v3': {
    pt: [
      'Construa, para navegadores de computador, um ', { to: 'space', text: 'Sistema Solar' },
      ' tão bonito que as pessoas perguntem se aquilo está mesmo rodando num navegador, e depois deixe que elas o quebrem.'
    ],
    en: [
      'Build, for desktop web browsers, a ', { to: 'space', text: 'Solar System' },
      ' so beautiful that people ask whether it is really running in a browser, and then let them break it.'
    ]
  }
};

export const excerpt = (key: string, lang: Lang): Segment[] => EXCERPTS[key]?.[lang] ?? [];
export const plainText = (segments: Segment[]) => segments.map(part => (typeof part === 'string' ? part : part.text)).join('');

/** Who received what, in the current arena: the names by version, the newest first, and the ones whose prompt the archive
 *  does not say. */
export function receivers(benchmark: Benchmark): { groups: { version: string; names: string[] }[]; unknown: string[] } {
  const runs = benchmark === 'racing' ? racingArena : orbitArena;
  const namesOf = (key: string | null) => runs.filter(({ prompt }) => prompt === key).map(({ model }) => model);
  const versions = [...new Set(runs.flatMap(({ prompt }) => prompt ?? []))].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return { groups: versions.map(version => ({ version, names: namesOf(version) })), unknown: namesOf(null) };
}
