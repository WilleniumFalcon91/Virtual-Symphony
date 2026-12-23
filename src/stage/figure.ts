import * as THREE from "three";
import { GEO, box } from "./instruments";
import { hairMat, mat, skinMat } from "./materials";
import { mergeStatic } from "./merge";
import { BODY_GEO, GOWN, HAND_GEO, TAILS, TAPER_GEO, buildHumanHead, buildHumanLegs, dressHuman } from "./people";
import { Wings, addTail, buildAnimalHead, costumeFor, currentCast, dressTorso, type Costume, type Species } from "./animals";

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
  /** Upper arms and forearms: tapered sleeves. */
  readonly limbs: THREE.InstancedMesh;
  /** Elbows and shoulders. */
  readonly joints: THREE.InstancedMesh;
  /** Hands with fingers (people). */
  readonly hands: THREE.InstancedMesh;
  /** Round paws (kids mode's animals). */
  readonly paws: THREE.InstancedMesh;
  /** Shirt cuffs at the wrists. */
  readonly cuffs: THREE.InstancedMesh;
  private figures = 0;
  private col = new THREE.Color();
  private pawed: boolean[] = [];

  constructor(capacity: number) {
    const material = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.6, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color("#40404c") });
    this.limbs = new THREE.InstancedMesh(TAPER_GEO, material, capacity * 4);
    this.joints = new THREE.InstancedMesh(GEO.sphere, material, capacity * 4);
    const skin = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
    this.hands = new THREE.InstancedMesh(HAND_GEO, skin, capacity * 2);
    this.paws = new THREE.InstancedMesh(GEO.sphere, skin, capacity * 2);
    this.cuffs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }), capacity * 2);
    for (const m of [this.limbs, this.joints, this.hands, this.paws, this.cuffs]) {
      m.count = 0;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.userData.dynamic = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
  }

  get objects() {
    return [this.limbs, this.joints, this.hands, this.paws, this.cuffs];
  }

  alloc(cloth: THREE.Color, skin: THREE.Color, cuff: THREE.Color, paws: boolean): number {
    const f = this.figures++;
    this.pawed[f] = paws;
    for (let i = 0; i < 4; i++) {
      this.limbs.setColorAt(f * 4 + i, cloth);
      this.joints.setColorAt(f * 4 + i, cloth);
    }
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      this.hands.setColorAt(f * 2 + i, this.col.copy(skin));
      this.paws.setColorAt(f * 2 + i, this.col.copy(skin));
      this.cuffs.setColorAt(f * 2 + i, cuff);
      // Each figure draws either hands or paws; the other stays invisible.
      (paws ? this.hands : this.paws).setMatrixAt(f * 2 + i, hidden);
    }
    this.limbs.count = this.joints.count = this.figures * 4;
    this.hands.count = this.paws.count = this.cuffs.count = this.figures * 2;
    for (const m of this.objects) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    return f;
  }

  /** Which mesh draws this figure's hands. */
  handMesh(slot: number) {
    return this.pawed[slot] ? this.paws : this.hands;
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
  /** What they play ("violin", "conductor", …): picks the animal in kids mode. */
  role?: string;
}

export class Figure {
  readonly root = new THREE.Group();
  /** Torso pivot at the hips; sway rotates this. */
  readonly torso = new THREE.Group();
  readonly head = new THREE.Group();
  /** The chest (body and its tailoring); scale it to show breathing. */
  readonly chest: THREE.Group;
  /** In kids mode, which animal this is (null for a person). */
  readonly species: Species | null;

  readonly shoulderL = new THREE.Vector3();
  readonly shoulderR = new THREE.Vector3();
  readonly upper = 0.32;
  readonly fore = 0.3;

  private pool: LimbPool | null = activePool;
  private slot = -1;
  private armMeshes: THREE.Mesh[] = [];
  private jointMeshes: THREE.Mesh[] = [];
  private handMeshes: THREE.Mesh[] = [];
  private cuffMeshes: THREE.Mesh[] = [];
  /** Animals have round paws; people have hands with fingers. */
  private paws = false;
  private foreDir = new THREE.Vector3();
  private wristAt = new THREE.Vector3();
  private foreQ = new THREE.Quaternion();
  private elbow = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private shoulderWorld = new THREE.Vector3();
  private chestBase: THREE.Vector3;
  /** An owl's wings, drawn along the arms. */
  private wings: Wings | null = null;

