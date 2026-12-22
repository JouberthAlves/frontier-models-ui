import { AdditiveBlending, HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer } from 'three';

// A light looks lit by what it does around it: a core almost white, a halo in its own colour that adds to what is
// behind, and a wide haze. The sources alone are drawn small, spread in ever smaller pictures, and added to the room.

/** Side of the first picture, in shares of the window, and how many times it is halved. */
const SHARE = 1 / 3;
const LEVELS = 5;
/** Longest side of that picture, in px: a large screen does not pay for more. */
const LONGEST = 720;

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const SHRINK = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uFrom;
  uniform vec2 uStep;
  uniform float uKnee;
  // A photo on the wall gives light only where it is bright, or it would wash itself out.
  vec4 at(vec2 p) {
    vec4 c = texture2D(uFrom, p);
    float m = max(c.r, max(c.g, c.b));
    return c * mix(1., smoothstep(.6, 1.9, m), uKnee);
  }
  void main() {
    vec4 c = at(vUv) * 4.;
    for (int i = 0; i < 4; i++) c += at(vUv + uStep * vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.));
    gl_FragColor = c / 8.;
  }`;

/** Back up: each picture brings the wider ones with it. */
const SPREAD = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uFrom, uWider;
  uniform vec2 uStep;
  uniform float uShare;
  void main() {
    vec4 c = vec4(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(uWider, vUv + uStep * vec2(x, y)) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
    gl_FragColor = mix(texture2D(uFrom, vUv), c / 16., uShare);
  }`;

const ADD = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uFrom;
  uniform float uStrength;
  void main() {
    vec3 c = texture2D(uFrom, vUv).rgb * uStrength;
    // The strongest channel is held back and takes the others with it: an orange light never turns yellow.
    float most = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * (1. - exp(-most)) / max(most, 1e-4), 1.);
    #include <colorspace_fragment>
    // Without grain the wide haze shows steps on a dark wall.
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255. * step(.002, most);
  }`;

const picture = () => new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false });

export function createGlow(renderer: WebGLRenderer, room: Scene, camera: PerspectiveCamera) {
  const source = new WebGLRenderTarget(2, 2, { type: HalfFloatType });
  const down = Array.from({ length: LEVELS }, picture);
  const up = Array.from({ length: LEVELS - 1 }, picture);
  const flat = new OrthographicCamera();
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const page = new Scene();
  page.add(quad);

  const texture = () => ({ value: null as Texture | null });
  const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) => new ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const shrink = pass(SHRINK, { uFrom: texture(), uStep: { value: new Vector2() }, uKnee: { value: 0 } });
  const spread = pass(SPREAD, { uFrom: texture(), uWider: texture(), uStep: { value: new Vector2() }, uShare: { value: 0.58 } });
  const add = pass(ADD, { uFrom: texture(), uStrength: { value: 1 } });
  add.transparent = true;
  add.blending = AdditiveBlending;

  function run(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(page, flat);
  }

  return {
    /** Size in px of the picture of the sources: what draws lines by the pixel has to know it. */
    size: new Vector2(2, 2),
    resize(width: number, height: number) {
      const scale = Math.min(SHARE, LONGEST / Math.max(width, height));
      let w = Math.max(2, Math.ceil(width * scale));
      let h = Math.max(2, Math.ceil(height * scale));
      this.size.set(w, h);
      source.setSize(w, h);
      for (let i = 0; i < LEVELS; i++) {
        w = Math.max(2, w >> 1);
        h = Math.max(2, h >> 1);
        down[i].setSize(w, h);
        if (i < LEVELS - 1) up[i].setSize(w, h);
      }
    },
    /** Call right after the room is on the canvas. `sources` leaves only what gives light, and undoes it. */
    draw(strength: number, sources: (on: boolean) => void) {
      if (strength < 0.01) return;
      sources(true);
      renderer.setRenderTarget(source);
      renderer.render(room, camera);
      sources(false);

      let from = source;
      for (const target of down) {
        shrink.uniforms.uFrom.value = from.texture;
        shrink.uniforms.uKnee.value = from === source ? 1 : 0;
        shrink.uniforms.uStep.value.set(0.75 / from.width, 0.75 / from.height);
        run(shrink, target);
        from = target;
      }
      for (let i = LEVELS - 2; i >= 0; i--) {
        spread.uniforms.uFrom.value = down[i].texture;
        spread.uniforms.uWider.value = from.texture;
        spread.uniforms.uStep.value.set(1 / from.width, 1 / from.height);
        run(spread, up[i]);
        from = up[i];
      }
      add.uniforms.uFrom.value = from.texture;
      add.uniforms.uStrength.value = strength;
      renderer.autoClear = false;
      run(add, null);
      renderer.autoClear = true;
    },
    compile: async () => {
      renderer.setRenderTarget(up[0]);
      for (const material of [shrink, spread]) {
        quad.material = material;
        renderer.compile(page, flat);
      }
      renderer.setRenderTarget(null);
      quad.material = add;
      await renderer.compileAsync(page, flat);
    },
    dispose() {
      for (const target of [source, ...down, ...up]) target.dispose();
      for (const material of [shrink, spread, add]) material.dispose();
      quad.geometry.dispose();
    }
  };
}
