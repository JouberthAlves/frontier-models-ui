/** A number as GLSL wants it. */
export const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
