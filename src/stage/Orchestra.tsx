import { withCast } from "./animals";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { clock, useSymphony } from "../state/store";
import { box } from "./instruments";
import { mat } from "./materials";
import { LimbPool, withLimbPool } from "./figure";
import { mergeStatic } from "./merge";
import { Conductor, HarpsichordStation, StringPlayer, TimpaniPlayer, WindPlayer, type StringKind, type WindKind } from "./musicians";
import { barPosition } from "../music/meter";
import type { PartTimeline } from "../music/performance";
import { stage } from "./stageState";
import { DESKS, HARPSICHORD, PODIUM, RISER_HEIGHT, SEATS, STAGE_Y, TIERS, sectionCentre } from "./seating";

/** Chair, music stand (with its little lamp), risers and podium. */
function buildFurniture(parts: Set<string>): THREE.Group {
  const g = new THREE.Group();

  // Curved risers in three tiers. Seating angles d (see seating.ts) map to shape angles a = −d.
  TIERS.forEach((tier, i) => {
    const d0 = (tier.from * Math.PI) / 180;
    const d1 = (tier.to * Math.PI) / 180;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, tier.outer, -d1, -d0, false);
    shape.absarc(0, 0, tier.inner, -d0, -d1, true);
    const h = RISER_HEIGHT * (i + 1);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 48 });
    // Shape XY → floor XZ, with angle 0 pointing away from the audience (−z).
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 2);
    const riser = new THREE.Mesh(geo, mat.stageFloor);
    riser.position.set(PODIUM[0], STAGE_Y, PODIUM[2]);
    riser.receiveShadow = true;
    g.add(riser);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(tier.inner, 0.02, 4, 64, d1 - d0).rotateX(Math.PI / 2), mat.gold);
    edge.rotation.y = Math.PI / 2 - d0;
    edge.position.set(PODIUM[0], STAGE_Y + h, PODIUM[2]);
    g.add(edge);
  });

  // Chairs.
  for (const seat of SEATS) {
    if (!parts.has(seat.partId) || seat.instrument === "timpani" || seat.standing) continue;
    const c = new THREE.Group();
    c.position.set(...seat.position);
    c.rotation.y = seat.rotation;
    const stool = seat.instrument === "contrabass";
    const brassRow = seat.riser >= 2;
    const h = stool ? 0.74 : 0.46;
    c.add(box(mat.metalBlack, [0, h, -0.02], [0.44, 0.05, 0.42], [0, 0, 0], true));
    c.add(box(brassRow ? mat.velvet : mat.velvetDeep, [0, h + 0.035, -0.02], [0.42, 0.03, 0.4]));
    if (!stool) c.add(box(mat.metalBlack, [0, h + 0.3, -0.23], [0.42, 0.42, 0.04], [0.08, 0, 0], true));
    for (const [x, z] of [
      [0.19, 0.16],
      [-0.19, 0.16],
      [0.19, -0.2],
      [-0.19, -0.2],
    ])
      c.add(box(mat.metalBlack, [x, h / 2, z - 0.02], [0.025, h, 0.025]));
    g.add(c);
  }

  // Music stands with stand lights.
  for (const d of DESKS) {
    if (!parts.has(d.partId)) continue;
    const s = new THREE.Group();
    s.position.set(...d.position);
    s.rotation.y = d.rotation + Math.PI; // the desk faces the players
    s.add(box(mat.metalBlack, [0, 0.55, 0], [0.025, 1.1, 0.025]));
    s.add(box(mat.metalBlack, [0, 0.02, 0], [0.4, 0.02, 0.06]));
    const desk = new THREE.Group();
    desk.position.set(0, 1.12, 0);
    desk.rotation.x = -0.38;
    desk.add(box(mat.metalBlack, [0, 0, 0], [0.52, 0.36, 0.012], [0, 0, 0], true));
    desk.add(box(mat.sheet, [0.12, 0.02, 0.012], [0.22, 0.3, 0.003]));
    desk.add(box(mat.sheet, [-0.12, 0.02, 0.012], [0.22, 0.3, 0.003]));
    desk.add(box(mat.standLight, [0, 0.22, 0.04], [0.3, 0.025, 0.03]));
    s.add(desk);
    g.add(s);
  }

  // Podium, rail and conductor's desk.
  const pod = new THREE.Group();
  pod.position.set(...PODIUM);
  pod.add(box(mat.darkWood, [0, 0.125, 0], [0.95, 0.25, 0.95], [0, 0, 0], true));
  pod.add(box(mat.gold, [0, 0.255, 0], [0.97, 0.012, 0.97]));
  pod.add(box(mat.velvet, [0, 0.262, 0], [0.85, 0.01, 0.85]));
  pod.add(box(mat.goldDim, [0, 0.75, 0.48], [0.9, 0.04, 0.04]));
  for (const x of [-0.44, 0.44]) pod.add(box(mat.goldDim, [x, 0.5, 0.48], [0.03, 0.5, 0.03]));
  const scoreDesk = new THREE.Group();
  scoreDesk.position.set(0, 1.35, -0.55);
  scoreDesk.rotation.x = 0.5;
  scoreDesk.add(box(mat.darkWood, [0, 0, 0], [0.7, 0.45, 0.02], [0, 0, 0], true));
  scoreDesk.add(box(mat.sheet, [0.16, 0.01, -0.013], [0.3, 0.4, 0.004]));
  scoreDesk.add(box(mat.sheet, [-0.16, 0.01, -0.013], [0.3, 0.4, 0.004]));
  pod.add(scoreDesk);
  pod.add(box(mat.darkWood, [0, 0.67, -0.6], [0.04, 1.3, 0.04]));
  g.add(pod);

  return mergeStatic(g) as THREE.Group;
}

