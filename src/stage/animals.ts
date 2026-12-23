import * as THREE from "three";
import { GEO } from "./instruments";

/**
 * Kids mode: the orchestra as a storybook menagerie. Each musician keeps the
 * same skeleton, arms and playing motions; only the costume changes: a
 * soft round animal head, fur paws and feet, a tail, and old-fashioned
 * clothes in a gentle, faded palette (waistcoats, pinafores, bow ties).
 *
 * Species follow the section, like a picture-book orchestra: bunnies and
 * mice on violins, cats on violas, bears on the low strings and brass,
 * foxes on horns, and a dignified old badger with spectacles on the podium.
 */

export type Cast = "people" | "animals";

let active: Cast = "people";
/** The cast figures are being built for. */
export const currentCast = () => active;
/** Build figures inside `fn` in the given cast. */
export function withCast<T>(cast: Cast, fn: () => T): T {
  const was = active;
  active = cast;
  try {
    return fn();
  } finally {
    active = was;
  }
}

export type Species = "bunny" | "mouse" | "cat" | "fox" | "bear" | "badger" | "hedgehog" | "squirrel" | "frog" | "duck" | "raccoon" | "owl";

/** Which animal plays which part. `seed` varies a section a little. */
export function speciesFor(role: string | undefined, seed: number): Species {
  switch (role) {
    case "violin":
      return seed % 5 === 2 ? "mouse" : seed % 5 === 4 ? "frog" : seed % 7 === 3 ? "fox" : "bunny";
    case "viola":
      return seed % 3 === 1 ? "fox" : "cat";
    case "cello":
      return seed % 3 === 1 ? "frog" : "bear";
    case "contrabass":
    case "tuba":
      return "bear";
    case "trombone":
      return seed % 2 ? "fox" : "bear";
    case "flute":
      return "duck";
    case "harpsichord":
      // The keyboard virtuoso: nimble hands, a tuxedo of his own.
      return "raccoon";
    case "oboe":
      return "hedgehog";
    case "clarinet":
      return "squirrel";
    case "bassoon":
      return "badger";
    case "conductor":
      // A great horned owl: silent sweeping wings, a fierce yellow stare, strict about tempo.
      return "owl";
    case "horn":
      return "fox";
    case "trumpet":
      return "duck";
    case "timpani":
      return "frog";
    default:
      return "bunny";
  }
}

// --- Materials (cached, so each colour merges into one mesh per figure) ----

const cache = new Map<string, THREE.MeshStandardMaterial>();
function m(color: string, roughness = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const key = color + roughness + JSON.stringify(extra);
  let x = cache.get(key);
  if (!x) cache.set(key, (x = new THREE.MeshStandardMaterial({ color, roughness, ...extra })));
  return x;
}

const EYE = new THREE.MeshStandardMaterial({ color: "#120c09", roughness: 0.12, metalness: 0.1 });
const GLINT = new THREE.MeshBasicMaterial({ color: "#ffffff" });
/** A great horned owl's fierce yellow iris, faintly lit so the stare carries. */
const IRIS = new THREE.MeshStandardMaterial({ color: "#ffcc1f", emissive: "#d99400", emissiveIntensity: 0.7, roughness: 0.2 });
const NOSE = new THREE.MeshStandardMaterial({ color: "#2a1a14", roughness: 0.3 });
const PINK = m("#e7a9a0", 0.8);
const BLUSH = new THREE.MeshStandardMaterial({ color: "#f08f86", roughness: 1, transparent: true, opacity: 0.45, depthWrite: false });
const BRASS_RIM = m("#c9a04c", 0.3, { metalness: 0.9 });
const LENS = new THREE.MeshStandardMaterial({ color: "#dfe8ec", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.25, depthWrite: false });

