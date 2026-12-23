import { Group, Matrix4, Mesh, Quaternion, Vector2, Vector3, type BufferGeometry, type IUniform, type Material, type Object3D, type Texture } from 'three';
import type { LightUniforms } from './lamp';
import { COATS, type Materials } from './materials';
import { AXIS, axisOf, BASE, CLAMP, COLUMN, CRANK, DRAWER, FIRST_WEDGE, RING, RINGS, WEDGE, WEDGES } from './measures';
import * as shapes from './shapes';

/** Where every piece is: whoever moves the model writes here, and the model puts it in the scene. */
export interface Pose {
  /** Lean of the axis, around z. */
  lean: number;
  /** Turn of the globe around its axis. 0: the first wedge looks at the front. */
  globe: number;
  /** Photo in front, 0 to 40 and beyond. */
  lap: number;
  crank: number;
  /** All the rings, along the axis. */
  lift: number;
  /** Each ring by itself, along the axis: the one under the pointer comes up a little. */
  raised: number[];
  /** 0 closed, 1 open. */
  drawer: number;
}

const UP = new Vector3(0, 1, 0);
const middleOf = (wedge: number) => (wedge + 0.5) * WEDGE - Math.PI;
/** Turn of the globe that brings a wedge to the front. */
export const turnTo = (wedge: number) => (FIRST_WEDGE - wedge) * WEDGE;
/** Where the middle of the front wedge looks, in radians from the front of the model: almost at the camera. */
const FRONT = -0.84;
/** Rotation of the globe in its frame. */
export const globeTurn = (pose: Pose) => pose.globe + FRONT - middleOf(FIRST_WEDGE);
/** Which wedge is in front. */
export const frontWedge = (pose: Pose) => wedgeAt(FRONT - globeTurn(pose));
/** Middle of a wedge, as an angle from the front of the model. */
export const wedgeAngle = (pose: Pose, wedge: number) => globeTurn(pose) + middleOf(wedge);
export const wedgeAt = (longitude: number) => ((Math.floor((longitude + Math.PI) / WEDGE) % WEDGES) + WEDGES) % WEDGES;

export function createModel(materials: Materials, light: LightUniforms, paper: IUniform<Texture | null>) {
  const root = new Group();
  const leaning = new Group();
  const globe = new Group();
  const crank = new Group();
  const drawer = new Group();
  const geometries: BufferGeometry[] = [];
  const own: Mesh[] = [];

  const add = (parent: Object3D, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    // The pieces are always in the picture, and the photos are bent on the GPU.
    mesh.frustumCulled = false;
    geometries.push(geometry);
    own.push(mesh);
    parent.add(mesh);
    return mesh;
  };

  const appear = { value: 0 };
  const focus = { value: new Vector2(10, 0) };
  const lap = { value: 0 };
  const grips = { crank: { value: 0 }, drawer: { value: 0 } };
  const metal = materials.paint(COATS.metal);

  /* ---------- on the table ---------- */
  root.add(leaning, crank, drawer);
  add(root, shapes.baseGeometry(), materials.paint(COATS.base));
  add(root, shapes.columnGeometry(), metal);
  const arm = add(root, shapes.barGeometry(0.034), metal);
  crank.position.set(CRANK.x, 0, CRANK.z);
  add(crank, shapes.bossGeometry(), metal, 0, CRANK.y);
  const bar = add(crank, shapes.barGeometry(CRANK.armRadius), metal, 0, CRANK.y);
  bar.rotation.z = -Math.PI / 2;
  bar.scale.y = CRANK.arm;
  add(crank, shapes.gripGeometry(), materials.paint(COATS.grip, grips.crank), CRANK.arm);

  add(drawer, shapes.drawerFrontGeometry(), materials.paint({ ...COATS.drawer, thin: true }, grips.drawer));
  const inside = new Group();
  drawer.add(inside);
  add(inside, shapes.trayGeometry(), materials.paint({ ...COATS.metal, thin: true }));
  const sheets = materials.paint(COATS.paper);
  for (const x of [-0.27, 0.27]) add(inside, shapes.sheetGeometry(), sheets, x, DRAWER.low + 0.075, 0.78);

  /* ---------- on the axis ---------- */
  leaning.add(globe);
  add(globe, shapes.globeGeometry(), materials.globe(paper, appear));
  const rib = materials.paint(COATS.rib);
  add(globe, shapes.ribsGeometry(), rib);
  add(globe, shapes.capGeometry(), metal);
  add(globe, shapes.capGeometry(), metal).rotation.x = Math.PI;
  add(leaning, shapes.axisGeometry(), metal);
  add(leaning, shapes.clampGeometry(), metal, 0, CLAMP);
  const knob = add(leaning, shapes.knobGeometry(), metal, -0.03, CLAMP);
  knob.rotation.z = Math.PI / 2;

  const plate = materials.paint(COATS.plate);
  const rings = Array.from({ length: RINGS }, (_, i) => {
    const group = new Group();
    leaning.add(group);
    add(group, shapes.plateGeometry(i), plate);
    const prints = materials.prints(i, lap, focus);
    add(group, shapes.printGeometry(), prints.material);
    return { group, uniforms: prints.uniforms };
  });

  /* ---------- pose ---------- */
  const spin = new Matrix4();
  const from = new Vector3();
  const to = new Vector3();
  const way = new Vector3();
  const quaternion = new Quaternion();
  const rod = (i: number, a: Vector3, ra: number, b: Vector3, rb: number) => {
    light.uRodA.value[i].set(a.x, a.y, a.z, ra);
    light.uRodB.value[i].set(b.x, b.y, b.z, rb);
  };

  return {
    root,
    leaning,
    rings,
    appear,
    focus,
    grips,
    pose(p: Pose) {
      const axis = light.uRingAxis.value.copy(axisOf(p.lean));
      leaning.rotation.z = p.lean;
      globe.rotation.y = globeTurn(p);
      crank.rotation.y = -p.crank;
      drawer.position.z = p.drawer * DRAWER.travel;
      inside.visible = p.drawer > 0.001;
      lap.value = p.lap;
      rings.forEach(({ group }, i) => {
        group.position.y = p.lift + p.raised[i];
      });

      light.uRingCentre.value.copy(axis).multiplyScalar(RING.y + p.lift);
      light.uDrawer.value = p.drawer * DRAWER.travel;
      rod(0, from.copy(axis).multiplyScalar(-AXIS.half), AXIS.radius, to.copy(axis).multiplyScalar(AXIS.half), AXIS.radius);
      rod(1, from.set(0, BASE.top, 0), COLUMN.bottomRadius, to.set(0, COLUMN.top, 0), COLUMN.topRadius);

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
    },
    dispose() {
      geometries.forEach(geometry => geometry.dispose());
    }
  };
}
export type Model = ReturnType<typeof createModel>;
