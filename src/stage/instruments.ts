import * as THREE from "three";
import { mat } from "./materials";
import { mergeStatic } from "./merge";

/**
 * Procedural instruments, modelled at violin scale (metres) in a local frame:
 *   +z runs from the tail (z = 0) toward the scroll,
 *   +y is the normal of the top plate (strings sit just above y = 0),
 *   +x is across the instrument.
 * Cello and bass reuse the shape, scaled up with deeper ribs.
 */

export const VIOLIN_LENGTH = 0.355;
/** Where the bow meets the strings, between bridge and fingerboard. */
export const CONTACT = new THREE.Vector3(0, 0.024, 0.19);
/** Fingerboard range (z): first position, and high up toward the body. */
export const NECK_FIRST = 0.47;
export const NECK_HIGH = 0.37;

function bodyGeometry() {
  // Half outline: [halfWidth, y] from bottom to top of the body.
  const half: [number, number][] = [
    [0.0, 0],
    [0.055, 0.006],
    [0.09, 0.03],
    [0.103, 0.08],
    [0.097, 0.13],
    [0.075, 0.162],
    [0.056, 0.185],
    [0.058, 0.205],
    [0.074, 0.228],
    [0.084, 0.27],
    [0.077, 0.31],
    [0.05, 0.342],
    [0.0, VIOLIN_LENGTH],
  ];
  const pts = [
    ...half.map(([x, y]) => new THREE.Vector2(x, y)),
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => new THREE.Vector2(-x, y)),
  ];
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, pts[0].y);
  shape.splineThru([...pts.slice(1), pts[0]]);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 3,
    curveSegments: 40,
  });
  g.rotateX(Math.PI / 2); // length → +z, thickness → −y
  g.translate(0, -0.006, 0);
  g.computeVertexNormals();
  return g;
}

export const GEO = {
  body: bodyGeometry(),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  scroll: new THREE.TorusGeometry(0.011, 0.005, 8, 16),
};

export function box(
  m: THREE.Material,
  p: [number, number, number],
  s: [number, number, number],
  r: [number, number, number] = [0, 0, 0],
  shadow = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(GEO.box, m);
  mesh.position.set(...p);
  mesh.scale.set(...s);
  mesh.rotation.set(...r);
  mesh.castShadow = shadow;
  return mesh;
}

export function buildBowedInstrument(scale: number, deep = 1, endpin = false): THREE.Group {
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  const g = new THREE.Group();
  g.scale.set(scale, scale * deep, scale);
  root.add(g);

  const body = new THREE.Mesh(GEO.body, mat.varnish);
  body.castShadow = true;
  g.add(body);
  g.add(
    box(mat.ebony, [0.032, 0.0005, 0.165], [0.003, 0.001, 0.05], [0, 0.12, 0]),
    box(mat.ebony, [-0.032, 0.0005, 0.165], [0.003, 0.001, 0.05], [0, -0.12, 0]),
    box(mat.varnishDeep, [0, -0.002, 0.42], [0.022, 0.02, 0.13]),
    box(mat.ebony, [0, 0.012, 0.35], [0.026, 0.006, 0.27], [0, 0, 0], true),
    box(mat.varnishDeep, [0, 0.002, 0.515], [0.02, 0.024, 0.065]),
    box(mat.maple, [0, 0.011, 0.16], [0.042, 0.022, 0.003]),
    box(mat.ebony, [0, 0.006, 0.055], [0.032, 0.005, 0.1]),
  );
  const scroll = new THREE.Mesh(GEO.scroll, mat.varnishDeep);
  scroll.position.set(0, 0.006, 0.555);
  scroll.rotation.y = Math.PI / 2;
  g.add(scroll);
  if (!endpin) g.add(box(mat.ebony, [0.035, 0.008, 0.02], [0.05, 0.01, 0.035]));
  for (const x of [-0.0075, -0.0025, 0.0025, 0.0075]) g.add(box(mat.string, [x, 0.021, 0.3], [0.0007, 0.0007, 0.46]));

  if (endpin) {
    const pin = new THREE.Mesh(GEO.cyl, mat.metalBlack);
    pin.position.set(0, 0, -0.2);
    pin.scale.set(0.006, 0.4, 0.006);
    pin.rotation.x = Math.PI / 2;
    root.add(pin);
  }
  mergeStatic(root);
  return root;
}

