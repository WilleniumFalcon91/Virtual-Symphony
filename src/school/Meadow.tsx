import { Html } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { barPosition } from "../music/meter";
import { Performance, type PartTimeline } from "../music/performance";
import { withCast } from "../stage/animals";
import { LimbPool, withLimbPool } from "../stage/figure";
import { Conductor, StringPlayer, TimpaniPlayer, WindPlayer } from "../stage/musicians";
import { setPhase, stage } from "../stage/stageState";
import { useSymphony } from "../state/store";
import { BAND_POSITIONS, FLOOR_Y, OWL_POS, VIEW } from "./band";
import { BAND_PARTS, type BandPart } from "./songs";
import { schoolClock, tapAnimal, useSchool } from "./store";

/**
 * The Music School's meadow: a wooden bandstand on a summer lawn, with the
 * storybook animals from Kids Mode as a band of four and the owl
 * conducting behind them. The same musicians as the concert hall, played
 * from the same kind of timeline, in a much lighter scene (phones first).
 */

// --- Materials -------------------------------------------------------------------

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

const grassTex = () =>
  canvasTexture(
    256,
    (g, n) => {
      g.fillStyle = "#7fb356";
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 2600; i++) {
        const l = 40 + Math.random() * 22;
        g.fillStyle = `hsl(${88 + Math.random() * 20}, ${40 + Math.random() * 20}%, ${l}%)`;
        g.fillRect(Math.random() * n, Math.random() * n, 1.5, 3 + Math.random() * 3);
      }
    },
    36,
  );

const stripeTex = () =>
  canvasTexture(256, (g, n) => {
    const k = 16;
    for (let i = 0; i < k; i++) {
      g.fillStyle = i % 2 ? "#f7efe0" : "#d9544a";
      g.fillRect((i * n) / k, 0, n / k + 1, n);
    }
  });

const M = {
  wood: new THREE.MeshStandardMaterial({ color: "#a8754a", roughness: 0.75 }),
  woodDark: new THREE.MeshStandardMaterial({ color: "#7a5032", roughness: 0.8 }),
  paint: new THREE.MeshStandardMaterial({ color: "#f6f1e7", roughness: 0.6 }),
  trunk: new THREE.MeshStandardMaterial({ color: "#7a5434", roughness: 0.9 }),
  leaf: [
    new THREE.MeshStandardMaterial({ color: "#5d9a46", roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: "#4d8a3e", roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: "#6fae52", roughness: 0.9, flatShading: true }),
  ],
  cloud: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, emissive: "#ffffff", emissiveIntensity: 0.35 }),
  hit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
};

const SPHERE = new THREE.IcosahedronGeometry(1, 1);
const ROUND = new THREE.SphereGeometry(1, 16, 12);

// --- Scenery ---------------------------------------------------------------------

function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color("#6fb4e6") }, horizon: { value: new THREE.Color("#e9f2ee") } },
        vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader:
          "uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, pow(h, 0.7)), 1.0); }",
      }),
    [],
  );
  return (
    <mesh material={material} renderOrder={-1}>
      <sphereGeometry args={[90, 32, 16]} />
    </mesh>
  );
}

function Ground() {
  const map = useMemo(grassTex, []);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[80, 48]} />
        <meshStandardMaterial map={map} roughness={1} />
      </mesh>
      {/* Rolling hills on the horizon. */}
      {[
        [-30, -45, 22, 6],
        [12, -52, 28, 8],
        [42, -38, 20, 5],
        [-55, -20, 22, 6],
      ].map(([x, z, r, h], i) => (
        <mesh key={i} position={[x, -h * 0.35, z]} scale={[r, h, r]} geometry={ROUND}>
          <meshStandardMaterial color={i % 2 ? "#79ad55" : "#86b95e"} roughness={1} />
        </mesh>
      ))}
    </>
  );
}

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 1, 0]} castShadow material={M.trunk}>
        <cylinderGeometry args={[0.16, 0.24, 2, 8]} />
      </mesh>
      <mesh position={[0, 2.5, 0]} scale={1.3} geometry={SPHERE} material={M.leaf[0]} castShadow />
      <mesh position={[0.6, 2.1, 0.3]} scale={0.9} geometry={SPHERE} material={M.leaf[1]} castShadow />
      <mesh position={[-0.55, 2.2, -0.2]} scale={0.95} geometry={SPHERE} material={M.leaf[2]} castShadow />
    </group>
  );
}

