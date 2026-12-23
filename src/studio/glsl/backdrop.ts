/** A picture drawn over the whole page. */
export const PAGE = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

/** What the lens does to a scene behind the thing it is focused on: every point becomes a small disc of light. */
export const DEFOCUS = /* glsl */ `
varying vec2 vAt;
uniform sampler2D uScene;
uniform vec2 uDisc;        // radius of the disc, in shares of the picture

void main() {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + .5) / 40.), a = float(i) * 2.39996;
    // Light adds up before the film sees it.
    sum += pow(texture2D(uScene, vAt + vec2(cos(a), sin(a)) * r * uDisc).rgb, vec3(2.2));
  }
  gl_FragColor = vec4(pow(sum / 40., vec3(1. / 2.2)), 1.);
}
`;

/** The small blurred picture as large as the page. */
export const ENLARGE = /* glsl */ `
varying vec2 vAt;
uniform sampler2D uSoft;
uniform vec2 uStep;        // one px of the small picture
uniform float uThere;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  // Four reads between its px round off the corners that a plain enlargement would show.
  vec3 c = texture2D(uSoft, vAt + uStep * vec2(.5, .5)).rgb + texture2D(uSoft, vAt + uStep * vec2(-.5, .5)).rgb
    + texture2D(uSoft, vAt + uStep * vec2(.5, -.5)).rgb + texture2D(uSoft, vAt + uStep * vec2(-.5, -.5)).rgb;
  gl_FragColor = vec4(c / 4. + (hash(gl_FragCoord.xy) - .5) * (2.2 / 255.), uThere);
}
`;
