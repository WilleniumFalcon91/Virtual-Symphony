import * as THREE from "three";
import { GEO, box } from "./instruments";
import { hairMat, mat, skinMat } from "./materials";
import { mergeStatic } from "./merge";

/**
 * A stylised, formally dressed performer built from primitives, posed by
 * code. Arms are two-bone chains solved with analytic IK each frame, so a
 * musician's hands can be placed exactly where the music needs them.
 *
 * Local frame: the performer faces +z, +y is up, their left hand is +x.
 */

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/** Stretch a unit cylinder between two points. */
export function placeLimb(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  tmp.subVectors(b, a);
  const len = tmp.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len || 1));
  mesh.scale.set(radius, len, radius);
}

/**
 * Two-bone IK. Writes the elbow into `elbow` and the reachable hand position
 * into `hand` (pulled in if the target is out of reach).
 */
export function solveArm(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  upper: number,
  fore: number,
  pole: THREE.Vector3,
  elbow: THREE.Vector3,
  hand: THREE.Vector3,
) {
  const d = tmp.subVectors(target, shoulder);
  let len = d.length();
  const dir = d.divideScalar(len || 1);
  len = THREE.MathUtils.clamp(len, Math.abs(upper - fore) + 1e-3, upper + fore - 1e-3);
  const x = (upper * upper - fore * fore + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, upper * upper - x * x));
  const p = tmp2.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  elbow.copy(shoulder).addScaledVector(dir, x).addScaledVector(p, h);
  hand.copy(shoulder).addScaledVector(dir, len);
}

/**
 * Arms for every performer, drawn as three instanced meshes (upper/fore
 * limbs, elbows, hands) instead of eight meshes per musician. Figures built
 * while a pool is active write their arm transforms into it each frame.
 */
export class LimbPool {
  readonly limbs: THREE.InstancedMesh;
  readonly joints: THREE.InstancedMesh;
  readonly hands: THREE.InstancedMesh;
  private figures = 0;
  private col = new THREE.Color();

  constructor(capacity: number) {
    const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55 });
    this.limbs = new THREE.InstancedMesh(GEO.cyl, material, capacity * 4);
    this.joints = new THREE.InstancedMesh(GEO.sphere, material, capacity * 2);
    this.hands = new THREE.InstancedMesh(GEO.sphere, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.65 }), capacity * 2);
    for (const m of [this.limbs, this.joints, this.hands]) {
      m.count = 0;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.userData.dynamic = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
  }

  get objects() {
    return [this.limbs, this.joints, this.hands];
  }

  alloc(cloth: THREE.Color, skin: THREE.Color): number {
    const f = this.figures++;
    for (let i = 0; i < 4; i++) this.limbs.setColorAt(f * 4 + i, cloth);
    for (let i = 0; i < 2; i++) {
      this.joints.setColorAt(f * 2 + i, cloth);
      this.hands.setColorAt(f * 2 + i, this.col.copy(skin));
    }
    this.limbs.count = this.figures * 4;
    this.joints.count = this.hands.count = this.figures * 2;
    for (const m of this.objects) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    return f;
  }

  flush() {
    for (const m of this.objects) m.instanceMatrix.needsUpdate = true;
  }
}

let activePool: LimbPool | null = null;
/** Build figures inside `fn` with their arms drawn from `pool`. */
export function withLimbPool<T>(pool: LimbPool, fn: () => T): T {
  activePool = pool;
  try {
    return fn();
  } finally {
    activePool = null;
  }
}

const scratch = new THREE.Object3D();
const scratchM = new THREE.Matrix4();

export interface FigureOptions {
  seed: number;
  seated: boolean;
  /** Hip height (seated on a chair ≈ 0.5, standing ≈ 0.95). */
  hipY: number;
  /** Concert black for everyone; some players in gowns. */
  gown?: boolean;
}

export class Figure {
  readonly root = new THREE.Group();
  /** Torso pivot at the hips; sway rotates this. */
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  /** The chest mesh; scale it to show breathing. */
  readonly chest: THREE.Mesh;

