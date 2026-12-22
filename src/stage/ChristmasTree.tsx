import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mat } from "./materials";
import { STAGE_Y } from "./seating";
import { stage } from "./stageState";

/**
 * A grand Christmas tree at the back of the stage, audience left, clear of
 * the risers: layered fir boughs, twinkling warm lights that swell with the
 * orchestra, glass baubles, a gold bead garland, a gilded star and presents.
 * Procedural and instanced: a handful of draw calls.
 */

/** Where it stands (base of the trunk) and how big it is, in metres. */
const BASE: [number, number, number] = [-8.7, STAGE_Y, -6.1];
const HEIGHT = 6.3;
const SKIRT = 0.38; // the lowest boughs start this high
const RADIUS = 2.05;

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Radius of the tree's silhouette at height y (above the base). */
function radiusAt(y: number) {
  const t = Math.max(0, Math.min(1, (y - SKIRT) / (HEIGHT - SKIRT)));
  return RADIUS * Math.pow(1 - t, 0.92);
}

/** A point just inside the boughs' tips, at height y and angle a; d = 1 is the tip line. */
function surface(y: number, a: number, d: number): THREE.Vector3 {
  const r = radiusAt(y) * d;
  // Boughs droop, so the outer surface sits a little lower than the whorl.
  return new THREE.Vector3(Math.cos(a) * r, y - r * 0.16, Math.sin(a) * r);
}

const dummy = new THREE.Object3D();

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, fill: (mesh: THREE.InstancedMesh) => void) {
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    fill(m);
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [ref, fill]);
}

// --- Geometry and materials, made once --------------------------------------

/** A bough: a flattened cone whose tip points along +x. */
const boughGeo = (() => {
  const g = new THREE.ConeGeometry(0.5, 1, 7, 1);
  g.rotateZ(-Math.PI / 2);
  return g;
})();
const needles = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.78, metalness: 0, flatShading: true });
const coreMat = new THREE.MeshStandardMaterial({ color: "#0d2416", roughness: 0.9 });
const leaderMat = new THREE.MeshStandardMaterial({ color: "#1f4a2a", roughness: 0.8 });
const bark = new THREE.MeshStandardMaterial({ color: "#3a2416", roughness: 0.85 });
const sphere = new THREE.SphereGeometry(1, 18, 12);
const bead = new THREE.SphereGeometry(1, 8, 6);
const bauble = new THREE.MeshPhysicalMaterial({ color: "#ffffff", metalness: 0.7, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const box = new THREE.BoxGeometry(1, 1, 1);
const paper = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.05 });
const ribbon = new THREE.MeshStandardMaterial({ color: "#e2bd6a", metalness: 0.85, roughness: 0.3 });
const starMat = new THREE.MeshStandardMaterial({ color: "#ffd77a", emissive: "#ffc04a", emissiveIntensity: 3.2, metalness: 0.9, roughness: 0.25, toneMapped: false });

const starGeo = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.17 : 0.42;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 2 });
  g.center();
  return g;
})();

