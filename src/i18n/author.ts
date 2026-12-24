/** Texts of an open Orbitarium (#/orbitarium/<id>). */
export const pt = {
  line: (body: string) => `${body}, no Orbitarium dele.`,
  pair: (body: string) => `${body}, metade de cada um.`,
  drag: 'Arraste para girar.',
  reset: 'Voltar à posição inicial',
  alone: 'Ver só',
  bodies: 'Astro no globo',
  bodyNames: { earth: 'Terra', moon: 'Lua', mars: 'Marte', jupiter: 'Júpiter', saturn: 'Saturno' }
};

export const en: typeof pt = {
  line: body => `${body}, in its Orbitarium.`,
  pair: body => `${body}, half from each.`,
  drag: 'Drag to turn it.',
  reset: 'Back to where it was',
  alone: 'See only',
  bodies: 'Body on the globe',
  bodyNames: { earth: 'Earth', moon: 'Moon', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' }
};
