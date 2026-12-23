import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GEO } from "./instruments";
import { mat } from "./materials";

/**
 * The human musicians' details: a sculpted torso, a face, a dozen hairstyles,
 * hands with fingers, shoes, tailcoats with satin lapels and coat-tails, and
 * gowns. Everything is still procedural and baked into a few meshes per
 * figure; the skeleton (hips, shoulders, arm lengths) is unchanged, so every
 * motion in musicians.ts works as before.
 *
 * Frames: the torso group's origin is at the hips; the head group's at the
 * centre of the skull. Both face +z.
 */

// --- Shared geometry ----------------------------------------------------------

/** Torso silhouette (radius, height above the hips), turned on a lathe and flattened front-to-back. */
const PROFILE: [number, number][] = [
  [0.0, -0.05],
  [0.135, -0.045],
  [0.15, 0.02],
  [0.148, 0.1],
  [0.134, 0.2], // waist
  [0.143, 0.3],
  [0.162, 0.42], // chest
  [0.176, 0.5],
  [0.184, 0.555],
  [0.178, 0.59], // shoulders, squared to meet the arms
  [0.13, 0.618],
  [0.075, 0.632],
  [0.05, 0.64],
  [0.0, 0.645],
];
export const BODY_GEO = (() => {
  const g = new THREE.LatheGeometry(
    PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    28,
  );
  g.scale(1.2, 1, 0.74);
  g.computeVertexNormals();
  return g;
})();

/** Front of the torso (z) at height y, for laying details on its surface. */
export function bodyFront(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1];
    const [r1, y1] = PROFILE[i];
    if (y <= y1) return (r0 + ((y - y0) / (y1 - y0)) * (r1 - r0)) * 0.74;
  }
  return 0;
}

/** Sleeves and trouser legs: a little narrower at the far end (+y). */
export const TAPER_GEO = new THREE.CylinderGeometry(0.82, 1, 1, 14, 1);
/** Wide-leg trousers: widening toward the far end. */
const FLARE_GEO = new THREE.CylinderGeometry(1.5, 1, 1, 16, 1);

/** A relaxed hand, palm centred on the origin, fingers toward +z, palm down (−y). */
export const HAND_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, p: [number, number, number], s: [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    parts.push(g.clone().applyMatrix4(m));
  };
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  const capsule = new THREE.CapsuleGeometry(1, 1, 3, 8);
  // Palm and back of the hand.
  put(sphere, [0, 0, 0], [0.036, 0.016, 0.042]);
  // Four fingers, gently curled: a straight first segment, the rest bending down.
  const xs = [-0.022, -0.0075, 0.0075, 0.022];
  const lens = [0.03, 0.036, 0.034, 0.027];
  xs.forEach((x, i) => {
    const l = lens[i];
    put(capsule, [x, -0.004, 0.044 + l * 0.35], [0.0072, l * 0.6, 0.0072], [Math.PI / 2 + 0.25, 0, 0]);
    put(capsule, [x, -0.016, 0.044 + l * 0.85], [0.0066, l * 0.45, 0.0066], [Math.PI / 2 + 0.95, 0, 0]);
  });
  // Thumb, along the inner side and forward.
  put(capsule, [0.036, -0.006, 0.012], [0.0085, 0.02, 0.0085], [Math.PI / 2 - 0.15, 0.7, 0]);
  put(capsule, [0.046, -0.012, 0.036], [0.0078, 0.014, 0.0078], [Math.PI / 2 + 0.3, 0.4, 0]);
  // The wrist.
  put(sphere, [0, 0, -0.04], [0.026, 0.02, 0.022]);
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.computeVertexNormals();
  return g;
})();

/** An Oxford shoe: rounded upper, toe cap, a thin sole and heel. Toe toward +z, sole at y = 0. */
const SHOE_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, p: [number, number, number], s: [number, number, number]) => {
    parts.push(g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3(...s))));
  };
  const sphere = new THREE.SphereGeometry(1, 14, 8);
  const box = new THREE.BoxGeometry(1, 1, 1);
  put(sphere, [0, 0.04, 0.02], [0.046, 0.04, 0.11]);
  put(sphere, [0, 0.03, 0.085], [0.042, 0.03, 0.055]);
  put(box, [0, 0.008, 0.03], [0.09, 0.016, 0.25]);
  put(box, [0, 0.016, -0.07], [0.075, 0.03, 0.06]);
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.computeVertexNormals();
  return g;
})();

