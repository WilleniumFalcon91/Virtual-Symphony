import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Text } from "@react-three/drei";
import fontUrl from "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff?url";
import { mat } from "./materials";
import { STAGE_Y } from "./seating";
import { APPLAUSE_HOLD, phaseTime, stage } from "./stageState";

/**
 * A shoebox concert hall in the grand nineteenth-century manner: gilded
 * balconies on three sides, red velvet stalls, coffered ceiling, crystal
 * chandeliers and an organ case crowning the stage. All geometry is
 * procedural and instanced, so the whole room costs only a few dozen draw calls.
 */

export const HALL = {
  halfWidth: 15,
  back: 30, // audience back wall (z)
  front: -11.5, // stage back wall (z)
  height: 18,
  stageFront: 1.6,
};

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const disc = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const pipe = new THREE.CylinderGeometry(1, 1, 1, 14);

interface Xf {
  p: [number, number, number];
  s: [number, number, number];
  r?: [number, number, number];
  c?: THREE.ColorRepresentation;
}

/** Many boxes, one draw call. */
function Boxes({ items, material, castShadow = false, receiveShadow = false, geometry = unitBox }: { items: Xf[]; material: THREE.Material; castShadow?: boolean; receiveShadow?: boolean; geometry?: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(...(it.r ?? [0, 0, 0]));
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
      if (it.c !== undefined) ref.current.setColorAt(i, col.set(it.c));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

function Shell() {
  const { halfWidth: W, back, front, height: H } = HALL;
  const len = back - front;
  const midZ = (back + front) / 2;

  const pilasters = useMemo(() => {
    const out: Xf[] = [];
    for (let z = front + 1; z <= back - 1; z += 3.2) {
      for (const side of [-1, 1]) {
        out.push({ p: [side * (W - 0.15), H / 2, z], s: [0.3, H, 0.55] });
      }
    }
    return out;
  }, [W, H, front, back]);

  const capitals = useMemo(() => pilasters.map((p) => ({ p: [p.p[0], H - 1.3, p.p[2]] as [number, number, number], s: [0.5, 0.35, 0.8] as [number, number, number] })), [pilasters, H]);

  const coffers = useMemo(() => {
    const out: Xf[] = [];
    const nx = 7;
    const nz = 15;
    const cw = (W * 2) / nx;
    const cl = len / nz;
    for (let i = 0; i <= nx; i++) out.push({ p: [-W + i * cw, H - 0.25, midZ], s: [0.22, 0.5, len] });
    for (let j = 0; j <= nz; j++) out.push({ p: [0, H - 0.25, front + j * cl], s: [W * 2, 0.5, 0.22] });
    return out;
  }, [W, H, len, midZ, front]);

  const rosettes = useMemo(() => {
    const out: Xf[] = [];
    const nx = 7;
    const nz = 15;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) out.push({ p: [-W + (i + 0.5) * ((W * 2) / nx), H - 0.12, front + (j + 0.5) * (len / nz)], s: [0.5, 0.1, 0.5] });
    return out;
  }, [W, H, len, front]);

  const windows = useMemo(() => {
    const out: Xf[] = [];
    for (let z = front + 2.6; z <= back - 2; z += 3.2) for (const side of [-1, 1]) out.push({ p: [side * (W - 0.05), H - 3.3, z], s: [0.05, 2.6, 1.5] });
    return out;
  }, [W, H, front, back]);

  return (
    <group>
      {/* Floor of the stalls */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, midZ]} material={mat.hallFloor} receiveShadow>
        <planeGeometry args={[W * 2, len]} />
      </mesh>
      {/* Side walls */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * W, H / 2, midZ]} rotation-y={(-side * Math.PI) / 2} material={mat.plaster}>
          <planeGeometry args={[len, H]} />
        </mesh>
      ))}
      {/* Back wall */}
      <mesh position={[0, H / 2, back]} rotation-y={Math.PI} material={mat.plaster}>
        <planeGeometry args={[W * 2, H]} />
      </mesh>
      {/* Ceiling */}
      <mesh position={[0, H, midZ]} rotation-x={Math.PI / 2} material={mat.plasterShade}>
        <planeGeometry args={[W * 2, len]} />
      </mesh>
      <Boxes items={coffers} material={mat.goldDim} />
      <Boxes items={rosettes} material={mat.gold} geometry={disc} />
      <Boxes items={pilasters} material={mat.plasterShade} />
      <Boxes items={capitals} material={mat.gold} />
      <Boxes items={windows} material={mat.window} />
      {/* Cornice */}
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={unitBox} material={mat.gold} position={[side * (W - 0.3), H - 0.9, midZ]} scale={[0.6, 0.3, len]} />
      ))}
      {/* Wainscot */}
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={unitBox} material={mat.panelWood} position={[side * (W - 0.05), 1.1, midZ]} scale={[0.1, 2.2, len]} />
      ))}
      {/* Aisle runner */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, (HALL.stageFront + back) / 2]} material={mat.velvetDeep}>
        <planeGeometry args={[1.4, back - HALL.stageFront]} />
      </mesh>
    </group>
  );
}