/** A soft round glow behind the star, drawn additively. */
const haloTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,226,160,1)");
  grad.addColorStop(0.25, "rgba(255,200,110,0.45)");
  grad.addColorStop(1, "rgba(255,180,80,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// --- The tree ----------------------------------------------------------------

export function ChristmasTree() {
  return (
    <group position={BASE} rotation-y={0.35}>
      <Trunk />
      <Boughs />
      <Garland />
      <Baubles />
      <Lights />
      <Star />
      <Presents />
    </group>
  );
}

function Trunk() {
  return (
    <group>
      {/* Velvet tree skirt with a gilded hem */}
      <mesh position={[0, 0.012, 0]} material={mat.velvet} receiveShadow>
        <cylinderGeometry args={[RADIUS * 1.05, RADIUS * 1.08, 0.024, 48]} />
      </mesh>
      <mesh position={[0, 0.026, 0]} rotation-x={-Math.PI / 2} material={mat.gold}>
        <torusGeometry args={[RADIUS * 1.06, 0.022, 8, 64]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={bark} castShadow>
        <cylinderGeometry args={[0.1, 0.16, 1, 10]} />
      </mesh>
      {/* The leader: the slim top shoot the star sits on */}
      <mesh position={[0, HEIGHT - 0.22, 0]} material={leaderMat}>
        <coneGeometry args={[0.05, 0.5, 6]} />
      </mesh>
      {/* A dark core so no light shows through between the boughs */}
      <mesh position={[0, SKIRT + (HEIGHT - SKIRT) * 0.4, 0]} material={coreMat}>
        <coneGeometry args={[RADIUS * 0.72, (HEIGHT - SKIRT) * 0.8, 16]} />
      </mesh>
    </group>
  );
}

function Boughs() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const r = rand(7);
    const out: { y: number; a: number; len: number; droop: number; tone: number }[] = [];
    const WHORLS = 34;
    for (let k = 0; k < WHORLS; k++) {
      const t = k / (WHORLS - 1);
      // The top whorl sits just under the leader.
      const y = SKIRT + t * (HEIGHT - SKIRT - 0.3);
      const n = Math.round(4 + 26 * Math.pow(1 - t, 0.8));
      const turn = r() * Math.PI * 2;
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < n; i++) {
          const a = turn + ((i + layer * 0.37 + r() * 0.3) / n) * Math.PI * 2;
          const reach = radiusAt(y) * (layer === 0 ? 1 : layer === 1 ? 0.86 : 0.7);
          const len = reach * (0.88 + r() * 0.22);
          if (len < 0.09) continue;
          // Lower boughs hang under their weight; the young ones at the crown reach upward.
          const droop = 0.4 - Math.pow(t, 1.6) * 0.95 + (r() - 0.5) * 0.2;
          out.push({ y: y + (layer - 1) * 0.05 * (1 - t * 0.7) + (r() - 0.5) * 0.05, a, len, droop, tone: r() });
        }
      }
    }
    return out;
  }, []);
  const fill = useMemo(
    () => (m: THREE.InstancedMesh) => {
      const c = new THREE.Color();
      items.forEach((b, i) => {
        dummy.position.set(0, b.y, 0);
        dummy.rotation.set(0, -b.a, -b.droop, "YZX");
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dummy.translateX(b.len / 2);
        // Bushier sprigs: thick near the trunk, spreading wide.
        const th = 0.08 + b.len * 0.26;
        dummy.scale.set(b.len, th, th * 1.9);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        // Deep fir greens, a few boughs lit a touch brighter.
        c.setHSL(0.36 + b.tone * 0.04, 0.55 + b.tone * 0.15, 0.075 + b.tone * 0.07);
        m.setColorAt(i, c);
      });
    },
    [items],
  );
  useInstances(ref, fill);
  return <instancedMesh ref={ref} args={[boughGeo, needles, items.length]} castShadow receiveShadow />;
}

/** A strand of gold beads, draped in loops as it spirals up. */
function Garland() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const points = useMemo(() => {
    const out: THREE.Vector3[] = [];
    const TURNS = 5.5;
    const N = 900;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const y = SKIRT + 0.25 + u * (HEIGHT - SKIRT - 0.6);
      const a = u * TURNS * Math.PI * 2;
      // Swags hang between the boughs it rests on: shallower where the tree is narrow.
      const r = radiusAt(y);
      const swag = Math.pow(Math.sin(a * 4), 2) * 0.11 * (r / RADIUS);
      out.push(surface(y - swag, a, 1.0));
    }
    return out;
  }, []);
  const fill = useMemo(
    () => (m: THREE.InstancedMesh) => {
      points.forEach((p, i) => {
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.022);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      });
    },
    [points],
  );
  useInstances(ref, fill);
  return <instancedMesh ref={ref} args={[bead, mat.gold, points.length]} />;
}

const BAUBLE_COLORS = ["#9b0f1f", "#c79a3c", "#efe6d4", "#6d0a16", "#d9b062", "#b8c4cf"];

function Baubles() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const r = rand(31);
    const out: { p: THREE.Vector3; s: number; c: string }[] = [];
    const N = 165;
    for (let i = 0; i < N; i++) {
      // More near the wide bottom, but all the way up to the crown.
      const t = 1 - Math.pow(1 - r(), 0.62);
      const y = SKIRT + 0.15 + t * (HEIGHT - SKIRT - 0.32);
      const a = i * 2.39996 + r() * 0.4;
      // Smaller ornaments where the boughs are short.
      const fit = Math.min(1, 0.45 + radiusAt(y) / 1.1);
      out.push({ p: surface(y, a, 0.93), s: (0.065 + r() * 0.045 + (1 - t) * 0.02) * fit, c: BAUBLE_COLORS[i % BAUBLE_COLORS.length] });
    }
    return out;
  }, []);
  const fill = useMemo(
    () => (m: THREE.InstancedMesh) => {
      const c = new THREE.Color();
      items.forEach((b, i) => {
        dummy.position.copy(b.p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.s);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, c.set(b.c));
      });
    },
    [items],
  );
  useInstances(ref, fill);
  return <instancedMesh ref={ref} args={[sphere, bauble, items.length]} castShadow />;
}