// --- Materials ------------------------------------------------------------------

/** Concert black with a soft wool sheen, so folds read under the stage lights. */
export const TAILS = new THREE.MeshPhysicalMaterial({ color: "#121216", roughness: 0.62, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color("#4a4a5c") });
const SATIN = new THREE.MeshPhysicalMaterial({ color: "#0b0b0e", roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.3 });
export const GOWN = new THREE.MeshPhysicalMaterial({ color: "#121014", roughness: 0.42, sheen: 0.7, sheenRoughness: 0.35, sheenColor: new THREE.Color("#3e3a44") });
const SHIRT = new THREE.MeshStandardMaterial({ color: "#f6f3ec", roughness: 0.6 });
const STUD = new THREE.MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.3, metalness: 0.4 });
const GOLD = new THREE.MeshStandardMaterial({ color: "#d9b062", metalness: 1, roughness: 0.3 });
const PEARL = new THREE.MeshStandardMaterial({ color: "#f3ece0", roughness: 0.25, metalness: 0.1 });
const EYE = new THREE.MeshStandardMaterial({ color: "#1c140f", roughness: 0.15 });
const FRAME = new THREE.MeshStandardMaterial({ color: "#1d1915", roughness: 0.35, metalness: 0.5 });

const tones = new Map<string, THREE.MeshStandardMaterial>();
/** A skin's shade or tint: lips, eye sockets, ears' shadow. */
function tone(skin: THREE.Material, k: number, red = 0) {
  const base = (skin as THREE.MeshStandardMaterial).color;
  const key = base.getHexString() + k + red;
  let m = tones.get(key);
  if (!m) {
    const c = base.clone().multiplyScalar(k);
    c.r = Math.min(1, c.r + red);
    tones.set(key, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })));
  }
  return m;
}

// --- Builders -------------------------------------------------------------------

/** Small features (eyes, studs, curls) don't need a finely divided sphere. */
const SMALL_SPHERE = new THREE.SphereGeometry(1, 10, 7);
function ball(material: THREE.Material, p: [number, number, number], s: [number, number, number], r?: [number, number, number]) {
  const x = new THREE.Mesh(Math.max(...s) < 0.04 ? SMALL_SPHERE : GEO.sphere, material);
  x.position.set(...p);
  x.scale.set(...s);
  if (r) x.rotation.set(...r);
  x.castShadow = true;
  return x;
}
const capsuleGeo = new THREE.CapsuleGeometry(1, 1, 4, 10);
function rod(material: THREE.Material, p: [number, number, number], radius: number, len: number, r: [number, number, number] = [0, 0, 0]) {
  const x = new THREE.Mesh(capsuleGeo, material);
  x.position.set(...p);
  x.scale.set(radius, len, radius);
  x.rotation.set(...r);
  return x;
}
const coneGeo = new THREE.ConeGeometry(1, 1, 12);
const torusGeo = new THREE.TorusGeometry(1, 0.1, 6, 22);

type Hair = "short" | "parted" | "curly" | "balding" | "swept" | "bob" | "bun" | "ponytail" | "long" | "updo";
const MEN: Hair[] = ["short", "parted", "curly", "balding", "swept", "short", "parted"];
const WOMEN: Hair[] = ["bob", "bun", "ponytail", "long", "updo", "curly", "bun"];

/**
 * Only the big shapes (skin, hair, cloth) cast shadows: eyes, lips, studs and
 * lapels are far too small for theirs to show, and each shadow-casting
 * material costs a second draw call per figure.
 */
function shadowsOnlyFrom(group: THREE.Object3D, ...big: THREE.Material[]) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !big.includes(m.material as THREE.Material)) m.castShadow = false;
  });
}

/** A face and a hairstyle. `gown` players wear the longer styles. */
export function buildHumanHead(head: THREE.Group, skin: THREE.Material, hair: THREE.Material, seed: number, gown: boolean) {
  buildHead(head, skin, hair, seed, gown);
  shadowsOnlyFrom(head, skin, hair);
}

