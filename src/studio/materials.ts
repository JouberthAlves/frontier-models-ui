import { Color, DoubleSide, FrontSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4, type BufferGeometry, type IUniform, type Material, type Texture } from 'three';
import { FINE } from './fine';
import { GLOBE } from './glsl/globe';
import { PLACE } from './glsl/light';
import { PAINT } from './glsl/paint';
import { PAPER, PAPER_VERTEX } from './glsl/paper';
import { PRINTS, PRINTS_VERTEX } from './glsl/prints';
import { TABLE, TABLE_VERTEX } from './glsl/table';
import type { LightUniforms } from './lamp';
import { PHOTOS, PRINT, ringMiddle } from './measures';

const u = <T>(value: T): IUniform<T> => ({ value });
export type Uniforms = Record<string, IUniform>;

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

/** The cream of every paper, linear: #eee8df in full light. */
const CREAM: [number, number, number] = [0.8, 0.745, 0.66];

interface Recipe {
  vertex: string;
  fragment: string;
  /** Added to the ones of the light, which every material shares. */
  uniforms?: Uniforms;
  thin?: boolean;
  transparent?: boolean;
}
/** The two halves of a surface: for the opening, and for whatever else is in the picture. Same uniforms. */
export interface Skin {
  plain: ShaderMaterial;
  full: ShaderMaterial;
}

export function createMaterials(light: LightUniforms) {
  const made: ShaderMaterial[] = [];
  const worn: { mesh: Mesh; skin: Skin }[] = [];
  const shared = light as unknown as Uniforms;
  let dressed: keyof Skin = 'plain';
  const cream = u(new Color().setRGB(...CREAM));

  /** Any surface lit by the studio. Its shader gets everything of `glsl/light.ts`. */
  function surface({ vertex, fragment, uniforms = {}, thin, transparent = false }: Recipe): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: { ...shared, ...uniforms },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: thin ? DoubleSide : FrontSide,
      transparent,
      defines: { FULL: 1 }
    });
    made.push(material);
    return material;
  }
  function both(recipe: Recipe): Skin {
    const [plain, full] = [surface(recipe), surface(recipe)];
    plain.defines = {};
    return { plain, full };
  }

  return {
    surface,
    table: () => both({ vertex: TABLE_VERTEX, fragment: TABLE }),
    globe: (uniforms: Uniforms) => both({ vertex: PLACE, fragment: GLOBE, uniforms }),
    /** `grow`: how much a ring opened. */
    paint: (coat: Coat, { grip = u(0), grow = u(0), swept = false } = {}) =>
      both({
        vertex: PLACE,
        fragment: PAINT,
        thin: coat.thin,
        uniforms: {
          uPaint: u(new Color().setRGB(...coat.colour)),
          uRough: u(coat.rough),
          uSheen: u(coat.sheen),
          uPowder: u(coat.powder),
          uMirror: u(coat.mirror),
          uRoom: u(coat.room),
          uHollow: u(coat.cut === 'hole' ? 1 : coat.cut === 'slot' ? 2 : 0),
          uGrip: grip,
          uGrow: grow,
          uSwept: u(swept ? 1 : 0)
        }
      }),
    prints(ring: number, focus: IUniform<Vector2>) {
      const radius = ringMiddle(ring);
      const uniforms = {
        uSheet: u<Texture | null>(null),
        uIndex: u(ring),
        uRadius: u(radius),
        uShape: u(((Math.PI * 2 * radius) / PHOTOS - PRINT.seam) / PRINT.height),
        uAppear: u(0),
        uGrip: u(0),
        uFocus: focus,
        uCream: cream,
        uFine: u(Array<Texture | null>(FINE).fill(null)),
        uFineOf: u(Array.from({ length: FINE }, () => new Vector2(-1, 0)))
      };
      return { skin: both({ vertex: PRINTS_VERTEX, fragment: PRINTS, uniforms }), uniforms };
    },
    /** `paper.ts` wraps it. */
    paper() {
      const uniforms = {
        uSelf: u(-1),
        uRingOf: u(-1),
        uSize: u({ x: 1, y: 1, z: 0.006 }),
        uBend: u(0),
        uMargin: u(new Vector4()),
        uCream: u(cream.value.clone()),
        uPicture: u<Texture | null>(null),
        uNext: u<Texture | null>(null),
        uCrop: u(new Vector4(0, 0, 1, 1)),
        uNextCrop: u(new Vector4(0, 0, 1, 1)),
        uAppear: u(0),
        uTurn: u(0),
        uBlur: u(0),
        uNear: u(0),
        uBright: u(1),
        uGloss: u(1),
        uGrip: u(0)
      };
      return { material: surface({ vertex: PAPER_VERTEX, fragment: PAPER, uniforms, thin: true }), uniforms };
    },
    /** A piece that is there at the start too: it changes from one set of shaders to the other with the rest. */
    mesh(geometry: BufferGeometry, skin: Skin): Mesh {
      const mesh = new Mesh(geometry, skin[dressed]);
      worn.push({ mesh, skin });
      return mesh;
    },
    /** Which set everything wears from now on. */
    dress(set: keyof Skin) {
      if (set === dressed) return;
      dressed = set;
      for (const { mesh, skin } of worn) mesh.material = skin[set];
    },
    /** One small mesh for each different material of a set: something to compile before it is needed. */
    rack(set: keyof Skin): Group {
      const rack = new Group();
      const geometry = new PlaneGeometry();
      const kinds = new Set<string>();
      for (const { skin } of worn) {
        const kind = `${skin[set].fragmentShader.length} ${skin[set].side}`;
        if (kinds.has(kind)) continue;
        kinds.add(kind);
        rack.add(new Mesh(geometry, skin[set] as Material));
      }
      // Papers are only in the full set, and none is there yet.
      if (set === 'full') rack.add(new Mesh(geometry, this.paper().material));
      return rack;
    },
    dispose() {
      made.forEach(material => material.dispose());
    }
  };
}
export type Materials = ReturnType<typeof createMaterials>;
