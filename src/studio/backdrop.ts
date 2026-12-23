import { HalfFloatType, LinearFilter, Mesh, PlaneGeometry, Scene, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import { clamp01, smooth } from '../lib/math';
import { DEFOCUS, ENLARGE, PAGE } from './glsl/backdrop';

/** px of the page per px of the small picture. */
const SMALL = 3;
/** Radius of the disc a point turns into, over the larger side of the page. */
const DISC = 0.0085;
/** Up to here the sharp scene is still drawn, and the soft one comes up over it. */
const OVER = 0.25;

/** The scene behind a thing held in front of the camera, out of focus. It is drawn small, blurred there and enlarged:
 *  cheaper than the sharp one, so what is in front keeps all the px it wants. */
export function createBackdrop(renderer: WebGLRenderer) {
  // The sum of many reads falls between two steps of a byte: over a wide even orange the steps would show.
  const type = renderer.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType;
  const small = new WebGLRenderTarget(1, 1, { samples: 4, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
  const soft = new WebGLRenderTarget(1, 1, { type, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
  const flat = { vertexShader: PAGE, depthTest: false, depthWrite: false };
  const defocus = new ShaderMaterial({ ...flat, fragmentShader: DEFOCUS, uniforms: { uScene: { value: small.texture }, uDisc: { value: new Vector2() } } });
  const enlarge = new ShaderMaterial({ ...flat, fragmentShader: ENLARGE, transparent: true, uniforms: { uSoft: { value: soft.texture }, uStep: { value: new Vector2() }, uThere: { value: 1 } } });
  const page = new Mesh(new PlaneGeometry(2, 2), defocus);
  page.frustumCulled = false;
  const sheet = new Scene();
  sheet.add(page);

  function over(material: ShaderMaterial, lens: Camera) {
    page.material = material;
    renderer.render(sheet, lens);
  }

  return {
    /** Its two passes, for the studio to have them ready before they are needed. */
    async compile(lens: Camera) {
      for (const material of [defocus, enlarge]) {
        page.material = material;
        await renderer.compileAsync(sheet, lens);
      }
    },
    resize(width: number, height: number) {
      const [w, h] = [Math.max(2, Math.round(width / SMALL)), Math.max(2, Math.round(height / SMALL))];
      small.setSize(w, h);
      soft.setSize(w, h);
      const disc = DISC * Math.max(width, height);
      defocus.uniforms.uDisc.value.set(disc / width, disc / height);
      enlarge.uniforms.uStep.value.set(1 / w, 1 / h);
    },
    /** Draws `behind` out of focus by `amount`, from 0 to 1, and `front` sharp over it. */
    render(behind: Scene, front: Scene | null, lens: Camera, amount: number) {
      if (amount > 0) {
        const disc = defocus.uniforms.uDisc.value as Vector2;
        const full = disc.clone();
        disc.multiplyScalar(0.25 + 0.75 * smooth(amount));
        renderer.setRenderTarget(small);
        renderer.render(behind, lens);
        renderer.setRenderTarget(soft);
        over(defocus, lens);
        renderer.setRenderTarget(null);
        disc.copy(full);
      }
      if (amount < OVER) renderer.render(behind, lens);
      renderer.autoClear = amount >= OVER;
      if (amount > 0) {
        enlarge.uniforms.uThere.value = smooth(clamp01(amount / OVER));
        over(enlarge, lens);
      }
      renderer.autoClear = false;
      if (front) renderer.render(front, lens);
      renderer.autoClear = true;
    },
    dispose() {
      small.dispose();
      soft.dispose();
      defocus.dispose();
      enlarge.dispose();
      page.geometry.dispose();
    }
  };
}
export type Backdrop = ReturnType<typeof createBackdrop>;