  readonly shoulderL = new THREE.Vector3();
  readonly shoulderR = new THREE.Vector3();
  readonly upper = 0.32;
  readonly fore = 0.3;

  private pool: LimbPool | null = activePool;
  private slot = -1;
  private armMeshes: THREE.Mesh[] = [];
  private jointMeshes: THREE.Mesh[] = [];
  private handMeshes: THREE.Mesh[] = [];
  private elbow = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private shoulderWorld = new THREE.Vector3();
  private chestBase: THREE.Vector3;

  constructor(readonly opts: FigureOptions) {
    const { seed, seated, hipY } = opts;
    const skin = skinMat(seed);
    const hair = hairMat(seed);
    const cloth = opts.gown ? mat.gown : mat.tails;

    this.root.add(this.torso);
    this.torso.position.set(0, hipY, -0.04);

    // Torso: tapered capsule, tailcoat or gown bodice.
    const chest = (this.chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.36, 6, 14), cloth));
    chest.position.set(0, 0.34, 0);
    chest.scale.set(1.22, 1, 0.78);
    chest.castShadow = true;
    this.torso.add(chest);
    // Shirt front and bow tie (or neckline).
    this.torso.add(box(mat.shirt, [0, 0.47, 0.105], [0.11, 0.2, 0.02]));
    if (!opts.gown) this.torso.add(box(mat.tails, [0, 0.57, 0.12], [0.07, 0.025, 0.02]));
    else this.torso.add(box(skin, [0, 0.56, 0.1], [0.12, 0.06, 0.02]));

    // Neck and head.
    const neck = new THREE.Mesh(GEO.cyl, skin);
    neck.position.set(0, 0.64, 0.01);
    neck.scale.set(0.045, 0.1, 0.045);
    this.torso.add(neck);
    this.head.position.set(0, 0.78, 0.02);
    this.torso.add(this.head);
    const face = new THREE.Mesh(GEO.sphere, skin);
    face.scale.set(0.095, 0.115, 0.105);
    face.castShadow = true;
    this.head.add(face);
    const hairCap = new THREE.Mesh(GEO.sphere, hair);
    const long = seed % 3 === 0;
    hairCap.position.set(0, 0.03, -0.018);
    hairCap.scale.set(0.106, long ? 0.12 : 0.106, 0.11);
    this.head.add(hairCap);
    if (long) {
      const bun = new THREE.Mesh(GEO.sphere, hair);
      bun.position.set(0, 0.03, -0.1);
      bun.scale.setScalar(0.045);
      this.head.add(bun);
    }

    // Legs (static).
    if (opts.gown && !seated) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, hipY, 18), cloth);
      skirt.position.set(0, hipY / 2, -0.04);
      this.root.add(skirt);
    } else {
      for (const side of [-1, 1]) {
        const hip = new THREE.Vector3(side * 0.09, hipY, -0.02);
        const knee = seated ? new THREE.Vector3(side * 0.13, hipY + 0.01, 0.4) : new THREE.Vector3(side * 0.1, hipY * 0.5, 0.01);
        const foot = seated ? new THREE.Vector3(side * 0.15, 0.06, 0.48) : new THREE.Vector3(side * 0.1, 0.06, 0.0);
        const thigh = new THREE.Mesh(GEO.cyl, opts.gown ? mat.gown : mat.tails);
        placeLimb(thigh, hip, knee, 0.072);
        thigh.castShadow = true;
        const shin = new THREE.Mesh(GEO.cyl, opts.gown ? mat.gown : mat.tails);
        placeLimb(shin, knee, foot, 0.058);
        const shoe = box(mat.shoe, [foot.x, 0.035, foot.z + 0.05], [0.085, 0.06, 0.24]);
        this.root.add(thigh, shin, shoe);
      }
    }

    // Arms: upper, fore, elbow joint, hand. Updated every frame.
    if (this.pool) this.slot = this.pool.alloc((cloth as THREE.MeshStandardMaterial).color, (skin as THREE.MeshStandardMaterial).color);
    for (let i = 0; i < 2 && !this.pool; i++) {
      const up = new THREE.Mesh(GEO.cyl, cloth);
      const fo = new THREE.Mesh(GEO.cyl, cloth);
      up.castShadow = fo.castShadow = true;
      const j = new THREE.Mesh(GEO.sphere, cloth);
      j.scale.setScalar(0.047);
      const h = new THREE.Mesh(GEO.sphere, skin);
      h.scale.set(0.042, 0.03, 0.06);
      for (const m of [up, fo, j, h]) m.userData.dynamic = true;
      this.armMeshes.push(up, fo);
      this.jointMeshes.push(j);
      this.handMeshes.push(h);
      this.root.add(up, fo, j, h);
    }

    // Bake the static parts: head pieces, torso details, legs.
    mergeStatic(this.head);
    this.head.userData.dynamic = true;
    chest.userData.dynamic = true;
    mergeStatic(this.torso);
    this.torso.userData.dynamic = true;
    mergeStatic(this.root);

    this.chestBase = chest.scale.clone();
    this.shoulderL.set(0.2, hipY + 0.6, -0.03);
    this.shoulderR.set(-0.2, hipY + 0.6, -0.03);
  }

  /** Fill the chest: 0 = resting, 1 = a full breath in. */
  breathe(amount: number) {
    const b = this.chestBase;
    this.chest.scale.set(b.x * (1 + amount * 0.05), b.y * (1 + amount * 0.03), b.z * (1 + amount * 0.07));
  }

  /** Shoulder position after torso sway, in root space. */
  private shoulder(side: 0 | 1, out: THREE.Vector3) {
    const s = side === 0 ? this.shoulderL : this.shoulderR;
    out.copy(s);
    out.y -= this.torso.position.y;
    out.z -= this.torso.position.z;
    out.applyEuler(this.torso.rotation);
    out.y += this.torso.position.y;
    out.z += this.torso.position.z;
    return out;
  }

  /**
   * Reach a hand toward `target` (root space). `pole` says where the elbow points.
   * Returns where the hand actually ended up.
   */
  reach(side: 0 | 1, target: THREE.Vector3, pole: THREE.Vector3, handDir?: THREE.Vector3): THREE.Vector3 {
    const s = this.shoulder(side, this.shoulderWorld);
    solveArm(s, target, this.upper, this.fore, pole, this.elbow, this.hand);
    if (this.pool) {
      const pool = this.pool;
      const world = this.root.matrixWorld;
      const put = (mesh: THREE.InstancedMesh, i: number) => {
        scratch.updateMatrix();
        mesh.setMatrixAt(i, scratchM.multiplyMatrices(world, scratch.matrix));
      };
      placeLimb(scratch, s, this.elbow, 0.05);
      put(pool.limbs, this.slot * 4 + side * 2);
      placeLimb(scratch, this.elbow, this.hand, 0.042);
      const foreQ = scratch.quaternion.clone();
      put(pool.limbs, this.slot * 4 + side * 2 + 1);
      scratch.position.copy(this.elbow);
      scratch.quaternion.identity();
      scratch.scale.setScalar(0.047);
      put(pool.joints, this.slot * 2 + side);
      scratch.position.copy(this.hand);
      if (handDir) scratch.quaternion.setFromUnitVectors(Z, handDir);
      else scratch.quaternion.copy(foreQ);
      scratch.scale.set(0.042, 0.03, 0.06);
      put(pool.hands, this.slot * 2 + side);
      return this.hand;
    }
    const [up, fo] = [this.armMeshes[side * 2], this.armMeshes[side * 2 + 1]];
    placeLimb(up, s, this.elbow, 0.05);
    placeLimb(fo, this.elbow, this.hand, 0.042);
    this.jointMeshes[side].position.copy(this.elbow);
    const h = this.handMeshes[side];
    h.position.copy(this.hand);
    if (handDir) h.quaternion.setFromUnitVectors(Z, handDir);
    else h.quaternion.copy(fo.quaternion);
    return this.hand;
  }
}