function StageArchitecture() {
  const { front, stageFront } = HALL;
  const depth = stageFront - front;
  const SW = 11.5;

  const organPipes = useMemo(() => {
    const out: Xf[] = [];
    const towers = [-5.2, -2.6, 0, 2.6, 5.2];
    towers.forEach((cx, ti) => {
      const n = ti === 2 ? 9 : 7;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.32;
        const peak = ti === 2 ? 5.6 : ti % 2 ? 4.2 : 4.8;
        const h = peak - Math.abs(off) * (ti === 2 ? 1.1 : 1.4);
        out.push({ p: [cx + off, 7.2 + h / 2, front + 0.75], s: [0.13, h, 0.13] });
      }
    });
    return out;
  }, [front]);

  const panels = useMemo(() => {
    const out: Xf[] = [];
    for (let i = -5; i <= 5; i++) out.push({ p: [i * 2.1, 3.6, front + 0.06], s: [1.8, 4.6, 0.08] });
    return out;
  }, [front]);

  return (
    <group>
      {/* Stage platform */}
      <mesh position={[0, STAGE_Y - 0.06, (front + stageFront) / 2]} geometry={unitBox} scale={[SW * 2, 0.12, depth]} material={mat.stageFloor} receiveShadow />
      <mesh position={[0, (STAGE_Y - 0.12) / 2, (front + stageFront) / 2]} geometry={unitBox} scale={[SW * 2, STAGE_Y - 0.12, depth]} material={mat.darkWood} />
      {/* Gilded stage lip */}
      <mesh position={[0, STAGE_Y - 0.04, stageFront + 0.03]} geometry={unitBox} scale={[SW * 2, 0.08, 0.08]} material={mat.gold} />
      <mesh position={[0, STAGE_Y * 0.45, stageFront + 0.02]} geometry={unitBox} scale={[SW * 2, 0.05, 0.04]} material={mat.goldDim} />
      {/* Stage shell: warm wood panels with gilt frames */}
      <mesh position={[0, 6, front]} geometry={unitBox} scale={[HALL.halfWidth * 2, 12, 0.1]} material={mat.panelWood} />
      <Boxes items={panels} material={mat.darkWood} />
      {/* Choir gallery above the shell */}
      <mesh position={[0, 6.1, front + 0.9]} geometry={unitBox} scale={[HALL.halfWidth * 2, 0.3, 1.8]} material={mat.darkWood} />
      <mesh position={[0, 6.45, front + 1.8]} geometry={unitBox} scale={[HALL.halfWidth * 2, 0.5, 0.06]} material={mat.gold} />
      {/* Organ case */}
      <mesh position={[0, 10.5, front + 0.35]} geometry={unitBox} scale={[13.4, 8.6, 0.5]} material={mat.darkWood} />
      <Boxes items={organPipes} material={mat.gold} castShadow geometry={pipe} />
      <mesh position={[0, 14.95, front + 0.7]} geometry={unitBox} scale={[13.8, 0.35, 0.6]} material={mat.gold} />
      <mesh position={[0, 7.0, front + 0.75]} geometry={unitBox} scale={[13.8, 0.25, 0.6]} material={mat.gold} />
      <Text font={fontUrl} position={[0, 15.55, front + 0.72]} fontSize={0.62} letterSpacing={0.35} color="#e8c77a" anchorX="center" anchorY="middle" material-toneMapped={false}>
        ARS LONGA · VITA BREVIS
      </Text>
    </group>
  );
}

