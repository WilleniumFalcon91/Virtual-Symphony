import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import type { DepthOfFieldEffect } from "postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Performance } from "../music/performance";
import { clock, PEEK, useSymphony } from "../state/store";
import { engrave, type Family, type Sheet } from "./engrave";

/**
 * "The Score": the music engraved on a sheet of paper, seen from a low
 * angle, with a spark of light leaping from note to note as each sounds.
 * Notes stay lit once played. Each orchestral family has its own colour.
 * Everything animated runs in shaders from the playback clock.
 */

/** World units per staff space. */
const SPACE = 0.1;

/** Linear HDR colours per family (before tone mapping). */
export const FAMILY_COLOR: Record<Family, [number, number, number]> = {
  strings: [1.0, 0.5, 0.16],
  woodwinds: [0.28, 0.62, 1.0],
  brass: [1.0, 0.16, 0.2],
  percussion: [0.78, 0.62, 1.0],
  keyboard: [0.7, 1.0, 0.42],
};

/** How the camera frames the page in each place the score appears. */
export type ScoreMode = "full" | "banner";
interface Framing {
  fov: number;
  /** Distance from the reading point, and its azimuth and elevation (radians). */
  d: number;
  az: number;
  el: number;
  /** How far ahead of the playhead the camera looks, in world units. */
  lead: number;
  /** Device pixel ratio range, and whether to blur by depth (too costly for a strip). */
  dpr: [number, number];
  dof: boolean;
  /** Pull back on tall, narrow screens. */
  tallZoom: boolean;
}
const FRAMING: Record<ScoreMode, Framing> = {
  full: { fov: 34, d: 3.3, az: 0.7, el: 0.2, lead: 0.08, dpr: [1, 2], dof: true, tallZoom: true },
  banner: { fov: 15, d: 3.8, az: 0.3, el: 0.24, lead: 0.55, dpr: [1, 1.5], dof: false, tallZoom: false },
};

/** 0 on a landscape screen, rising to 1 on a phone held upright. */
function tallness(framing: Framing, size: { width: number; height: number }) {
  if (!framing.tallZoom) return 0;
  const aspect = size.width / Math.max(size.height, 1);
  return Math.max(0, Math.min(1, (1.25 - aspect) / 0.8));
}

/** Full screen: the score instead of the hall. */
export function ScoreView() {
  return (
    <Sized className="score-view">
      <ScoreCanvas mode="full" />
    </Sized>
  );
}

/** A strip of the score along the bottom of the hall. */
export function ScoreBanner() {
  return (
    <Sized className="score-banner" aria-hidden>
      <ScoreCanvas mode="banner" />
    </Sized>
  );
}

/**
 * Mounts its children once it has a real size. A canvas that mounts while
 * React still hides a suspended tree measures nothing, falls back to the
 * window's size and keeps it.
 */
function Sized({ className, children, ...rest }: { className: string; children: React.ReactNode; "aria-hidden"?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [sized, setSized] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSized(true);
    };
    const ro = new ResizeObserver(check);
    ro.observe(el);
    check();
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} {...rest}>
      {sized && children}
    </div>
  );
}

/**
 * Keeps the renderer the size of its box. On a first visit the strip's canvas
 * can take the window's size at mount and keep it; this puts it right.
 */
function FitToBox() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const setSize = useThree((s) => s.setSize);
  useFrame(() => {
    const box = gl.domElement.parentElement;
    if (!box) return;
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (w <= 0 || h <= 0) return;
    if (Math.abs(w - size.width) > 1 || Math.abs(h - size.height) > 1) setSize(w, h);
    // Something outside React can resize the canvas itself while the store's size stays right.
    else if (Math.abs(gl.domElement.clientWidth - w) > 1 || Math.abs(gl.domElement.clientHeight - h) > 1) gl.setSize(size.width, size.height);
  });
  return null;
}