interface Coat {
  fur: string[];
  /** Muzzle, belly and inner-ear colour. */
  light: string;
}
const COATS: Record<Species, Coat> = {
  bunny: { fur: ["#efe6d8", "#c9b9a4", "#a98f74", "#f6f1ea", "#8e7f74"], light: "#fbf6ee" },
  mouse: { fur: ["#b9aca0", "#a08a74", "#cdbfae"], light: "#efe4d8" },
  cat: { fur: ["#d9904f", "#7f7a76", "#3b3532", "#e7d3b6", "#b5763f"], light: "#f6eadb" },
  fox: { fur: ["#c8662e", "#b9562a", "#d27a3e"], light: "#f7eee2" },
  bear: { fur: ["#7a5236", "#5e3e2a", "#94683f", "#4a3427"], light: "#c9a27c" },
  badger: { fur: ["#8b8580", "#9a948d"], light: "#f2efe8" },
  hedgehog: { fur: ["#a9805a", "#93704f"], light: "#efd9bd" },
  // Frogs: leafy greens, a creamy throat.
  frog: { fur: ["#7c9c56", "#6a8b4a", "#8fa860", "#5f7f47"], light: "#e9e4b6" },
  // Ducks: white farmyard ducks and yellow ducklings; `light` is the bill and feet.
  duck: { fur: ["#f4f0e6", "#ecd27a", "#f6f2ea", "#e8cc6c"], light: "#e3953a" },
  raccoon: { fur: ["#8c8781"], light: "#ece8e1" },
  // Great horned owl: mottled brown, a tawny face and a white throat.
  owl: { fur: ["#6e5038"], light: "#efe6d6" },
  squirrel: { fur: ["#b4582c", "#a65029", "#8e5a3a"], light: "#f1dfc6" },
};

/** Faded storybook cloth: sage, rust, mustard, dusty blue, plum, moss, rose. */
const CLOTH = ["#7d8f6c", "#a4553a", "#c49a3e", "#5f7891", "#7a4f63", "#566b4a", "#b97b74", "#3f4e62", "#8a6a45"];
const SHIRT = ["#f3ecdf", "#efe3cf", "#f6f0e6"];
/** Trousers and skirts: browns, navy, cream, charcoal. */
const TROUSERS = ["#5a4a3e", "#3f4e62", "#e3d6bd", "#3b3734", "#7a6650", "#4f5a45"];

export interface Costume {
  species: Species;
  fur: THREE.MeshStandardMaterial;
  light: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  trousers: THREE.MeshStandardMaterial;
  shirt: THREE.MeshStandardMaterial;
  /** The neckwear's colour: bow tie or Peter Pan collar ribbon. */
  tie: THREE.MeshStandardMaterial;
  /** Paws, or a duck's orange webbed feet. */
  feet: THREE.MeshStandardMaterial;
  /** Hands: fur, except a raccoon's little dark ones. */
  paws: THREE.MeshStandardMaterial;
}

export function costumeFor(role: string | undefined, seed: number): Costume {
  const species = speciesFor(role, seed);
  const coat = COATS[species];
  const pick = <T,>(xs: T[], k: number) => xs[((k % xs.length) + xs.length) % xs.length];
  const tux = species === "raccoon";
  const cloth = role === "conductor" ? "#2f3a4f" : tux ? "#16151a" : pick(CLOTH, seed * 7 + 3);
  const fur = m(pick(coat.fur, seed * 3 + 1));
  return {
    species,
    fur,
    feet: species === "duck" ? m(coat.light, 0.6) : species === "raccoon" ? m("#2a2522", 0.7) : species === "owl" ? m("#c9b08a", 0.8) : fur,
    paws: species === "raccoon" ? m("#2a2522", 0.7) : species === "owl" ? m("#cdb592", 0.8) : fur,
    light: m(coat.light),
    cloth: m(cloth, 0.8),
    trousers: m(role === "conductor" ? "#2a2a30" : tux ? "#16151a" : pick(TROUSERS, seed * 11 + 2), 0.8),
    shirt: m(tux ? "#fbfaf7" : pick(SHIRT, seed), 0.85),
    tie: m(role === "conductor" ? "#8e1424" : tux ? "#0b0a0c" : pick(CLOTH, seed * 5 + 1), 0.6),
  };
}

// --- Builders ---------------------------------------------------------------

function ball(material: THREE.Material, p: [number, number, number], s: [number, number, number], rot?: [number, number, number]) {
  const x = new THREE.Mesh(GEO.sphere, material);
  x.position.set(...p);
  x.scale.set(...s);
  if (rot) x.rotation.set(...rot);
  x.castShadow = true;
  return x;
}

const coneGeo = new THREE.ConeGeometry(1, 1, 10);
function cone(material: THREE.Material, p: [number, number, number], s: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  const x = new THREE.Mesh(coneGeo, material);
  x.position.set(...p);
  x.scale.set(...s);
  x.rotation.set(...rot);
  x.castShadow = true;
  return x;
}