function buildHead(head: THREE.Group, skin: THREE.Material, hair: THREE.Material, seed: number, gown: boolean) {
  const add = (...xs: THREE.Object3D[]) => head.add(...xs);
  const shade = tone(skin, 0.82);
  const lip = tone(skin, 0.78, 0.08);

  // Skull, face and jaw: an egg with a gentle chin, rather than a ball.
  add(ball(skin, [0, 0.018, -0.006], [0.09, 0.098, 0.098]));
  add(ball(skin, [0, -0.028, 0.02], [0.077, 0.084, 0.082]));
  add(ball(skin, [0, -0.083, 0.045], [0.036, 0.03, 0.036]));
  // Nose: bridge and tip.
  const nose = new THREE.Mesh(coneGeo, skin);
  nose.position.set(0, -0.012, 0.098);
  nose.scale.set(0.014, 0.05, 0.016);
  nose.rotation.x = -0.32;
  add(nose);
  add(ball(skin, [0, -0.036, 0.104], [0.015, 0.012, 0.013]));
  // Ears.
  for (const s of [-1, 1]) {
    add(ball(skin, [s * 0.088, -0.008, 0.002], [0.012, 0.028, 0.019], [0, s * 0.35, 0]));
    add(ball(shade, [s * 0.091, -0.008, 0.006], [0.006, 0.018, 0.011], [0, s * 0.35, 0]));
  }
  // Eyes in soft sockets, with brows.
  for (const s of [-1, 1]) {
    add(ball(shade, [s * 0.032, 0.004, 0.083], [0.021, 0.012, 0.01], [0, 0, s * -0.08]));
    add(ball(EYE, [s * 0.032, 0.003, 0.09], [0.012, 0.0065, 0.006], [0, 0, s * -0.08]));
    add(rod(hair, [s * 0.036, 0.024, 0.091], 0.0042, 0.014, [0, s * 0.25, Math.PI / 2 + s * 0.14]));
  }
  // Lips.
  add(ball(lip, [0, -0.056, 0.084], [0.022, 0.006, 0.008]));

  // Hair.
  // (Seeds are small consecutive integers: mix them so neighbours differ.)
  const pick = (gown ? WOMEN : MEN)[(seed * 3 + Math.floor(seed / 7) + 1) % 7];
  const cap = (sy = 0.096, back = 0.104) => add(ball(hair, [0, 0.04, -0.014], [0.099, sy, back]));
  switch (pick) {
    case "short":
      cap(0.09);
      break;
    case "parted": {
      // A side part: the cap tipped a little to one side, fuller over the brow.
      add(ball(hair, [0.004, 0.044, -0.01], [0.1, 0.094, 0.106], [0, 0, -0.08]));
      break;
    }
    case "swept":
      cap(0.098, 0.11);
      add(ball(hair, [0, 0.094, 0.025], [0.085, 0.036, 0.07]));
      break;
    case "balding":
      // A neat grey horseshoe around the back and sides.
      add(ball(hair, [0, 0.005, -0.03], [0.096, 0.058, 0.086]));
      break;
    case "curly":
      cap(0.09);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        const up = 0.3 + (i % 5) * 0.16;
        const d = new THREE.Vector3(Math.cos(a) * (1 - up * 0.5), up, Math.sin(a) * (1 - up * 0.5) - 0.25).normalize();
        if (d.z > 0.55 && d.y < 0.55) continue;
        add(ball(hair, [d.x * 0.1, 0.04 + d.y * 0.092, d.z * 0.1 - 0.012], [0.03, 0.03, 0.03]));
      }
      break;
    case "bob":
      cap(0.1, 0.11);
      for (const s of [-1, 1]) add(ball(hair, [s * 0.076, -0.025, -0.006], [0.034, 0.078, 0.082]));
      add(ball(hair, [0, -0.02, -0.055], [0.094, 0.08, 0.062]));
      break;
    case "bun":
      cap(0.096);
      add(ball(hair, [0, 0.06, -0.105], [0.048, 0.046, 0.042]));
      break;
    case "updo":
      cap(0.1, 0.108);
      add(ball(hair, [0, 0.12, -0.04], [0.055, 0.045, 0.06]));
      break;
    case "ponytail":
      cap(0.096);
      add(ball(hair, [0, 0.03, -0.11], [0.028, 0.026, 0.028]));
      add(rod(hair, [0, -0.06, -0.125], 0.026, 0.13, [0.2, 0, 0]));
      break;
    case "long":
      cap(0.1, 0.11);
      add(ball(hair, [0, -0.08, -0.06], [0.1, 0.15, 0.06]));
      for (const s of [-1, 1]) add(ball(hair, [s * 0.075, -0.05, -0.02], [0.03, 0.11, 0.06]));
      break;
  }
  // Some of the men have beards; some players wear spectacles.
  if (!gown && seed % 4 === 1 && pick !== "curly") {
    add(ball(hair, [0, -0.064, 0.028], [0.078, 0.052, 0.074]));
    add(rod(hair, [0, -0.045, 0.093], 0.007, 0.028, [0, 0, Math.PI / 2]));
    add(ball(lip, [0, -0.058, 0.096], [0.016, 0.005, 0.006]));
  }
  if (seed % 6 === 5) {
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(torusGeo, FRAME);
      rim.position.set(s * 0.032, 0.004, 0.1);
      rim.scale.set(0.02, 0.016, 0.02);
      add(rim);
      add(rod(FRAME, [s * 0.07, 0.006, 0.05], 0.0025, 0.08, [Math.PI / 2, 0, 0]));
    }
    add(rod(FRAME, [0, 0.008, 0.103], 0.0025, 0.008, [0, 0, Math.PI / 2]));
  }
}

