import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { useSymphony } from "../state/store";
import { stage } from "./stageState";

/** A soft round sprite, drawn once. */
function discTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let disc: THREE.Texture | null = null;

interface FieldOptions {
  count: number;
  /** Box the particles live in: centre and half-size. */
  centre: [number, number, number];
  half: [number, number, number];
  size: number;
  color: string;
  /** Per-second drift: fall speed (snow) and wander. */
  fall: number;
  wander: number;
}

/** A drifting particle field that wraps inside its box. */
function useField(o: FieldOptions) {
  return useMemo(() => {
    disc ??= discTexture();
    const pos = new Float32Array(o.count * 3);
    const phase = new Float32Array(o.count);
    for (let i = 0; i < o.count; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = o.centre[k] + (Math.random() * 2 - 1) * o.half[k];
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const material = new THREE.PointsMaterial({
      size: o.size,
      map: disc,
      color: o.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: true,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    const step = (dt: number, time: number) => {
      const a = geo.attributes.position as THREE.BufferAttribute;
      const p = a.array as Float32Array;
      for (let i = 0; i < o.count; i++) {
        const j = i * 3;
        const ph = phase[i];
        p[j] += Math.sin(time * 0.31 + ph) * o.wander * dt;
        p[j + 1] += (Math.cos(time * 0.23 + ph * 1.7) * o.wander * 0.5 - o.fall) * dt;
        p[j + 2] += Math.sin(time * 0.17 + ph * 2.3) * o.wander * dt;
        for (let k = 0; k < 3; k++) {
          const lo = o.centre[k] - o.half[k];
          const span = o.half[k] * 2;
          if (p[j + k] < lo) p[j + k] += span;
          else if (p[j + k] > lo + span) p[j + k] -= span;
        }
      }
      a.needsUpdate = true;
    };
    return { points, material, step };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Dust motes turning in the stage light: brighter while the music plays. */
export function DustMotes() {
  const quality = useSymphony((s) => s.quality);
  const field = useField({ count: quality === "high" ? 700 : 320, centre: [0, 4.2, -3.2], half: [7, 3.6, 4.5], size: 0.025, color: "#ffe1b0", fall: 0.004, wander: 0.05 });
  useFrame((state, dt) => {
    field.step(Math.min(dt, 0.1), state.clock.elapsedTime);
    const lit = stage.phase === "music" || stage.phase === "poised" ? 0.55 + stage.loudness * 0.35 : 0.3;
    field.material.opacity += (lit - field.material.opacity) * Math.min(1, dt * 0.8);
  });
  return <primitive object={field.points} />;
}

/** Gentle snow above the stage for winter and Christmas pieces, falling only while they play. */
export function Snow() {
  const score = useSymphony((s) => s.score);
  const quality = useSymphony((s) => s.quality);
  const wintry = score.tags.includes("christmas") || /winter/.test(score.id);
  const field = useField({ count: quality === "high" ? 900 : 420, centre: [0, 5.5, -2.5], half: [9, 4.5, 6], size: 0.075, color: "#f4f6ff", fall: 0.22, wander: 0.12 });
  useFrame((state, dt) => {
    const on = wintry && stage.phase === "music";
    const target = on ? 0.42 + stage.loudness * 0.18 : 0;
    field.material.opacity += (target - field.material.opacity) * Math.min(1, dt * 0.35);
    field.points.visible = field.material.opacity > 0.004;
    if (field.points.visible) field.step(Math.min(dt, 0.1), state.clock.elapsedTime);
  });
  return <primitive object={field.points} />;
}
