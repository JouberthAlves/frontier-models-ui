import { Group, Quaternion, Vector3 } from 'three';
import { olderRuns, type Run } from '../../data/archive';
import { largeThumbSrc, thumbSrc } from '../../data/assets';
import { clamp, mix, RAD, smooth } from '../../lib/math';
import type { Grip } from '../hand';
import { FLOOR, RINGS_OUTER } from '../measures';
import { hitPaper } from '../pick';
import { part } from '../pose';
import { writeSlab } from '../report';
import { focalOf, standOf, windowOf, type Shot } from '../shots';
import type { Layout } from '../types';
import { leads } from './leads';
import type { PlaceMaker } from './place';
import { ASTRAY, GROUPS, headOf, layTable, MARGIN, scatter, SHAPES, TURN, type Deal, type Held } from './table';

/** How high over the table a paper is, in units of the studio: at rest, for it is never quite flat, under the pointer, moved by the hand, and picked. */
const HIGH = { rest: 0.034, over: 0.15, moved: 0.22, picked: 0.62 };
/** How soft their shadow gets with the height: prints of this size show the whole window, not only the lamp. */
const SOFT = 5;
/** The light on what lies flat and, for the same cream, on what is in the hand; and its paper: whiter than the margin of a
 *  photo of a lap. */
const BRIGHT = { flat: 1.36, hand: 1.16 };
const WHITE = 1.15;
/** From where they are dealt, to the right of their place. */
const FAR = 4.5;

