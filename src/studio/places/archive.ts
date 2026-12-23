import { Group, Quaternion, Vector3 } from 'three';
import { olderRuns, type Benchmark, type Run } from '../../data/archive';
import { thumbSrc } from '../../data/assets';
import { clamp, mix, RAD, smooth } from '../../lib/math';
import type { Grip } from '../hand';
import { FLOOR, RINGS_OUTER } from '../measures';
import { hitPaper } from '../pick';
import { part } from '../pose';
import { writeSlab } from '../report';
import { focalOf, standOf, windowOf, type Shot } from '../shots';
import type { Layout, Rect } from '../types';
import { leads } from './leads';
import type { PlaceMaker } from './place';
import { dealTable, heldIn, MARGIN, SHAPES, slipIn, type Deal } from './table';

const GROUPS: Benchmark[] = ['racing', 'orbitarium'];
/** How high over the table a paper is, in units of the studio: at rest, for it is never quite flat, under the pointer, moved by the hand, and picked. */
const HIGH = { rest: 0.034, over: 0.15, moved: 0.22, picked: 0.62 };
/** How soft their shadow gets with the height: prints of this size show the whole window, not only the lamp. */
const SOFT = 5;
/** px of the page. A picture has 960 px: larger than this it would look soft. */
const LARGEST: Record<Benchmark, number> = { racing: 700, orbitarium: 560 };
/** The same for a slip: a run without a picture is only its name on a piece of paper. */
const SLIP = 380;
/** Degrees a paper is turned on the table, to either side, and in the hand, and how far from its place in the row it
 *  fell: shares of its width. */
const TURN = { table: 3.4, hand: 0.7 };
const ASTRAY = { aside: 0.03, along: 0.022 };
/** The light on what lies flat, and its paper: whiter than the margin of a photo in the hand. */
const BRIGHT = 1.36;
const WHITE = 1.15;
/** From where they are dealt, to the right of their place. */
const FAR = 4.5;
/** Repeatable, so the table looks the same on every visit. */
const scatter = (i: number, k: number) => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
};