const capsuleGeo = new THREE.CapsuleGeometry(1, 1, 4, 10);
function capsule(material: THREE.Material, p: [number, number, number], r: number, len: number, rot: [number, number, number] = [0, 0, 0], flat = 1) {
  const x = new THREE.Mesh(capsuleGeo, material);
  x.position.set(...p);
  x.scale.set(r, len, r * flat);
  x.rotation.set(...rot);
  x.castShadow = true;
  return x;
}

const torusGeo = new THREE.TorusGeometry(1, 0.12, 6, 20);

/**
 * An animal head in `head`'s frame (origin at the centre of the skull,
 * facing +z). Big-eyed and round, the way picture-book animals are.
 */
export function buildAnimalHead(head: THREE.Group, c: Costume, seed: number) {
  const { species, fur, light } = c;
  const g = new THREE.Group();
  // Storybook proportions: a larger head on the same body.
  const big = species === "bear" ? 1.42 : species === "mouse" ? 1.22 : 1.3;
  g.scale.setScalar(big);
  g.position.y = 0.025;
  head.add(g);

  const add = (...xs: THREE.Object3D[]) => g.add(...xs);

  // Skull and cheeks.
  const skull: Record<Species, [number, number, number]> = {
    bunny: [0.098, 0.1, 0.095],
    mouse: [0.092, 0.09, 0.094],
    cat: [0.104, 0.094, 0.094],
    fox: [0.1, 0.092, 0.094],
    bear: [0.108, 0.1, 0.1],
    badger: [0.1, 0.094, 0.1],
    hedgehog: [0.098, 0.094, 0.096],
    squirrel: [0.096, 0.094, 0.094],
    frog: [0.118, 0.078, 0.1],
    duck: [0.094, 0.098, 0.094],
    raccoon: [0.104, 0.092, 0.096],
    owl: [0.108, 0.104, 0.1],
  };
  add(ball(fur, [0, 0, 0], skull[species]));

  // Muzzle: short and round, long and pointed for foxes, mice and hedgehogs.
  const pointed = species === "fox" || species === "mouse" || species === "hedgehog" || species === "raccoon";
  const muzzleMat = species === "raccoon" || species === "badger" || species === "fox" || species === "cat" || species === "bunny" || species === "mouse" ? light : species === "bear" ? light : fur;
  if (species === "owl") {
    // Two round tawny facial discs, each rimmed in dark brown.
    const tawny = m("#c27a43");
    const rim = m("#2e211a");
    for (const s of [-1, 1]) {
      add(ball(rim, [s * 0.04, 0.008, 0.06], [0.054, 0.056, 0.045], [0, s * 0.35, 0]));
      add(ball(tawny, [s * 0.038, 0.008, 0.07], [0.047, 0.049, 0.042], [0, s * 0.35, 0]));
      // The white "V" brows, lying flat on the face, sweeping up from the beak.
      add(ball(light, [s * 0.024, 0.043, 0.104], [0.03, 0.009, 0.006], [-0.35, s * 0.3, -s * 0.62]));
      // Ear tufts: the "horns", a soft fan of three feathers flaring up and out.
      const tuft = new THREE.Group();
      tuft.position.set(s * 0.056, 0.07, 0.03);
      tuft.rotation.set(-0.2, 0, -s * 0.5);
      for (let k = 0; k < 3; k++) {
        const f = ball(k === 1 ? rim : fur, [s * (k - 1) * 0.011, 0.034 - Math.abs(k - 1) * 0.008, 0], [0.012, 0.042 - Math.abs(k - 1) * 0.01, 0.007], [0, 0, -s * (k - 1) * 0.3]);
        tuft.add(f);
      }
      add(tuft);
    }
    // A white throat patch below the face.
    add(ball(light, [0, -0.082, 0.05], [0.04, 0.02, 0.026]));
    // Mottling on the crown and nape.
    const fleck = m("#3d2c20");
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4 + 0.3;
      const d = new THREE.Vector3(Math.cos(a) * 0.8, 0.35 + (i % 4) * 0.18, Math.sin(a) * 0.8 - 0.45).normalize();
      if (d.z > 0.3) continue;
      const f = ball(fleck, [d.x * 0.107, d.y * 0.103, d.z * 0.099], [0.014, 0.008, 0.003]);
      f.lookAt(new THREE.Vector3(d.x, d.y, d.z));
      add(f);
    }
    // A dark hooked beak.
    add(cone(m("#3a3230", 0.4), [0, -0.012, 0.114], [0.011, 0.032, 0.011], [Math.PI + 0.35, 0, 0]));
  } else if (species === "frog") {
    // A pale throat and a wide, contented smile.
    add(ball(light, [0, -0.04, 0.03], [0.095, 0.045, 0.075]));
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0045, 6, 24, Math.PI * 0.7), m("#3a2a20", 0.6));
    smile.position.set(0, -0.012, 0.088);
    smile.rotation.set(0.25, 0, Math.PI + Math.PI * 0.15);
    add(smile);
    for (const s of [-1, 1]) add(ball(NOSE, [s * 0.012, 0.008, 0.099], [0.004, 0.003, 0.003]));
  } else if (species === "duck") {
    // A broad, flat, rounded bill.
    add(ball(light, [0, -0.028, 0.098], [0.052, 0.017, 0.058], [-0.12, 0, 0]));
    add(ball(light, [0, -0.04, 0.09], [0.044, 0.012, 0.048], [-0.12, 0, 0]));
  } else if (pointed) {
    add(cone(muzzleMat, [0, -0.028, 0.105], [0.05, 0.1, 0.044], [Math.PI / 2 + 0.12, 0, 0]));
    add(ball(NOSE, [0, -0.036, 0.152], [0.016, 0.014, 0.014]));
  } else {
    const w = species === "bear" ? 0.058 : 0.048;
    add(ball(muzzleMat, [-0.018, -0.035, 0.07], [w * 0.62, w * 0.55, w * 0.6]));
    add(ball(muzzleMat, [0.018, -0.035, 0.07], [w * 0.62, w * 0.55, w * 0.6]));
    if (species === "bear") add(ball(muzzleMat, [0, -0.03, 0.08], [0.045, 0.034, 0.04]));
    const pinkNose = species === "bunny" || species === "cat";
    add(ball(pinkNose ? PINK : NOSE, [0, -0.012, 0.1 + (species === "bear" ? 0.012 : 0)], pinkNose ? [0.013, 0.009, 0.009] : [0.02, 0.014, 0.014]));
  }

  // Eyes: dark, glossy and set wide, each with a tiny highlight.
  const eyeY = pointed ? 0.012 : 0.016;
  const frog = species === "frog";
  for (const s of [-1, 1]) {
    if (frog) {
      // Round eyes sitting up on top of the head.
      add(ball(fur, [s * 0.05, 0.062, 0.045], [0.036, 0.034, 0.034]));
      add(ball(EYE, [s * 0.052, 0.068, 0.074], [0.016, 0.019, 0.01]));
      add(ball(GLINT, [s * 0.052 + 0.005, 0.075, 0.083], [0.004, 0.004, 0.002]));
    } else {
      // A raccoon's eyes sit on its mask; an owl's are huge and yellow, set in its discs.
      const owl = species === "owl";
      const z = species === "raccoon" ? 0.1 : owl ? 0.108 : 0.082;
      const x = owl ? 0.037 : 0.043;
      if (owl) add(ball(IRIS, [s * x, eyeY, z - 0.004], [0.024, 0.024, 0.011]));
      add(ball(EYE, [s * x, eyeY, z], owl ? [0.012, 0.013, 0.009] : [0.014, 0.017, 0.01]));
      add(ball(GLINT, [s * x + 0.005, eyeY + 0.007, z + 0.01], [0.004, 0.004, 0.002]));
    }
    // Rosy cheeks (the owl is far too serious).
    if (species !== "owl") add(ball(BLUSH, [s * 0.062, -0.022, 0.068], [0.018, 0.011, 0.006], [0, s * 0.6, 0]));
  }

  // Ears.
  switch (species) {
    case "bunny": {
      // Long ears, one sometimes flopped.
      const flop = seed % 4 === 1;
      for (const s of [-1, 1]) {
        const lean = flop && s === 1 ? 1.2 : 0.16;
        const e = new THREE.Group();
        e.position.set(s * 0.04, 0.075, -0.01);
        e.rotation.set(-0.12, 0, -s * lean);
        e.add(capsule(fur, [0, 0.085, 0], 0.026, 0.12, [0, 0, 0], 0.55));
        e.add(capsule(PINK, [0, 0.085, 0.009], 0.015, 0.1, [0, 0, 0], 0.3));
        add(e);
      }
      break;
    }
    case "mouse":
      for (const s of [-1, 1]) {
        add(ball(fur, [s * 0.075, 0.07, -0.01], [0.055, 0.055, 0.014], [0, s * 0.35, 0]));
        add(ball(PINK, [s * 0.074, 0.07, -0.0], [0.04, 0.04, 0.006], [0, s * 0.35, 0]));
      }
      break;
    case "cat":
    case "fox":
    case "squirrel": {
      const tall = species === "fox" ? 0.085 : species === "squirrel" ? 0.07 : 0.06;
      for (const s of [-1, 1]) {
        add(cone(fur, [s * 0.058, 0.082, -0.012], [0.034, tall, 0.016], [0, 0, -s * 0.32]));
        add(cone(species === "fox" ? m("#2b201b") : PINK, [s * 0.06, 0.085, -0.002], [0.018, tall * 0.7, 0.006], [0, 0, -s * 0.32]));
        if (species === "squirrel") add(cone(fur, [s * 0.072, 0.13, -0.012], [0.008, 0.03, 0.008], [0, 0, -s * 0.4]));
      }
      if (species === "fox") {
        // White cheeks.
        for (const s of [-1, 1]) add(ball(light, [s * 0.05, -0.03, 0.05], [0.04, 0.035, 0.04]));
      }
      break;
    }
    case "raccoon":
      // Rounded ears with pale rims.
      for (const s of [-1, 1]) {
        add(ball(light, [s * 0.066, 0.08, -0.016], [0.032, 0.036, 0.012], [0, 0, -s * 0.3]));
        add(ball(fur, [s * 0.066, 0.079, -0.01], [0.025, 0.029, 0.012], [0, 0, -s * 0.3]));
      }
      break;
    case "bear":
    case "badger":
    case "hedgehog": {
      const r = species === "bear" ? 0.034 : 0.022;
      for (const s of [-1, 1]) {
        add(ball(fur, [s * 0.075, 0.075, -0.01], [r, r, r * 0.6]));
        add(ball(species === "bear" ? light : m("#2b2420"), [s * 0.075, 0.075, -0.0], [r * 0.6, r * 0.6, r * 0.3]));
      }
      break;
    }
  }

  // Markings.
  if (species === "raccoon") {
    // The bandit mask, with white brows above it and white cheeks below.
    const mask = m("#262120", 0.75);
    for (const s of [-1, 1]) {
      add(ball(mask, [s * 0.042, eyeY - 0.002, 0.074], [0.034, 0.024, 0.03], [0, s * 0.35, s * 0.12]));
      add(ball(light, [s * 0.04, eyeY + 0.032, 0.076], [0.026, 0.011, 0.02], [0, s * 0.3, -s * 0.15]));
      add(ball(light, [s * 0.05, -0.034, 0.062], [0.034, 0.026, 0.032]));
    }
    add(ball(mask, [0, eyeY + 0.004, 0.088], [0.012, 0.016, 0.012]));
  }
  if (species === "duck") {
    // A little curl of feathers on the crown.
    for (let i = 0; i < 3; i++) add(cone(fur, [(i - 1) * 0.012, 0.1 + (i === 1 ? 0.008 : 0), 0.01 - i * 0.004], [0.01, 0.04, 0.008], [-0.5, 0, (1 - i) * 0.35]));
  }
  if (species === "badger") {
    // A white face, and two dark stripes from beside the nose, over each eye, back to the ears.
    add(ball(light, [0, -0.008, 0.032], [0.08, 0.082, 0.072]));
    const stripe = m("#1d1a19");
    const [rx, ry, rz] = skull.badger;
    const from = new THREE.Vector3(0.3, -0.05, 1);
    const to = new THREE.Vector3(0.62, 0.85, -0.2);
    const N = 22;
    for (const s of [-1, 1]) {
      for (let i = 0; i <= N; i++) {
        const d = from.clone().lerp(to, i / N).normalize();
        d.x *= s;
        // On the face mask in front, on the skull behind.
        const k = 1.035;
        const p: [number, number, number] = [d.x * rx * k, d.y * ry * k, d.z * rz * k + (d.z > 0 ? 0.02 : 0)];
        // Overlapping flat discs make one smooth band, tapering at the ends.
        const w = 0.021 * (0.75 + 0.25 * Math.sin((i / N) * Math.PI));
        const b = ball(stripe, p, [w, w, 0.006]);
        b.lookAt(new THREE.Vector3(p[0] * 2, p[1] * 2, p[2] * 2));
        add(b);
      }
    }
  }
  if (species === "hedgehog") {
    // Spines over the crown and back of the head.
    const spine = m("#5b4330");
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const ring = i % 2;
      const yy = 0.05 + ring * 0.02;
      const dir = new THREE.Vector3(Math.cos(a) * 0.9, 0.5 + ring * 0.25, Math.sin(a) * 0.9 - 0.6).normalize();
      if (dir.z > 0.35) continue;
      const sp = cone(spine, [dir.x * 0.085, yy + dir.y * 0.03, dir.z * 0.085 - 0.01], [0.016, 0.07, 0.016]);
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      add(sp);
    }
  }
  if (species === "cat" && seed % 2 === 0) {
    // Tabby stripes on the brow.
    const stripe = m("#6b4a2e");
    for (const x of [-0.02, 0, 0.02]) add(capsule(stripe, [x, 0.07, 0.06], 0.006, 0.03, [-0.6, 0, 0], 0.5));
  }

  // The conductor's round spectacles.
  if (c.species === "owl") {
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(torusGeo, BRASS_RIM);
      rim.position.set(s * 0.038, eyeY, 0.122);
      rim.scale.setScalar(0.028);
      add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 16), LENS);
      lens.position.set(s * 0.038, eyeY, 0.122);
      add(lens);
    }
    add(capsule(BRASS_RIM, [0, eyeY + 0.006, 0.124], 0.003, 0.012, [0, 0, Math.PI / 2]));
  }
}

