const SOFTWARE_RENDERERS = /swiftshader|llvmpipe|software|microsoft basic render/i;

/** `?3d` in the address draws the 3D room even without a GPU, so headless browsers can review it. */
export const forced3d = new URLSearchParams(window.location.search).has('3d');

let cached: boolean | null = null;

/** WebGL2 on a real GPU: no software renderer and no major performance caveat. */
export function hasGpu(): boolean {
  return forced3d || (cached ??= detect());
}

function detect(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !SOFTWARE_RENDERERS.test(renderer);
  } catch {
    return false;
  }
}
