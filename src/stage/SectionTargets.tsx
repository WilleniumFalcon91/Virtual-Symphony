import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { PEEK, useSymphony } from "../state/store";
import { HARPSICHORD, SEATS, sectionCentre } from "./seating";

/**
 * Every section can be picked: an invisible column over each player catches
 * the pointer. Hovering lights a pool on the floor under the whole section
 * and names it; a click (not a drag of the camera) puts it in the spotlight.
 */

const HIT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
const POOL_GEO = new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2);

interface Spot {
  x: number;
  y: number;
  z: number;
  /** Radius and height of the tap column. */
  r: number;
  h: number;
}

function spotsFor(partId: string): Spot[] {
  if (partId === "hpsd") {
    const [x, y, z] = HARPSICHORD.position;
    return [{ x, y, z, r: 1.0, h: 1.6 }];
  }
  return SEATS.filter((s) => s.partId === partId).map((s) => {
    const [x, y, z] = s.position;
    const big = s.instrument === "timpani" ? 0.85 : s.instrument === "contrabass" || s.instrument === "tuba" ? 0.55 : 0.45;
    return { x, y, z, r: big, h: s.standing || s.instrument === "contrabass" || s.instrument === "timpani" ? 1.95 : 1.5 };
  });
}

/** Clicks that moved further than this (pixels) were camera drags. */
const CLICK_SLOP = 6;

function Section({ partId, name, hovered, onHover }: { partId: string; name: string; hovered: boolean; onHover: (id: string | null) => void }) {
  const spots = useMemo(() => spotsFor(partId), [partId]);
  const selected = useSymphony((s) => s.spotlight === partId);
  const setSpotlight = useSymphony((s) => s.setSpotlight);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd89a", transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
  const level = useRef(0);
  const [cx, cy, cz] = useMemo(() => sectionCentre(partId), [partId]);

  useFrame((_, dt) => {
    const target = selected ? 0.28 : hovered ? 0.2 : 0;
    level.current += (target - level.current) * (1 - Math.exp(-dt * 10));
    mat.opacity = level.current;
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_SLOP) return;
    e.stopPropagation();
    setSpotlight(selected ? null : partId);
  };

  return (
    <group>
      {spots.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]}>
          <mesh
            position={[0, s.h / 2, 0]}
            material={HIT}
            onClick={click}
            onPointerOver={(e) => {
              e.stopPropagation();
              onHover(partId);
            }}
            onPointerOut={() => onHover(null)}
          >
            <cylinderGeometry args={[s.r, s.r, s.h, 10]} />
          </mesh>
          <mesh geometry={POOL_GEO} material={mat} position={[0, 0.03, 0]} scale={s.r * 2.1} renderOrder={2} />
        </group>
      ))}
      {hovered && !selected && (
        <Html position={[cx, cy + 0.95, cz]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div className="section-tag">
            <span className="section-tag__name">{name}</span>
            <span className="section-tag__hint">Click to see their music</span>
          </div>
        </Html>
      )}
    </group>
  );
}

export function SectionTargets() {
  const performance = useSymphony((s) => s.performance);
  const [hover, setHover] = useState<string | null>(null);
  const parts = useMemo(() => [...performance.parts.values()].map((tl) => tl.part).filter((p) => p.notes.length), [performance]);
  if (PEEK) return null;
  const onHover = (id: string | null) => {
    setHover(id);
    document.body.style.cursor = id ? "pointer" : "";
  };
  return (
    <group>
      {parts.map((p) => (
        <Section key={p.id} partId={p.id} name={p.name} hovered={hover === p.id} onHover={onHover} />
      ))}
    </group>
  );
}