/** Neckwear and clothing details on the torso (origin at the hips). */
export function dressTorso(torso: THREE.Group, c: Costume, seed: number, gown: boolean) {
  // Cream shirt front.
  const shirt = new THREE.Mesh(GEO.sphere, c.shirt);
  shirt.position.set(0, 0.49, 0.095);
  shirt.scale.set(0.07, 0.1, 0.035);
  torso.add(shirt);
  if (gown) {
    // A round Peter Pan collar and a ribbon bow.
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(GEO.sphere, c.shirt);
      col.position.set(s * 0.05, 0.58, 0.07);
      col.scale.set(0.06, 0.025, 0.05);
      col.rotation.z = s * 0.2;
      torso.add(col);
    }
    bow(torso, c.tie, [0, 0.565, 0.11], 0.8);
  } else {
    bow(torso, c.tie, [0, 0.57, 0.11], 1);
    // Waistcoat buttons.
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(GEO.sphere, BRASS_RIM);
      b.position.set(0, 0.42 - i * 0.06, 0.122 - i * 0.002);
      b.scale.setScalar(0.011);
      torso.add(b);
    }
  }
  // A little tummy of lighter fur on the bears.
  if (c.species === "bear" && seed % 2 === 0) {
    const t = new THREE.Mesh(GEO.sphere, c.light);
    t.position.set(0, 0.26, 0.1);
    t.scale.set(0.09, 0.08, 0.04);
    torso.add(t);
  }
}

