// The projected planet. Two pictures of each: the photo of the project, sharp, for the pose it was taken in,
// and, once a hand turns it, a globe: surface map × light + glow. The map turns, light and glow belong to the
// screen. Everything of the globe is in display values (sRGB, 0 to 1), as the maps were measured by
// scripts/planet-maps.mjs; the geometry is the one of scripts/lib/planetShape.mjs.
// From one to the other the photo turns too, stretched over the globe: two pictures apart would show double.

// vAt: position on the sheet, up is positive. A globe has radius 1, Saturn is smaller to make room for the rings.
export const PLANET = /* glsl */ `
  struct Globe {
    mat3 toPlanet, toPhoto;
    vec3 sun;
    vec4 rings; // inner and outer radius, shadow on the rings, 1 when their own shadow is even
    vec4 ringSide; // light of the side that shows, and its line in the texture
    vec3 shade; // shadow of the rings on the globe
    float eye, flatness, unit, fill, panels, relief, shown, follow;
  };
  varying vec2 vAt;
  uniform Globe uFromGlobe, uToGlobe, uOtherGlobe;
  // More: the rings, or the part of the ground that shines more (open water, lit cities). No planet has both.
  uniform sampler2D uFrom, uFromMap, uFromLight, uFromMore, uFromRelief, uTo, uToMap, uToLight, uToMore, uToRelief, uOther, uOtherMap, uOtherLight, uOtherMore, uOtherRelief;
  uniform vec2 uFromScale, uToScale, uOrigin;
  uniform vec3 uShown;
  uniform float uRadius, uFade, uHalf, uLight;

  /** 0 to 1 across the line where \`way\` is zero, one pixel to each side. */
  float past(float way) {
    return smoothstep(-1., 1., way / max(length(vec2(dFdx(way), dFdy(way))), 1e-9));
  }

  /** 0 to 1 from the inner to the outer edge of the rings. */
  float across(Globe g, float radius) {
    return (radius - g.rings.x) / (g.rings.y - g.rings.x);
  }
  /** Part of the pixel that falls between the two edges, and which part of the rings that is. Seen on edge, or under a
   *  sun on their plane, all the rings fit in less than a pixel. */
  vec3 inRings(float at) {
    float pixel = clamp(length(vec2(dFdx(at), dFdy(at))), 1e-6, 1e6);
    vec2 edges = clamp(at + pixel * vec2(-.5, .5), 0., 1.);
    return vec3(edges, (edges.y - edges.x) / pixel);
  }
  /** Light of the rings, already times how much they cover, and that share. */
  vec4 ringsAt(sampler2D rings, Globe g, float at) {
    vec3 part = inRings(at);
    if (part.z == 0.) return vec4(0.);
    float fourth = (part.y - part.x) / 4.;
    vec2 pixel = vec2(min(fourth, 1. / 16.), 0.); // smaller versions would mix the two sides
    vec4 sum = vec4(0.);
    for (float i = .5; i < 4.; i++) sum += textureGrad(rings, vec2(part.x + i * fourth, g.ringSide.w), pixel, vec2(0.));
    return sum * part.z / 4.;
  }

  /** The light was measured on a round globe: a ground is lit as the place of that globe that faces the same way. */
  vec2 facing(Globe g, vec3 n, float zoom) {
    return n.z * g.eye < 1. ? normalize(n.xy) : n.xy * zoom / (g.eye - n.z);
  }
  /** One of the squares of the light file. */
  vec3 panel(sampler2D light, Globe g, vec2 v, float n) {
    vec2 square = clamp(.5 + v * g.fill * .5, .002, .998);
    return texture2D(light, vec2((square.x + n) / g.panels, square.y)).rgb;
  }

  /** How far from the globe a ray passes, 1 being its edge on the screen. */
  float awayFrom(vec3 eye, vec3 ray, Globe g, float zoom) {
    vec3 flatten = vec3(1., g.flatness, 1.), start = eye / flatten, way = ray / flatten;
    float miss = length(start - dot(start, way) / dot(way, way) * way);
    return miss * zoom / sqrt(g.eye * g.eye - miss * miss);
  }

  vec3 display(vec4 linear) {
    return sRGBTransferOETF(vec4(linear.rgb, 1.)).rgb;
  }

  /** Air around the globe. The photo shows it too, much sharper: read as far from the outline the globe had there. */
  vec3 haze(Globe g, sampler2D photo, vec2 scale, float away, float zoom) {
    float atRest = awayFrom(vec3(0., 0., g.eye) * g.toPhoto, vec3(vAt * g.unit / zoom, -1.) * g.toPhoto, g, zoom);
    vec2 uv = .5 + vAt * scale * max(away, 1. + 1.5 / (512. * g.fill)) / max(atRest, 1e-3);
    return display(textureLod(photo, uv, 0.)) * step(max(abs(uv.x - .5), abs(uv.y - .5)), .5);
  }

  /** Sky of the photo of Saturn, which does not turn. Where the rings and the globe were in front of it: what shows
   *  right outside them, without its stars. */
  vec3 sky(Globe g, sampler2D photo, vec2 scale, float zoom) {
    vec3 eye = vec3(0., 0., g.eye) * g.toPhoto;
    float beyond = 1.09 / max(awayFrom(eye, vec3(vAt * g.unit / zoom, -1.) * g.toPhoto, g, zoom), 1e-3), edge = 1.;
    for (int i = 0; i < 3; i++) {
      vec3 ray = vec3(vAt * edge * g.unit / zoom, -1.) * g.toPhoto;
      edge *= 1.05 * g.rings.y / max(length((eye - eye.y / ray.y * ray).xz), 1e-3);
    }
    float push = max(1., max(edge, beyond));
    vec2 uv = .5 + vAt * push * scale;
    float soft = log2(float(textureSize(photo, 0).x) / 160.);
    return display(mix(textureLod(photo, uv, 0.), textureLod(photo, uv, soft), smoothstep(1., 1.008, push))) * step(max(abs(uv.x - .5), abs(uv.y - .5)), .5);
  }

  /** \`was\`: where the photo shows the same point of the planet, on the sheet, and how much it can be trusted there. */
  vec3 turned(Globe g, sampler2D photo, vec2 scale, sampler2D map, sampler2D light, sampler2D more, sampler2D relief, out vec3 was) {
    float zoom = sqrt(g.eye * g.eye - 1.);
    // Ray from the eye in the frame of the planet. Stretched along its axis, a flattened globe is a sphere.
    vec3 eye = g.toPlanet * vec3(0., 0., g.eye), ray = g.toPlanet * vec3(vAt * g.unit / zoom, -1.);
    vec3 flatten = vec3(1., g.flatness, 1.), start = eye / flatten, way = ray / flatten;
    float a = dot(way, way), middle = -dot(start, way) / a;
    vec3 closest = start + middle * way;
    float miss = length(closest), under = 1. - miss * miss, near = middle - sqrt(max(under, 0.) / a);
    vec3 q = normalize(start + near * way), n = normalize((q / flatten) * g.toPlanet);
    float globe = past(under);

    // Derivatives of the point, not of the longitude: that one jumps at the seam of the map.
    vec3 dx = dFdx(q), dy = dFdy(q);
    float round2 = max(dot(q.xz, q.xz), 1e-6);
    vec2 perTurn = vec2(q.z, -q.x) / (round2 * 6.2831853);
    float perHalf = 1. / (sqrt(round2) * 3.1415927);
    vec2 at = vec2(atan(q.x, q.z) / 6.2831853, asin(clamp(q.y, -1., 1.)) / 3.1415927) + .5;
    dx.xy = vec2(dot(perTurn, dx.xz), dx.y * perHalf);
    dy.xy = vec2(dot(perTurn, dy.xz), dy.y * perHalf);
    vec3 surface = textureGrad(map, at, dx.xy, dy.xy).rgb;

    // The light jumps at the limb: disc and air read it clear of the texels on the other side.
    float texel = 1.5 / (128. * g.fill);
    vec2 v = under > 0. ? facing(g, n, zoom) : normalize(n.xy) * miss * zoom / sqrt(g.eye * g.eye - miss * miss);
    float away = max(length(v), 1e-6);
    vec2 disc = v * min(1., (1. - texel) / away);
    vec3 lit = panel(light, g, disc, 0.);
    if (g.relief > 0.) {
      vec2 slopeAt = vec2(at.x, clamp(at.y, .002, .998) * .5), halved = vec2(1., .5);
      float east = textureGrad(relief, slopeAt + vec2(0., .5), dx.xy * halved, dy.xy * halved).r, north = textureGrad(relief, slopeAt, dx.xy * halved, dy.xy * halved).r;
      vec3 toEast = (vec3(q.z, 0., -q.x) / sqrt(round2)) * g.toPlanet;
      vec2 slope = facing(g, normalize(n - (toEast * (east - .5) + cross(n, toEast) * (north - .5)) * 2. * g.relief), zoom);
      // A slope changes how strong the light is, never its colour.
      vec3 change = panel(light, g, slope * min(1., (1. - texel) / max(length(slope), 1e-6)), 0.) - lit;
      lit = max(lit + dot(change, vec3(1. / 3.)), 0.);
    }
    vec3 c = clamp(surface * lit * 2. + panel(light, g, disc, 1.), 0., 1.);
    if (g.panels > 2.5) c += textureGrad(more, at, dx.xy, dy.xy).r * panel(light, g, disc, 2.) * (1. - c);
    vec3 before = g.toPhoto * (q * flatten);
    was = vec3(before.xy * zoom / (g.eye - before.z) / g.unit, globe * smoothstep(0., .3, before.z - 1. / g.eye));
    if (g.rings.y == 0.) return mix(haze(g, photo, scale, away, zoom), c, globe);

    vec2 air = v * max(1., (1. + texel) / away);
    vec3 around = max(sky(g, photo, scale, zoom), panel(light, g, air, 1.) * past(1. - length(air) * g.fill));

    vec3 sun = g.toPlanet * g.sun, ground = q * flatten;
    float up = -ground.y / (abs(sun.y) < 1e-4 ? 1e-4 : sun.y);
    float crossed = across(g, length(ground.xz + up * sun.xz));
    c *= 1. - g.shade * step(0., up) * (g.rings.w > 0. ? inRings(crossed).z : ringsAt(more, g, crossed).a);

    float reach = -eye.y / (abs(ray.y) < 1e-5 ? 1e-5 : ray.y);
    vec3 spot = eye + reach * ray;
    vec4 band = ringsAt(more, g, across(g, length(spot.xz))) * step(0., reach);
    vec3 from = spot / flatten, to = normalize(sun / flatten);
    float back = dot(from, to);
    band.rgb *= g.ringSide.rgb * (1. - g.rings.z * step(back, 0.) * (1. - smoothstep(.985, 1.02, length(from - back * to))));

    if (reach < near) return band.rgb + mix(around, c, globe) * (1. - band.a);
    return mix(band.rgb + around * (1. - band.a), c, globe);
  }

  vec3 body(sampler2D photo, vec2 scale, float shown, Globe g, sampler2D map, sampler2D light, sampler2D more, sampler2D relief) {
    vec2 uv = .5 + vAt * scale, inside = step(abs(uv - .5), vec2(.5));
    vec3 c = texture2D(photo, uv).rgb * inside.x * inside.y * shown;
    if (g.shown == 0.) return c;
    vec3 was, globe = sRGBTransferEOTF(vec4(clamp(turned(g, photo, scale, map, light, more, relief, was), 0., 1.), 1.)).rgb;
    c = mix(c, textureGrad(photo, .5 + was.xy * scale, dFdx(uv), dFdy(uv)).rgb * shown, was.z * g.follow);
    return mix(c, globe, g.shown);
  }

  void main() {
    float d = length(vAt - uOrigin), w = max(fwidth(d), 1e-5);
    float changed = max(uFade, 1. - smoothstep(uRadius - w, uRadius + w, d));
    vec3 c = mix(
      body(uFrom, uFromScale, uShown.x, uFromGlobe, uFromMap, uFromLight, uFromMore, uFromRelief),
      body(uTo, uToScale, uShown.y, uToGlobe, uToMap, uToLight, uToMore, uToRelief), changed);
    float side = vAt.x / max(fwidth(vAt.x), 1e-5);
    c = mix(c, body(uOther, uToScale, uShown.z, uOtherGlobe, uOtherMap, uOtherLight, uOtherMore, uOtherRelief), uHalf * smoothstep(-1., 1., side));
    c *= 1. - uHalf * (1. - smoothstep(1., 2., abs(side)));
    project(c, uLight, 0.);
  }`;
