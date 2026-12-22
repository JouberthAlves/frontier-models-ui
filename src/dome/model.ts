import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, RedFormat, RepeatWrapping, Texture, Vector3, Vector4 } from 'three';
import { lightSrc, mapSrc, reliefSrc, ringsSrc, secondSrc } from '../data/assets';
import { poseOf, type PerColour, type Pose } from '../data/poses';
import type { Body } from '../state/store';
import type { Picture, Pictures } from './pictures';

/** Diameter of a globe over the side of its photo, as scripts/planets.mjs cuts it. */
const FILL = 0.94;
/** Planet radii per unit of the sheet: Saturn leaves room for its rings. */
const unitOf = ({ fill = FILL }: Pose, body: Body) => ((body === 'saturn' ? 2.5 : 1) * FILL) / fill;

/** Numbers of a turned planet, as the shader wants them. */
export const createGlobe = () => ({
  toPlanet: new Matrix3(), toPhoto: new Matrix3(), sun: new Vector3(0, 0, 1), rings: new Vector4(), ringSide: new Vector4(), shade: new Vector3(),
  eye: 10, flatness: 1, unit: 1, fill: FILL, panels: 2, relief: 0,
  /** 0: the photo. 1: the globe. On the way, with `follow` at 1, the photo turns too. */
  shown: 0, follow: 0
});
export type Globe = ReturnType<typeof createGlobe>;

// The files hold display values that the shader puts together itself: no colour conversion on the way.
function surface(image: HTMLImageElement): Texture {
  const texture = new Texture(image);
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
/** Grey maps take a quarter of the memory. */
function grey(image: HTMLImageElement): Texture {
  const texture = surface(image);
  texture.format = RedFormat;
  return texture;
}
/** Pictures side by side: smaller versions would mix them. */
function light(image: HTMLImageElement): Texture {
  const texture = new Texture(image);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return texture;
}
/** Two blocks of lines stay apart in the smaller versions too, until each is one line: as far as the shader goes. */
const LINES = 128;
/** Lines of the file: colour in the sun, cover, colour away from the sun. On the GPU each side is one block, with the
 *  cover beside the colour already times it: seen from far, or on edge, thin rings do not flicker. */
function rings(image: HTMLImageElement): Texture {
  const { naturalWidth: width, naturalHeight: height } = image;
  const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  const block = new Uint8Array(width * LINES * 4);
  if (context) {
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    for (let n = 0; n < width * LINES; n++) {
      const i = n % width;
      const side = n < (width * LINES) / 2 ? 0 : 2;
      const cover = data[(width + i) * 4];
      for (let k = 0; k < 3; k++) block[n * 4 + k] = Math.round((data[(side * width + i) * 4 + k] * cover) / 255);
      block[n * 4 + 3] = cover;
    }
  }
  const texture = new DataTexture(block, width, LINES);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  return texture;
}
/** Middle of each block. */
const IN_SUN = 0.25;
const IN_SHADE = 0.75;

/** What makes the planet of one project turn. */
export interface Model {
  pose: Pose;
  map: Picture;
  light: Picture;
  /** Rings, or the part of the ground that shines more: no planet has both. */
  more: Picture | null;
  relief: Picture | null;
}

/** Asks for the maps. Null when the project has none. */
export function fetchModel(pictures: Pictures, runId: string, body: Body): Model | null {
  const pose = poseOf(runId, body);
  if (!pose) return null;
  return {
    pose,
    map: pictures.get(mapSrc(runId, body), 'map', surface),
    light: pictures.get(lightSrc(runId, body), 'map', light),
    more: pose.rings ? pictures.get(ringsSrc(runId), 'map', rings) : pose.second ? pictures.get(secondSrc(runId, body), 'map', grey) : null,
    relief: pose.relief ? pictures.get(reliefSrc(runId, body), 'map', grey) : null
  };
}
export const filesOf = (model: Model | null) => (model ? [model.map, model.light, model.more, model.relief] : []);
/** Every file is on the GPU. One that never comes leaves the photo on the dome. */
export const isReady = (model: Model | null) => model !== null && filesOf(model).every(file => !file || file.shown > 0);
/** Nothing to turn: no maps, or one that did not come. */
export const isLost = (model: Model | null) => model === null || filesOf(model).some(file => file?.lost);

/** Red, green and blue: one value may stand for the three. */
const perColour = (value: PerColour) => (typeof value === 'number' ? [value, value, value] : value);

const byHand = new Matrix3();
const tilted = new Matrix3();
const sunAt = new Vector3();
/** Rx(tilt) × Ry(turn), over the pose of the photo. */
export function aimGlobe(globe: Globe, pose: Pose, body: Body, turn: number, tilt: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  byHand.set(c, 0, s, 0, 1, 0, -s, 0, c).premultiply(tilted.set(1, 0, 0, 0, ct, -st, 0, st, ct));
  globe.toPhoto.fromArray(pose.pose).transpose();
  globe.toPlanet.copy(globe.toPhoto).premultiply(byHand).transpose();
  globe.eye = pose.distance;
  globe.flatness = pose.flat ?? 1;
  globe.unit = unitOf(pose, body);
  globe.fill = pose.fill ?? FILL;
  globe.panels = pose.second ? 3 : 2;
  globe.relief = pose.relief ?? 0;
  const { rings: around, sun } = pose;
  globe.rings.set(0, 0, 0, 0);
  if (!around || !sun) return;
  globe.sun.fromArray(sun);
  globe.rings.set(around.inner, around.outer, around.shadowOnRings, around.evenShadow ? 1 : 0);
  globe.shade.fromArray(perColour(around.shadowOnGlobe));
  // Height of the sun, and of the eye, over the plane of the rings.
  const high = sunAt.copy(globe.sun).applyMatrix3(globe.toPlanet).y;
  const inSun = high * globe.toPlanet.elements[7] > 0;
  const [least, power] = ((inSun ? around.litBy : around.darkBy) ?? [1, 1]).map(perColour);
  // The measured law of some projects crosses zero before the sun reaches the horizon.
  const dimmed = least.map((low, k) => Math.max(0, low + (1 - low) * Math.abs(high) ** power[k]));
  globe.ringSide.fromArray([...dimmed, inSun ? IN_SUN : IN_SHADE]);
}
/** How far the middle of a globe moves on the sheet per radian: it is closer to the eye than the edge. */
export const gripOf = (pose: Pose | undefined, body: Body) => (pose ? Math.sqrt((pose.distance + 1) / (pose.distance - 1)) / unitOf(pose, body) : 1);
