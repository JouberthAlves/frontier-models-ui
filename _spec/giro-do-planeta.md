# Turning the inspected planet

The owner opened an author ("Ver a Terra dele"), tried to turn the big planet with the mouse, and the
small globe of the maquette turned instead: the author changed under his hand. He wants to turn the planet
he is inspecting. Today each planet is ONE photo of the project (30 of them: 6 projects x earth, moon,
mars, jupiter, saturn). There is no back side. We make it from the projects themselves.

## Idea
The planet turns like an object in the hand, under a light that stays still. So the picture is split:
  colour(u) = A(q(u)) * L(u) * 2 + S(u)          in display space (sRGB values 0..1), clamped
- A: surface map, equirectangular, turns with the planet.
- L: light and shade, S: what is added (glint, haze, atmosphere outside the disc). Both belong to the
  screen and never turn. L is stored at half: 0.5 in the file means 1.
At rest the site keeps showing today's photo, which is sharper. It fades to this model when the hand starts.

## Geometry
Unit: radius of the globe. View axes: x right, y up, z towards the viewer. The camera looks along -z at
the centre from `distance` D (in radii).
- Picture coordinate u: the limb is at |u| = 1. Point p of the sphere shows at
  u = p.xy * sqrt(D*D - 1) / (D - p.z). The inverse is the ray through u against the sphere.
- Files cover the same square as today's photos: the globe fills 94% of the side, so u goes from -1/0.94 to 1/0.94.
- Planet frame q, y = its north. p = R q, with R = Rx(tilt) * Ry(turn) * R0. R0 (3x3, row major) is the pose
  of today's photo. turn and tilt are what the hand changes; both 0 at rest. Rx, Ry are the usual
  right-handed rotations around the x and y axes of the VIEW.
- Map: lon = atan2(q.x, q.z), lat = asin(q.y); column = (0.5 + lon / 2pi) * width, row = (0.5 - lat / pi) * height.
  Choose the frame so that lon 0 is close to the meridian that faces the viewer in today's photo.

## Files, for each run and body, in public/planets/<runId>/
- <body>-map-2048.webp (2048 x 1024) and <body>-map-1024.webp (1024 x 512): A
- <body>-light.webp (512 x 256): L in the left half, S in the right half. High quality: no banding.
- saturn-rings.webp (1024 x 2): from the inner to the outer edge. Row 0: colour of the ring as seen lit, NOT
  multiplied by alpha. Row 1: alpha, in grey. Lossless.
- src/data/planetPoses.json:
  { "<runId>": { "earth": { "pose": [9 numbers], "distance": D }, ...,
    "saturn": { "pose": [...], "distance": D, "flat": polar radius / equatorial radius,
      "sun": [x, y, z] unit, view axes, "rings": { "inner": r, "outer": r, "shadowOnRings": 0..1, "shadowOnGlobe": 0..1 } } } }
  shadowOn* say how dark that shadow is in the project itself; 0 when the project does not draw it.
Run ids: fable-5.2-source, grok-4.7-solar-source, gpt-6.1-sol-source, gpt-6.3-astra-max-source,
gpt-6.3-astra-persistent-source, gemini-4-argon-source.

## Captures
Raw frames stay out of the repository: /tmp/claude-0/s/828563260207/scratchpad/giro/frames/<project>/<body>/<k>.png
plus poses.json there. For each body: the pose of today's photo, 11 more around (turn every 30 degrees), 6 with
tilt +50 and 6 with tilt -50 (turn every 60), and 4 held out at random poses, never used in the fit, to measure it.
Frame size: globe radius about 450 px. The light, the camera and the clock do not move; only the planet turns
(surface, clouds and rings together). Labels, orbits and neighbours off.

## Additions (accepted, from the pilot on fable-5.2)
All optional in planetPoses.json; absent means the text above.
1. `fill` (any body, default 0.94): diameter of the real globe / side of the photo square. |u| = 1 stays the limb of
   the globe; the light file covers u from -1/fill to 1/fill, the same square as the photo.
2. `flat` on any body, default 1. Hit: the ray against the ellipsoid; q = R^T p with q.y divided by flat (unit vector)
   reads the map. The light is read where a round globe has the same normal: n = normalize(R * (q.x, q.y / flat, q.z)),
   v = n.xy * sqrt(D*D - 1) / (D - n.z), clamped to |v| <= 1. With flat = 1, v = u.
3. saturn-rings.webp is 1024 x 3: row 0 colour seen lit, row 1 alpha, row 2 colour seen from the side without sun.
4. `second: true` (to be confirmed by measuring, probably only Earth): colour = A * L * 2 + S + B * G, with
   B = <body>-second-1024.webp and the light file 768 x 256, G as third panel.
Reference renderer: scratchpad/giro/render.mjs. Exact text: scratchpad/giro/HOWTO.md.

## Additions, second round (settled by the pilot on fable-5.2)
- `relief` (confirmed: moon and mars of fable), with <body>-relief.webp 2048 x 2048: slopes to the east in the upper half,
  to the north in the lower half, 0.5 = flat, white = the slope written in `relief`. Without it the craters go flat near the
  night edge as soon as the hand starts.
- The tilted normal changes only the STRENGTH of the light, never its colour:
  light = max(0, L(v) + mean3(L(vTilted) - L(v))). Reading L(vTilted) per channel gives orange and blue fringes on Mars.
- `second` (confirmed: earth, glint on open water only) goes as a screen: base + B * G * (1 - base).
- Rings: filter along the radius only, never across the three rows of the file.

## Additions, third round (review in the running site)
- `rings.shadowOnGlobe`, and the two numbers of `litBy` and `darkBy`, may each be three numbers, red, green and blue: a project
  with a filmic tone curve gives browner rings under a low sun, and a warmer shadow. A law that falls below 0 counts as 0.
- `rings.evenShadow`: the rings darken the ground by the same amount wherever they pass, gaps included (grok-4.7 does it so).
- `rim` in poses.json over 1.07 keeps the air of the light file whole up to its edge: for a shell that ends in a hard line.