/** A bow: frog at the origin, stick along +x, hair just below the stick. */
export function buildBow(length: number): THREE.Group {
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  const stick = new THREE.Mesh(GEO.cyl, mat.darkWood);
  stick.position.set(length / 2, 0.012, 0);
  stick.scale.set(0.0035, length, 0.0035);
  stick.rotation.z = Math.PI / 2;
  stick.castShadow = true;
  g.add(
    stick,
    box(mat.bowHair, [length / 2, 0, 0], [length * 0.96, 0.0015, 0.008]),
    box(mat.ebony, [0.02, 0.004, 0], [0.045, 0.02, 0.012]),
    box(mat.bowHair, [length - 0.005, 0.006, 0], [0.012, 0.016, 0.008]),
  );
  mergeStatic(g);
  return g;
}

// ---------------------------------------------------------------------------
// Winds, brass and timpani.
//
// Wind instruments are modelled with the mouthpiece at the origin, in the
// player's own frame (+x = player's left, +y up, +z forward), so a pose is
// just "put the origin at the mouth, apply a small tilt". Each returns the
// points where the hands hold it.

const UP = new THREE.Vector3(0, 1, 0);

/** A tube (or cone, if r1 ≠ r0) between two points. */
export function tube(m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, open = false): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r1, r0, len, 18, 1, open);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface WindInstrument {
  group: THREE.Group;
  /** Hand holds, in the instrument's frame. */
  left: THREE.Vector3;
  right: THREE.Vector3;
  /** Optional moving part (trombone slide), positioned by the player. */
  slide?: THREE.Group;
}

export function buildFlute(): WindInstrument {
  const g = new THREE.Group();
  const dir = v(-1, -0.16, 0.22).normalize(); // extends to the player's right
  const start = dir.clone().multiplyScalar(-0.07);
  const end = dir.clone().multiplyScalar(0.6);
  g.add(tube(mat.silver, start, end, 0.0105));
  g.add(box(mat.silver, [0, 0.004, 0.0], [0.03, 0.004, 0.02])); // lip plate
  for (let i = 0; i < 9; i++) {
    const p = dir.clone().multiplyScalar(0.2 + i * 0.042);
    g.add(box(mat.silver, [p.x, p.y + 0.012, p.z], [0.016, 0.005, 0.016]));
  }
  mergeStatic(g);
  return { group: g, left: dir.clone().multiplyScalar(0.2).add(v(0, -0.02, 0.01)), right: dir.clone().multiplyScalar(0.44).add(v(0, -0.02, 0.01)) };
}

function reedTube(m: THREE.Material, length: number, bell: number, angle: number): WindInstrument {
  const g = new THREE.Group();
  const dir = v(0, -Math.cos(angle), Math.sin(angle));
  const end = dir.clone().multiplyScalar(length);
  g.add(tube(mat.ebony, v(0, 0, 0), dir.clone().multiplyScalar(0.06), 0.004, 0.008));
  g.add(tube(m, dir.clone().multiplyScalar(0.06), end, 0.011, 0.016));
  g.add(tube(m, end, dir.clone().multiplyScalar(length + 0.07), 0.016, bell, true));
  for (let i = 0; i < 6; i++) {
    const p = dir.clone().multiplyScalar(0.15 + i * 0.07);
    g.add(box(mat.silver, [p.x, p.y, p.z + 0.012], [0.012, 0.006, 0.004]));
  }
  mergeStatic(g);
  return { group: g, left: dir.clone().multiplyScalar(length * 0.32).add(v(0, 0, 0.018)), right: dir.clone().multiplyScalar(length * 0.66).add(v(0, 0, 0.018)) };
}

export const buildOboe = () => reedTube(mat.blackwood, 0.56, 0.026, 0.62);
export const buildClarinet = () => reedTube(mat.blackwood, 0.6, 0.038, 0.7);

