import type { Lang } from '../i18n/i18n';

/** Night and cockpit were only asked from Racing V3.5 on. */
export const NIGHT_SCENES = [13, 14, 15];
/** "Side-by-side battle" and the first night shot: where the marked words of the prompt lead. */
export const BATTLE_SCENE = 8;
export const NIGHT_SCENE = 13;

const NAMES: Record<Lang, string[]> = {
  pt: [
    'Reta da orla',
    'Carro no grid',
    'Praia e espuma',
    'Falésia e mirante',
    'Rua da vila',
    'Bosque com sol rasante',
    'Ponte ou túnel',
    'Disputa lado a lado',
    'Close da pista',
    'Vila na qualidade baixa',
    'Escala do carro',
    'Mapa da volta',
    'Litoral à noite',
    'Vila à noite',
    'Cockpit'
  ],
  en: [
    'Seafront straight',
    'Car on the grid',
    'Beach and surf',
    'Cliff lookout',
    'Village street',
    'Woods in low sun',
    'Bridge or tunnel',
    'Side-by-side battle',
    'Track close-up',
    'Village on Low',
    'Car to scale',
    'Lap map',
    'Coast at night',
    'Village at night',
    'Cockpit'
  ]
};

export const sceneName = (lang: Lang, n: number): string => NAMES[lang][n - 1] ?? `S${n}`;
