// What scripts/still.mjs runs inside the page: each function goes to the browser as text, so it only knows its own
// argument and `inside`, which scripts/lib/stillStudio.mjs leaves on the window.
/* global inside, cleared */

/** Where the engine puts the subject of a place, for every shape of the free window: from its left and from its top, in
 *  shares of it, and px per unit over its height, before it makes room for any word. The page does the same sum with a photo. */
export function framingOf({ place, beside, low, aspects }) {
  const { kit } = inside;
  const rows = aspects.map(aspect => {
    const height = low ? 450 : 900;
    const free = { y: (beside ? 0.07 : 0.055) * height, h: (beside ? 0.83 : 0.55) * height };
    const w = aspect * free.h;
    const width = beside ? w / 0.65 : w;
    // Over the sheets the free window ends at the name of the one behind, which is as high in every window.
    const name = place === 'prompts' && !beside ? Math.max(44, 3.6 * Math.min(width / 100, height / 54)) : 0;
    const layout = { width, height, free: { ...free, x: width - w, w, h: free.h + name }, column: { x: 0, y: 0, w: 0, h: 0 }, words: [] };
    const { x, y, scale } = kit.shot(place, layout);
    return [aspect, (x - layout.free.x) / w, (y - free.y) / free.h, scale / free.h].map(n => Number(n.toFixed(4)));
  });
  return rows;
}

/** Draws a part of the plane of the window, or more than the window shows, and gives it as a PNG in base64. `box`: px of
 *  the window. `ratio`: px of the picture per px of the window. */
export function shoot({ box, ratio, soft = false, hide = [], only = 0 }) {
  const { kit, scene, renderer, backdrop, of, plates, draw } = inside;
  const { lens } = kit.camera;
  const { width, height } = kit.layout;
  draw(0);
  kit.materials.dress(kit.view.place === 'home' ? 'plain' : 'full');
  const planet = of('author').root;
  const gone = { papers: [of(kit.view.place).root], planet: [planet], rings: planet.children.slice(3), globe: [kit.model.globe], cup: [kit.model.cup], model: [kit.model.root] };
  const seen = hide.flatMap(name => gone[name] ?? []).filter(piece => piece?.visible);
  for (const piece of seen) piece.visible = false;
  // Without its papers the table keeps no shadow of them.
  if (hide.includes('papers')) kit.light.uPlateCount.value = 0;
  if (hide.includes('row')) kit.light.uWhole.value = 2;
  // As if the model had never been there.
  if (hide.includes('shadow')) kit.light.uModel.value = 0;
  if (only) kit.light.uText.value = only;
  renderer.setPixelRatio(ratio);
  renderer.setSize(box.w, box.h, false);
  backdrop.resize(box.w, box.h);
  lens.setViewOffset(width, height, box.x, box.y, box.w, box.h);
  // The blur of the lens is measured on the window, not on the picture.
  const share = Math.max(width, height) / Math.max(box.w, box.h);
  let amount = 1;
  if (soft && share < 1) for (let low = 0, high = 1, i = 0; i < 20; i++) {
    amount = (low + high) / 2;
    if (0.25 + 0.75 * amount * amount * (3 - 2 * amount) < share) low = amount;
    else high = amount;
  }
  backdrop.render(scene, null, lens, soft ? amount : 0);
  const picture = renderer.domElement.toDataURL('image/png').slice(22);
  lens.clearViewOffset();
  for (const piece of seen) piece.visible = true;
  plates.write();
  return picture;
}

/** Everything the page has to know about a photo, in px of the window. */
export async function measure({ rows, stand }) {
  const { kit, frame, draw } = inside;
  draw(0);
  /** The files of the engine as the page has them: the same ones, not a second copy. */
  const file = path => import(`/src/studio/${path}.ts`);
  const [{ ringEdges, ringPoint, writePhoto, photoFrame }, { BASE, DRAWER, FLOOR, RING }] = await Promise.all([file('rings'), file('measures')]);
  const { camera, light, pose, view, layout } = kit;
  const to = point => {
    const { x, y } = camera.project(point);
    return [x, y];
  };
  const seen = way => [way.dot(camera.right), way.dot(camera.up), way.dot(camera.back)];
  const ball = light.uBall.value;
  const point = ball.clone();
  Object.assign(globalThis, { cleared: null });
  // Another page of the same size: the shot is worked out again, and not read from what it was.
  const { x, y, scale } = kit.shot(view.place, { ...layout });
  const axis = light.uRingAxis.value;
  const out = {
    at: [x, y, scale],
    globe: [frame.globe.x, frame.globe.y, frame.globe.r],
    eye: seen(camera.lens.position.clone().sub(ball)),
    lamp: seen(light.uLamp.value.clone().sub(ball)),
    plane: [...seen(axis), light.uRingCentre.value.clone().addScaledVector(axis, RING.y).sub(ball).dot(axis)],
    radii: pose.rings.flatMap((_, i) => ringEdges(pose, i)),
    rings: [frame.rings.x, frame.rings.y, frame.rings.w, frame.rings.h],
    shadow: [frame.light.shadow.x, frame.light.shadow.y]
  };
  const around = (r, high) => Array.from({ length: 24 }, (_, k) => to(point.set(r * Math.sin((k / 24) * Math.PI * 2), high, r * Math.cos((k / 24) * Math.PI * 2))));
  out.base = [...around(BASE.bottomRadius, FLOOR), ...around(BASE.topRadius, BASE.top)];
  // What the words of the page have to stay clear of, where the engine moves its camera for them.
  if (cleared) Object.assign(out, { dark: cleared.dark.map(line => line.map(to)), kept: cleared.kept.map(to) });
  if (stand) out.base.push(...[-0.6, 0.6].flatMap(side => [FLOOR + 0.05, FLOOR + 0.2].map(high => to(point.set(side, high, BASE.bottomRadius + pose.drawer * DRAWER.travel)))));
  if (!rows) return out;
  const degree = Math.PI / 180;
  out.rows = pose.rings.map((ring, i) => {
    const [, outer] = ringEdges(pose, i);
    return Array.from({ length: 16 }, (_, k) => {
      const angle = (-54 + k * 7.5) * degree;
      const [px, py] = to(ringPoint(pose, outer, angle, ring.height - RING.thickness / 2, point));
      const [, top] = to(ringPoint(pose, outer, angle, ring.height + ring.tall, point));
      return [px, py, ring.stand > 0.5 ? top : py];
    });
  });
  const print = photoFrame();
  const corner = point.clone();
  out.slots = Array.from({ length: 17 }, (_, k) => {
    writePhoto({ ...pose, lap: -(k / 2 - 4) }, view.game, 0, print);
    return [[-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([a, b]) => to(corner.copy(print.middle).addScaledVector(print.right, (a * print.width) / 2).addScaledVector(print.up, (b * print.height) / 2)));
  });
  return out;
}
