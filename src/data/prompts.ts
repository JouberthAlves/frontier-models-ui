import type { Lang } from '../i18n/i18n';

/** Short name of a prompt: "racing-v3.4" → "V3.4", "frontier-v2" → "V2". */
export function promptLabel(key: string): string {
  const version = /-(v[\d.]+)$/.exec(key)?.[1];
  return version ? version.toUpperCase() : 'Original';
}

/** Place of the site that a marked word of a prompt leads to. */
export type Jump = 'rivals' | 'coast' | 'night' | 'space';
export type Segment = string | { to: Jump; text: string };

/** Opening of each prompt, as the paper of the drawer shows it. English is the exact text: racing-v4.md, section 0, and frontier-v2.md, section 01. */
const EXCERPTS: Record<string, Record<Lang, Segment[]>> = {
  'racing-v4': {
    pt: [
      'Um jogo de corrida 3D contra ', { to: 'rivals', text: '5 adversários de IA' }, ', num único ', { to: 'coast', text: 'circuito de litoral' },
      ', no fim da tarde ou ', { to: 'night', text: 'à noite' }, ', que pareça e se jogue como um jogo comercial de PC\u00a0ou\u00a0console.'
    ],
    en: [
      'a 3D racing game against ', { to: 'rivals', text: '5 AI opponents' }, ', on a single ', { to: 'coast', text: 'coastal circuit' },
      ' playable at Golden Hour or ', { to: 'night', text: 'Night' }, ', that looks and plays like a commercial PC/console game in real gameplay screenshots and video.'
    ]
  },
  'frontier-v2': {
    pt: ['Crie um observatório 3D do ', { to: 'space', text: 'Sistema Solar' }, ' imersivo, bem-acabado e interativo, que rode direto no navegador.'],
    en: ['Create an immersive, polished, interactive 3D ', { to: 'space', text: 'Solar System' }, ' observatory that runs directly inside the browser.']
  }
};

export const excerpt = (key: string, lang: Lang): Segment[] => EXCERPTS[key]?.[lang] ?? [];
export const plainText = (segments: Segment[]) => segments.map(part => (typeof part === 'string' ? part : part.text)).join('');
