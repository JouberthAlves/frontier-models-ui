/* global window, __app, __orbit */
// The two solar systems drawn with three.js. Their own material is laid on a sheet and drawn by their own renderer, tone
// curve included, so what comes back is already a picture. `slant`: see planetSkins.mjs.

const fable = {
  face: { jupiter: 12 },
  path: '/?paused=1&intro=0&q=high',
  ready: () => window.__appReady && __app.baked === true,
  async visit(name) {
    __app.select(name);
    __app.focus(name, { instant: true, az: 0, el: 0.1, zoom: 0.6 });
    __app.engine.slowGpu = false;
    const view = __app.engine.views[name];
    while (view.textureLevel !== 2 || __app.engine.baking) {
      __app.dirty = true;
      await new Promise(done => setTimeout(done, 300));
    }
  },
  sheet([name, width, height, slant]) {
    const { renderer, camera, scene, views } = __app.engine;
    const { material, mesh, uniforms } = views[name];
    const Geometry = Object.getPrototypeOf(mesh.geometry.constructor);
    const Attribute = mesh.geometry.attributes.position.constructor;
    const Vector4 = uniforms.uRing.value.constructor;
    const ground = material.fragmentShader
      .replace(/#include <logdepthbuf_\w+>/g, '')
      .replace('uniform vec3 uSunDir;', 'vec3 uSunDir;')
      .replace(/varying vec3 (\w+);/g, 'vec3 $1;')
      .replace('void main() {', 'void body() {');
    const flat = new material.constructor({
      uniforms: { ...uniforms, uRing: { value: new Vector4(0, 0, 0, 1) }, uOccCount: { value: 0 }, uSpec: { value: 0 } },
      defines: { ...material.defines },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${ground}
void main() {
  float lon = (gl_FragCoord.x / ${width}.0 - 0.5) * 6.28318530718, lat = (gl_FragCoord.y / ${height}.0 - 0.5) * 3.14159265359;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon)), east = vec3(-sin(lon), 0.0, -cos(lon));
  vec3 n = normalize(uRotW * d), northWest = normalize(uRotW * (cross(d, east) - east));
  vDir = d; vNormalW = n; vRelW = n * uRadius; vPosW = -n * uRadius * 4.0;
  uSunDir = normalize(n + ${slant.toFixed(4)} * northWest);
  body();
}`
    });
    const geometry = new Geometry();
    geometry.setAttribute('position', new Attribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const sheet = new mesh.constructor(geometry, flat);
    sheet.frustumCulled = false;
    const room = new scene.constructor();
    room.add(sheet);
    const canvas = renderer.domElement;
    const before = [canvas.width, canvas.height];
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setRenderTarget(null);
    renderer.render(room, camera);
    const picture = canvas.toDataURL('image/png').slice(22);
    renderer.setSize(...before, false);
    return picture;
  }
};

const gemini = {
  face: { jupiter: 35, mars: -95 },
  path: '/',
  edit(path, { text }) {
    if (!path.endsWith('.js')) return null;
    const code = text();
    const [, renderer] = code.match(/(\w+)\.toneMappingExposure=1\.05/);
    const [, camera] = code.match(/(\w+)=new \w+\(46,/);
    const kept = /\w+\.current=(\w+),\w+\.current=\w+,\w+\.current=\w+;const \w+=new \w+\(1\.24,1\.275,64\)/;
    if (!kept.test(code)) throw new Error('the build has changed, not found: the list of bodies');
    return code.replace(kept, (all, rigs) => `window.__orbit={renderer:${renderer},camera:${camera},rigs:${rigs}},${all}`);
  },
  ready: () => window.__orbit,
  /** Its best textures are a choice the visitor makes, kept in the browser. */
  async prepare(page) {
    const key = 'solar_system_observatory_store_v1';
    await page.waitForFunction(k => localStorage.getItem(k), key);
    await page.evaluate(k => {
      const store = JSON.parse(localStorage.getItem(k));
      Object.assign(store.preferences, { qualityPreset: 'high', onboardingCompleted: true });
      const text = JSON.stringify(store);
      window.addEventListener('pagehide', () => localStorage.setItem(k, text));
    }, key);
    await page.reload();
  },
  visit: () => new Promise(done => setTimeout(done, 1500)),
  sheet([name, width, height, slant]) {
    const { renderer, camera: Eye, rigs } = __orbit;
    const { spinMesh, cloudsMesh } = rigs[name];
    let scene = spinMesh;
    while (scene.parent) scene = scene.parent;
    const room = new scene.constructor();
    for (const light of scene.children.filter(child => child.isLight)) {
      const copy = light.clone();
      if (light.isPointLight) copy.position.set(-slant / Math.SQRT2, slant / Math.SQRT2, 1).multiplyScalar(1e5);
      room.add(copy);
    }
    const Geometry = Object.getPrototypeOf(spinMesh.geometry.constructor);
    const Attribute = Object.getPrototypeOf(spinMesh.geometry.attributes.position.constructor);
    const lay = (mesh, height, turned) => {
      const material = mesh.material.clone();
      // The glint lives in the eye, not on a paper: a dull ground has none.
      material.roughness = 1;
      if (turned) {
        material.map = material.map.clone();
        material.map.offset.x = turned / (2 * Math.PI);
        material.map.needsUpdate = true;
      }
      const geometry = new Geometry();
      const corners = [[-1, 1], [-1, -1], [1, 1], [1, -1]];
      const set = (key, size, values) => geometry.setAttribute(key, new Attribute(new Float32Array(values.flat()), size));
      set('position', 3, corners.map(([x, y]) => [x * Math.PI, (y * Math.PI) / 2, height]));
      set('normal', 3, corners.map(() => [0, 0, 1]));
      set('uv', 2, corners.map(([x, y]) => [(x + 1) / 2, (y + 1) / 2]));
      geometry.setIndex([0, 1, 2, 2, 1, 3]);
      const sheet = new mesh.constructor(geometry, material);
      sheet.renderOrder = height;
      room.add(sheet);
    };
    lay(spinMesh, 0, 0);
    if (cloudsMesh) lay(cloudsMesh, 0.001, spinMesh.rotation.y - cloudsMesh.rotation.y);
    // So far away that every point is seen straight from above.
    const eye = new Eye.constructor((360 / Math.PI) * Math.atan(Math.PI / 2 / 1000), 2, 900, 1100);
    eye.position.z = 1000;
    const canvas = renderer.domElement;
    const before = [canvas.width, canvas.height];
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setRenderTarget(null);
    renderer.render(room, eye);
    const picture = canvas.toDataURL('image/png').slice(22);
    renderer.setSize(...before, false);
    return picture;
  }
};

export const projects = { 'fable-5.2-source': fable, 'gemini-4-argon-source': gemini };
