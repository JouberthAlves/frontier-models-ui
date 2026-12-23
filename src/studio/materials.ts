import { Color, DoubleSide, FrontSide, ShaderMaterial, Vector2, type IUniform, type Texture } from 'three';
import { GLOBE } from './glsl/globe';
import { PLACE } from './glsl/light';
import { PAINT } from './glsl/paint';
import { PRINTS, PRINTS_VERTEX } from './glsl/prints';
import { TABLE, TABLE_VERTEX } from './glsl/table';
import type { LightUniforms } from './lamp';
import { PRINT, ringMiddle } from './measures';

const u = <T>(value: T): IUniform<T> => ({ value });

export interface Coat {
  /** Colour of the paint, linear. */
  colour: [number, number, number];
  rough: number;
  /** How much of the lamp it gives back. */
  sheen: number;
  powder: number;
  /** How much of the studio shows in it, and how much of the even light of the room it catches. */
  mirror: number;
  room: number;
  /** The side of the base, or the front of the drawer. */
  cut?: 'hole' | 'slot';
  /** Seen from both sides: thin pieces. */
  thin?: boolean;
}

/** Paints of the model. All dark but the grip, the only red of the site besides the dot of the track. */
export const COATS = {
  base: { colour: [0.0265, 0.0245, 0.023], rough: 0.8, sheen: 0.38, powder: 0.55, mirror: 0.6, room: 6, cut: 'hole' },
  drawer: { colour: [0.0265, 0.0245, 0.023], rough: 0.8, sheen: 0.38, powder: 0.55, mirror: 0.6, room: 6, cut: 'slot' },
  metal: { colour: [0.01, 0.0095, 0.009], rough: 0.31, sheen: 0.95, powder: 0.05, mirror: 0.18, room: 2 },
  rib: { colour: [0.007, 0.0065, 0.006], rough: 0.8, sheen: 0.45, powder: 0.05, mirror: 0.2, room: 1 },
  plate: { colour: [0.008, 0.0072, 0.0065], rough: 0.8, sheen: 0.2, powder: 0.08, mirror: 0.25, room: 1 },
  grip: { colour: [0.6, 0.026, 0.016], rough: 0.12, sheen: 0.8, powder: 0.02, mirror: 0.6, room: 2.4 },
  paper: { colour: [0.84, 0.78, 0.68], rough: 0.95, sheen: 0, powder: 0.05, mirror: 1, room: 1 }
} satisfies Record<string, Coat>;

export function createMaterials(light: LightUniforms) {
  const made: ShaderMaterial[] = [];
  const keep = (material: ShaderMaterial) => {
    made.push(material);
    return material;
  };
  const shared = light as unknown as Record<string, IUniform>;

  return {
    table: () => keep(new ShaderMaterial({ uniforms: shared, vertexShader: TABLE_VERTEX, fragmentShader: TABLE })),
    globe(paper: IUniform<Texture | null>, appear: IUniform<number>) {
      return keep(new ShaderMaterial({ uniforms: { ...shared, uPaper: paper, uAppear: appear }, vertexShader: PLACE, fragmentShader: GLOBE }));
    },
    paint(coat: Coat, grip: IUniform<number> = u(0)) {
      const uniforms = {
        ...shared,
        uPaint: u(new Color().setRGB(...coat.colour)),
        uRough: u(coat.rough),
        uSheen: u(coat.sheen),
        uPowder: u(coat.powder),
        uMirror: u(coat.mirror),
        uRoom: u(coat.room),
        uHollow: u(coat.cut === 'hole' ? 1 : coat.cut === 'slot' ? 2 : 0),
        uGrip: grip
      };
      return keep(new ShaderMaterial({ uniforms, vertexShader: PLACE, fragmentShader: PAINT, side: coat.thin ? DoubleSide : FrontSide }));
    },
    prints(ring: number, lap: IUniform<number>, focus: IUniform<Vector2>) {
      const radius = ringMiddle(ring);
      const uniforms = {
        ...shared,
        uSheet: u<Texture | null>(null),
        uLap: lap,
        uRadius: u(radius),
        uShape: u(((Math.PI * 2 * radius) / 40 - PRINT.seam) / PRINT.height),
        uAppear: u(0),
        uGrip: u(0),
        uFocus: focus
      };
      const material = keep(new ShaderMaterial({ uniforms, vertexShader: PRINTS_VERTEX, fragmentShader: PRINTS }));
      return { material, uniforms };
    },
    dispose() {
      made.forEach(material => material.dispose());
    }
  };
}
export type Materials = ReturnType<typeof createMaterials>;