/** The camera goes right over the table: the model on one side and, across its shadow, the old runs as prints on paper. */
export const archive: PlaceMaker = kit => {
  const root = new Group();
  const prints = GROUPS.flatMap((benchmark, group) =>
    olderRuns.flatMap((run, index) => (run.benchmark === benchmark ? [{ run, index, group }] : [])).map(({ run, index }, n) => {
      const paper = kit.paper();
      paper.uniforms.uGloss.value = 0.7;
      paper.uniforms.uCream.value.multiplyScalar(WHITE);
      root.add(paper.mesh);
      return { run, index, group, n, paper, over: kit.spring(0, 11), picked: kit.spring(0, 6), x: kit.spring(0, 6), z: kit.spring(0, 6), moved: kit.spring(0, 11) };
    })
  );
  type Print = (typeof prints)[number];
  const byIndex = new Map(prints.map(print => [print.index, print]));
  /** The part of the table in the picture, where not all of it fits: in between while the table slides. */
  const slide = kit.spring(0, 7);

  // Measured on the page while this is the place; on the way out they leave from where they were.
  let deal: Deal = { groups: [], pitch: 0, parts: 1 };
  let held: Held[] = [];
  let bare: Held = { x: 0, y: 0, w: 1, h: 1, picture: 0, side: 0 };
  /** px of the page over the foot of the model, and px per unit of the studio on the table. */
  let foot = { x: 0, y: 0, scale: 75 };
  let page = { width: 1, height: 1 };

  function measure(layout: Layout) {
    const { width, height } = layout;
    page = { width, height };
    const laid = layTable(layout, windowOf(layout), { focal: focalOf(height), floor: FLOOR, reach: RINGS_OUTER });
    ({ deal, held, bare, foot } = laid);
    slide.target = Math.min(slide.target, deal.parts - 1);
  }

  const shot = (): Shot => ({ az: 0, el: Math.PI / 2, target: new Vector3(0, FLOOR, 0), x: foot.x - slide.x * deal.pitch, y: foot.y, scale: foot.scale });

  const handOf = (run: Run, group: number) => run.thumb ? held[group] : bare;

  const from = new Vector3();
  const to = new Vector3();
  const [flat, lying] = [new Quaternion(), new Quaternion()];
  flat.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
  const own = (index: number): Print | undefined => byIndex.get(index);

  /** Prints in the hand, or on their way back: on the table the small file has all the px that show. */
  const large = new Set<Print>();
  function sharpen(print: Print) {
    if (!print.run.thumb || large.has(print)) return;
    large.add(print);
    const { uTurn } = print.paper.uniforms;
    void kit.pictures.load(largeThumbSrc(print.run.id), texture => {
      if (!large.has(print) || print.paper.uniforms.uNext.value) return;
      uTurn.value = 0;
      print.paper.next(texture);
      kit.show({
        get value() {
          return large.has(print) ? uTurn.value : 1;
        },
        set value(much) {
          if (large.has(print)) uTurn.value = much;
        }
      });
    });
  }
  function soften(print: Print) {
    if (!large.delete(print)) return;
    print.paper.next(null);
    print.paper.uniforms.uTurn.value = 0;
    if (largeThumbSrc(print.run.id) !== thumbSrc(print.run.id)) kit.pictures.release(largeThumbSrc(print.run.id));
  }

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
  /** Where the table goes on past the window, the hand on a paper takes all of it along. */
  function push(x0: number): Grip {
    const start = slide.x;
    const last = deal.parts - 1;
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
      // Only pointed at: the files may come, but on the GPU they are as heavy as all the rest.
      if (kit.view.place !== 'archive') return olderRuns.forEach(run => run.thumb && kit.pictures.expect(thumbSrc(run.id)));
      await Promise.all(
        prints.map(({ run, paper }) => run.thumb && kit.pictures.load(thumbSrc(run.id), texture => {
          paper.picture(texture);
          kit.show(paper.uniforms.uAppear);
        }))
      );
    },
    update(view, before) {
      measure(kit.layout);
      for (const print of prints) {
        print.picked.target = print.run.key === view.older ? 1 : 0;
        if (print.picked.target) sharpen(print);
      }
      if (!before) slide.x = slide.target;
    },
    leave() {
      for (const { over } of prints) over.target = 0;
    },
    slide(part) {
      slide.target = clamp(part, 0, deal.parts - 1);
    },
    // They are dealt on the table while the camera goes up.
    arrange(amount) {
      const stand = standOf(shot(), page);
      kit.light.uPlateSoft.value = mix(1, SOFT, amount);
      for (const print of large) if (!print.picked.target && print.picked.x < 0.02) soften(print);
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
        // The ink stands under the picture or, in a low window, beside it.
        const picture = run.thumb ? grown(spot.w * (1 - 2 * MARGIN), hand.picture) : w;
        const m = run.thumb ? grown(spot.w * MARGIN, hand.side ? (hand.side - hand.picture) / 2 : hand.w * MARGIN) : 0;
        paper.size(w, h, [m, m, w - m - picture, h - m - picture / SHAPES[benchmark]]);
        const turn = mix(scatter(index, 1) * TURN.table, scatter(index, 4) * TURN.hand, near) - 9 * (1 - down);
        paper.mesh.quaternion.copy(lying.copy(flat));
        paper.mesh.rotateZ(turn * RAD);
        // The sides curl up a little.
        paper.uniforms.uBend.value = -(0.09 + 0.05 * scatter(index, 2)) * mix(1, 0.6, near);
        paper.plate.strength = down;
        // In the hand it is over everything: the model throws no shadow on it.
        paper.uniforms.uNear.value = near;
        paper.uniforms.uBright.value = mix(BRIGHT.flat, BRIGHT.hand, near);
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
      const group = deal.groups.find(({ last }) => Math.round(slide.x) <= last);
      const among = group && x > deal.groups[0].title.x - 12 && y > group.papers[0].y - 12 && y < group.end + 12;
      if (deal.pitch && target.kind === 'table' && among) return push(x);
      const print = target.kind === 'older' && own(target.index);
      if (!print) return null;
      return deal.pitch && !print.picked.target ? push(x) : carry(print, x, y);
    },
    write(frame, amount) {
      if (!amount) {
        kit.light.uPlateSoft.value = 1;
        // Together their pictures take as much of the GPU as all the rest.
        large.forEach(soften);
        for (const { run, paper } of prints) {
          paper.picture(null);
          paper.uniforms.uAppear.value = 0;
          kit.pictures.release(thumbSrc(run.id));
        }
      }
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
        print.part = deal.groups[group].parts[n];
        Object.assign(print.small, { w: spot.w, h: spot.h });
        const { w, h, picture, side } = hand;
        Object.assign(print.large, { w, h, picture, side });
      });
      frame.olderOnTop = top;
      deal.groups.forEach((own, k) => {
        const pile = frame.piles[k];
        const { x, there } = headOf(own, deal, slide.x);
        // On the table, wherever the camera is.
        Object.assign(pile.title, kit.camera.project(from.set((x - foot.x) / foot.scale, FLOOR, (own.title.y - foot.y) / foot.scale)));
        Object.assign(pile.end, kit.camera.project(from.set((x - foot.x) / foot.scale, FLOOR, (own.end - foot.y) / foot.scale)));
        Object.assign(pile, { first: own.first, there });
      });
      frame.pitch = deal.pitch;
      frame.parts = deal.parts;
      frame.part = slide.x;
    },
    dispose: () => prints.forEach(({ paper }) => paper.dispose())
  };
};
