import { BoxGeometry, Mesh, type Texture } from 'three';
import type { Materials } from './materials';
import type { Plates } from './plates';

/** Part of a picture that a paper shows: left, top, width and height, as shares of the file. */
export type Crop = [left: number, top: number, width: number, height: number];
const WHOLE: Crop = [0, 0, 1, 1];

/** The part of a file of a given shape (width over height) that fills another shape, around its middle. */
export function cover(file: number, shape: number): Crop {
  return file > shape ? [(1 - shape / file) / 2, 0, shape / file, 1] : [0, (1 - file / shape) / 2, 1, file / shape];
}

/** Thickness of heavy photo paper, in units of the studio. */
export const THICK = 0.006;

/** One geometry for all of them: the shader gives each paper its size and its bend. */
const sheet = new BoxGeometry(1, 1, 1, 24, 1, 1);

/** A sheet of paper with a cream margin, a cut that shows, a light lamination and a picture, in the same light as the
 *  model. Its shadow follows its mesh: move the mesh as any other. The face looks along the z of the mesh, y is up in
 *  the picture. */
export function createPaper(materials: Materials, plates: Plates) {
  const { material, uniforms } = materials.paper();
  const mesh = new Mesh(sheet, material);
  mesh.frustumCulled = false;
  const plate = plates.add(mesh, uniforms.uSelf);

  return {
    mesh,
    /** `uAppear`: 0 bare, 1 printed. `uTurn`: from the picture to the next one. `uBlur`: out of focus. `uBend`: radians.
     *  `uBright`: 1.4 makes a paper that lies on the table as white as the table is orange.
     *  `uNear`: 1 when it is held up in front of the camera. `uGrip`: 1 under the hand. */
    uniforms,
    /** Its shadow: `strength` from 0 to 1. */
    plate,
    /** Size with its margin, in units of the mesh. */
    size(width: number, height: number, margin: number | [left: number, top: number, right: number, bottom: number] = 0) {
      const [left, top, right, bottom] = Array.isArray(margin) ? margin : [margin, margin, margin, margin];
      Object.assign(uniforms.uSize.value, { x: width, y: height, z: THICK });
      uniforms.uMargin.value.set(left, top, right, bottom);
      plate.width = width;
      plate.height = height;
    },
    picture(texture: Texture | null, crop = WHOLE) {
      uniforms.uPicture.value = texture;
      uniforms.uCrop.value.set(...crop);
    },
    next(texture: Texture | null, crop = WHOLE) {
      uniforms.uNext.value = texture;
      uniforms.uNextCrop.value.set(...crop);
    },
    dispose() {
      plates.remove(plate);
      material.dispose();
    }
  };
}
export type Paper = ReturnType<typeof createPaper>;