export function Orchestra() {
  const performance = useSymphony((s) => s.performance);
  const kids = useSymphony((s) => s.kids);

  const { group, players, conductor, pool } = useMemo(() => {
    const present = new Set(performance.score.parts.map((p) => p.id));
    const group = buildFurniture(present);
    const pool = new LimbPool(SEATS.length + 2);
    return withCast(kids ? "animals" : "people", () => withLimbPool(pool, () => {
    type Player = { root: THREE.Object3D; update(t: number): void; tl: PartTimeline; presence: { podiumYaw: number } };
    const players: { p: Player; partId: string; own: PartTimeline }[] = [];
    // Yaw from a player (at `pos`, turned `rot`) to the podium, in the player's frame.
    const podiumYaw = (pos: readonly number[], rot: number) => {
      const dx = PODIUM[0] - pos[0];
      const dz = PODIUM[2] - pos[2];
      const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
      const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
      return THREE.MathUtils.clamp(Math.atan2(lx, lz), -1.1, 1.1);
    };

    for (const seat of SEATS) {
      const tl = performance.parts.get(seat.partId);
      if (!tl) continue;
      const k = seat.instrument;
      const p =
        k === "timpani"
          ? new TimpaniPlayer(tl, seat.seed)
          : k === "violin" || k === "viola" || k === "cello" || k === "contrabass"
            ? new StringPlayer(k as StringKind, tl, seat.seed, { standing: seat.standing })
            : new WindPlayer(k as WindKind, tl, seat.seed);
      p.root.position.set(...seat.position);
      p.root.rotation.y = seat.rotation;
      p.presence.podiumYaw = podiumYaw(seat.position, seat.rotation);
      group.add(p.root);
      players.push({ p, partId: seat.partId, own: tl });
    }

    const hpsd = performance.parts.get("hpsd");
    if (hpsd) {
      const harpsichord = new HarpsichordStation(hpsd, 21);
      harpsichord.root.position.set(...HARPSICHORD.position);
      harpsichord.root.rotation.y = HARPSICHORD.rotation + Math.PI / 2;
      harpsichord.presence.podiumYaw = podiumYaw(HARPSICHORD.position, HARPSICHORD.rotation + Math.PI / 2) * 0.7;
      group.add(harpsichord.root);
      players.push({ p: harpsichord, partId: "hpsd", own: hpsd });
    }

    // Head yaw (conductor's local frame) toward each section, for cues.
    const yaw: Record<string, number> = {};
    for (const id of present) {
      const [x, , z] = sectionCentre(id);
      // Conductor faces −z (rotation π): local yaw to a point.
      yaw[id] = Math.atan2(-(x - PODIUM[0]), -(z - PODIUM[2]));
    }
    const conductor = new Conductor(performance, yaw);
    conductor.root.position.set(PODIUM[0], PODIUM[1] + 0.26, PODIUM[2]);
    conductor.root.rotation.y = Math.PI;
    group.add(conductor.root);

    group.add(...pool.objects);
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
    });
    group.updateMatrixWorld(true);
    return { group, players, conductor, pool };
    }));
  }, [performance, kids]);

  useFrame(() => {
    const { playing, tuning } = useSymphony.getState();
    // While the orchestra tunes, everyone plays from the tuning's timelines.
    const source = tuning ?? performance;
    const st = clock.stageTime;
    const t = clock.time;
    const pos = barPosition(source.score.meter, source.tempo.secToBeat(st));
    stage.beat = source.tempo.secToBeat(st);
    stage.beatsPerBar = pos.beatsPerBar;
    stage.loudness = source.loudness(st);
    for (const { p, partId, own } of players) {
      const tl = tuning ? (tuning.parts.get(partId) ?? own) : own;
      if (p.tl !== tl) p.tl = tl;
      p.update(st);
    }
    conductor.update(t, playing);
    pool.flush();
  });

  return <primitive object={group} />;
}