/** Warm fairy lights: each twinkles at its own pace, and all swell gently with the music. */
function Lights() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  const items = useMemo(() => {
    const r = rand(53);
    const out: { p: THREE.Vector3; phase: number; speed: number; warm: number }[] = [];
    const N = 460;
    for (let i = 0; i < N; i++) {
      const t = 1 - Math.pow(1 - r(), 0.6);
      const y = SKIRT + 0.1 + t * (HEIGHT - SKIRT - 0.12);
      const a = i * 2.39996 * 1.618 + r() * 0.6;
      out.push({ p: surface(y, a, 0.9 + r() * 0.12), phase: r() * Math.PI * 2, speed: 0.6 + r() * 1.6, warm: r() });
    }
    return out;
  }, []);
  const fill = useMemo(
    () => (m: THREE.InstancedMesh) => {
      const c = new THREE.Color(1, 1, 1);
      items.forEach((l, i) => {
        dummy.position.copy(l.p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.018);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, c);
      });
    },
    [items],
  );
  useInstances(ref, fill);
  const swell = useRef(0);
  useFrame((state, dt) => {
    const m = ref.current;
    if (!m?.instanceColor) return;
    const time = state.clock.elapsedTime;
    const music = stage.phase === "music" ? stage.loudness : 0;
    swell.current += (music - swell.current) * (1 - Math.exp(-dt * 1.5));
    const lift = 1 + swell.current * 0.7;
    const arr = m.instanceColor.array as Float32Array;
    let sum = 0;
    items.forEach((l, i) => {
      const tw = 0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(time * l.speed + l.phase), 2);
      const k = 5.2 * tw * lift;
      sum += tw;
      // Warm white, a few a little more golden.
      arr[i * 3] = k;
      arr[i * 3 + 1] = k * (0.78 - l.warm * 0.08);
      arr[i * 3 + 2] = k * (0.48 - l.warm * 0.12);
    });
    m.instanceColor.needsUpdate = true;
    if (glow.current) glow.current.intensity = (7 + 5 * swell.current) * (sum / items.length);
  });
  return (
    <>
      <instancedMesh ref={ref} args={[sphere, bulbMat, items.length]} />
      {/* The tree's own warm light on the floor and the nearby boughs */}
      <pointLight ref={glow} position={[0, 1.6, 0.9]} intensity={7} distance={7} decay={1.7} color="#ffbf73" />
    </>
  );
}

function Star() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    g.rotation.y = Math.sin(state.clock.elapsedTime * 0.25) * 0.35;
    const pulse = 1 + 0.06 * Math.sin(state.clock.elapsedTime * 1.3);
    starMat.emissiveIntensity = 3.2 * pulse;
  });
  return (
    <group ref={ref} position={[0, HEIGHT + 0.08, 0]}>
      <mesh geometry={starGeo} material={starMat} />
      <sprite scale={[1.6, 1.6, 1]}>
        <spriteMaterial map={haloTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0.75} />
      </sprite>
    </group>
  );
}

const WRAPS = ["#8e1424", "#1f4a32", "#efe6d4", "#c9a04c", "#5c0b16", "#2a3b5c", "#e8dcc2"];

function Presents() {
  const boxes = useRef<THREE.InstancedMesh>(null);
  const bands = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const r = rand(97);
    const out: { p: THREE.Vector3; s: THREE.Vector3; yaw: number; c: string }[] = [];
    const spots = [0.2, 0.9, 1.5, 2.3, 3.0, 3.7, 4.4, 5.2, 5.8];
    spots.forEach((a, i) => {
      const w = 0.32 + r() * 0.3;
      const h = 0.2 + r() * 0.28;
      const d = 0.3 + r() * 0.25;
      const rr = RADIUS * (0.72 + r() * 0.28);
      out.push({ p: new THREE.Vector3(Math.cos(a) * rr, h / 2 + 0.025, Math.sin(a) * rr), s: new THREE.Vector3(w, h, d), yaw: r() * Math.PI, c: WRAPS[i % WRAPS.length] });
    });
    // A small one stacked on a large one.
    const big = out[3];
    out.push({ p: new THREE.Vector3(big.p.x, big.s.y + 0.025 + 0.09, big.p.z), s: new THREE.Vector3(0.2, 0.18, 0.2), yaw: big.yaw + 0.5, c: "#c9a04c" });
    return out;
  }, []);
  const fillBoxes = useMemo(
    () => (m: THREE.InstancedMesh) => {
      const c = new THREE.Color();
      items.forEach((b, i) => {
        dummy.position.copy(b.p);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.copy(b.s);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, c.set(b.c));
      });
    },
    [items],
  );
  const fillBands = useMemo(
    () => (m: THREE.InstancedMesh) => {
      items.forEach((b, i) => {
        // Two ribbons crossing over the top, just proud of the paper.
        for (let k = 0; k < 2; k++) {
          dummy.position.copy(b.p);
          dummy.rotation.set(0, b.yaw, 0);
          dummy.scale.set(k ? b.s.x * 1.02 : 0.045, b.s.y * 1.02, k ? 0.045 : b.s.z * 1.02);
          dummy.updateMatrix();
          m.setMatrixAt(i * 2 + k, dummy.matrix);
        }
      });
    },
    [items],
  );
  useInstances(boxes, fillBoxes);
  useInstances(bands, fillBands);
  return (
    <>
      <instancedMesh ref={boxes} args={[box, paper, items.length]} castShadow receiveShadow />
      <instancedMesh ref={bands} args={[box, ribbon, items.length * 2]} castShadow />
    </>
  );
}