export function buildBassoon(): WindInstrument {
  const g = new THREE.Group();
  // Bocal from the reed down and forward to the wing joint.
  const joint = v(-0.03, -0.16, 0.2);
  g.add(tube(mat.silver, v(0, 0, 0.01), v(-0.01, -0.05, 0.12), 0.0035));
  g.add(tube(mat.silver, v(-0.01, -0.05, 0.12), joint, 0.0035));
  // The long body runs diagonally: boot at the right hip, bell above the left shoulder.
  const axis = v(0.28, 1, -0.12).normalize();
  const boot = joint.clone().addScaledVector(axis, -0.55);
  const top = joint.clone().addScaledVector(axis, 0.78);
  g.add(tube(mat.bassoonWood, boot, top, 0.022, 0.024));
  g.add(tube(mat.bassoonWood, boot.clone().add(v(-0.05, 0, 0)), top.clone().add(v(-0.05, -0.25, 0)), 0.018));
  g.add(tube(mat.silver, top.clone().add(v(0, -0.02, 0)), top.clone().add(v(0, 0.02, 0)), 0.026));
  const ub = new THREE.Mesh(GEO.sphere, mat.bassoonWood);
  ub.position.copy(boot).add(v(-0.025, -0.02, 0));
  ub.scale.set(0.05, 0.035, 0.03);
  g.add(ub);
  mergeStatic(g);
  return { group: g, left: joint.clone().addScaledVector(axis, 0.12).add(v(0, 0, 0.03)), right: joint.clone().addScaledVector(axis, -0.32).add(v(-0.03, 0, 0.03)) };
}

export function buildHorn(): WindInstrument {
  const g = new THREE.Group();
  const centre = v(-0.14, -0.3, 0.2);
  // Lead pipe from the mouthpiece to the coil.
  g.add(tube(mat.brass, v(0, 0, 0.01), v(-0.06, -0.13, 0.12), 0.006));
  g.add(tube(mat.brass, v(-0.06, -0.13, 0.12), centre.clone().add(v(0.05, 0.13, 0)), 0.006));
  // Coils, standing roughly upright, facing sideways.
  for (const [r, t] of [
    [0.15, 0.011],
    [0.12, 0.009],
  ]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 40), mat.brass);
    coil.position.copy(centre);
    coil.rotation.y = Math.PI / 2 - 0.5;
    coil.castShadow = true;
    g.add(coil);
  }
  // Rotary valves.
  for (let i = 0; i < 3; i++) {
    const vv = new THREE.Mesh(GEO.cyl, mat.brass);
    vv.position.copy(centre).add(v(0.04, 0.03 + i * 0.035, 0.07));
    vv.scale.set(0.014, 0.03, 0.014);
    vv.rotation.x = Math.PI / 2;
    g.add(vv);
  }
  // Bell flares backward to the player's right.
  const bellStart = centre.clone().add(v(-0.05, -0.08, -0.08));
  const bellEnd = bellStart.clone().add(v(-0.22, -0.02, -0.12));
  g.add(tube(mat.brass, bellStart, bellEnd, 0.025, 0.15, true));
  mergeStatic(g);
  return { group: g, left: centre.clone().add(v(0.05, 0.06, 0.09)), right: bellEnd.clone().add(v(0.06, 0.0, 0.03)) };
}

export function buildTrumpet(): WindInstrument {
  const g = new THREE.Group();
  const dir = v(0, -0.12, 1).normalize();
  const valves = dir.clone().multiplyScalar(0.2);
  g.add(tube(mat.brass, v(0, 0, 0), dir.clone().multiplyScalar(0.36), 0.0055, 0.007));
  g.add(tube(mat.brass, dir.clone().multiplyScalar(0.36), dir.clone().multiplyScalar(0.5), 0.008, 0.062, true));
  // Lower loop
  g.add(tube(mat.brass, valves.clone().add(v(0, -0.05, -0.08)), valves.clone().add(v(0, -0.05, 0.12)), 0.006));
  for (let i = -1; i <= 1; i++) {
    const p = valves.clone().add(v(0, -0.025, i * 0.025));
    const c = new THREE.Mesh(GEO.cyl, mat.brass);
    c.position.copy(p);
    c.scale.set(0.009, 0.075, 0.009);
    g.add(c);
    g.add(box(mat.silver, [p.x, p.y + 0.045, p.z], [0.012, 0.006, 0.012]));
  }
  mergeStatic(g);
  return { group: g, left: valves.clone().add(v(0.015, -0.04, 0)), right: valves.clone().add(v(-0.005, 0.03, 0)) };
}