const TREES: [number, number, number][] = [
  [-7, -6, 1.2], [-10.5, -1.5, 1], [-5, -11, 1.4], [6.5, -7, 1.3], [10.5, -2.5, 1.1], [8.5, -12, 1.5],
  [0.5, -13, 1.6], [-13, -9, 1.3], [14, -8, 1.2], [-9.5, 4, 0.9], [10.5, 4.5, 1],
];

function Flowers() {
  const mesh = useMemo(() => {
    const colours = ["#ffffff", "#ffd84d", "#ff8fb1", "#c9a3ff", "#ffffff", "#ffb347"].map((c) => new THREE.Color(c));
    const n = 260;
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const o = new THREE.Object3D();
    let i = 0;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    while (i < n) {
      const r = 4.4 + rnd() * 16;
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (z > 2 && Math.abs(x) < 2.2) continue; // keep the path to the bandstand clear
      o.position.set(x, 0.06, z);
      o.scale.setScalar(0.05 + rnd() * 0.04);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, colours[Math.floor(rnd() * colours.length)]);
      i++;
    }
    return m;
  }, []);
  return <primitive object={mesh} />;
}

function Clouds() {
  const group = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    group.current.children.forEach((c, i) => {
      c.position.x += dt * (0.25 + i * 0.05);
      if (c.position.x > 45) c.position.x = -45;
    });
  });
  const clouds = [
    [-20, 17, -40, 1.3],
    [8, 20, -48, 1.6],
    [30, 15, -36, 1.1],
    [-38, 21, -50, 1.4],
  ];
  return (
    <group ref={group}>
      {clouds.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s * 2.4}>
          <mesh geometry={ROUND} material={M.cloud} scale={[1.6, 0.8, 1]} />
          <mesh geometry={ROUND} material={M.cloud} position={[1.3, -0.2, 0.2]} scale={[1.1, 0.65, 0.9]} />
          <mesh geometry={ROUND} material={M.cloud} position={[-1.3, -0.25, 0]} scale={[1, 0.6, 0.8]} />
        </group>
      ))}
    </group>
  );
}

/** A round wooden bandstand with a striped canopy on posts at the back. */
function Bandstand() {
  const stripes = useMemo(stripeTex, []);
  const posts = [100, 140, 180, 220, 260].map((d) => (d * Math.PI) / 180);
  return (
    <group>
      <mesh position={[0, FLOOR_Y / 2, -0.4]} receiveShadow castShadow material={M.wood}>
        <cylinderGeometry args={[3.5, 3.6, FLOOR_Y, 48]} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.005, -0.4]} rotation-x={-Math.PI / 2} receiveShadow material={M.woodDark}>
        <ringGeometry args={[3.3, 3.5, 48]} />
      </mesh>
      {/* Front step. */}
      <mesh position={[0, FLOOR_Y / 4, 3.25]} receiveShadow material={M.wood}>
        <boxGeometry args={[2.2, FLOOR_Y / 2, 0.5]} />
      </mesh>
      {posts.map((a, i) => (
        <mesh key={i} position={[Math.sin(a) * 3.3, FLOOR_Y + 1.8, -0.4 + Math.cos(a) * 3.3]} castShadow material={M.paint}>
          <cylinderGeometry args={[0.07, 0.08, 3.6, 10]} />
        </mesh>
      ))}
      <mesh position={[0, FLOOR_Y + 4.05, -0.4]} castShadow>
        <coneGeometry args={[4.1, 1.3, 32, 1, true]} />
        <meshStandardMaterial map={stripes} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 4.85, -0.4]} material={M.paint}>
        <sphereGeometry args={[0.14, 12, 8]} />
      </mesh>
    </group>
  );
}