/** Two tiers of balconies wrapping the sides and back. */
function Balconies() {
  const { halfWidth: W, back, front } = HALL;
  const tiers = [5.2, 9.0];
  const depth = 3;

  const { decks, rails, seats, posts, patrons } = useMemo(() => {
    const decks: Xf[] = [];
    const rails: Xf[] = [];
    const seats: Xf[] = [];
    const posts: Xf[] = [];
    const z0 = front + 5.5;
    const z1 = back;
    const len = z1 - z0;
    for (const y of tiers) {
      for (const side of [-1, 1]) {
        const x = side * (W - depth / 2);
        decks.push({ p: [x, y - 0.2, z0 + len / 2], s: [depth, 0.4, len] });
        rails.push({ p: [side * (W - depth), y + 0.45, z0 + len / 2], s: [0.12, 0.9, len] });
        rails.push({ p: [side * (W - depth) - side * 0.02, y - 0.55, z0 + len / 2], s: [0.16, 0.5, len] });
        // Second row on a step behind the first.
        decks.push({ p: [side * (W - depth + 1.7), y + 0.175, z0 + len / 2 - depth / 2], s: [0.9, 0.35, len - depth] });
        for (let z = z0 + 0.7; z < z1 - depth - 0.3; z += 0.62)
          for (let row = 0; row < 2; row++) seats.push({ p: [side * (W - depth + 0.7 + row * 1.0), y + 0.42 + row * 0.35, z], s: [1, 1, 1], r: [0, (-side * Math.PI) / 2, 0] });
        for (let z = z0; z < z1; z += 3.2) posts.push({ p: [side * (W - depth + 0.15), y / 2, z], s: [0.18, y, 0.18] });
      }
      // Back balcony
      decks.push({ p: [0, y - 0.2, back - depth / 2], s: [W * 2 - depth * 2, 0.4, depth] });
      rails.push({ p: [0, y + 0.45, back - depth], s: [W * 2 - depth * 2, 0.9, 0.12] });
      rails.push({ p: [0, y - 0.55, back - depth + 0.02], s: [W * 2 - depth * 2, 0.5, 0.16] });
      decks.push({ p: [0, y + 0.175, back - depth + 1.7], s: [W * 2 - depth * 2, 0.35, 0.9] });
      for (let x = -W + depth + 0.5; x < W - depth - 0.3; x += 0.62)
        for (let row = 0; row < 2; row++) seats.push({ p: [x, y + 0.42 + row * 0.35, back - depth + 0.7 + row * 1.0], s: [1, 1, 1], r: [0, Math.PI, 0] });
    }
    return { decks, rails, seats, posts, patrons: seatPatrons(seats, 91) };
  }, [W, back, front]);

  return (
    <group>
      <Boxes items={decks} material={mat.plasterShade} />
      <Boxes items={rails} material={mat.gold} />
      <Boxes items={posts} material={mat.goldDim} />
      <Seats items={seats} />
      <Patrons items={patrons} />
    </group>
  );
}

/** Seat geometry: cushion + back, merged once. */
const seatGeometry = (() => {
  const cushion = new THREE.BoxGeometry(0.5, 0.1, 0.48);
  const backG = new THREE.BoxGeometry(0.5, 0.62, 0.08);
  backG.translate(0, 0.33, -0.22);
  const arm = new THREE.BoxGeometry(0.05, 0.2, 0.44);
  const a1 = arm.clone().translate(0.27, 0.1, 0);
  const a2 = arm.clone().translate(-0.27, 0.1, 0);
  return mergeGeometries([cushion, backG, a1, a2]);
})();