/** The camera goes right over the table: the model on one side and, across its shadow, the old runs as prints on paper. */
export const archive: PlaceMaker = kit => {
  const root = new Group();
  const prints = GROUPS.flatMap((benchmark, group) =>
    olderRuns.flatMap((run, index) => (run.benchmark === benchmark ? [{ run, index, group }] : [])).map(({ run, index }, n) => {
      const paper = kit.paper();
      paper.uniforms.uGloss.value = 0.7;
      paper.uniforms.uBright.value = BRIGHT;
      paper.uniforms.uCream.value.multiplyScalar(WHITE);
      root.add(paper.mesh);
      return { run, index, group, n, paper, over: kit.spring(0, 11), picked: kit.spring(0, 6), x: kit.spring(0, 6), z: kit.spring(0, 6), moved: kit.spring(0, 11) };
    })
  );
  type Print = (typeof prints)[number];
  const byIndex = new Map(prints.map(print => [print.index, print]));
  /** The group in the picture, where they do not fit together: 0 to 1 and in between while the table slides. */
  const slide = kit.spring(0, 7);

  // Measured on the page while this is the place; on the way out they leave from where they were.
  let deal: Deal = { groups: [], pitch: 0 };
  let held: Rect[] = [];
  let bare: Rect = { x: 0, y: 0, w: 1, h: 1 };
  /** px of the page over the foot of the model, and px per unit of the studio on the table. */
  let foot = { x: 0, y: 0, scale: 75 };
  let page = { width: 1, height: 1 };

  function measure(layout: Layout) {
    const { width, height, column } = layout;
    page = { width, height };
    const free = windowOf(layout);
    const beside = free.x > 0.08 * width;
    const u = Math.min(width / 100, height / 54);
    const edge = beside ? column.x : Math.max(0.036 * width, 14);
    const left = beside ? free.x + 2.2 * u : edge;
    const top = free.y + (beside ? 1.5 * u : 4);
    const room = { unit: u, x: left, y: top, w: width - edge - left, h: free.y + free.h - top - (beside ? Math.max(1.8 * u, 8) : 6) };
    deal = dealTable(room, GROUPS.map((benchmark, k) => {
      const own = prints.filter(({ group }) => group === k);
      const slips = own.filter(({ run }) => !run.thumb).length;
      return { benchmark, prints: own.length - slips, slips };
    }), !beside);
    const hand = beside ? { x: room.x, y: room.y + 0.02 * room.h, w: room.w, h: 0.96 * room.h } : { x: 12, y: free.y + 8, w: width - 24, h: free.h - 16 };
    held = GROUPS.map(benchmark => heldIn(hand, benchmark, LARGEST[benchmark]));
    bare = slipIn(hand, SLIP);
    if (!deal.pitch) slide.target = 0;

    // The rings are closer to the lens than the table: larger, and pushed away from the middle of the page.
    const focal = focalOf(height);
    const wide = beside ? Math.min(free.x - column.x, column.y - free.y - 3 * u) : 0.95 * width;
    const scale = wide / (2 * RINGS_OUTER + (-FLOOR * wide) / focal);
    const nearer = 1 / (1 + (FLOOR * scale) / focal);
    const middle = beside ? { x: column.x + (free.x - column.x) / 2, y: free.y + Math.max(1.2 * u + wide / 2, 0.47 * (column.y - free.y)) } : { x: -wide / 2 - 5, y: free.y + 0.42 * free.h };
    foot = { x: width / 2 + (middle.x - width / 2) / nearer, y: height / 2 + (middle.y - height / 2) / nearer, scale };
  }

  const shot = (): Shot => ({ az: 0, el: Math.PI / 2, target: new Vector3(0, FLOOR, 0), x: foot.x - slide.x * deal.pitch, y: foot.y, scale: foot.scale });

  const handOf = (run: Run, group: number) => run.thumb ? held[group] : bare;

  const from = new Vector3();
  const to = new Vector3();
  const [flat, lying] = [new Quaternion(), new Quaternion()];
  flat.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  const own = (index: number): Print | undefined => byIndex.get(index);

  /** The hand carries a paper over the table; let go, it glides back to its place. */
  function carry(print: Print, x0: number, y0: number): Grip {
    const start = { x: print.x.x, z: print.z.x };
    print.x.speed = print.z.speed = 16;
    print.moved.target = 1;
    return {
      piece: 'print',
      move(x, y) {
        print.x.target = start.x + (x - x0) / foot.scale;
        print.z.target = start.z + (y - y0) / foot.scale;
      },
      drop() {
        print.x.speed = print.z.speed = 5;
        print.x.target = print.z.target = print.moved.target = 0;
      }
    };
  }
  /** Where the groups lie side by side, the hand on a paper takes the whole table along. */
  function push(x0: number): Grip {
    const start = slide.x;
    const last = GROUPS.length - 1;
    slide.speed = 16;
    return {
      piece: 'print',
      move(x) {
        const at = start - (x - x0) / deal.pitch;
        // Past the ends it goes on, but harder and harder.
        slide.target = clamp(at, 0, last) + (at - clamp(at, 0, last)) * 0.25;
      },
      drop() {
        slide.speed = 7;
        slide.target = clamp(Math.round(slide.x + slide.v * 0.22), 0, last);
      }
    };
  }

  return {
    root,
    shot,
    async prepare() {
      await Promise.all(
        prints.map(({ run, paper }) => run.thumb && kit.pictures.load(thumbSrc(run.id), texture => {
          paper.picture(texture);
          kit.show(paper.uniforms.uAppear);
        }))
      );
    },
    update(view, before) {
      measure(kit.layout);
      for (const print of prints) print.picked.target = print.run.key === view.older ? 1 : 0;
      if (!before) slide.x = slide.target;
    },
    leave() {
      for (const { over } of prints) over.target = 0;
    },
    slide(group) {
      if (deal.pitch) slide.target = clamp(group, 0, GROUPS.length - 1);
    },
    // They are dealt on the table while the camera goes up.
    arrange(amount) {
      const stand = standOf(shot(), page);
      kit.light.uPlateSoft.value = mix(1, SOFT, amount);
      if (!deal.groups.length) return;
      prints.forEach(({ run, index, group, n, paper, over, picked, moved, x, z }, i) => {
        const { benchmark, papers } = deal.groups[group];
        const spot = papers[n];
        const late = (0.4 * i) / prints.length;
        const down = part(amount, 0.05 + late, 0.6 + late);
        const up = picked.x;
        const small = 1 / foot.scale;

        const [astray, along] = [scatter(index, 5) * ASTRAY.aside * spot.w, scatter(index, 6) * ASTRAY.along * spot.w];
        from.set((spot.x + spot.w / 2 + astray - foot.x) * small, 0, (spot.y + spot.h / 2 + along - foot.y) * small);
        // First it leaves the table, then it comes: it goes over the others, never through them.
        const high = HIGH.rest + HIGH.over * over.x + HIGH.moved * moved.x + HIGH.picked * smooth(up * 1.7);
        const hand = handOf(run, group);
        const depth = stand.distance - high;
        stand.at(hand.x + hand.w / 2, hand.y + hand.h / 2, depth, to);
        const [position, near] = [paper.mesh.position, smooth(up)];
        position.set(mix(from.x, to.x, near) + x.x + FAR * (1 - down), FLOOR + high + 0.5 * (1 - down), mix(from.z, to.z, near) + z.x);

        const large = depth / stand.focal;
        const grown = (from: number, to: number) => from * small * ((to * large) / (from * small)) ** near;
        const [w, h] = [grown(spot.w, hand.w), grown(spot.h, hand.h)];
        const m = w * MARGIN;
        paper.size(w, h, [m, m, m, h - m - (w - 2 * m) / SHAPES[benchmark]]);
        const turn = mix(scatter(index, 1) * TURN.table, scatter(index, 4) * TURN.hand, near) - 9 * (1 - down);
        paper.mesh.quaternion.copy(lying.copy(flat));
        paper.mesh.rotateZ(turn * RAD);
        // The sides curl up a little.
        paper.uniforms.uBend.value = -(0.09 + 0.05 * scatter(index, 2)) * mix(1, 0.6, near);
        paper.plate.strength = down;
      });
    },
    pick(eye, ray, offer) {
      prints.forEach(({ index, paper }) => {
        const { x, y } = paper.uniforms.uSize.value;
        offer(hitPaper(paper.mesh, x, y, eye, ray), () => ({ kind: 'older', index }));
      });
    },
    point(target) {
      for (const { index, over } of prints) over.target = target?.kind === 'older' && target.index === index ? 1 : 0;
    },
    click(target) {
      const other = target.kind === 'older' && olderRuns[target.index].key !== kit.view.older;
      if (target.kind === 'older' && other) kit.emit({ type: 'older', older: target.index });
      else if (kit.view.older) kit.emit({ type: 'older', older: null });
      else leads(kit, target);
    },
    grab(target, x, y) {
      // Among the papers the whole table slides; the bare part of it moves the light, as everywhere.
      const group = deal.groups[Math.round(slide.x)];
      if (deal.pitch && target.kind === 'table' && group && y > group.papers[0].y - 12 && y < group.end + 12) return push(x);
      const print = target.kind === 'older' && own(target.index);
      if (!print) return null;
      return deal.pitch && !print.picked.target ? push(x) : carry(print, x, y);
    },
    write(frame, amount) {
      if (!amount) kit.light.uPlateSoft.value = 1;
      let top = -1;
      let most = 0.001;
      prints.forEach(({ run, index, group, n, paper, picked, moved }, i) => {
        const { x, y } = paper.uniforms.uSize.value;
        const late = (0.4 * i) / prints.length;
        writeSlab(kit.camera, paper.mesh, x, y, part(amount, 0.05 + late, 0.6 + late), frame.older[index]);
        const print = frame.older[index];
        print.near = smooth(picked.x);
        const high = 4 * picked.x + moved.x;
        if (high > most) [top, most] = [index, high];
        const [spot, hand] = [deal.groups[group]?.papers[n], handOf(run, group)];
        if (!spot) return;
        Object.assign(print.small, { w: spot.w, h: spot.h });
        Object.assign(print.large, { w: hand.w, h: hand.h });
      });
      frame.olderOnTop = top;
      deal.groups.forEach(({ title, end }, k) => {
        const pile = frame.piles[k];
        // On the table, wherever the camera is.
        Object.assign(pile.title, kit.camera.project(from.set((title.x - foot.x) / foot.scale, FLOOR, (title.y - foot.y) / foot.scale)));
        Object.assign(pile.end, kit.camera.project(from.set((title.x - foot.x) / foot.scale, FLOOR, (end - foot.y) / foot.scale)));
      });
      frame.pitch = deal.pitch;
      frame.part = slide.x;
    },
    dispose: () => prints.forEach(({ paper }) => paper.dispose())
  };
};