/** Tailcoat front (satin lapels, shirt, wing collar, bow tie) or a gown's bodice and neckline. */
export function dressHuman(torso: THREE.Group, skin: THREE.Material, seed: number, gown: boolean, seated: boolean) {
  dress(torso, skin, seed, gown, seated);
  shadowsOnlyFrom(torso, TAILS, GOWN);
}

function dress(torso: THREE.Group, skin: THREE.Material, seed: number, gown: boolean, seated: boolean) {
  const add = (...xs: THREE.Object3D[]) => torso.add(...xs);
  if (gown) {
    // A scooped neckline showing collarbones, and sometimes pearls or a fine gold chain.
    add(ball(skin, [0, 0.575, 0.05], [0.12, 0.062, 0.07]));
    if (seed % 3 !== 2) {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.004, 6, 32, Math.PI), seed % 3 ? PEARL : GOLD);
      chain.position.set(0, 0.595, 0.065);
      chain.rotation.set(Math.PI / 2 + 0.55, 0, Math.PI);
      add(chain);
    }
    // A seam at the waist.
    const belt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 28), SATIN);
    belt.position.set(0, 0.2, 0);
    belt.scale.set(0.162, 0.1, 0.1);
    belt.rotation.x = Math.PI / 2;
    add(belt);
    return;
  }
  // Shirt front: a white V, cut to the chest's curve, with three studs.
  add(onChest([[-0.055, 0.615], [0.055, 0.615], [0.014, 0.3], [-0.014, 0.3]], SHIRT, 0.002));
  for (let i = 0; i < 3; i++) add(ball(STUD, [0, 0.54 - i * 0.06, bodyFront(0.54 - i * 0.06) + 0.005], [0.0055, 0.0055, 0.003]));
  // Wing collar around the neck.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.035, 16, 1, true), SHIRT);
  collar.position.set(0, 0.63, 0.012);
  collar.material.side = THREE.DoubleSide;
  add(collar);
  // Peaked satin lapels either side of the shirt, from the collar down to the coat's fastening.
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [
      [0.056, 0.618],
      [0.1, 0.6],
      [0.128, 0.52],
      [0.1, 0.505],
      [0.112, 0.47],
      [0.05, 0.33],
      [0.016, 0.305],
      [0.052, 0.45],
    ];
    add(onChest(pts.map(([x, y]) => [s * x, y] as [number, number]), SATIN, 0.004));
  }
  // Bow tie.
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(coneGeo, SATIN);
    w.position.set(s * 0.026, 0.612, 0.074);
    w.scale.set(0.02, 0.046, 0.01);
    w.rotation.z = (s * Math.PI) / 2;
    add(w);
  }
  add(ball(SATIN, [0, 0.612, 0.077], [0.011, 0.011, 0.009]));
  // Front buttons below the lapels.
  for (const s of [-1, 1]) add(ball(SATIN, [s * 0.05, 0.23, bodyFront(0.23) + 0.004], [0.01, 0.01, 0.005]));
  // Coat-tails: two long tapered panels down the back, split up the middle.
  // Seated players' tails fall over the back of the chair seat.
  const len = seated ? 0.28 : 0.55;
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(coneGeo, TAILS);
    tail.position.set(s * 0.055, 0.2 - len / 2, -bodyFront(0.2) - 0.01 - (seated ? 0.05 : 0));
    tail.scale.set(0.06, len, 0.018);
    tail.rotation.set(seated ? -0.35 : -0.06, 0, Math.PI + s * 0.06);
    tail.castShadow = true;
    add(tail);
  }
}

