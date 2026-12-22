import { CameraControls, Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useEffect, useMemo, useRef, useState, type JSX } from "react";
import * as THREE from "three";
import { PEEK, clock, getEngine, useSymphony, type CameraPreset } from "../state/store";
import { CHANDELIER_LIGHTS, HALL, Hall } from "./Hall";
import { Orchestra } from "./Orchestra";
import { sectionCentre } from "./seating";

type View = { pos: [number, number, number]; target: [number, number, number] };

const VIEWS: Record<Exclude<CameraPreset, "follow">, View> = {
  "grand-tier": { pos: [0, 7.4, 16.5], target: [0, 1.9, -4.2] },
  stalls: { pos: [2.6, 2.25, 6.8], target: [0, 2.0, -4] },
  box: { pos: [-11.2, 6.7, 2.4], target: [0.5, 1.6, -4.6] },
  podium: { pos: [1.0, 3.55, -0.3], target: [-0.3, 1.6, -5.4] },
  cellos: { pos: [5.6, 2.35, -1.6], target: [-0.6, 1.85, -5.2] },
  brass: { pos: [1.4, 4.9, -11.1], target: [-0.6, 1.6, -2.2] },
};

/** Sections worth following with the camera, in order of preference. */
const MELODY_PARTS = ["solo", "vln1", "fl", "ob", "cl", "tpt", "vln2", "vla", "vc", "hn", "timp"];

/** Moves the camera between seats, keeps the listener's ears with it. */
function CameraDirector() {
  const controls = useRef<CameraControls>(null!);
  const preset = useSymphony((s) => s.camera);
  const performance = useSymphony((s) => s.performance);
  const camera = useThree((s) => s.camera);
  const follow = useRef({ part: "", since: -99 });
  const fwd = new THREE.Vector3();

  useEffect(() => {
    const c = controls.current;
    c.setBoundary(new THREE.Box3(new THREE.Vector3(-HALL.halfWidth + 0.6, 0.8, HALL.front + 1), new THREE.Vector3(HALL.halfWidth - 0.6, HALL.height - 1.5, HALL.back - 0.8)));
    c.minDistance = 0.5;
    c.maxDistance = 40;
    c.smoothTime = 0.9;
    c.draggingSmoothTime = 0.15;
  }, []);

  useEffect(() => {
    if (preset === "follow") {
      follow.current = { part: "", since: -99 };
      return;
    }
    const v = VIEWS[preset];
    void controls.current.setLookAt(...v.pos, ...v.target, true);
  }, [preset]);

  useFrame((state) => {
    const t = clock.time;
    if (preset === "follow") {
      // Cut to whichever melodic section is busiest, but not too often.
      let best = follow.current.part || "vln1";
      let bestScore = -1;
      for (const id of MELODY_PARTS.filter((p) => performance.parts.has(p))) {
        const a = performance.activity(id, t) + (id === follow.current.part ? 0.08 : 0);
        if (a > bestScore) {
          bestScore = a;
          best = id;
        }
      }
      if (best !== follow.current.part && t - follow.current.since > 4.5) {
        follow.current = { part: best, since: t };
        const [x, y, z] = sectionCentre(best);
        const side = x < 0 ? -1 : 1;
        void controls.current.setLookAt(x + side * 2.2 + 0.4, y + 0.9, z + 3.6, x * 0.85, y - 0.25, z, true);
      }
      // Slow drift keeps the shot alive.
      controls.current.azimuthAngle += Math.sin(state.clock.elapsedTime * 0.2) * 0.0004;
    }

    const engine = getEngine();
    if (engine) {
      camera.getWorldDirection(fwd);
      engine.setListener(camera.position, fwd, camera.up);
    }
  });

  return <CameraControls ref={controls} makeDefault />;
}

/** A spotlight whose target lives in the scene graph, so its aim stays correct. */
function Spot({ aim, ...props }: { aim: [number, number, number] } & Omit<JSX.IntrinsicElements["spotLight"], "target">) {
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => void target.position.set(...aim), [target, aim]);
  return (
    <>
      <primitive object={target} />
      <spotLight {...props} target={target} />
    </>
  );
}

