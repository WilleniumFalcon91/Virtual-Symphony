import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Text } from "@react-three/drei";
import fontUrl from "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff?url";
import { mat } from "./materials";
import { STAGE_Y } from "./seating";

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

  const { decks, rails, seats, posts } = useMemo(() => {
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
        for (let z = z0 + 0.7; z < z1 - depth - 0.3; z += 0.62)
          for (let row = 0; row < 2; row++) seats.push({ p: [side * (W - depth + 0.7 + row * 1.0), y + 0.25 + row * 0.35, z], s: [0.5, 0.5, 0.5], r: [0, (-side * Math.PI) / 2, 0] });
        for (let z = z0; z < z1; z += 3.2) posts.push({ p: [side * (W - depth + 0.15), y / 2, z], s: [0.18, y, 0.18] });
      }
      // Back balcony
      decks.push({ p: [0, y - 0.2, back - depth / 2], s: [W * 2 - depth * 2, 0.4, depth] });
      rails.push({ p: [0, y + 0.45, back - depth], s: [W * 2 - depth * 2, 0.9, 0.12] });
      rails.push({ p: [0, y - 0.55, back - depth + 0.02], s: [W * 2 - depth * 2, 0.5, 0.16] });
      for (let x = -W + depth + 0.5; x < W - depth - 0.3; x += 0.62)
        for (let row = 0; row < 2; row++) seats.push({ p: [x, y + 0.25 + row * 0.35, back - depth + 0.7 + row * 1.0], s: [0.5, 0.5, 0.5], r: [0, Math.PI, 0] });
    }
    return { decks, rails, seats, posts };
  }, [W, back, front]);

  return (
    <group>
      <Boxes items={decks} material={mat.plasterShade} />
      <Boxes items={rails} material={mat.gold} />
      <Boxes items={posts} material={mat.goldDim} />
      <Seats items={seats} />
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

/** Audience silhouettes: torso + head, merged, with per-instance colour. */
const patronGeometry = (() => {
  const body = new THREE.CapsuleGeometry(0.19, 0.38, 4, 10);
  body.translate(0, 0.42, -0.05);
  const head = new THREE.SphereGeometry(0.11, 12, 10);
  head.translate(0, 0.86, -0.04);
  return mergeGeometries([body, head]);
})();
const patronMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8 });

const PATRON_COLOURS = ["#141418", "#1d1a24", "#2b1418", "#10151f", "#3a2a22", "#222", "#4a1820", "#1b2a24", "#5b4a3a"];

function Stalls() {
  const { seats, patrons } = useMemo(() => {
    const seats: Xf[] = [];
    const patrons: Xf[] = [];
    let k = 0;
    for (let row = 0; row < 20; row++) {
      const z = HALL.stageFront + 3 + row * 1.05;
      const y = 0.05 + row * 0.07;
      for (let x = -12.6; x <= 12.6; x += 0.56) {
        if (Math.abs(x) < 0.8) continue; // centre aisle
        if (Math.abs(Math.abs(x) - 8.2) < 0.45) continue; // side aisles
        const p: [number, number, number] = [x, y + 0.42, z];
        seats.push({ p, s: [1, 1, 1], r: [0, Math.PI, 0] });
        k = (k * 1103515245 + 12345) & 0x7fffffff;
        if (k % 100 < 72) patrons.push({ p: [x, y + 0.32, z - 0.04], s: [1, 0.95 + (k % 10) * 0.012, 1], r: [0, Math.PI, 0], c: PATRON_COLOURS[k % PATRON_COLOURS.length] });
      }
    }
    return { seats, patrons };
  }, []);

  return (
    <group>
      <Seats items={seats} />
      <Boxes items={patrons} material={patronMaterial} geometry={patronGeometry} />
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
      <Chandeliers />
    </group>
  );
}

export const CHANDELIER_LIGHTS: [number, number, number][] = [
  [0, 13.4, 6],
  [0, 13.4, 15],
  [0, 13.4, 24],
];
