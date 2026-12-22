import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type IUniform, type Material } from 'three';

/** Order of the light on the dome. All of it comes after the water. */
export const ORDER = { rows: 10, planet: 11, plates: 12 };

/** Indices of a grid of (columns + 1) × (lines + 1) vertices. */
export function gridIndex(columns: number, lines: number): number[] {
  const index: number[] = [];
  for (let j = 0; j < lines; j++) {
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i;
      const b = a + columns + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return index;
}

/** Mesh whose vertices are thrown on the dome again every frame. */
export function createSheet(vertices: number, index: number[], material: Material, order: number) {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return { mesh, position, points: position.array as Float32Array };
}

/** Light thrown on the dome. The shader ends with `project(color, light, solid)`: `solid` 0 adds the
 *  picture to the wall, so black is no light; 1 covers the wall. Bright light always covers it: no seam of
 *  the dome shows through a planet or a photo. */
export const projectionMaterial = (uniforms: Record<string, IUniform>, vertexShader: string, fragmentShader: string) =>
  new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: /* glsl */ `
      void project(vec3 color, float light, float solid) {
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
        float bright = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
        gl_FragColor = vec4(gl_FragColor.rgb * light, max(solid, smoothstep(.08, .4, bright) * light));
      }
      ${fragmentShader}`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor
  });

/** Vertex shader that only passes the picture coordinates on. */
export const PASS_AT = 'attribute vec2 at; varying vec2 vAt; void main() { vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