/** Legs, shoes and (in a gown) the skirt; in the root frame (facing +z, floor at y = 0). */
export function buildHumanLegs(root: THREE.Object3D, hipY: number, seated: boolean, gown: boolean) {
  const cloth = gown ? GOWN : TAILS;
  if (gown && !seated) {
    // A floor-length skirt from the waist.
    const g = new THREE.LatheGeometry(
      [
        [0.0, 0.0],
        [0.3, 0.0],
        [0.29, 0.04],
        [0.24, hipY * 0.45],
        [0.18, hipY * 0.85],
        [0.15, hipY + 0.12],
        [0.13, hipY + 0.2],
        [0.0, hipY + 0.21],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      28,
    );
    g.scale(1.1, 1, 0.82);
    const skirt = new THREE.Mesh(g, cloth);
    skirt.position.set(0, 0, -0.04);
    skirt.castShadow = true;
    root.add(skirt);
    return;
  }
  for (const side of [-1, 1]) {
    const hip = new THREE.Vector3(side * 0.09, hipY, -0.02);
    const knee = seated ? new THREE.Vector3(side * 0.12, hipY + 0.015, 0.4) : new THREE.Vector3(side * 0.1, hipY * 0.52, 0.02);
    const ankle = seated ? new THREE.Vector3(side * 0.14, 0.1, 0.46) : new THREE.Vector3(side * 0.1, 0.1, 0.0);
    const thigh = new THREE.Mesh(TAPER_GEO, cloth);
    placeLeg(thigh, hip, knee, 0.078);
    const kneeCap = ball(cloth, [knee.x, knee.y, knee.z], [0.058, 0.058, 0.058]);
    // Seated players in gowns wear flowing wide-leg trousers, flaring to the floor.
    const wide = gown && seated;
    const shin = new THREE.Mesh(wide ? FLARE_GEO : TAPER_GEO, cloth);
    placeLeg(shin, knee, wide ? new THREE.Vector3(ankle.x, 0.04, ankle.z) : ankle, wide ? 0.066 : 0.058);
    const shoe = new THREE.Mesh(SHOE_GEO, mat.shoe);
    shoe.position.set(ankle.x, 0, ankle.z + 0.03);
    shoe.rotation.y = side * 0.08;
    shoe.castShadow = true;
    root.add(thigh, kneeCap, shin, shoe);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
function placeLeg(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  tmp.subVectors(b, a);
  const len = tmp.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len || 1));
  mesh.scale.set(radius, len, radius);
  mesh.castShadow = true;
}

/**
 * A cut piece of cloth (a polygon in the torso's x–y plane) laid onto the
 * front of the torso as a fine grid, so it follows the chest's curve:
 * lapels, shirt fronts. Each row spans the polygon's width at that height.
 */
function onChest(points: [number, number][], material: THREE.Material, lift: number) {
  const ys = points.map((p) => p[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const ROWS = 18;
  const COLS = 6;
  const span = (y: number): [number, number] => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      if ((y < Math.min(ay, by)) || (y > Math.max(ay, by)) || ay === by) continue;
      const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    return lo <= hi ? [lo, hi] : [0, 0];
  };
  const pos: number[] = [];
  for (let r = 0; r <= ROWS; r++) {
    const y = y0 + ((y1 - y0) * Math.min(r, ROWS - 0.001)) / ROWS + (r === ROWS ? 0.001 * (y1 - y0) / ROWS : 0);
    const [lo, hi] = span(Math.min(y, y1 - 1e-5));
    for (let c = 0; c <= COLS; c++) {
      const x = lo + ((hi - lo) * c) / COLS;
      // The torso's cross-section is an ellipse: fall back toward the sides.
      const front = bodyFront(y);
      const halfW = (front / 0.74) * 1.2;
      const k = Math.min(0.98, Math.abs(x) / halfW);
      pos.push(x, y, front * Math.sqrt(1 - k * k) + lift);
    }
  }
  const index: number[] = [];
  const w = COLS + 1;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const a = r * w + c;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}
