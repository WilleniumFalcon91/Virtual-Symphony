import { CameraControls, Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useEffect, useMemo, useRef, useState, type JSX } from "react";
import * as THREE from "three";
import { PEEK, clock, getEngine, useSymphony, type CameraPreset } from "../state/store";
import { spotlightLayout } from "../ui/device";
import { SectionTargets } from "./SectionTargets";
import { ChristmasTree } from "./ChristmasTree";
import { CHANDELIER_LIGHTS, HALL, Hall } from "./Hall";
import { Orchestra } from "./Orchestra";
import { DustMotes, Snow } from "./Atmosphere";
import { PODIUM, sectionCentre } from "./seating";
import { phaseTime, stage } from "./stageState";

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
  const spotlight = useSymphony((s) => s.spotlight);
  const camera = useThree((s) => s.camera);
  const follow = useRef({ part: "", since: -99, phrase: -1, push: 0, shot: "" });
  const fwd = new THREE.Vector3();

  useEffect(() => {
    const c = controls.current;
    c.setBoundary(new THREE.Box3(new THREE.Vector3(-HALL.halfWidth + 0.6, 0.8, HALL.front + 1), new THREE.Vector3(HALL.halfWidth - 0.6, HALL.height - 1.5, HALL.back - 0.8)));
    c.minDistance = 0.5;
    c.maxDistance = 40;
    c.smoothTime = 0.9;
    c.draggingSmoothTime = 0.15;
    // Dev only: lets test scripts aim the camera (window.__cam.setLookAt(...)).
    if (import.meta.env.DEV) (window as unknown as { __cam: CameraControls }).__cam = c;
  }, []);

  useEffect(() => {
    const c = controls.current;
    if (spotlight) {
      // Glide to the section, seen from the audience's side and a little above,
      // further back and higher for the rows at the back.
      const [x, y, z] = sectionCentre(spotlight);
      const r = Math.hypot(x - PODIUM[0], z - PODIUM[2]);
      const dir = new THREE.Vector3(x < 0 ? -0.3 : 0.3, 0.48 + r * 0.03, 1).normalize();
      const d = 6.2 + r * 0.35;
      void c.setLookAt(x + dir.x * d, y + dir.y * d, z + dir.z * d, x, y - 0.2, z, true);
      // Keep the section clear of the panel: shift the view toward the open side.
      const fovHalf = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2);
      const { side, fraction } = spotlightLayout();
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const half = d * Math.tan(fovHalf);
      if (side === "right") void c.setFocalOffset(fraction * half * aspect, 0, 0, true);
      else void c.setFocalOffset(0, fraction * half, 0, true);
      return;
    }
    void c.setFocalOffset(0, 0, 0, true);
    if (preset === "follow") {
      follow.current = { part: "", since: -99, phrase: -1, push: 0, shot: "" };
      return;
    }
    const v = VIEWS[preset];
    void c.setLookAt(...v.pos, ...v.target, true);
  }, [preset, spotlight, camera]);

  useFrame((state, dt) => {
    const t = clock.time;
    if (preset === "follow" && !spotlight) {
      const f = follow.current;
      const c = controls.current;
      const phase = stage.phase;
      if (phase !== "music") {
        // The ritual: the whole stage while tuning; the podium from the stalls for the bows.
        const shot = phase === "tuning" || phase === "idle" ? "wide" : "podium";
        if (f.shot !== shot) {
          f.shot = shot;
          f.part = "";
          if (shot === "wide") void c.setLookAt(...VIEWS["grand-tier"].pos, ...VIEWS["grand-tier"].target, true);
          else void c.setLookAt(PODIUM[0] + 1.6, PODIUM[1] + 1.9, PODIUM[2] + 5.2, PODIUM[0], PODIUM[1] + 1.45, PODIUM[2] - 0.6, true);
        }
      } else {
        // Follow the melody, cutting only where a phrase begins (and not twice in a row).
        const starts = performance.phraseStarts;
        let pi = -1;
        while (pi + 1 < starts.length && starts[pi + 1] <= t + 0.15) pi++;
        const newPhrase = pi !== f.phrase;
        f.phrase = pi;
        let best = f.part || "vln1";
        let bestScore = -1;
        for (const id of MELODY_PARTS.filter((p) => performance.parts.has(p))) {
          const a = performance.activity(id, t) + (id === f.part ? 0.1 : 0);
          if (a > bestScore) {
            bestScore = a;
            best = id;
          }
        }
        const held = t - f.since;
        const canCut = !f.part || (newPhrase && held > 7) || held > 22 || f.shot !== "music";
        if (best !== f.part && canCut) {
          f.part = best;
          f.since = t;
          f.shot = "music";
        }
        // Lean in as the music swells; ease back as it settles. Drift slowly around the section.
        f.push += (stage.loudness - f.push) * (1 - Math.exp(-dt * 0.35));
        const [x, y, z] = sectionCentre(f.part);
        const side = x < 0 ? -1 : 1;
        const near = 1.08 - f.push * 0.22;
        const drift = Math.sin(state.clock.elapsedTime * 0.05) * 0.5;
        void c.setLookAt(
          x + (side * 2.2 + 0.4 + drift) * near,
          y + 0.9 * near + 0.15,
          z + 3.6 * near,
          x * 0.85,
          y - 0.25,
          z,
          true,
        );
      }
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

/**
 * House lights follow the ritual (dim for tuning, dark for the music, up
 * again for the ovation); the stage light breathes with the orchestra's
 * loudness; a spotlight finds the soloist when they play, and the conductor
 * for the bows.
 */
function Lighting() {
  const quality = useSymphony((s) => s.quality);
  const performance = useSymphony((s) => s.performance);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const chand = useRef<THREE.PointLight[]>([]);
  const key = useRef<THREE.SpotLight>(null!);
  const soloSpot = useRef<THREE.SpotLight>(null!);
  const podiumSpot = useRef<THREE.SpotLight>(null!);
  const level = useRef(1);
  const glow = useRef(0);
  const solo = useRef(0);
  const soloAim = useMemo<[number, number, number]>(() => {
    const [x, y, z] = sectionCentre("solo");
    return [x, y - 0.3, z];
  }, []);
  // The Spotlight: a real one, on the section the visitor picked.
  const spotlight = useSymphony((s) => s.spotlight);
  const pickSpot = useRef<THREE.SpotLight>(null!);
  const pickAim = useMemo<[number, number, number]>(() => {
    if (!spotlight) return [0, STAGE_FLOOR, -4];
    const [x, y, z] = sectionCentre(spotlight);
    return [x, y - 0.6, z];
  }, [spotlight]);
  const pick = useRef(0);

  useFrame((_, dt) => {
    const phase = stage.phase;
    const pt = phaseTime();
    const house = phase === "idle" ? 1 : phase === "tuning" ? 0.62 : phase === "ovation" ? (pt > 2.2 ? 1 : 0.32) : 0.32;
    level.current += (house - level.current) * (1 - Math.exp(-dt * (phase === "ovation" ? 0.5 : 0.8)));
    const l = level.current;
    // Stage glow follows the music: fast up, slow down (the envelope is already smoothed).
    const target = phase === "music" ? stage.loudness : phase === "poised" ? 0.25 : 0;
    glow.current += (target - glow.current) * (1 - Math.exp(-dt * 2.5));
    const g = glow.current;
    hemi.current.intensity = 0.32 + 0.55 * l + g * 0.1;
    chand.current.forEach((p) => p && (p.intensity = 34 + 116 * l));
    key.current.intensity = 330 + (1 - l) * 230 + g * 260;

    const playingSolo = phase === "music" && performance.parts.has("solo") ? performance.activity("solo", clock.time) : 0;
    solo.current += (Math.min(1, playingSolo * 1.6) - solo.current) * (1 - Math.exp(-dt * 1.2));
    stage.solo = solo.current;
    soloSpot.current.intensity = solo.current * 420;
    soloSpot.current.visible = solo.current > 0.01;
    const bows = phase === "entrance" || phase === "poised" || (phase === "ovation" && pt < 7);
    pick.current += ((spotlight ? 1 : 0) - pick.current) * (1 - Math.exp(-dt * 2.2));
    pickSpot.current.intensity = pick.current * 380;
    pickSpot.current.visible = pick.current > 0.01;
    const ps = podiumSpot.current;
    ps.intensity += ((bows ? 260 : 0) - ps.intensity) * (1 - Math.exp(-dt * 1.5));
    ps.visible = ps.intensity > 1;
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
        shadow-mapSize={quality === "high" ? [2048, 2048] : [1024, 1024]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-camera-near={4}
        shadow-camera-far={40}
      />
      <Spot aim={LEFT_AIM} position={[-12, 12, 2]} angle={0.45} penumbra={0.9} intensity={160} distance={40} decay={1.6} color="#ffd6a8" />
      <Spot aim={RIGHT_AIM} position={[12, 12, 2]} angle={0.45} penumbra={0.9} intensity={160} distance={40} decay={1.6} color="#ffd6a8" />
      <Spot ref={soloSpot} aim={soloAim} position={[soloAim[0] + 1.5, 13, soloAim[2] + 4]} angle={0.12} penumbra={0.7} intensity={0} distance={30} decay={1.4} color="#fff0d8" />
      <Spot ref={pickSpot} aim={pickAim} position={[pickAim[0] * 0.6, 13.5, pickAim[2] + 6]} angle={0.15} penumbra={0.8} intensity={0} distance={34} decay={1.4} color="#fff1d6" />
      <Spot ref={podiumSpot} aim={PODIUM_AIM} position={[PODIUM[0] - 1, 13, PODIUM[2] + 5]} angle={0.11} penumbra={0.75} intensity={0} distance={30} decay={1.4} color="#ffeccc" />
      <pointLight position={[0, 9, -9]} intensity={50} distance={18} decay={1.8} color="#ffcf8a" />
      {CHANDELIER_LIGHTS.map((p, i) => (
        <pointLight key={i} ref={(el) => void (el && (chand.current[i] = el))} position={p} intensity={150} distance={30} decay={1.7} color="#ffd29a" />
      ))}
    </>
  );
}

const STAGE_FLOOR = 1.1;
const KEY_AIM: [number, number, number] = [0, 1.1, -4];
const PODIUM_AIM: [number, number, number] = [PODIUM[0], PODIUM[1] + 0.8, PODIUM[2]];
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
  // While the score view is up, the hall stays loaded but stops rendering.
  const hidden = useSymphony((s) => s.view === "score");
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      frameloop={hidden ? "never" : "always"}
      style={hidden ? { visibility: "hidden" } : undefined}
      shadows="percentage"
      flat
      // Balanced keeps phones crisp but light: at most 1.5× pixels, less when the GPU struggles.
      dpr={quality === "high" ? dpr : Math.min(dpr, 1.5, window.devicePixelRatio)}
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
        <ChristmasTree />
        <Orchestra />
        <SectionTargets />
      </Suspense>
      <Lighting />
      <DustMotes />
      <Snow />
      <CameraDirector />
      <AdaptiveFov />
      <Debug />
      {PEEK?.fx === false ? null : <Effects />}
    </Canvas>
  );
}

/**
 * Keeps the stage's width in frame on tall (portrait) screens: the vertical
 * field of view widens until the horizontal view matches a roughly square screen's.
 */
function AdaptiveFov() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / s.size.height);
  useEffect(() => {
    const base = 42;
    const minAspect = 1.05;
    const fov = aspect >= minAspect ? base : THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(base / 2)) * minAspect) / aspect));
    camera.fov = Math.min(fov, 60);
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  return null;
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
