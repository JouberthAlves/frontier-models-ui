/** Texts of the guide: what the hand can do, said beside the piece it is done to. 3 to 7 words each. */

/** A mouse clicks, a finger taps. */
type Press = 'mouse' | 'finger';
/** `keys`: the same for whoever is on that piece with the keyboard. */
interface Said {
  hand: string | ((press: Press) => string);
  keys?: string;
}
/** Each hint, by where it shows. */
type HintName =
  | 'light' | 'globe' | 'ring' | 'wedge' | 'drawer'
  | 'photos' | 'row' | 'front'
  | 'print' | 'lap' | 'game'
  | 'model' | 'open'
  | 'planet' | 'body' | 'half'
  | 'sheet'
  | 'older';

const clique = (press: Press) => (press === 'mouse' ? 'Clique' : 'Toque');
const click = (press: Press) => (press === 'mouse' ? 'Click' : 'Tap');

export const pt = {
  name: 'Guia',
  ask: 'Quer um guia rápido?',
  show: 'Mostrar',
  later: 'Agora não',
  next: 'Próxima dica',
  end: 'Fechar o guia',
  hints: {
    light: { hand: 'Arraste a mesa para mover a luz', keys: 'As setas movem a luz' },
    globe: { hand: 'Arraste o globo para girar', keys: 'As setas giram o globo' },
    ring: { hand: press => `${clique(press)} num anel para ver os jogos`, keys: 'Enter abre os jogos' },
    wedge: { hand: press => `${clique(press)} no globo para ver os planetas`, keys: 'Enter abre os planetas' },
    drawer: { hand: press => `${clique(press)} na gaveta para ler os pedidos` },
    photos: { hand: 'Arraste as fotos para andar na pista', keys: 'As setas andam na pista' },
    row: { hand: press => `${clique(press)} numa fileira para trocar de jogo`, keys: 'Enter troca de jogo' },
    front: { hand: press => `${clique(press)} na foto da frente para abrir` },
    print: { hand: 'Passe as fotos arrastando', keys: 'As setas passam as fotos' },
    lap: { hand: 'Toca a volta com som' },
    game: { hand: 'Ponha outro jogo ao lado' },
    model: { hand: 'Gire o globo para trocar de modelo', keys: 'As setas trocam de modelo' },
    open: { hand: press => `${clique(press)} no globo para abrir o planeta`, keys: 'Enter abre o planeta' },
    planet: { hand: 'Gire o planeta para qualquer lado', keys: 'As setas giram o planeta' },
    body: { hand: 'Troque de astro aqui' },
    half: { hand: 'Divida o planeta com outro modelo' },
    sheet: { hand: press => `${clique(press)} na folha de trás para trocar` },
    older: { hand: press => `${clique(press)} numa foto para ver de perto`, keys: 'Enter traz a foto para perto' }
  } as Record<HintName, Said>
};

export const en: typeof pt = {
  name: 'Guide',
  ask: 'Want a quick guide?',
  show: 'Show me',
  later: 'Not now',
  next: 'Next hint',
  end: 'Close the guide',
  hints: {
    light: { hand: 'Drag the table to move the light', keys: 'Arrow keys move the light' },
    globe: { hand: 'Drag the globe to turn it', keys: 'Arrow keys turn the globe' },
    ring: { hand: press => `${click(press)} a ring to see the games`, keys: 'Enter opens the games' },
    wedge: { hand: press => `${click(press)} the globe to see the planets`, keys: 'Enter opens the planets' },
    drawer: { hand: press => `${click(press)} the drawer to read the prompts` },
    photos: { hand: 'Drag the photos to go around the track', keys: 'Arrow keys go around the track' },
    row: { hand: press => `${click(press)} a row to change games`, keys: 'Enter changes the game' },
    front: { hand: press => `${click(press)} the front photo to open it` },
    print: { hand: 'Drag through the photos', keys: 'Arrow keys go through the photos' },
    lap: { hand: 'Plays the lap with sound' },
    game: { hand: 'Put another game beside it' },
    model: { hand: 'Turn the globe to change models', keys: 'Arrow keys change the model' },
    open: { hand: press => `${click(press)} the globe to open the planet`, keys: 'Enter opens the planet' },
    planet: { hand: 'Turn the planet any way', keys: 'Arrow keys turn the planet' },
    body: { hand: 'Change the planet here' },
    half: { hand: 'Split the planet with another model' },
    sheet: { hand: press => `${click(press)} the sheet behind to swap them` },
    older: { hand: press => `${click(press)} a photo to look closer`, keys: 'Enter brings the photo closer' }
  }
};
export type { HintName, Press };