function Seats({ items }: { items: Xf[] }) {
  return <Boxes items={items} material={mat.velvet} geometry={seatGeometry} />;
}

/**
 * Audience: torso and head, plus forearms and legs that the vertex shader
 * animates (no per-frame CPU work, one draw call). `aPart` tags each vertex:
 * 0 body, 1 legs (folded away while seated), 2/3 left/right forearm, with
 * `aW` = 0 at the elbow and 1 at the hand.
 */
const patronGeometry = (() => {
  const tag = (g: THREE.BufferGeometry, part: number, weight?: (y: number, z: number) => number) => {
    const g2 = g.index ? g.toNonIndexed() : g;
    const pos = g2.attributes.position;
    const partA = new Float32Array(pos.count).fill(part);
    const w = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) w[i] = weight ? weight(pos.getY(i), pos.getZ(i)) : 0;
    g2.setAttribute("aPart", new THREE.BufferAttribute(partA, 1));
    g2.setAttribute("aW", new THREE.BufferAttribute(w, 1));
    return g2;
  };
  const body = new THREE.CapsuleGeometry(0.19, 0.38, 4, 10);
  body.translate(0, 0.42, -0.05);
  const head = new THREE.SphereGeometry(0.11, 12, 10);
  head.translate(0, 0.86, -0.04);
  // Legs hang from the hips (y = 0) to the floor; the shader folds them to nothing while seated.
  const legs = [-1, 1].map((side) => {
    const l = new THREE.CapsuleGeometry(0.075, 0.66, 3, 8);
    l.translate(side * 0.09, -0.41, -0.02);
    return tag(l, 1);
  });
  // Forearms in the clapping pose: elbows at the sides, hands meeting before the chest.
  const arms = [1, -1].map((side, k) => {
    const elbow = new THREE.Vector3(side * 0.2, 0.5, 0.06);
    const hand = new THREE.Vector3(side * 0.035, 0.66, 0.25);
    const len = elbow.distanceTo(hand);
    const a = new THREE.CapsuleGeometry(0.042, len, 3, 6);
    a.rotateX(Math.PI / 2); // along +z
    a.translate(0, 0, len / 2);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), hand.clone().sub(elbow), new THREE.Vector3(0, 1, 0));
    // lookAt points −z at the target; flip so +z does.
    m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
    a.applyMatrix4(m);
    a.translate(elbow.x, elbow.y, elbow.z);
    // Weight by distance along the forearm.
    const g = a.toNonIndexed();
    const pos = g.attributes.position;
    const w = new Float32Array(pos.count);
    const p = new THREE.Vector3();
    const dir = hand.clone().sub(elbow);
    for (let i = 0; i < pos.count; i++) w[i] = THREE.MathUtils.clamp(p.fromBufferAttribute(pos, i).sub(elbow).dot(dir) / dir.lengthSq(), 0, 1);
    g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(pos.count).fill(2 + k), 1));
    g.setAttribute("aW", new THREE.BufferAttribute(w, 1));
    return g;
  });
  return mergeGeometries([tag(body, 0), tag(head, 0), ...legs, ...arms]);
})();

const applauseUniforms = {
  uT: { value: 0 },
  uClock: { value: 0 },
  uClapOn: { value: 1e6 },
  uClapOff: { value: 1e6 },
  uStandOn: { value: 1e6 },
  uStandOff: { value: 1e6 },
};

const patronMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8 });
patronMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, applauseUniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
      attribute float aPart;
      attribute float aW;
      attribute float aSeed;
      attribute float aStander;
      uniform float uT, uClock, uClapOn, uClapOff, uStandOn, uStandOff;`,
    )
    .replace(
      "#include <begin_vertex>",
      `vec3 transformed = vec3(position);
      // Each person starts and stops a little differently.
      float clap = smoothstep(uClapOn + aSeed * 0.9, uClapOn + aSeed * 0.9 + 0.45, uT)
                 * (1.0 - smoothstep(uClapOff + aSeed * 2.2, uClapOff + aSeed * 2.2 + 0.6, uT));
      float stand = aStander * smoothstep(uStandOn + aSeed * 1.6, uStandOn + aSeed * 1.6 + 1.0, uT)
                 * (1.0 - smoothstep(uStandOff + aSeed * 2.4, uStandOff + aSeed * 2.4 + 1.1, uT));
      if (aPart > 0.5 && aPart < 1.5) transformed.y *= stand;
      if (aPart > 1.5) {
        float side = aPart < 2.5 ? 1.0 : -1.0;
        // Hands apart and together, ~3–4 claps a second; a sharp meeting, a slower opening.
        float beat = uClock * (3.0 + aSeed * 1.4) + aSeed * 37.0;
        float open = pow(abs(sin(3.14159 * beat)), 0.6);
        vec3 clapOff = vec3(side * open * 0.075, stand * 0.07, 0.0);
        vec3 lapOff = vec3(side * 0.05, -0.27, -0.06);
        transformed += mix(lapOff, clapOff, clap) * aW;
      }
      // Standing: up out of the seat, half a step forward.
      transformed.y += stand * 0.5;
      transformed.z += stand * 0.1;`,
    );
};
patronMaterial.customProgramCacheKey = () => "patron-applause";

const PATRON_COLOURS = ["#141418", "#1d1a24", "#2b1418", "#10151f", "#3a2a22", "#222", "#4a1820", "#1b2a24", "#5b4a3a"];

/** The stalls audience: applauds the conductor's entrance and stands for the ovation. */
function Patrons({ items }: { items: Xf[] }) {
  const geometry = useMemo(() => {
    const g = patronGeometry.clone();
    const seed = new Float32Array(items.length);
    const stander = new Float32Array(items.length);
    let k = 7;
    for (let i = 0; i < items.length; i++) {
      k = (k * 1103515245 + 12345) & 0x7fffffff;
      seed[i] = (k % 1000) / 1000;
      stander[i] = (k >> 10) % 100 < 82 ? 1 : 0; // most, not all, rise
    }
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    g.setAttribute("aStander", new THREE.InstancedBufferAttribute(stander, 1));
    return g;
  }, [items]);

  return <Boxes items={items} material={patronMaterial} geometry={geometry} />;
}

/** Drives every patron's clapping and standing from the ritual's phase (once per frame, for the whole hall). */
function ApplauseDriver() {
  useFrame((state) => {
    const u = applauseUniforms;
    u.uClock.value = state.clock.elapsedTime;
    u.uT.value = phaseTime();
    const off = 1e6;
    if (stage.phase === "entrance" || stage.phase === "poised") {
      // Seated applause for the conductor; it dies away before the downbeat.
      // (poised's clock restarts, so shift it onto the entrance's timeline.)
      const shift = stage.phase === "poised" ? -5.2 : 0;
      u.uClapOn.value = 0.1 + shift;
      u.uClapOff.value = APPLAUSE_HOLD.entrance + 0.4 + shift;
      u.uStandOn.value = off;
      u.uStandOff.value = off;
    } else if (stage.phase === "ovation") {
      // A standing ovation: clapping from the first moment, rising in waves, then sitting.
      u.uClapOn.value = 0.2;
      u.uClapOff.value = APPLAUSE_HOLD.ovation + 1.4;
      u.uStandOn.value = 0.9;
      u.uStandOff.value = APPLAUSE_HOLD.ovation + 1.6;
    } else {
      u.uClapOn.value = off;
      u.uClapOff.value = off;
      u.uStandOn.value = off;
      u.uStandOff.value = off;
    }
  });
  return null;
}

/** Fills seats with patrons (about 3 in 4 taken), seated a little into each seat. */
function seatPatrons(seats: Xf[], seed: number, occupancy = 0.72): Xf[] {
  const out: Xf[] = [];
  let k = seed;
  for (const seat of seats) {
    k = (k * 1103515245 + 12345) & 0x7fffffff;
    if (k % 100 >= occupancy * 100) continue;
    const ry = seat.r?.[1] ?? 0;
    // 4 cm toward the seat back (local −z), 10 cm down onto the cushion.
    out.push({
      p: [seat.p[0] - Math.sin(ry) * 0.04, seat.p[1] - 0.1, seat.p[2] - Math.cos(ry) * 0.04],
      s: [1, 0.95 + (k % 10) * 0.012, 1],
      r: [0, ry, 0],
      c: PATRON_COLOURS[k % PATRON_COLOURS.length],
    });
  }
  return out;
}

function Stalls() {
  const { seats, patrons } = useMemo(() => {
    const seats: Xf[] = [];
    for (let row = 0; row < 20; row++) {
      const z = HALL.stageFront + 3 + row * 1.05;
      const y = 0.05 + row * 0.07;
      for (let x = -12.6; x <= 12.6; x += 0.56) {
        if (Math.abs(x) < 0.8) continue; // centre aisle
        if (Math.abs(Math.abs(x) - 8.2) < 0.45) continue; // side aisles
        seats.push({ p: [x, y + 0.42, z], s: [1, 1, 1], r: [0, Math.PI, 0] });
      }
    }
    return { seats, patrons: seatPatrons(seats, 0) };
  }, []);

  return (
    <group>
      <Seats items={seats} />
      <Patrons items={patrons} />
    </group>
  );
}

/** Crystal chandeliers: rings of glowing drops and candle bulbs. */
function Chandeliers() {
  const positions: [number, number, number][] = [
    [0, 14.2, 6],
    [0, 14.2, 15],
    [0, 14.2, 24],
  ];
  const { drops, bulbs, rings } = useMemo(() => {
    const drops: Xf[] = [];
    const bulbs: Xf[] = [];
    const rings: Xf[] = [];
    for (const [cx, cy, cz] of positions) {
      for (const [r, y, n] of [
        [1.25, 0, 22],
        [0.9, -0.55, 16],
        [0.55, -1.05, 10],
      ] as const) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          drops.push({ p: [cx + Math.cos(a) * r, cy + y - 0.18, cz + Math.sin(a) * r], s: [0.06, 0.16, 0.06] });
          if (i % 2 === 0) bulbs.push({ p: [cx + Math.cos(a) * r, cy + y + 0.12, cz + Math.sin(a) * r], s: [0.05, 0.08, 0.05] });
        }
        rings.push({ p: [cx, cy + y, cz], s: [r, 1, r] });
      }
    }
    return { drops, bulbs, rings };
  }, []);

  const torus = useMemo(() => new THREE.TorusGeometry(1, 0.025, 6, 48).rotateX(Math.PI / 2), []);
  const drop = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const bulb = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);

  return (
    <group>
      <Boxes items={rings} material={mat.gold} geometry={torus} />
      <Boxes items={drops} material={mat.crystal} geometry={drop} />
      <Boxes items={bulbs} material={mat.bulb} geometry={bulb} />
      {positions.map(([x, y, z]) => (
        <group key={z}>
          <mesh position={[x, (y + HALL.height) / 2 + 0.3, z]} geometry={unitBox} scale={[0.04, HALL.height - y - 0.6, 0.04]} material={mat.goldDim} />
          <mesh position={[x, y - 1.35, z]} material={mat.crystal}>
            <sphereGeometry args={[0.22, 16, 12]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Hall() {
  return (
    <group>
      <Shell />
      <StageArchitecture />
      <Balconies />
      <Stalls />
      <ApplauseDriver />
      <Chandeliers />
    </group>
  );
}

export const CHANDELIER_LIGHTS: [number, number, number][] = [
  [0, 13.4, 6],
  [0, 13.4, 15],
  [0, 13.4, 24],
];
