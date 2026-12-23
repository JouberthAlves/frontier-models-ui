import { Color, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { promptKeys } from '../../data/archive';
import { clamp01, mix, RAD, smooth } from '../../lib/math';
import { DRAWER, FLOOR } from '../measures';
import { THICK } from '../paper';
import { hitPaper } from '../pick';
import { part } from '../pose';
import { writeSlab } from '../report';
import { box, clearShot, shotOf, standOf, windowOf, type Stance } from '../shots';
import type { Layout, Rect } from '../types';
import { leaningRings, outlineOf } from './frame';
import { leads } from './leads';
import type { PlaceMaker } from './place';

const [BESIDE, OVER] = [box(4.2, 5.06, 0.47, 0.735), box(5.9, 2.62, 0.49, 1.16)];
const stance = (subject: typeof BESIDE): Stance => ({ az: -0.1, el: 0.4, target: [0, -1.9, 0.6], wide: subject, beside: subject, tall: subject });
/** Beside the sheets: the base with its drawer, and what stands on it. */
const LYING = stance(BESIDE);
/** Over them, in an upright window: the globe and its rings come up from behind the paper. Any smaller, and the table
 *  would end inside the picture. */
const UPRIGHT = stance(OVER);
/** How much higher the rings go, to let the sheets out. */
const RAISED = 0.3;
/** The room a sheet has in the drawer, and how far to each side of its middle it lies. */
const TRAY = { width: 0.5, height: 0.66, aside: 0.27 };
/** From the lens to the sheets held up in front: as a share of the way to the model, which clears the rings, or of the
 *  way to the table under their lower edge, whichever is closer. */
const DEPTH = { model: 0.68, table: 0.95 };
/** Degrees of the one in front, and of the one behind it. */
const TURNS = [0.6, -1.1];
/** How much of the one behind shows over the one in front, where its name is: px, the same as `--peek` in prompts.css. */
const peekOf = ({ width, height }: Layout) => Math.max(44, 3.6 * Math.min(width / 100, height / 54));
/** How far it is to the right, in peeks. */
const ASIDE = 0.45;
/** Air between two sheets on the pile. */
const GAP = { still: 0.06, passing: 0.12 };
/** To take one from behind, each goes to its side by so much of its width, until they do not touch. */
const APART = [-0.45, 0.67];
/** The paper of a prompt: whiter than a photo, less so where it lies behind, never quite flat, and not laminated. */
const STOCK = { front: 1.24, behind: 0.98, bend: 0.12, gloss: 0.3 };

/** The drawer opens and its sheets come up to be read. The page says where: they go under its text. */
export const prompts: PlaceMaker = kit => {
  const root = new Group();
  /** 0: in front. 1: behind the other one. */
  const sheets = promptKeys.map((_, i) => ({ paper: kit.paper(), behind: kit.spring(i, 5.5) }));
  root.add(...sheets.map(({ paper }) => paper.mesh));
  const cream = new Color();
  for (const { paper } of sheets) {
    cream.copy(paper.uniforms.uCream.value);
    paper.uniforms.uGloss.value = STOCK.gloss;
  }
  const [from, to, flat, facing, basis] = [new Vector3(), new Vector3(), new Quaternion(), new Quaternion(), new Matrix4()];
  flat.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  /** How far out of the drawer a sheet is. The one in front goes first, and they never cross on the way. */
  const outOf = (amount: number, behind: number) => part(amount, 0.3 + 0.1 * behind, 0.9 + 0.1 * behind);
  function shot(layout: Layout) {
    const free = windowOf(layout);
    if (free.x > 0.08 * layout.width) return shotOf(LYING, layout);
    // Over the sheets what is free ends at the one behind.
    const over = shotOf(UPRIGHT, layout, { ...free, h: free.h - peekOf(layout) });
    return clearShot(over, layout, [leaningRings(RAISED)], outlineOf(over, [1, 1]));
  }
  /** Where they are held: in front of the camera of this place, and there they stay while the camera comes or goes. */
  function hold(layout: Layout) {
    const stand = standOf(shot(layout), layout);
    const place: Rect = layout.column.w > 80 ? layout.column : windowOf(layout);
    // Down to the lower edge of the sheet, and on to the table.
    const { y } = stand.at(place.x + place.w / 2, place.y + place.h * 1.01, 1, new Vector3()).sub(stand.eye);
    const table = y < 0 ? (FLOOR - stand.eye.y) / y : Infinity;
    facing.setFromRotationMatrix(basis.makeBasis(stand.right, stand.up, stand.back));
    return { stand, place, peek: peekOf(layout), depth: Math.min(stand.distance * DEPTH.model, table * DEPTH.table) };
  }
  let held: ReturnType<typeof hold> | null = null;

  return {
    root,
    shot,
    update(view, before) {
      held = hold(kit.layout);
      const chosen = Math.max(0, promptKeys.indexOf(view.prompt));
      sheets.forEach(({ behind }, i) => {
        behind.target = i === chosen ? 0 : 1;
        // Still in the drawer: the right one comes out first, there is nothing to shuffle.
        if (!before) behind.x = behind.target;
      });
    },
    pose(pose, amount) {
      pose.drawer = mix(pose.drawer, 1, part(amount, 0.05, 0.6));
      for (const ring of pose.rings) ring.height += RAISED * part(amount, 0, 0.6);
    },
    arrange(amount) {
      const { model, pose } = kit;
      // The ones in the drawer are these.
      model.sheets.visible = amount < 0.02;
      if (!held) return;
      const { stand, place, peek, depth } = held;
      const { x, y, w, h } = place;
      const unit = depth / stand.focal;
      const small = Math.min(TRAY.width / w, TRAY.height / h);
      sheets.forEach(({ paper, behind }, i) => {
        const b = clamp01(behind.x);
        const out = outOf(amount, b);
        const size = mix(small, unit, out);
        paper.size(w * size, h * size);
        // On its way to the visitor it passes the lamp, which would light its back: by then it has to be in the sun.
        paper.uniforms.uNear.value = smooth(out * 3.2);
        paper.uniforms.uBend.value = STOCK.bend * out;
        paper.uniforms.uCream.value.copy(cream).multiplyScalar(mix(STOCK.front, STOCK.behind, b));
        // The two change places where neither covers the other.
        const under = smooth((b - 0.4) / 0.2);
        const aside = b * ASIDE * peek + APART[i % 2] * w * Math.sin(Math.PI * b) ** 0.9;
        stand.at(x + w / 2 + aside, y + h / 2 - b * peek, depth + mix(GAP.still, GAP.passing, Math.sin(Math.PI * b)) * under, to);
        from.set(i ? TRAY.aside : -TRAY.aside, DRAWER.high + THICK - 0.02 - b * 0.01, 0.78 + pose.drawer * DRAWER.travel);
        // Up first, then forward: it leaves the drawer over its front.
        paper.mesh.position.set(mix(from.x, to.x, out), mix(from.y, to.y, 1 - (1 - out) ** 1.6), mix(from.z, to.z, out));
        paper.mesh.quaternion.copy(flat).slerp(facing, smooth(out * 1.25));
        paper.mesh.rotateZ(mix(TURNS[0], TURNS[1], b) * RAD * out);
      });
    },
    pick(eye, ray, offer) {
      sheets.forEach(({ paper }, i) => {
        const { x, y } = paper.uniforms.uSize.value;
        offer(hitPaper(paper.mesh, x, y, eye, ray), () => ({ kind: 'sheet', index: i }));
      });
    },
    click(target) {
      if (target.kind === 'sheet') {
        if (promptKeys[target.index] !== kit.view.prompt) kit.emit({ type: 'prompt', prompt: target.index });
      } else if (target.kind !== 'drawer') leads(kit, target);
    },
    write(frame, amount) {
      sheets.forEach(({ paper, behind }, i) => {
        const { x, y } = paper.uniforms.uSize.value;
        writeSlab(kit.camera, paper.mesh, x, y, outOf(amount, behind.x), frame.sheets[i]);
      });
      frame.sheetOnTop = sheets.reduce((top, { behind }, i) => (behind.x < sheets[top].behind.x ? i : top), 0);
      if (!amount) kit.model.sheets.visible = true;
    },
    dispose: () => sheets.forEach(({ paper }) => paper.dispose())
  };
};