function bow(parent: THREE.Object3D, material: THREE.Material, p: [number, number, number], k: number) {
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(coneGeo, material);
    w.position.set(p[0] + s * 0.028 * k, p[1], p[2]);
    w.scale.set(0.022 * k, 0.05 * k, 0.012 * k);
    w.rotation.z = (s * Math.PI) / 2;
    parent.add(w);
  }
  const knot = new THREE.Mesh(GEO.sphere, material);
  knot.position.set(...p);
  knot.scale.setScalar(0.013 * k);
  parent.add(knot);
}

/** A tail at the base of the back (root frame; the figure faces +z). */
export function addTail(root: THREE.Object3D, c: Costume, hipY: number, seated: boolean) {
  const { species, fur, light } = c;
  const z = -0.2;
  const y = hipY + 0.06;
  const g = new THREE.Group();
  g.position.set(0, y, z);
  root.add(g);
  switch (species) {
    case "bunny":
      g.add(ball(light, [0, 0, -0.02], [0.055, 0.055, 0.05]));
      break;
    case "bear":
    case "badger":
      g.add(ball(fur, [0, 0, 0], [0.04, 0.035, 0.035]));
      break;
    case "hedgehog":
    case "frog":
      break;
    case "raccoon": {
      // Bushy and ringed, curving down off the bench.
      const dark = m("#2a2522", 0.85);
      const n = 7;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const r = 0.045 + Math.sin(u * Math.PI) * 0.02;
        g.add(ball(i % 2 ? dark : fur, [0.05 * u, -0.05 - u * 0.32, -0.06 - Math.sin(u * 1.8) * 0.12], [r, r * 1.05, r]));
      }
      break;
    }
    case "owl":
      // A short fan of tail feathers below the coat-tails.
      for (const k of [-1, 0, 1]) g.add(ball(fur, [k * 0.035, -0.12, -0.02], [0.03, 0.09, 0.012], [0.25, 0, k * 0.25]));
      break;
    case "duck":
      // A perky upturned tail of feathers.
      g.add(cone(fur, [0, 0.03, -0.03], [0.05, 0.11, 0.035], [-2.2, 0, 0]));
      break;
    case "fox":
    case "squirrel": {
      // Big and bushy, curling up behind (the squirrel's stands right up).
      const up = species === "squirrel";
      const n = 6;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const r = 0.05 + Math.sin(u * Math.PI) * 0.045;
        const p: [number, number, number] = up ? [0, u * 0.42, -0.06 - Math.sin(u * 2.2) * 0.12] : [0.06 * u, -0.08 * u + u * u * 0.12, -0.08 - u * 0.25];
        g.add(ball(i === n - 1 && species === "fox" ? light : fur, p, [r, r * 1.1, r]));
      }
      break;
    }
    case "cat":
    case "mouse": {
      // Thin and long, draped down off the seat and curling at the tip.
      const thin = species === "mouse" ? 0.012 : 0.022;
      const pts = seated
        ? [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, -0.12, -0.1), new THREE.Vector3(0.1, -0.3, -0.12), new THREE.Vector3(0.16, -0.4, -0.04)]
        : [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, -0.2, -0.12), new THREE.Vector3(0.08, -0.45, -0.18), new THREE.Vector3(0.18, -0.55, -0.12)];
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, thin, 6), species === "mouse" ? PINK : fur);
      tube.castShadow = true;
      g.add(tube);
      break;
    }
  }
}

