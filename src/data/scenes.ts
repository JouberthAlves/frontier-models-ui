import type { Lang } from '../i18n/i18n';
import type { Run } from './archive';

/** Night and cockpit were only asked from Racing V3.5 on. */
export const NIGHT_SCENES = [13, 14, 15];
/** "Battle with rivals" and the first night shot: where the marked words of the prompt lead. */
export const BATTLE_SCENE = 8;
export const NIGHT_SCENE = 13;

/** The archived map of this game came out as plain haze: no track to be seen in it. */
const BLANK: Record<string, number> = { 'gpt-6.2-sol-v3.5': 12 };
/** The fixed scenes a game has to show. */
const scenesOf = ({ id, scenes = [] }: Run): number[] => scenes.map(({ n }) => n).filter(n => n !== BLANK[id]);
/** The ones that all of these games have: of two that stand side by side, none may be missing. */
export const scenesIn = ([first, ...others]: Run[]): number[] => scenesOf(first).filter(n => others.every(run => scenesOf(run).includes(n)));

/** Each name has to be true of the photo of every game: the prompt asked for "bridge or tunnel", and all of them built a bridge. */
const NAMES: Record<Lang, string[]> = {
  pt: [
    'Reta da orla',
    'Carro de perto',
    'Praia',
    'Curva da falésia',
    'Rua da vila',
    'Estrada no bosque',
    'Ponte',
    'Disputa com os rivais',
    'Asfalto de perto',
    'Vila com gráficos no mínimo',
    'Carro ao lado das casas',
    'Mapa da pista',
    'Litoral à noite',
    'Vila à noite',
    'Cockpit'
  ],
  en: [
    'Straight by the sea',
    'Car up close',
    'Beach',
    'Cliff bend',
    'Village street',
    'Road in the woods',
    'Bridge',
    'Battle with rivals',
    'Asphalt up close',
    'Village on lowest graphics',
    'Car beside the houses',
    'Track map',
    'Coast at night',
    'Village at night',
    'Cockpit'
  ]
};

export const sceneName = (lang: Lang, n: number): string => NAMES[lang][n - 1] ?? `S${n}`;
