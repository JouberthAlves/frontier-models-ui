import { LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Plane, SRGBColorSpace, Vector3, Vector4, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three';
import { WATER_Y } from './geometry';

/** Longest side of the reflection, in px. It is blurred anyway. */
const LONGEST = 800;

/** What the water reflects: the room seen by a camera on the other side of the surface. */
export function createMirror(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const target = new WebGLRenderTarget(2, 2, { colorSpace: SRGBColorSpace, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  const eye = new PerspectiveCamera();
  /** World point → its place in the reflection. */
  const matrix = new Matrix4();
  const half = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const up = new Vector3(0, 1, 0);
  const surface = new Vector3(0, WATER_Y, 0);
  const aim = new Vector3();
  const plane = new Plane();
  const clip = new Vector4();
  const corner = new Vector4();

  function place() {
    eye.position.copy(camera.position);
    eye.position.y = 2 * WATER_Y - camera.position.y;
    camera.getWorldDirection(aim);
    aim.y *= -1;
    aim.add(eye.position);
    eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.up.y *= -1;
    eye.lookAt(aim);
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    matrix.copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);

    // Its near plane is the surface itself, so nothing under the water gets in (oblique clipping, Lengyel).
    plane.setFromNormalAndCoplanarPoint(up, surface).applyMatrix4(eye.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const m = eye.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    m[2] = clip.x;
    m[6] = clip.y;
    m[10] = clip.z + 1;
    m[14] = clip.w;
  }

  function onTarget<T>(work: () => T): T {
    renderer.setRenderTarget(target);
    const result = work();
    renderer.setRenderTarget(null);
    return result;
  }

  return {
    texture: target.texture,
    matrix,
    resize(width: number, height: number) {
      const scale = Math.min(renderer.getPixelRatio() * 0.5, LONGEST / Math.max(width, height));
      target.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
    },
    render() {
      place();
      onTarget(() => renderer.render(scene, eye));
    },
    /** Drawing to a texture needs its own version of every shader. */
    compile: () => onTarget(() => renderer.compileAsync(scene, eye)),
    dispose: () => target.dispose()
  };
}