/** House lights dim when the music begins; the stage brightens. */
function Lighting() {
  const playing = useSymphony((s) => s.playing);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const chand = useRef<THREE.PointLight[]>([]);
  const key = useRef<THREE.SpotLight>(null!);
  const level = useRef(1);

  useFrame((_, dt) => {
    level.current += ((playing ? 0.35 : 1) - level.current) * (1 - Math.exp(-dt * 0.8));
    const l = level.current;
    hemi.current.intensity = 0.35 + 0.55 * l;
    chand.current.forEach((p) => p && (p.intensity = 40 + 110 * l));
    key.current.intensity = 380 + (1 - l) * 260;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffe8c8", "#3a1d12", 0.9]} />
      <Spot
        ref={key}
        aim={KEY_AIM}
        position={[0, 15.5, 9]}
        angle={0.5}
        penumbra={0.75}
        distance={45}
        decay={1.6}
        color="#ffe3bd"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-camera-near={4}
        shadow-camera-far={40}
      />
      <Spot aim={LEFT_AIM} position={[-12, 12, 2]} angle={0.45} penumbra={0.9} intensity={160} distance={40} decay={1.6} color="#ffd6a8" />
      <Spot aim={RIGHT_AIM} position={[12, 12, 2]} angle={0.45} penumbra={0.9} intensity={160} distance={40} decay={1.6} color="#ffd6a8" />
      <pointLight position={[0, 9, -9]} intensity={50} distance={18} decay={1.8} color="#ffcf8a" />
      {CHANDELIER_LIGHTS.map((p, i) => (
        <pointLight key={i} ref={(el) => void (el && (chand.current[i] = el))} position={p} intensity={150} distance={30} decay={1.7} color="#ffd29a" />
      ))}
    </>
  );
}

const KEY_AIM: [number, number, number] = [0, 1.1, -4];
const LEFT_AIM: [number, number, number] = [2, 1.2, -5];
const RIGHT_AIM: [number, number, number] = [-2, 1.2, -5];

function Effects() {
  const quality = useSymphony((s) => s.quality);
  const high = quality === "high";
  return (
    high ? (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <N8AO aoRadius={0.9} intensity={2.2} distanceFalloff={0.6} halfRes quality="performance" />
        <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.9} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.28} darkness={0.62} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <SMAA />
      </EffectComposer>
    ) : (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom mipmapBlur intensity={0.6} luminanceThreshold={0.9} luminanceSmoothing={0.2} radius={0.6} />
        <Vignette offset={0.28} darkness={0.62} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <SMAA />
      </EffectComposer>
    )
  );
}

export function Scene() {
  const quality = useSymphony((s) => s.quality);
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={quality === "high" ? dpr : 1}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: VIEWS["grand-tier"].pos, fov: 42, near: 0.05, far: 120 }}
    >
      <color attach="background" args={["#0b0605"]} />
      <fog attach="fog" args={["#140a06", 30, 70]} />
      <PerformanceMonitor onIncline={() => setDpr(Math.min(2, window.devicePixelRatio))} onDecline={() => setDpr(1)} flipflops={3} />
      <Suspense fallback={null}>
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#ffd9a6" position={[0, 6, 6]} scale={[12, 3, 1]} />
          <Lightformer form="ring" intensity={4} color="#ffe2b8" position={[0, 9, 0]} scale={3} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={1.2} color="#b5141f" position={[-8, 1, 0]} rotation-y={Math.PI / 2} scale={[10, 2, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#b5141f" position={[8, 1, 0]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} />
        </Environment>
        <Hall />
        <Orchestra />
      </Suspense>
      <Lighting />
      <CameraDirector />
      <Debug />
      {PEEK?.fx === false ? null : <Effects />}
    </Canvas>
  );
}

/** Exposes whole-frame renderer stats (all passes) for headless checks in peek mode. */
function Debug() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (PEEK) gl.info.autoReset = false;
  }, [gl]);
  useFrame(() => {
    if (!PEEK) return;
    (window as unknown as { __stats: unknown }).__stats = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    gl.info.reset();
  });
  return null;
}