/** The one renderer behind both: engraves the current piece and plays it on paper. */
function ScoreCanvas({ mode }: { mode: ScoreMode }) {
  const score = useSymphony((s) => s.score);
  const performance = useSymphony((s) => s.performance);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setError(null);
    engrave(score)
      .then((s) => {
        if (import.meta.env.DEV) (window as unknown as { __sheet: Sheet }).__sheet = s;
        if (live) setSheet(s);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [score]);
  const ready = sheet && sheet.scoreId === score.id && performance.score.id === score.id;
  const f = FRAMING[mode];
  return (
    <>
      <Canvas
        flat
        dpr={f.dpr}
        gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
        camera={{ fov: f.fov, near: 0.05, far: 40, position: [0, 1, 2] }}
      >
        <color attach="background" args={["#000000"]} />
        <FitToBox />
        {ready && <SheetScene key={sheet.scoreId} sheet={sheet} performance={performance} framing={f} />}
      </Canvas>
      {!ready && (
        <div className="score-view__status">
          {error ? `The score could not be engraved: ${error}` : mode === "full" ? "Engraving the score\u2026" : ""}
        </div>
      )}
    </>
  );
}

interface Built {
  /** Per glowing notehead: x, z, t0, t1, vel, tied, r, g, b. */
  glow: { pos: Float32Array; time: Float32Array; col: Float32Array; count: number };
  hops: { a: Float32Array; b: Float32Array; t: Float32Array; col: Float32Array; count: number };
  /** Beat → x, monotone. */
  beats: Float64Array;
  xs: Float64Array;
  /** Onsets sorted by time with their z and weight, for the camera. */
  onsetT: Float64Array;
  onsetZ: Float64Array;
  onsetW: Float64Array;
}

function build(sheet: Sheet, perf: Performance): Built {
  const W = SPACE / sheet.space;
  const sec = (b: number) => perf.tempo.beatToSec(b);
  const notes = sheet.notes;
  const n = notes.length;
  const pos = new Float32Array(n * 3);
  const time = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  notes.forEach((note, i) => {
    const c = FAMILY_COLOR[sheet.parts[note.part].family];
    pos.set([note.x * W, 0.002, note.y * W], i * 3);
    time.set([sec(note.beat), sec(note.endBeat), note.vel, note.tied ? 1 : 0], i * 4);
    col.set(c, i * 3);
  });

  // Hops: within each part, a spark flies from the previous chord's top note to each note.
  const ha: number[] = [];
  const hb: number[] = [];
  const ht: number[] = [];
  const hc: number[] = [];
  const MAX_FLIGHT = 0.62;
  sheet.parts.forEach((p, pi) => {
    const own = notes.filter((x) => x.part === pi && !x.tied);
    let prev: { x: number; y: number; t: number } | null = null;
    let i = 0;
    while (i < own.length) {
      let j = i;
      while (j + 1 < own.length && Math.abs(own[j + 1].beat - own[i].beat) < 1e-6) j++;
      const t = sec(own[i].beat);
      let top = own[i];
      for (let k = i; k <= j; k++) if (own[k].y < top.y) top = own[k];
      for (let k = i; k <= j; k++) {
        const to = own[k];
        const from = prev ?? { x: to.x - 4 * sheet.space, y: to.y - 3 * sheet.space, t: t - 0.5 };
        const launch = Math.max(from.t, t - MAX_FLIGHT);
        const dx = (to.x - from.x) * W;
        const dz = (to.y - from.y) * W;
        const dist = Math.hypot(dx, dz);
        const h = Math.min(0.17, 0.025 + dist * 0.13);
        ha.push(from.x * W, from.y * W, h);
        hb.push(to.x * W, to.y * W, to.vel);
        ht.push(launch, Math.max(t, launch + 0.04));
        hc.push(...FAMILY_COLOR[p.family]);
      }
      prev = { x: top.x, y: top.y, t };
      i = j + 1;
    }
  });

  // Beat → x: the leftmost notehead at each onset, made monotone.
  const firstX = new Map<number, number>();
  for (const note of notes) if (!note.tied) firstX.set(note.beat, Math.min(firstX.get(note.beat) ?? Infinity, note.x));
  const keys = [...firstX.keys()].sort((a, b) => a - b);
  const beats = new Float64Array(keys.length);
  const xs = new Float64Array(keys.length);
  let run = -Infinity;
  keys.forEach((b, i) => {
    run = Math.max(run, firstX.get(b)!);
    beats[i] = b;
    xs[i] = run * W;
  });

  const onsets = notes.filter((x) => !x.tied).map((x) => ({ t: sec(x.beat), z: x.y * W, w: 0.4 + x.vel }));
  onsets.sort((a, b) => a.t - b.t);
  return {
    glow: { pos, time, col, count: n },
    hops: { a: new Float32Array(ha), b: new Float32Array(hb), t: new Float32Array(ht), col: new Float32Array(hc), count: ht.length / 2 },
    beats,
    xs,
    onsetT: Float64Array.from(onsets, (o) => o.t),
    onsetZ: Float64Array.from(onsets, (o) => o.z),
    onsetW: Float64Array.from(onsets, (o) => o.w),
  };
}

const lowerBound = (a: Float64Array, v: number) => {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

function xAtBeat(b: Built, beat: number) {
  const { beats, xs } = b;
  if (!beats.length) return 0;
  const i = lowerBound(beats, beat);
  if (i <= 0) return xs[0] - (beats[0] - beat) * 0.3;
  if (i >= beats.length) return xs[xs.length - 1];
  const f = (beat - beats[i - 1]) / (beats[i] - beats[i - 1]);
  return xs[i - 1] + (xs[i] - xs[i - 1]) * f;
}

// --- Shaders --------------------------------------------------------------------

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}`;

function paperMaterial(ink: THREE.Texture | null) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInk: { value: ink },
      uHasInk: { value: ink ? 1 : 0 },
      uLamp: { value: new THREE.Vector3() },
      uTarget: { value: new THREE.Vector3() },
      /** Lamp falloff; smaller spreads the pool wider when the camera pulls back. */
      uFall: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uInk; uniform float uHasInk; uniform vec3 uLamp; uniform vec3 uTarget; uniform float uFall;
      varying vec3 vWorld; varying vec2 vUv;
      ${NOISE}
      void main() {
        float ink = uHasInk > 0.5 ? texture2D(uInk, vec2(vUv.x, 1.0 - vUv.y)).r : 0.0;
        vec2 p = vWorld.xz;
        // Paper: long fibres, fine tooth, a gentle cloud.
        float fib = vnoise(p * vec2(60.0, 220.0)) * 0.45 + vnoise(p * 520.0) * 0.35 + vnoise(p * 9.0) * 0.2;
        vec3 paper = vec3(0.78, 0.76, 0.72) * (0.86 + 0.2 * fib);
        vec3 albedo = mix(paper, vec3(0.02, 0.018, 0.017), ink);
        // A soft lamp over the reading position, falling away to darkness.
        vec3 L = uLamp - vWorld;
        float d2 = dot(L, L);
        L = normalize(L);
        float lamp = 1.1 * max(L.y, 0.0) / (1.0 + d2 * d2 * uFall);
        vec3 col = albedo * (0.004 + lamp * vec3(1.0, 0.9, 0.78));
        // Printed ink is a little glossy.
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 H = normalize(L + V);
        col += ink * pow(max(H.y, 0.0), 40.0) * lamp * 0.5;
        float far = length(vWorld.xz - uTarget.xz);
        col *= exp(-far * 0.06);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Glowing noteheads (kind 0) and the light they throw on the paper (kind 1). */
function glowMaterial(kind: 0 | 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aPos; attribute vec4 aTime; attribute vec3 aCol;
      uniform float uTime;
      varying vec2 vQ; varying float vI; varying float vFlash; varying vec3 vCol;
      void main() {
        float t = uTime - aTime.x;
        if (t < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float flash = exp(-t * 5.0) * (1.0 - aTime.w);
        float hold = uTime < aTime.y ? 1.0 : exp(-(uTime - aTime.y) * 1.4);
        float v = 0.55 + 0.6 * aTime.z;
        ${kind === 0 ? "vI = (0.3 + hold * 0.5 + flash * 1.8) * v;" : "vI = (0.012 + hold * 0.3 + flash * 1.5) * v;"}
        vFlash = flash;
        vCol = aCol;
        float size = ${kind === 0 ? `${(3.2 * SPACE).toFixed(4)}` : `${(5.0 * SPACE).toFixed(4)}`};
        vQ = position.xz;
        vec3 p = aPos + vec3(position.x * size, ${kind === 0 ? "0.001" : "0.0"}, position.z * size);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader:
      kind === 0
        ? /* glsl */ `
      varying vec2 vQ; varying float vI; varying float vFlash; varying vec3 vCol;
      void main() {
        // A slanted oval the size of a notehead, inside a halo.
        vec2 q = vQ * 3.2;
        float c = cos(0.35), s = sin(0.35);
        q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / vec2(0.62, 0.43);
        float r = length(q);
        float core = smoothstep(1.08, 0.7, r);
        float halo = exp(-r * r * 1.1);
        vec3 col = vCol * (core * 3.4 + halo * 0.7) * vI + vec3(1.0, 0.95, 0.85) * core * (vFlash * 1.6 + vI * 0.06);
        gl_FragColor = vec4(col, 1.0);
      }`
        : /* glsl */ `
      varying vec2 vQ; varying float vI; varying float vFlash; varying vec3 vCol;
      void main() {
        float r2 = dot(vQ, vQ) * 4.0;
        float fall = exp(-r2 * 7.0) * 0.8 + exp(-r2 * 2.6) * 0.25 * smoothstep(1.0, 0.4, r2);
        vec3 tint = mix(vCol, vec3(1.0, 0.92, 0.8), 0.12) * vec3(0.78, 0.76, 0.72);
        gl_FragColor = vec4(tint * fall * vI, 1.0);
      }`,
  });
}

const SEG = 24;

function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    // The trail runs back from the head, so its triangles face either way.
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aA; attribute vec3 aB; attribute vec2 aT; attribute vec3 aCol;
      uniform float uTime;
      varying float vBright; varying float vSide; varying vec3 vCol;
      void main() {
        // Per-vertex data lives in position (x: along the trail, y: side) so attribute 0 is never instanced.
        float aSeg = position.x;
        float aSide = position.y;
        float dur = max(aT.y - aT.x, 0.04);
        float s = (uTime - aT.x) / dur;
        float after = uTime - aT.y;
        if (s < 0.0 || after > 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float trail = min(0.24 / dur, 0.97);
        float p = clamp(s - aSeg * trail, 0.0, 1.0);
        vec3 A = vec3(aA.x, 0.006, aA.y);
        vec3 B = vec3(aB.x, 0.006, aB.y);
        float h = aA.z;
        vec3 pos = mix(A, B, p) + vec3(0.0, h * 4.0 * p * (1.0 - p), 0.0);
        vec3 tng = (B - A) + vec3(0.0, h * 4.0 * (1.0 - 2.0 * p), 0.0);
        vec3 view = normalize(cameraPosition - pos);
        vec3 side = cross(tng, view);
        side = length(side) > 1e-5 ? normalize(side) : vec3(0.0, 0.0, 1.0);
        float fade = after > 0.0 ? 1.0 - after / 0.3 : 1.0;
        float w = ${(0.16 * SPACE).toFixed(4)} * (1.0 - aSeg * 0.8) * fade;
        pos += side * aSide * w;
        // Soft just behind the head (the ball covers it), fading along the tail.
        vBright = smoothstep(0.0, 0.05, aSeg) * pow(1.0 - aSeg, 1.6) * fade * (0.6 + 0.6 * aB.z);
        vSide = aSide;
        vCol = aCol;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vBright; varying float vSide; varying vec3 vCol;
      void main() {
        float core = 1.0 - vSide * vSide;
        vec3 col = mix(vCol, vec3(1.0, 0.97, 0.9), pow(vBright, 3.0) * 0.7);
        gl_FragColor = vec4(col * vBright * core * 4.0, 1.0);
      }`,
  });
}

