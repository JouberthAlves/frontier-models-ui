import { Group, Matrix4, Mesh, Quaternion, Vector2, Vector3, type BufferGeometry, type IUniform, type Object3D, type Texture } from 'three';
import { clamp01, mix, smooth } from '../lib/math';
import type { LightUniforms } from './lamp';
import { COATS, type Materials, type Skin } from './materials';
import { AXIS, axisOf, BASE, CLAMP, COLUMN, CRANK, CUP, DRAWER, FLOOR, RING, RINGS, WEDGE, WEDGES } from './measures';
import { globeTurn, part, sweepAngle, type Pose } from './pose';
import { fanOf } from './fan';
import { levelOf, reachOf, spreadOf } from './rings';
import * as shapes from './shapes';

const UP = new Vector3(0, 1, 0);
const u = <T>(value: T): IUniform<T> => ({ value });

/** The pieces that every place shares, and where a pose puts them. It also tells the light, so that a piece and its
 *  shadow are always in the same place. */
export function createModel(materials: Materials, light: LightUniforms) {
  const root = new Group();
  const leaning = new Group();
  const globe = new Group();
  const ringsLeaning = new Group();
  const crank = new Group();
  const drawer = new Group();
  const geometries: BufferGeometry[] = [];

  const add = (parent: Object3D, geometry: BufferGeometry, skin: Skin, x = 0, y = 0, z = 0): Mesh => {
    const mesh = materials.mesh(geometry, skin);
    mesh.position.set(x, y, z);
    // The pieces are always in the picture, and the photos are bent on the GPU.
    mesh.frustumCulled = false;
    geometries.push(geometry);
    parent.add(mesh);
    return mesh;
  };

  const focus = u(new Vector2(10, 0));
  const grips = { crank: u(0), drawer: u(0) };
  const paper = { uPaper: u<Texture | null>(null), uAppear: u(0), uFine: u<Texture | null>(null), uFineThere: u(0) };
  const metal = materials.paint(COATS.metal);

  /* ---------- on the table ---------- */
  root.add(leaning, ringsLeaning, crank, drawer);
  add(root, shapes.baseGeometry(), materials.paint(COATS.base));
  add(root, shapes.columnGeometry(), metal);
  const cup = add(root, shapes.cupGeometry(), metal);
  const arm = add(root, shapes.barGeometry(0.034), metal);
  crank.position.set(CRANK.x, 0, CRANK.z);
  add(crank, shapes.bossGeometry(), metal, 0, CRANK.y);
  const bar = add(crank, shapes.barGeometry(CRANK.armRadius), metal, 0, CRANK.y);
  bar.rotation.z = -Math.PI / 2;
  bar.scale.y = CRANK.arm;
  add(crank, shapes.gripGeometry(), materials.paint(COATS.grip, { grip: grips.crank }), CRANK.arm);

  add(drawer, shapes.drawerFrontGeometry(), materials.paint({ ...COATS.drawer, thin: true }, { grip: grips.drawer }));
  const inside = new Group();
  drawer.add(inside);
  add(inside, shapes.trayGeometry(), materials.paint({ ...COATS.metal, thin: true }));
  /** The papers in the drawer: a place that takes them out hides them. */
  const sheets = new Group();
  inside.add(sheets);
  const cream = materials.paint(COATS.paper);
  for (const x of [-0.27, 0.27]) add(sheets, shapes.sheetGeometry(), cream, x, DRAWER.low + 0.075, 0.78);

  /* ---------- on the axis ---------- */
  leaning.add(globe);
  const ball = add(globe, shapes.globeGeometry(), materials.globe(paper));
  const ribs = add(globe, shapes.ribsGeometry(Array.from({ length: WEDGES }, (_, i) => i * WEDGE)), materials.paint(COATS.rib, { swept: true }));
  const caps = [add(globe, shapes.capGeometry(), metal), add(globe, shapes.capGeometry(), metal)];
  caps[1].rotation.x = Math.PI;
  const axisRod = add(leaning, shapes.axisGeometry(), metal);
  const clamp = add(leaning, shapes.clampGeometry(), metal, 0, CLAMP);
  const knob = add(leaning, shapes.knobGeometry(), metal, -0.03, CLAMP);
  knob.rotation.z = Math.PI / 2;

  const rings = Array.from({ length: RINGS }, (_, i) => {
    const group = new Group();
    const grow = u(0);
    ringsLeaning.add(group);
    add(group, shapes.plateGeometry(i), materials.paint(COATS.plate, { grow }));
    const prints = materials.prints(i, focus);
    add(group, shapes.printGeometry(), prints.skin);
    return { group, grow, uniforms: prints.uniforms };
  });

  /* ---------- pose ---------- */
  const spin = new Matrix4();
  const from = new Vector3();
  const to = new Vector3();
  const way = new Vector3();
  const axis = new Vector3();
  const quaternion = new Quaternion();
  const rod = (i: number, a: Vector3, ra: number, b: Vector3, rb: number) => {
    light.uRodA.value[i].set(a.x, a.y, a.z, ra);
    light.uRodB.value[i].set(b.x, b.y, b.z, rb);
  };

  function poseRings(p: Pose) {
    const level = levelOf(p);
    const spread = spreadOf(p);
    const reach = reachOf(p);
    const ringAxis = light.uRingAxis.value.copy(axisOf(p.ringLean));
    ringsLeaning.rotation.set(0, p.ringTurn, p.ringLean, 'ZYX');
    light.uRingTurn.value = p.ringTurn;
    let furthest = 0;
    rings.forEach(({ group, grow }, i) => {
      const { height, stand, tall, fan, grow: more, elected, gone, lifts } = p.rings[i];
      group.position.y = height - RING.y;
      grow.value = more;
      light.uRing.value[i].set(height - level, more, stand, tall);
      light.uRow.value[i].set(elected, gone);
      light.uLifts.value[i].set(...lifts);
      light.uFan.value[i].set(...fanOf(fan));
      furthest = Math.max(furthest, Math.abs(height - level) + stand * tall);
    });
    light.uLap.value = p.lap;
    light.uArc.value.set(...p.arc);
    light.uWhole.value = p.whole;
    light.uRingCentre.value.copy(ringAxis).multiplyScalar(level);
    light.uApart.value = spread;
    light.uReach.value = Math.hypot(reach, furthest) + 0.06;
    // Around the globe they darken it from both sides; far from it, or on the table, they let the room in.
    light.uBand.value = (1 - smooth((Math.abs(level - RING.y) - 0.12) / 0.5)) * (1 - spread);
    light.uHover.value = smooth((level - FLOOR - 0.1) / 0.8);
    return reach;
  }

  return {
    root,
    /** What leans with the axis, and the globe in it. */
    leaning,
    globe,
    ball,
    rings,
    sheets,
    /** `uPaper`: the wedges. `uFine`: the same, for a globe that fills the picture. */
    paper,
    focus,
    grips,
    /** Puts every piece in its place. Returns the radius of the rings. */
    pose(p: Pose): number {
      leaning.rotation.z = p.lean;
      globe.position.y = p.hop;
      globe.rotation.set(p.tilt, globeTurn(p.globe), 0);
      axis.copy(axisOf(p.lean));
      light.uAxis.value.set(0, Math.cos(p.tilt), Math.sin(p.tilt)).applyAxisAngle(way.set(0, 0, 1), p.lean);
      light.uBall.value.copy(axis).multiplyScalar(p.hop);
      light.uPeel.value = p.peel > 0 ? sweepAngle(p.peel) : -10;
      ball.visible = ribs.visible = p.peel < 1;
      crank.rotation.y = -p.crank;
      drawer.position.z = p.drawer * DRAWER.travel;
      inside.visible = p.drawer > 0.001;
      const reach = poseRings(p);

      // The axis goes back into the column by its top end; the collars sink into the paper, the clamp into the column.
      const top = mix(COLUMN.top - 0.05, AXIS.half, p.axis);
      axisRod.scale.y = (top + AXIS.half) / (2 * AXIS.half);
      axisRod.position.y = (top - AXIS.half) / 2;
      for (const cap of caps) {
        cap.scale.setScalar(mix(0.94, 1, part(p.axis, 0.6, 1)));
        cap.visible = p.axis > 0.6;
      }
      clamp.visible = knob.visible = p.axis > 0.02;
      const grown = clamp01(p.cup);
      cup.visible = grown > 0.001;
      cup.scale.set(mix(0.2, 1, grown), 1, mix(0.2, 1, grown));
      cup.position.y = (grown - 1) * (CUP.y - COLUMN.top + 0.06);
      light.uCup.value.set(CUP.y - 0.02 + cup.position.y, (CUP.radius + CUP.rim) * cup.scale.x, grown);

      light.uDrawer.value = p.drawer * DRAWER.travel;
      rod(0, from.copy(axis).multiplyScalar(-AXIS.half), AXIS.radius, to.copy(axis).multiplyScalar(top), AXIS.radius);
      rod(1, from.set(0, BASE.top, 0), COLUMN.bottomRadius, to.set(0, mix(COLUMN.top, CUP.y - 0.1, grown), 0), COLUMN.topRadius);

      // The arm goes from the column to the clamp, wherever the axis leans.
      to.copy(axis).multiplyScalar(CLAMP);
      from.set(0, to.y - 0.02, 0);
      rod(2, from, 0.034, to, 0.05);
      way.subVectors(to, from);
      arm.visible = way.length() > 0.12;
      arm.position.copy(from);
      arm.scale.y = way.length();
      arm.quaternion.copy(quaternion.setFromUnitVectors(UP, way.normalize()));

      spin.makeRotationY(-p.crank).setPosition(CRANK.x, 0, CRANK.z);
      rod(3, from.set(0, CRANK.y, 0).applyMatrix4(spin), 0.045, to.set(CRANK.arm, CRANK.y, 0).applyMatrix4(spin), CRANK.armRadius);
      const { grip, gripLow, gripHigh } = CRANK;
      rod(4, from.set(CRANK.arm, gripLow + grip, 0).applyMatrix4(spin), grip * 0.8, to.set(CRANK.arm, gripHigh - grip, 0).applyMatrix4(spin), grip);
      return reach;
    },
    dispose() {
      geometries.forEach(geometry => geometry.dispose());
    }
  };
}
export type Model = ReturnType<typeof createModel>;