export function buildTrombone(): WindInstrument {
  const g = new THREE.Group();
  const dir = v(0, -0.18, 1).normalize();
  // Bell section, to the player's left of the slide.
  const bellX = v(0.1, 0.01, 0);
  g.add(tube(mat.brass, v(0, 0, 0.02).add(bellX), dir.clone().multiplyScalar(0.55).add(bellX), 0.007, 0.012));
  g.add(tube(mat.brass, dir.clone().multiplyScalar(0.55).add(bellX), dir.clone().multiplyScalar(0.72).add(bellX), 0.014, 0.1, true));
  g.add(tube(mat.brass, v(0, 0, 0.03), bellX.clone().add(v(0, 0, 0.03)), 0.006));
  // Fixed inner slide tubes.
  for (const x of [-0.012, 0.012]) g.add(tube(mat.silver, v(x, 0, 0.02), dir.clone().multiplyScalar(0.62).add(v(x, 0, 0)), 0.0055));
  // Moving outer slide: the player sets its position along `dir`.
  const slide = new THREE.Group();
  slide.userData.dynamic = true;
  for (const x of [-0.012, 0.012]) slide.add(tube(mat.brass, dir.clone().multiplyScalar(0.18).add(v(x, 0, 0)), dir.clone().multiplyScalar(0.7).add(v(x, 0, 0)), 0.007));
  const crook = dir.clone().multiplyScalar(0.7);
  slide.add(tube(mat.brass, crook.clone().add(v(-0.014, 0, 0)), crook.clone().add(v(0.014, 0, 0)), 0.008));
  slide.add(tube(mat.brass, dir.clone().multiplyScalar(0.42).add(v(-0.012, 0, 0)), dir.clone().multiplyScalar(0.42).add(v(0.012, 0, 0)), 0.004));
  g.add(slide);
  mergeStatic(slide);
  mergeStatic(g);
  return { group: g, left: dir.clone().multiplyScalar(0.12).add(v(0.06, -0.02, 0)), right: dir.clone().multiplyScalar(0.42).add(v(0, -0.02, 0)), slide };
}

export function buildTuba(): WindInstrument {
  const g = new THREE.Group();
  const body = v(-0.06, -0.52, 0.28);
  g.add(tube(mat.brass, v(0, 0, 0.01), v(-0.03, -0.18, 0.18), 0.008));
  g.add(tube(mat.brass, v(-0.03, -0.18, 0.18), body.clone().add(v(0.02, 0.18, -0.04)), 0.01));
  g.add(tube(mat.brass, body.clone().add(v(0, -0.22, 0)), body.clone().add(v(0, 0.2, 0)), 0.09, 0.1));
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 10, 32), mat.brass);
  coil.position.copy(body).add(v(0, -0.12, 0));
  coil.rotation.y = Math.PI / 2;
  g.add(coil);
  // Big bell pointing up and slightly to the player's right.
  g.add(tube(mat.brass, body.clone().add(v(-0.04, 0.2, 0)), body.clone().add(v(-0.12, 0.62, 0.02)), 0.1, 0.24, true));
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(GEO.cyl, mat.brass);
    c.position.copy(body).add(v(-0.02 - i * 0.028, 0.06, 0.12));
    c.scale.set(0.012, 0.1, 0.012);
    g.add(c);
  }
  mergeStatic(g);
  return { group: g, left: body.clone().add(v(0.11, -0.02, 0.06)), right: body.clone().add(v(-0.06, 0.12, 0.14)) };
}

/** A copper kettle drum, head at y = height. */
export function buildKettle(radius: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat.copper);
  bowl.position.y = height;
  bowl.scale.y = 0.9;
  bowl.castShadow = true;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.012, 32), mat.drumHead);
  head.position.y = height + 0.004;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.03, 0.012, 6, 32).rotateX(Math.PI / 2), mat.silver);
  rim.position.y = height + 0.01;
  g.add(bowl, head, rim);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(GEO.cyl, mat.metalBlack);
    leg.position.set(Math.cos(a) * radius * 0.6, height * 0.3, Math.sin(a) * radius * 0.6);
    leg.scale.set(0.015, height * 0.6, 0.015);
    g.add(leg);
  }
  g.add(box(mat.metalBlack, [0, 0.02, radius * 0.5], [0.12, 0.04, 0.22])); // tuning pedal
  return mergeStatic(g) as THREE.Group;
}

/** A timpani mallet: shaft along +y from the grip, felt ball at the end. */
export function buildMallet(): THREE.Group {
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  const shaft = new THREE.Mesh(GEO.cyl, mat.maple);
  shaft.scale.set(0.006, 0.36, 0.006);
  shaft.position.y = 0.18;
  const ball = new THREE.Mesh(GEO.sphere, mat.felt);
  ball.scale.setScalar(0.026);
  ball.position.y = 0.37;
  g.add(shaft, ball);
  mergeStatic(g);
  return g;
}