  constructor(readonly opts: FigureOptions) {
    const { seed, seated, hipY } = opts;
    // Kids mode: the same body in an animal costume.
    const animal: Costume | null = currentCast() === "animals" ? costumeFor(opts.role, seed) : null;
    this.species = animal?.species ?? null;
    const skin = animal ? animal.fur : skinMat(seed);
    const hands = animal ? animal.paws : skin;
    const hair = hairMat(seed);
    const cloth = animal ? animal.cloth : opts.gown ? GOWN : TAILS;

    this.root.add(this.torso);
    this.torso.position.set(0, hipY, -0.04);

    // Torso: a sculpted silhouette (shoulders, chest, waist, hips); tailcoat or bodice.
    const chest = (this.chest = new THREE.Group());
    const body = new THREE.Mesh(BODY_GEO, cloth);
    body.castShadow = true;
    chest.add(body);
    this.torso.add(chest);
    // Shirt, lapels, bow tie and coat-tails (or neckline); the animals' own outfits.
    // They're part of the chest, so they rise and fall with each breath.
    if (animal) dressTorso(chest, animal, seed, !!opts.gown);
    else dressHuman(chest, skin, seed, !!opts.gown, seated);

    // Neck and head.
    const neck = new THREE.Mesh(TAPER_GEO, skin);
    neck.position.set(0, 0.665, 0.012);
    neck.scale.set(0.043, 0.12, 0.043);
    this.torso.add(neck);
    this.head.position.set(0, 0.78, 0.02);
    this.torso.add(this.head);
    if (animal) buildAnimalHead(this.head, animal, seed);
    else buildHumanHead(this.head, skin, hair, seed, !!opts.gown);

    // Legs (static).
    if (!animal) buildHumanLegs(this.root, hipY, seated, !!opts.gown);
    else if (opts.gown && !seated) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, hipY, 18), cloth);
      skirt.position.set(0, hipY / 2, -0.04);
      this.root.add(skirt);
    } else {
      for (const side of [-1, 1]) {
        const hip = new THREE.Vector3(side * 0.09, hipY, -0.02);
        const knee = seated ? new THREE.Vector3(side * 0.13, hipY + 0.01, 0.4) : new THREE.Vector3(side * 0.1, hipY * 0.5, 0.01);
        const foot = seated ? new THREE.Vector3(side * 0.15, 0.06, 0.48) : new THREE.Vector3(side * 0.1, 0.06, 0.0);
        // Animals: trousers, or a pinafore over bare furry legs.
        const legMat = animal ? (opts.gown ? animal.fur : animal.trousers) : opts.gown ? mat.gown : mat.tails;
        const thigh = new THREE.Mesh(TAPER_GEO, animal && opts.gown ? animal.cloth : legMat);
        placeLimb(thigh, hip, knee, 0.072);
        thigh.castShadow = true;
        const shin = new THREE.Mesh(TAPER_GEO, legMat);
        placeLimb(shin, knee, foot, animal ? 0.052 : 0.058);
        const shoe = animal ? new THREE.Mesh(GEO.sphere, animal.feet) : box(mat.shoe, [foot.x, 0.035, foot.z + 0.05], [0.085, 0.06, 0.24]);
        if (animal) {
          // Soft round paws for feet.
          shoe.position.set(foot.x, 0.04, foot.z + 0.05);
          // (A duck's are wide, flat and webbed.)
          if (animal.species === "duck") shoe.scale.set(0.085, 0.022, 0.12);
          else shoe.scale.set(0.06, 0.045, 0.095);
        }
        this.root.add(thigh, shin, shoe);
      }
    }
    if (animal) addTail(this.root, animal, hipY, seated);
    if (animal?.species === "owl") this.wings = new Wings(this.root, animal);

    // Arms: upper, fore, elbow joint, hand. Updated every frame.
    this.paws = !!animal;
    const cuff = animal ? animal.shirt : mat.shirt;
    if (this.pool) this.slot = this.pool.alloc((cloth as THREE.MeshStandardMaterial).color, (hands as THREE.MeshStandardMaterial).color, (cuff as THREE.MeshStandardMaterial).color, this.paws);
    for (let i = 0; i < 2 && !this.pool; i++) {
      const up = new THREE.Mesh(TAPER_GEO, cloth);
      const fo = new THREE.Mesh(TAPER_GEO, cloth);
      up.castShadow = fo.castShadow = true;
      const j = new THREE.Mesh(GEO.sphere, cloth);
      const sh = new THREE.Mesh(GEO.sphere, cloth);
      const h = new THREE.Mesh(this.paws ? GEO.sphere : HAND_GEO, hands);
      const c = new THREE.Mesh(GEO.cyl, cuff);
      for (const m of [up, fo, j, sh, h, c]) m.userData.dynamic = true;
      this.armMeshes.push(up, fo);
      this.jointMeshes.push(j, sh);
      this.handMeshes.push(h);
      this.cuffMeshes.push(c);
      this.root.add(up, fo, j, sh, h, c);
    }

    // Bake the static parts: head pieces, torso details, legs.
    mergeStatic(this.head);
    this.head.userData.dynamic = true;
    mergeStatic(chest);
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
    this.wings?.update(side, s, this.elbow, this.hand);
    const fd = this.foreDir.subVectors(this.hand, this.elbow).normalize();
    // People: the sleeve stops at the wrist, a cuff shows, and the hand points
    // its fingers along `handDir` (or the forearm). Animals: a round paw, as before.
    const point = handDir ?? fd;
    const wrist = this.wristAt.copy(this.hand).addScaledVector(point, this.paws ? 0 : -0.045);

    const pool = this.pool;
    const world = this.root.matrixWorld;
    // Pooled: compose into world space; otherwise place this figure's own meshes.
    const out = (mesh: THREE.InstancedMesh | null, i: number, own: THREE.Object3D | undefined) => {
      if (pool && mesh) {
        scratch.updateMatrix();
        mesh.setMatrixAt(i, scratchM.multiplyMatrices(world, scratch.matrix));
      } else if (own) {
        own.position.copy(scratch.position);
        own.quaternion.copy(scratch.quaternion);
        own.scale.copy(scratch.scale);
      }
    };
    const slot = this.slot;
    placeLimb(scratch, s, this.elbow, 0.052);
    out(pool?.limbs ?? null, slot * 4 + side * 2, this.armMeshes[side * 2]);
    placeLimb(scratch, this.elbow, wrist, 0.043);
    const foreQ = this.foreQ.copy(scratch.quaternion);
    out(pool?.limbs ?? null, slot * 4 + side * 2 + 1, this.armMeshes[side * 2 + 1]);
    // Elbow and shoulder.
    scratch.quaternion.identity();
    scratch.position.copy(this.elbow);
    scratch.scale.setScalar(0.045);
    out(pool?.joints ?? null, slot * 4 + side * 2, this.jointMeshes[side * 2]);
    // The shoulder joint sits a little inside the torso's outline, rounding it off.
    scratch.position.copy(s).y -= 0.03;
    scratch.scale.set(0.054, 0.044, 0.054);
    out(pool?.joints ?? null, slot * 4 + side * 2 + 1, this.jointMeshes[side * 2 + 1]);
    // Cuff.
    scratch.position.copy(wrist).addScaledVector(fd, -0.004);
    scratch.quaternion.setFromUnitVectors(UP, fd);
    scratch.scale.set(0.037, this.paws ? 0.001 : 0.024, 0.037);
    out(pool?.cuffs ?? null, slot * 2 + side, this.cuffMeshes[side]);
    // Hand.
    scratch.position.copy(this.hand);
    if (this.paws) {
      if (handDir) scratch.quaternion.setFromUnitVectors(Z, handDir);
      else scratch.quaternion.copy(foreQ);
      scratch.scale.set(0.042, 0.03, 0.06);
    } else {
      scratch.quaternion.setFromUnitVectors(Z, point);
      scratch.scale.setScalar(1);
    }
    out(pool ? pool.handMesh(slot) : null, slot * 2 + side, this.handMeshes[side]);
    return this.hand;
  }

}