/** The bright ball at the head of each spark: a camera-facing glow. */
function ballMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aA; attribute vec3 aB; attribute vec2 aT; attribute vec3 aCol;
      uniform float uTime;
      varying vec2 vQ; varying vec3 vCol; varying float vI;
      void main() {
        float dur = max(aT.y - aT.x, 0.04);
        float s = (uTime - aT.x) / dur;
        float after = uTime - aT.y;
        if (s < 0.0 || after > 0.12) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float p = clamp(s, 0.0, 1.0);
        vec3 A = vec3(aA.x, 0.006, aA.y);
        vec3 B = vec3(aB.x, 0.006, aB.y);
        vec3 c = mix(A, B, p) + vec3(0.0, aA.z * 4.0 * p * (1.0 - p), 0.0);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float size = ${(0.42 * SPACE).toFixed(4)};
        vQ = position.xy;
        vCol = aCol;
        vI = (after > 0.0 ? 1.0 - after / 0.12 : 1.0) * (0.7 + 0.5 * aB.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * position.x + up * position.y) * size, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vCol; varying float vI;
      void main() {
        float r2 = dot(vQ, vQ) * 4.0;
        float core = exp(-r2 * 18.0);
        float halo = exp(-r2 * 4.0) * smoothstep(1.0, 0.6, r2);
        gl_FragColor = vec4((vec3(1.0, 0.97, 0.92) * core * 6.0 + vCol * halo * 1.6) * vI, 1.0);
      }`,
  });
}

function SheetScene({ sheet, performance, framing }: { sheet: Sheet; performance: Performance; framing: Framing }) {
  const built = useMemo(() => build(sheet, performance), [sheet, performance]);
  const W = SPACE / sheet.space;
  const pageW = sheet.width * W;
  const pageH = sheet.height * W;
  const tileWorld = sheet.tileWidth / sheet.ppu * W;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);

  const background = useMemo(() => {
    const geo = new THREE.PlaneGeometry(pageW + 60, pageH + 60);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, paperMaterial(null));
    mesh.position.set(pageW / 2, -0.003, pageH / 2);
    return mesh;
  }, [pageW, pageH]);

  const glows = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    base.rotateX(-Math.PI / 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute("position", base.getAttribute("position"));
    geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(built.glow.pos, 3));
    geo.setAttribute("aTime", new THREE.InstancedBufferAttribute(built.glow.time, 4));
    geo.setAttribute("aCol", new THREE.InstancedBufferAttribute(built.glow.col, 3));
    geo.instanceCount = built.glow.count;
    const pools = new THREE.Mesh(geo, glowMaterial(1));
    const heads = new THREE.Mesh(geo, glowMaterial(0));
    for (const m of [pools, heads]) m.frustumCulled = false;
    pools.renderOrder = 1;
    heads.renderOrder = 2;
    return { pools, heads, geo };
  }, [built]);

  const sparks = useMemo(() => {
    const pos: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      for (const s of [-1, 1]) {
        pos.push(i / SEG, s, 0);
      }
      if (i < SEG) {
        const a = i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(index);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aA", new THREE.InstancedBufferAttribute(built.hops.a, 3));
    geo.setAttribute("aB", new THREE.InstancedBufferAttribute(built.hops.b, 3));
    geo.setAttribute("aT", new THREE.InstancedBufferAttribute(built.hops.t, 2));
    geo.setAttribute("aCol", new THREE.InstancedBufferAttribute(built.hops.col, 3));
    geo.instanceCount = built.hops.count;
    const mesh = new THREE.Mesh(geo, sparkMaterial());
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }, [built]);

  const balls = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute("position", quad.getAttribute("position"));
    for (const k of ["aA", "aB", "aT", "aCol"]) geo.setAttribute(k, sparks.geometry.getAttribute(k));
    geo.instanceCount = built.hops.count;
    const mesh = new THREE.Mesh(geo, ballMaterial());
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }, [built, sparks]);

  useEffect(
    () => () => {
      background.geometry.dispose();
      (background.material as THREE.Material).dispose();
      glows.geo.dispose();
      (glows.pools.material as THREE.Material).dispose();
      (glows.heads.material as THREE.Material).dispose();
      sparks.geometry.dispose();
      (sparks.material as THREE.Material).dispose();
      balls.geometry.dispose();
      (balls.material as THREE.Material).dispose();
    },
    [background, glows, sparks, balls],
  );

  // Ink tiles near the reading position, rasterized and uploaded on demand.
  const tilesGroup = useRef<THREE.Group>(null);
  const tiles = useRef(new Map<number, THREE.Mesh | "pending">());
  const paperMats = useRef<THREE.ShaderMaterial[]>([]);
  useEffect(() => {
    const live = tiles.current;
    return () => {
      for (const m of live.values()) {
        if (m === "pending") continue;
        m.geometry.dispose();
        const mat = m.material as THREE.ShaderMaterial;
        (mat.uniforms.uInk.value as THREE.Texture).dispose();
        mat.dispose();
      }
      live.clear();
    };
  }, [sheet]);

  const ensureTiles = (x: number) => {
    const group = tilesGroup.current;
    if (!group) return;
    const cur = Math.floor(x / tileWorld);
    const want = new Set<number>();
    for (let i = cur - 1; i <= cur + 3; i++) if (i >= 0 && i < sheet.tileCount) want.add(i);
    for (const i of want) {
      if (tiles.current.has(i)) continue;
      tiles.current.set(i, "pending");
      void sheet.tile(i).then((t) => {
        if (tiles.current.get(i) !== "pending") return;
        const tex = new THREE.DataTexture(t.data, t.width, sheet.pxHeight, THREE.RedFormat, THREE.UnsignedByteType);
        tex.unpackAlignment = 1;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = gl.capabilities.getMaxAnisotropy();
        tex.needsUpdate = true;
        const w = (t.width / sheet.ppu) * W;
        const geo = new THREE.PlaneGeometry(w, pageH);
        geo.rotateX(-Math.PI / 2);
        const mat = paperMaterial(tex);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((t.x / sheet.ppu) * W + w / 2, 0, pageH / 2);
        group.add(mesh);
        tiles.current.set(i, mesh);
      });
    }
    // Let go of tiles well behind or ahead.
    for (const [i, m] of tiles.current) {
      if (i >= cur - 2 && i <= cur + 4) continue;
      tiles.current.delete(i);
      if (m === "pending") continue;
      group.remove(m);
      m.geometry.dispose();
      const mat = m.material as THREE.ShaderMaterial;
      (mat.uniforms.uInk.value as THREE.Texture).dispose();
      mat.dispose();
    }
    paperMats.current = [background.material as THREE.ShaderMaterial, ...[...tiles.current.values()].flatMap((m) => (m === "pending" ? [] : [m.material as THREE.ShaderMaterial]))];
  };

  // The camera: low over the page, gliding with the music, drifting towards where the notes are.
  const rig = useRef({ x: NaN, z: NaN, vx: 0 });
  const target = useRef(new THREE.Vector3());
  const lamp = useRef(new THREE.Vector3());
  const dof = useRef<DepthOfFieldEffect>(null);
  useFrame((state, dt) => {
    const t = clock.time;
    // Before the downbeat (tuning, applause, the raised baton) nothing is lit yet.
    const phase = useSymphony.getState().phase;
    const lit = phase === "tuning" || phase === "entrance" || phase === "poised" || t <= 0 ? -10 : t;
    const beat = performance.tempo.secToBeat(t);
    const x = xAtBeat(built, beat + 0.25);
    // Where the activity is: recent onsets, weighted by loudness and recency.
    let zs = 0;
    let ws = 0;
    const lo = lowerBound(built.onsetT, t - 1.5);
    const hi = lowerBound(built.onsetT, t + 0.4);
    for (let i = lo; i < hi; i++) {
      const w = built.onsetW[i] * Math.exp(-Math.abs(t - built.onsetT[i]) * 1.2);
      zs += built.onsetZ[i] * w;
      ws += w;
    }
    const r = rig.current;
    const zWant = ws > 0 ? zs / ws : Number.isNaN(r.z) ? (sheet.parts[0] ? ((sheet.parts[0].top + sheet.parts[0].bottom) / 2) * W : pageH / 2) : r.z;
    if (Number.isNaN(r.x) || Math.abs(x - r.x) > 6) {
      r.x = x;
      r.z = zWant;
    }
    const k = 1 - Math.exp(-Math.min(dt, 0.1) / 0.45);
    r.x += (x - r.x) * k;
    r.z += (zWant - r.z) * (1 - Math.exp(-Math.min(dt, 0.1) / 2.2));
    const T = target.current.set(r.x, 0, r.z);
    const clockT = state.clock.elapsedTime;
    // A tall screen (a phone held upright) sees a narrow slice of the page:
    // pull back, widen and look down a little more, so it still sees the sweep.
    const tall = tallness(framing, state.size);
    const zoom = 1 + tall * 1.1;
    const fov = framing.fov + tall * 12;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const az = framing.az + 0.1 * Math.sin(clockT * 0.043);
    const el = framing.el + tall * 0.26 + 0.03 * Math.sin(clockT * 0.031 + 1);
    const d = framing.d * zoom;
    const ax = T.x + framing.lead;
    camera.position.set(ax - Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, T.z + Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(ax, 0, T.z - 0.03);
    lamp.current.set(T.x + 0.2 + framing.lead * 0.6, 1.5 * zoom, T.z + 0.3);

    ensureTiles(r.x);
    for (const m of paperMats.current) {
      m.uniforms.uLamp.value.copy(lamp.current);
      m.uniforms.uTarget.value.copy(T);
      m.uniforms.uFall.value = 0.35 / zoom ** 4;
    }
    (glows.pools.material as THREE.ShaderMaterial).uniforms.uTime.value = lit;
    (glows.heads.material as THREE.ShaderMaterial).uniforms.uTime.value = lit;
    (sparks.material as THREE.ShaderMaterial).uniforms.uTime.value = lit;
    (balls.material as THREE.ShaderMaterial).uniforms.uTime.value = lit;
    if (dof.current?.target) dof.current.target.copy(T);
    if (import.meta.env.DEV) (window as unknown as { __score: unknown }).__score = { t, x: r.x, z: r.z, tiles: [...tiles.current].map(([i, m]) => `${i}:${m === "pending" ? "…" : "ok"}`).join(" "), cam: camera.position.toArray().map((v) => v.toFixed(2)).join(",") };
  });

  return (
    <>
      <primitive object={background} />
      <group ref={tilesGroup} />
      <primitive object={glows.pools} />
      <primitive object={glows.heads} />
      <primitive object={sparks} />
      <primitive object={balls} />
      {PEEK?.fx === false ? null : <EffectComposer multisampling={0} enableNormalPass={false}>
        {!framing.dof || new URLSearchParams(location.search).has("nodof") ? <></> : <DepthOfField ref={dof} target={[0, 0, 0]} worldFocusRange={0.5 * (1 + tallness(framing, size) * 1.1) ** 2.5} bokehScale={5 - tallness(framing, size) * 2} resolutionScale={0.75} />}
        <Bloom mipmapBlur intensity={1.25} luminanceThreshold={0.45} luminanceSmoothing={0.3} radius={0.78} />
        <Vignette offset={0.25} darkness={0.75} />
        <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.18} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>}
    </>
  );
}