/**
 * An owl's wings: rows of feathers hanging from each arm, laid out again
 * every frame from the arm's shoulder, elbow and hand, so the baton strokes
 * become wingbeats. Primaries lengthen toward the hand.
 */
export class Wings {
  private feathers: THREE.Mesh[][] = [[], []];
  private static N = 13;
  private basis = new THREE.Matrix4();
  private along = new THREE.Vector3();
  private down = new THREE.Vector3();
  private side = new THREE.Vector3();
  private base = new THREE.Vector3();

  constructor(parent: THREE.Object3D, c: Costume) {
    // Barred: dark brown feathers alternating with tawny buff ones.
    const top = c.fur;
    const under = m("#b8946a");
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < Wings.N; i++) {
        const f = new THREE.Mesh(GEO.sphere, i % 2 ? under : top);
        f.castShadow = true;
        f.userData.dynamic = true;
        this.feathers[side].push(f);
        parent.add(f);
      }
    }
  }

  /** Lay one wing along shoulder → elbow → hand (all in the parent's space). */
  update(side: 0 | 1, shoulder: THREE.Vector3, elbow: THREE.Vector3, hand: THREE.Vector3) {
    const N = Wings.N;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      // Two thirds of the feathers along the forearm, where the wing is broadest.
      const a = u < 0.34 ? shoulder : elbow;
      const b = u < 0.34 ? elbow : hand;
      const k = u < 0.34 ? u / 0.34 : (u - 0.34) / 0.66;
      this.base.lerpVectors(a, b, k);
      this.along.subVectors(b, a).normalize();
      // Hang below the arm, a little out to the side so they show from the front too.
      this.down.set(side === 0 ? 0.35 : -0.35, -1, -0.15).addScaledVector(this.along, -this.along.dot(this.down.set(side === 0 ? 0.35 : -0.35, -1, -0.15))).normalize();
      this.side.crossVectors(this.along, this.down).normalize();
      // Short coverts near the shoulder, long primaries at the hand.
      const len = 0.14 + Math.pow(u, 1.2) * 0.3;
      const f = this.feathers[side][i];
      this.basis.makeBasis(this.along, this.down, this.side);
      f.quaternion.setFromRotationMatrix(this.basis);
      // Each feather overlaps the next, fanning slightly toward the tip.
      f.position.copy(this.base).addScaledVector(this.down, len * 0.5);
      f.scale.set(0.07 + u * 0.03, len * 0.55, 0.014);
    }
  }
}