/** A little wooden stool for each seated animal, and a stump for the owl. */
function Seats() {
  return (
    <group>
      {BAND_PARTS.filter((p) => BAND_POSITIONS[p].seated).map((p) => {
        const s = BAND_POSITIONS[p];
        return (
          <group key={p} position={s.pos} rotation-y={s.rot}>
            <mesh position={[0, 0.46, -0.02]} castShadow receiveShadow material={M.woodDark}>
              <cylinderGeometry args={[0.24, 0.24, 0.06, 20]} />
            </mesh>
            {[0, 1, 2].map((i) => {
              const a = (i / 3) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.sin(a) * 0.16, 0.22, -0.02 + Math.cos(a) * 0.16]} material={M.woodDark}>
                  <cylinderGeometry args={[0.025, 0.03, 0.46, 6]} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      <mesh position={[OWL_POS[0], FLOOR_Y + 0.16, OWL_POS[2]]} castShadow receiveShadow material={M.trunk}>
        <cylinderGeometry args={[0.42, 0.48, 0.32, 16]} />
      </mesh>
    </group>
  );
}

// --- The band ----------------------------------------------------------------------

type Player = { root: THREE.Object3D; update(t: number): void; tl: PartTimeline; presence: { podiumYaw: number } };

/**
 * A part's timeline with nothing to play: the animal rests, instrument down.
 * (Players expect at least one note, so it gets one in the far future.)
 */
const FAR = 1e6;
const resting = (tl: PartTimeline): PartTimeline => ({
  ...tl,
  notes: [{ ...tl.notes[0], t0: FAR, t1: FAR + 1 }],
  strokes: tl.strokes.length ? [{ ...tl.strokes[0], t0: FAR, t1: FAR + 1 }] : [],
});

function Band() {
  const performance = useSchool((s) => s.performance);

  const built = useMemo(() => {
    const group = new THREE.Group();
    const pool = new LimbPool(6);
    return withCast("animals", () =>
      withLimbPool(pool, () => {
        const players = BAND_PARTS.map((part) => {
          const tl = performance.parts.get(part)!;
          const seat = BAND_POSITIONS[part];
          const p: Player =
            part === "vln"
              ? new StringPlayer("violin", tl, 1)
              : part === "vc"
                ? new StringPlayer("cello", tl, 0)
                : part === "fl"
                  ? new WindPlayer("flute", tl, 3)
                  : new TimpaniPlayer(tl, 5);
          // Eyes on the visitor rather than the owl behind them.
          p.presence.podiumYaw = 0;
          const holder = new THREE.Group();
          holder.position.set(...seat.pos);
          holder.rotation.y = seat.rot;
          holder.add(p.root);
          group.add(holder);
          return { part, p, holder, own: tl, rest: resting(tl), hop: 0 };
        });

        // The owl faces the visitor (+z); cues turn its head toward each animal.
        const yaw: Record<string, number> = {};
        for (const part of BAND_PARTS) {
          const [x, , z] = BAND_POSITIONS[part].pos;
          yaw[part] = Math.atan2(x - OWL_POS[0], z - OWL_POS[2]);
        }
        const conductor = new Conductor(performance, yaw);
        conductor.root.position.set(...OWL_POS);
        group.add(conductor.root);

        group.add(...pool.objects);
        group.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
        });
        group.updateMatrixWorld(true);
        return { group, players, conductor, pool };
      }),
    );
  }, [performance]);

  useEffect(() => {
    // Back to the concert's own ritual state when the school closes.
    return () => setPhase(useSymphony.getState().phase);
  }, []);

  useFrame(() => {
    const s = useSchool.getState();
    const t = schoolClock.time;
    const phase = s.playing ? "music" : "idle";
    if (stage.phase !== phase) setPhase(phase);
    const beat = performance.tempo.secToBeat(t);
    stage.beat = beat;
    stage.beatsPerBar = barPosition(performance.score.meter, beat).beatsPerBar;
    const awakeCount = BAND_PARTS.filter((p) => s.awake[p]).length;
    stage.loudness = Math.min(1, performance.loudness(t) * Math.sqrt(awakeCount / 4) * (0.35 + s.dynamics * 1.25));

    const now = globalThis.performance.now();
    for (const b of built.players) {
      // A happy hop when cheered.
      const since = s.cheer?.part === b.part ? (now - s.cheer.at) / 1000 : Infinity;
      const hop = since < 0.9 ? Math.abs(Math.sin((since / 0.45) * Math.PI)) * 0.16 * (1 - since / 0.9) : 0;
      if (hop !== b.hop || hop) {
        b.hop = hop;
        b.holder.position.y = BAND_POSITIONS[b.part].pos[1] + hop;
        b.holder.updateMatrixWorld(true);
      }
      const tl = s.awake[b.part] ? b.own : b.rest;
      if (b.p.tl !== tl) b.p.tl = tl;
      b.p.update(t);
    }
    built.conductor.update(t, s.playing);
    built.pool.flush();
  });

  return <primitive object={built.group} />;
}

/** A bush of leafy balls that hides an animal, and pops away to reveal it. */
function buildBush(seedOffset: number) {
  const g = new THREE.Group();
  const balls: [number, number, number, number][] = [
    [0, 0.55, 0, 0.62],
    [-0.48, 0.38, 0.12, 0.46],
    [0.5, 0.4, 0.1, 0.48],
    [-0.2, 1.0, -0.05, 0.42],
    [0.26, 0.98, 0.02, 0.44],
    [0, 0.3, 0.38, 0.4],
  ];
  balls.forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(SPHERE, M.leaf[(i + seedOffset) % 3]);
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    m.castShadow = true;
    g.add(m);
  });
  return g;
}

/** Per animal: the tap target, the glow under it, its bush, name bubble and Zzz. */
function AnimalMarks({ part }: { part: BandPart }) {
  const seat = BAND_POSITIONS[part];
  const performance = useSchool((s) => s.performance);
  const asleep = useSchool((s) => s.asleep[part]);
  const label = useSchool((s) => (s.label?.part === part ? s.label.at : null));
  const bush = useMemo(() => buildBush(part.length), [part]);
  const ring = useRef<THREE.Mesh>(null!);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd86b", transparent: true, opacity: 0, depthWrite: false }), []);
  const state = useRef({ bush: 0, glow: 0, vel: 0 });
  const big = part === "timp" ? 1.35 : 1;

  useFrame((_, dt) => {
    const s = useSchool.getState();
    const st = state.current;
    // Springy bush: overshoots a little as it pops up or away.
    const target = s.hidden[part] ? 1 : 0;
    st.vel += ((target - st.bush) * 140 - st.vel * 14) * dt;
    st.bush = Math.max(0, st.bush + st.vel * dt);
    const k = Math.max(0.0001, st.bush) * big;
    // Narrow enough that each animal has its own bush, with a gap between.
    bush.scale.set(k * 0.66, k, k * 0.75);
    bush.visible = st.bush > 0.01;
    const wiggle = s.hint === part ? Math.sin(globalThis.performance.now() / 55) * 0.09 : 0;
    bush.rotation.z = wiggle;

    // The floor glows under an animal while it sounds (not while it hides).
    const tl = performance.parts.get(part)!;
    const t = schoolClock.time;
    const i = Performance.lastStarted(tl.notes, t);
    const sounding = s.playing && s.awake[part] && !s.hidden[part] && i >= 0 && t < tl.notes[i].t1 + 0.08;
    st.glow += ((sounding ? 1 : 0) - st.glow) * (1 - Math.exp(-dt * (sounding ? 14 : 4)));
    ringMat.opacity = st.glow * 0.38;
    ring.current.scale.setScalar(1 + st.glow * 0.08);
  });

  const head: [number, number, number] = [seat.pos[0], seat.seated ? 1.95 : 2.2, seat.pos[2]];
  return (
    <group>
      <mesh
        position={[seat.pos[0], 0.95, seat.pos[2] + 0.12]}
        material={M.hit}
        onPointerDown={(e) => {
          e.stopPropagation();
          tapAnimal(part);
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <cylinderGeometry args={[seat.reach, seat.reach, 1.9, 12]} />
      </mesh>
      <mesh ref={ring} position={[seat.pos[0], FLOOR_Y + 0.012, seat.pos[2] + 0.1]} rotation-x={-Math.PI / 2} material={ringMat}>
        <circleGeometry args={[seat.reach * 0.95, 32]} />
      </mesh>
      <group position={[seat.pos[0], FLOOR_Y, seat.pos[2] + 0.42]} rotation-y={seat.rot}>
        <primitive object={bush} />
      </group>
      {asleep && (
        <Html position={head} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
          <div className="zzz" aria-hidden="true">
            <span>z</span>
            <span>z</span>
            <span>Z</span>
          </div>
        </Html>
      )}
      {label !== null && (
        <Html position={[head[0], head[1] + 0.25, head[2]]} center zIndexRange={[30, 20]} style={{ pointerEvents: "none" }}>
          <div className="name-bubble" key={label}>
            <span className="name-bubble__animal">{seat.animal}</span>
            <span className="name-bubble__instrument">{seat.instrument}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/**
 * The camera never moves (a toddler would only lose it); it widens its
 * view, then steps back, until the whole band fits the screen.
 */
function Framing() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / s.size.height);
  useEffect(() => {
    // The band, with a margin (a tighter margin on tall phones, where width is scarce).
    const halfWidth = aspect < 1 ? 3.15 : 3.6;
    const halfHeight = 2.05; // room above and below for the owl's words and the buttons
    const [px, py, pz] = VIEW.pos;
    const [tx, ty, tz] = VIEW.target;
    const dir = new THREE.Vector3(px - tx, py - ty, pz - tz);
    const base = dir.length();
    dir.normalize();
    const fovFor = (d: number) => {
      // Smallest vertical fov that fits both width and height at distance d.
      const v = 2 * Math.atan(halfHeight / d);
      const h = 2 * Math.atan(halfWidth / d / aspect);
      return Math.max(v, h);
    };
    let d = base;
    let fov = fovFor(d);
    const MAX = THREE.MathUtils.degToRad(58);
    if (fov > MAX) {
      // Too narrow a screen even at a wide angle: step back.
      fov = MAX;
      d = halfWidth / aspect / Math.tan(MAX / 2);
    }
    camera.fov = Math.max(34, THREE.MathUtils.radToDeg(fov));
    camera.position.set(tx + dir.x * d, ty + dir.y * d, tz + dir.z * d);
    camera.lookAt(tx, ty, tz);
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  return null;
}

export function Meadow() {
  return (
    <Canvas
      className="meadow"
      shadows="soft"
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ position: VIEW.pos, fov: 40, near: 0.1, far: 200 }}
      onPointerMissed={() => (document.body.style.cursor = "")}
    >
      <fog attach="fog" args={["#e3efe9", 40, 95]} />
      <Sky />
      <hemisphereLight args={["#dff1ff", "#6f8f4a", 1.25]} />
      <directionalLight
        position={[6, 11, 7]}
        intensity={2.4}
        color="#fff3dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-6}
        shadow-camera-near={2}
        shadow-camera-far={30}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Ground />
      <Flowers />
      <Clouds />
      {TREES.map(([x, z, s], i) => (
        <Tree key={i} x={x} z={z} s={s} />
      ))}
      <Bandstand />
      <Seats />
      <Band />
      {BAND_PARTS.map((p) => (
        <AnimalMarks key={p} part={p} />
      ))}
      <Framing />
    </Canvas>
  );
}
