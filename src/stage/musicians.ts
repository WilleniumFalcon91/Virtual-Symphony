import * as THREE from "three";
import { Performance, type PartTimeline } from "../music/performance";
import { barPosition } from "../music/meter";
import { Figure } from "./figure";
import { CEREMONY, phaseTime, ramp, stage } from "./stageState";
import {
  CONTACT,
  GEO,
  NECK_FIRST,
  NECK_HIGH,
  box,
  buildBassoon,
  buildBow,
  buildBowedInstrument,
  buildClarinet,
  buildFlute,
  buildHorn,
  buildKettle,
  buildMallet,
  buildOboe,
  buildTrombone,
  buildTrumpet,
  buildTuba,
  type WindInstrument,
} from "./instruments";
import { mat } from "./materials";
import { mergeStatic } from "./merge";

/**
 * Animated performers. Each reads the shared Performance timeline at the
 * current playback time and poses itself: bow strokes follow the notes'
 * bowing, the left hand follows pitch, players raise their instruments just
 * before an entry and rest them when tacet.
 */

const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/**
 * What every player does besides playing: watching the conductor before an
 * entry and during the ceremony, glancing up now and then, swaying with the
 * music (more when it's loud), and instruments up or down with the ritual.
 */
class Presence {
  /** 0 = eyes on the music, 1 = looking at the conductor. */
  watch = 0;
  /** A glance across to the desk partner (−1 … 1). */
  partner = 0;
  /** Sideways sway (radians) and forward lean, already scaled by loudness. */
  sway = 0;
  lean = 0;
  /** Yaw (player frame) toward the podium. */
  podiumYaw = 0;
  private side: number;
  private period: number;

  constructor(private seed: number) {
    this.side = seed % 2 ? 1 : -1;
    this.period = seed % 3 === 0 ? 2 : 1; // some sway each bar, some each half bar
  }

  /** `gap`: seconds to the next note; `rest`: seconds since the last one ended (Infinity if none yet). */
  update(t: number, dt: number, gap: number, rest: number, engage: number) {
    const ph = stage.phase;
    let w = 0;
    // Coming in after a rest: look up to catch the beat.
    if (gap < 1.2 && rest > 1.8) w = 1;
    if (ph === "poised") w = 1;
    else if (ph === "entrance" || ph === "ovation") w = 0.75;
    // Now and then, a glance up while playing.
    const cycle = t / 6.5 + this.seed * 0.37;
    const slot = Math.floor(cycle);
    const lucky = Math.abs(Math.sin(slot * 12.9898 + this.seed * 78.233) * 43758.5453) % 1 < 0.22;
    if (ph === "music" && lucky && cycle - slot < 0.16) w = Math.max(w, 0.55);
    this.watch = damp(this.watch, w, w > this.watch ? 6 : 2.2, dt);

    // Resting for a while: an occasional word (glance) with the desk partner.
    const chat = (ph === "music" || ph === "idle") && rest > 6 && gap > 4 && Math.sin(t * 0.21 + this.seed) > 0.7;
    this.partner = damp(this.partner, chat ? this.side : 0, 2, dt);

    // Sway with the pulse, wider and deeper when the orchestra is loud.
    const bars = stage.beat / (stage.beatsPerBar / this.period);
    const amp = (0.008 + 0.034 * stage.loudness) * engage;
    this.sway = damp(this.sway, Math.sin(Math.PI * bars + this.seed) * amp, 6, dt);
    this.lean = damp(this.lean, stage.loudness * 0.05 * engage, 1.5, dt);
  }
}

/**
 * Whether the ritual has the instruments up. `natural` is the player's own
 * judgement from the notes; `gap` and `rest` as for Presence.
 */
function ceremonialEngage(natural: boolean, gap: number, rest: number): boolean {
  switch (stage.phase) {
    case "idle":
    case "entrance":
      return false;
    case "poised":
      return gap < 8;
    case "ovation":
      // The final chord held a moment in the silence, then instruments down.
      return phaseTime() < 2 && rest < 5;
    default:
      return natural;
  }
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const FLIP_Y = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, Math.PI);

function basis(zDir: THREE.Vector3, yHint: THREE.Vector3): THREE.Quaternion {
  const z = zDir.clone().normalize();
  const x = new THREE.Vector3().crossVectors(yHint, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

interface StringRig {
  scale: number;
  deep: number;
  endpin: boolean;
  bowLength: number;
  /** +1: the bow tip points along the instrument's +x; −1: along −x. */
  bowSign: 1 | -1;
  hipY: number;
  openStrings: number[];
  /** Bow rotation about the strings for each string (radians). */
  stringAngles: number[];
  /** Range of the bow (0 = frog, 1 = tip) the player uses. */
  bowRange: [number, number];
  play: { pos: THREE.Vector3; quat: THREE.Quaternion };
  rest: { pos: THREE.Vector3; quat: THREE.Quaternion };
  /** Instrument follows the torso (violin, viola) or stands on the floor. */
  onBody: boolean;
  bowRest: { pos: THREE.Vector3; dir: THREE.Vector3 };
  poleR: THREE.Vector3;
  poleL: THREE.Vector3;
}

const VIOLIN_PLAY = { pos: v3(0.075, 1.13, 0.07), quat: basis(v3(0.62, -0.07, 0.78), v3(-0.62, 0.78, 0)) };
const VIOLIN_REST = { pos: v3(0.13, 0.6, 0.3), quat: basis(v3(0.04, 1, 0.12), v3(0, 0, 1)) };

export type StringKind = "violin" | "viola" | "cello" | "contrabass";

const STANDING_HIP = 0.95;

/** A copy of a rig with everything raised by `dy` (for a standing player). */
function liftRig(r: StringRig, dy: number): StringRig {
  const up = (v: THREE.Vector3) => v.clone().setY(v.y + dy);
  return {
    ...r,
    hipY: r.hipY + dy,
    play: { pos: up(r.play.pos), quat: r.play.quat },
    rest: { pos: up(r.rest.pos), quat: r.rest.quat },
    bowRest: { pos: up(r.bowRest.pos), dir: r.bowRest.dir },
    poleR: up(r.poleR),
    poleL: up(r.poleL),
  };
}

const RIGS: Record<StringKind, StringRig> = {
  violin: {
    scale: 1,
    deep: 1,
    endpin: false,
    bowLength: 0.72,
    bowSign: 1,
    hipY: 0.5,
    openStrings: [55, 62, 69, 76],
    stringAngles: [-0.34, -0.12, 0.1, 0.3],
    bowRange: [0.08, 0.85],
    play: VIOLIN_PLAY,
    rest: VIOLIN_REST,
    onBody: true,
    bowRest: { pos: v3(-0.17, 0.62, 0.4), dir: v3(-0.05, 0.88, 0.45) },
    poleR: v3(-1, -0.6, -0.2),
    poleL: v3(0.4, -1, 0.2),
  },
  viola: {
    scale: 1.13,
    deep: 1.1,
    endpin: false,
    bowLength: 0.72,
    bowSign: 1,
    hipY: 0.5,
    openStrings: [48, 55, 62, 69],
    stringAngles: [-0.34, -0.12, 0.1, 0.3],
    bowRange: [0.08, 0.82],
    play: { pos: v3(0.07, 1.12, 0.06), quat: basis(v3(0.63, -0.09, 0.77), v3(-0.62, 0.78, 0)) },
    rest: { pos: v3(0.13, 0.6, 0.3), quat: basis(v3(0.04, 1, 0.12), v3(0, 0, 1)) },
    onBody: true,
    bowRest: { pos: v3(-0.17, 0.62, 0.4), dir: v3(-0.05, 0.88, 0.45) },
    poleR: v3(-1, -0.6, -0.2),
    poleL: v3(0.4, -1, 0.2),
  },
  cello: {
    scale: 2.1,
    deep: 1.7,
    endpin: true,
    bowLength: 0.7,
    bowSign: -1,
    hipY: 0.5,
    openStrings: [36, 43, 50, 57],
    stringAngles: [0.3, 0.1, -0.1, -0.3],
    bowRange: [0.05, 0.6],
    play: { pos: v3(0.02, 0.37, 0.52), quat: basis(v3(0.2, 1, -0.3), v3(-0.18, 0.3, 1)) },
    rest: { pos: v3(0.02, 0.37, 0.52), quat: basis(v3(0.2, 1, -0.3), v3(-0.18, 0.3, 1)) },
    onBody: false,
    bowRest: { pos: v3(-0.2, 0.62, 0.42), dir: v3(-0.1, 0.85, 0.5) },
    poleR: v3(-1, -0.2, -0.3),
    poleL: v3(1, -0.2, 0.3),
  },
  contrabass: {
    scale: 3.0,
    deep: 1.6,
    endpin: true,
    bowLength: 0.68,
    bowSign: -1,
    hipY: 0.78,
    openStrings: [28, 33, 38, 43],
    stringAngles: [0.3, 0.1, -0.1, -0.3],
    bowRange: [0.05, 0.55],
    play: { pos: v3(0.08, 0.36, 0.55), quat: basis(v3(0.3, 1, -0.22), v3(-0.3, 0.25, 1)) },
    rest: { pos: v3(0.08, 0.36, 0.55), quat: basis(v3(0.3, 1, -0.22), v3(-0.3, 0.25, 1)) },
    onBody: false,
    bowRest: { pos: v3(-0.22, 0.9, 0.4), dir: v3(-0.1, 0.85, 0.5) },
    poleR: v3(-1, -0.3, -0.3),
    poleL: v3(1, -0.1, 0.3),
  },
};

export class StringPlayer {
  readonly root = new THREE.Group();
  private fig: Figure;
  private rig: StringRig;
  private inst: THREE.Group;
  private bow: THREE.Group;

  private engage = 0;
  private bowPos = 0.4;
  private lift = 1;
  private stringAngle = 0;
  private lastT = 0;
  private jitter: number;
  readonly presence: Presence;

  // scratch
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private bodyM = new THREE.Matrix4();
  private contact = new THREE.Vector3();
  private w = new THREE.Vector3();
  private n = new THREE.Vector3();
  private bowQuat = new THREE.Quaternion();
  private target = new THREE.Vector3();
  private neckPt = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private restQ = new THREE.Quaternion();

  constructor(
    kind: StringKind,
    public tl: PartTimeline,
    private seed: number,
    opts: { standing?: boolean } = {},
  ) {
    RIGS[kind].bowRest.dir.normalize();
    // A standing soloist: the same playing position, raised to standing hip height.
    this.rig = opts.standing ? liftRig(RIGS[kind], STANDING_HIP - RIGS[kind].hipY) : RIGS[kind];
    this.fig = new Figure({ seed, seated: !opts.standing, hipY: this.rig.hipY, gown: seed % 2 === 0, role: kind });
    this.inst = buildBowedInstrument(this.rig.scale, this.rig.deep, this.rig.endpin);
    this.bow = buildBow(this.rig.bowLength);
    this.root.add(this.fig.root, this.inst, this.bow);
    this.presence = new Presence(seed);
    // Players in a section are never perfectly together; neither are these.
    this.jitter = ((seed * 9301 + 49297) % 233280) / 233280 * 0.025 - 0.0125;
  }

  update(time: number) {
    const dt = Math.min(0.1, Math.abs(time - this.lastT)) || 1 / 60;
    this.lastT = time;
    const t = time + this.jitter;
    const rig = this.rig;
    const { strokes, notes } = this.tl;

    // --- What is the bow doing? -------------------------------------------
    const si = Performance.lastStarted(strokes, t);
    const s = si >= 0 ? strokes[si] : null;
    const next = strokes[si + 1];
    const active = !!s && t <= s.t1;
    const gapToNext = next ? next.t0 - t : Infinity;
    const sinceEnd = s ? t - s.t1 : Infinity;

    const playing = ceremonialEngage(active || gapToNext < 1.6 || sinceEnd < 1.2, gapToNext, sinceEnd);
    this.engage = damp(this.engage, playing ? 1 : 0, 2.6, dt);
    // Bow off the string between strokes, and held just above it after the final chord.
    const onString = (active || gapToNext < 0.25) && stage.phase !== "ovation" && stage.phase !== "entrance";
    this.lift = damp(this.lift, onString ? 0 : 1, stage.phase === "ovation" ? 3 : 10, dt);
    const pres = this.presence;
    pres.update(t, dt, gapToNext, sinceEnd, this.engage);

    const [lo, hi] = rig.bowRange;
    let targetPos = this.bowPos;
    if (s && active) {
      const dur = s.t1 - s.t0;
      const u = THREE.MathUtils.clamp((t - s.t0) / dur, 0, 1);
      const eased = u - Math.sin(2 * Math.PI * u) * 0.05;
      const span = THREE.MathUtils.clamp(0.16 + dur * 0.32 + s.vel * 0.25, 0.18, hi - lo);
      const mid = (lo + hi) / 2;
      const a = THREE.MathUtils.clamp(mid - span / 2, lo, hi);
      const b = THREE.MathUtils.clamp(mid + span / 2, lo, hi);
      targetPos = s.dir === 1 ? a + (b - a) * eased : b - (b - a) * eased;
    } else if (next && gapToNext < 0.5) {
      // Set the bow for the coming stroke.
      targetPos = next.dir === 1 ? lo + 0.1 : hi - 0.1;
    }
    this.bowPos = damp(this.bowPos, targetPos, 28, dt);

    // --- Which string, which finger? -------------------------------------
    const ni = Performance.lastStarted(notes, t);
    const note = ni >= 0 ? notes[ni] : notes[0];
    let str = 0;
    for (let i = 0; i < rig.openStrings.length; i++) if (note.midi >= rig.openStrings[i]) str = i;
    const semis = note.midi - rig.openStrings[str];
    this.stringAngle = damp(this.stringAngle, rig.stringAngles[str], 16, dt);
    const frac = THREE.MathUtils.clamp(semis / 11, 0, 1);
    const sounding = t >= note.t0 && t <= note.t1;
    const vibrato = sounding && note.t1 - note.t0 > 0.35 && semis > 0 ? Math.sin(t * 34) * 0.0025 : 0;
    const neckZ = NECK_FIRST - frac * (NECK_FIRST - NECK_HIGH) + vibrato;

    // --- Body ----------------------------------------------------------------
    const e = this.engage;
    const fig = this.fig;
    const breath = 0.5 + 0.5 * Math.sin(globalThis.performance.now() / 1000 * (1.3 + (this.seed % 5) * 0.06) + this.seed);
    fig.breathe(breath * 0.35);
    fig.torso.rotation.set(0.05 * e + pres.lean + Math.sin(t * 1.1 + this.seed * 2) * 0.008 * e, pres.partner * 0.06, pres.sway);
    // Head: on the music (or the chinrest), up toward the conductor when watching.
    const w = pres.watch;
    const lookYaw = pres.podiumYaw + pres.partner * 0.7;
    if (rig.onBody) {
      // Chin on the instrument: the eyes do most of the work, the head lifts a little.
      fig.head.rotation.set(0.16 * e - w * 0.12, 0.32 * e + (lookYaw - 0.32 * e) * w * 0.35, -0.26 * e * (1 - w * 0.25));
    } else {
      const look = Math.max(w, Math.abs(pres.partner));
      fig.head.rotation.set((0.12 + 0.05 * e) * (1 - look) - 0.06 * w, 0.12 * e * (1 - look) + lookYaw * look, -0.05 * e * (1 - look));
    }

    // --- Instrument pose -------------------------------------------------
    this.p.lerpVectors(rig.rest.pos, rig.play.pos, e);
    this.q.slerpQuaternions(rig.rest.quat, rig.play.quat, e);
    this.m.compose(this.p, this.q, this.one);
    if (rig.onBody) {
      // Follow the torso's sway, pivoting at the hips.
      const hip = fig.torso.position;
      this.bodyM.makeRotationFromEuler(fig.torso.rotation);
      this.p.set(hip.x, hip.y, hip.z).sub(this.n.set(hip.x, hip.y, hip.z).applyMatrix4(this.bodyM));
      this.bodyM.setPosition(this.p);
      this.m.premultiply(this.bodyM);
    }
    this.inst.matrix.copy(this.m);
    this.inst.matrixWorldNeedsUpdate = true;
    this.m.decompose(this.p, this.q, this.n);

    // Contact point and bow axis, in player space.
    const sc = rig.scale;
    this.contact.set(CONTACT.x * sc, CONTACT.y * sc * rig.deep, CONTACT.z * sc).applyQuaternion(this.q).add(this.p);
    this.bowQuat.setFromAxisAngle(AXIS_Z, this.stringAngle);
    if (rig.bowSign < 0) this.bowQuat.multiply(FLIP_Y);
    this.bowQuat.premultiply(this.q);
    this.w.set(1, 0, 0).applyQuaternion(this.bowQuat);
    this.n.set(0, 1, 0).applyQuaternion(this.bowQuat);

    const be = Math.min(1, e * 1.15);
    if (this.tl.pizz) {
      // Pizzicato: the bow stays in the fist; a finger plucks over the end of the fingerboard.
      const pluckZ = CONTACT.z + (NECK_HIGH - CONTACT.z) * 0.32;
      const pluck = this.target.set(CONTACT.x * sc, CONTACT.y * sc * rig.deep, pluckZ * sc).applyQuaternion(this.q).add(this.p);
      const since = t - note.t0;
      const flick = since >= 0 && since < 0.16 ? Math.sin((Math.PI * since) / 0.16) : 0;
      pluck.addScaledVector(this.n, 0.03 + flick * 0.04).addScaledVector(this.w, -flick * 0.025);
      pluck.lerpVectors(rig.bowRest.pos, pluck, be);
      const hand = fig.reach(1, pluck, rig.poleR);
      this.bow.matrix.compose(hand, this.restQ.setFromUnitVectors(AXIS_X, rig.bowRest.dir), this.one);
    } else {
      // Played: the frog sits bowPos·length back from the contact point.
      const frogPlay = this.target.copy(this.contact).addScaledVector(this.w, -this.bowPos * rig.bowLength).addScaledVector(this.n, this.lift * 0.035);
      // Resting: bow upright on the right knee. Blend by engagement.
      frogPlay.lerpVectors(rig.bowRest.pos, frogPlay, be);
      const hand = fig.reach(1, frogPlay, rig.poleR, this.w);
      const bq = this.restQ.setFromUnitVectors(AXIS_X, rig.bowRest.dir).slerp(this.bowQuat, be);
      this.bow.matrix.compose(hand, bq, this.one);
    }
    this.bow.matrixWorldNeedsUpdate = true;

    // Left hand on the neck.
    this.neckPt.set(0, -0.016 * sc, neckZ * sc).applyQuaternion(this.q).add(this.p);
    fig.reach(0, this.neckPt, rig.poleL);
  }
}

// ---------------------------------------------------------------------------

/** A Flemish-style single-manual harpsichord with its continuo player. */
export class HarpsichordStation {
  readonly root = new THREE.Group();
  private fig: Figure;
  private keys: THREE.InstancedMesh;
  private sharps: THREE.InstancedMesh;
  private keyIndex = new Map<number, { mesh: THREE.InstancedMesh; i: number; x: number }>();
  private lastT = 0;
  /** 0–1: how much showmanship (kids mode's raccoon, while playing). */
  private flair = 0;
  private lh = new THREE.Vector3(0.2, 0.86, 0.02);
  private rh = new THREE.Vector3(-0.05, 0.86, 0.02);
  private dummy = new THREE.Object3D();
  private keyY = 0.83;

  static LOW = 29; // F1
  static HIGH = 84; // C6

  readonly presence = new Presence(21);

  constructor(public tl: PartTimeline, seed: number) {
    const top = 0.95;
    const caseH = 0.26;

    // Case: straight spine on the bass side (+x), curved bentside on the treble side.
    const shape = new THREE.Shape();
    shape.moveTo(-0.46, 0);
    shape.lineTo(0.47, 0);
    shape.lineTo(0.47, 2.15);
    shape.lineTo(0.33, 2.22);
    shape.bezierCurveTo(0.05, 2.0, -0.42, 1.45, -0.46, 0.85);
    shape.lineTo(-0.46, 0);
    const caseGeo = new THREE.ExtrudeGeometry(shape, { depth: caseH, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 32 });
    caseGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(caseGeo, mat.lacquer);
    body.position.y = top;
    body.castShadow = true;
    this.root.add(body);

    // Soundboard and gilded rose, visible under the open lid.
    const board = new THREE.Mesh(new THREE.ShapeGeometry(shape, 32), mat.maple);
    board.rotation.x = Math.PI / 2;
    board.scale.set(0.97, 0.97, 1);
    board.position.set(0, top - 0.035, 0.04);
    board.material = mat.maple;
    this.root.add(board);
    const rose = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 28), mat.gold);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(-0.05, top - 0.03, 1.05);
    this.root.add(rose);

    // Lid hinged on the spine, propped open.
    const lidGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 32 });
    lidGeo.rotateX(Math.PI / 2);
    lidGeo.translate(-0.47, 0, 0);
    const hinge = new THREE.Group();
    hinge.position.set(0.47, top + 0.012, 0.32);
    hinge.rotation.z = 0.78;
    const lid = new THREE.Mesh(lidGeo, mat.lacquer);
    lid.scale.set(1, 1, 0.86);
    lid.castShadow = true;
    const painting = new THREE.Mesh(lidGeo, mat.lidPainting);
    painting.scale.set(0.97, 0.3, 0.84);
    painting.position.set(0, -0.012, 0.02);
    hinge.add(lid, painting);
    this.root.add(hinge);
    // Lid stick
    const stick = new THREE.Mesh(GEO.cyl, mat.darkWood);
    stick.scale.set(0.008, 0.62, 0.008);
    stick.position.set(-0.1, top + 0.26, 1.0);
    stick.rotation.z = -0.4;
    this.root.add(stick);

    // Stand: turned legs and a gilded stretcher.
    for (const [x, z] of [
      [0.42, 0.08],
      [-0.41, 0.08],
      [0.42, 1.1],
      [-0.4, 0.95],
      [0.42, 2.05],
      [0.2, 1.95],
    ]) {
      const leg = new THREE.Mesh(GEO.cyl, mat.darkWood);
      leg.scale.set(0.03, top - caseH, 0.03);
      leg.position.set(x, (top - caseH) / 2, z);
      leg.castShadow = true;
      this.root.add(leg);
    }
    this.root.add(box(mat.gold, [0, top - caseH - 0.015, 0.02], [0.94, 0.03, 0.03]));

    // Keyboard: dark naturals, bone sharps (Flemish style).
    const naturalW = 0.0225;
    const pcs = [0, 2, 4, 5, 7, 9, 11];
    const naturals: number[] = [];
    const sharpsList: number[] = [];
    for (let m = HarpsichordStation.LOW; m <= HarpsichordStation.HIGH; m++) (pcs.includes(m % 12) ? naturals : sharpsList).push(m);
    const width = naturals.length * naturalW;
    const keyGeo = new THREE.BoxGeometry(naturalW * 0.92, 0.018, 0.14);
    const sharpGeo = new THREE.BoxGeometry(naturalW * 0.55, 0.022, 0.085);
    this.keys = new THREE.InstancedMesh(keyGeo, mat.keyBlack, naturals.length);
    this.sharps = new THREE.InstancedMesh(sharpGeo, mat.keyBone, sharpsList.length);
    naturals.forEach((m, i) => {
      // Bass (low) keys on the player's left, which is +x.
      const x = width / 2 - (i + 0.5) * naturalW;
      this.keyIndex.set(m, { mesh: this.keys, i, x });
    });
    sharpsList.forEach((m, i) => {
      const lower = this.keyIndex.get(m - 1)!;
      this.keyIndex.set(m, { mesh: this.sharps, i, x: lower.x - naturalW / 2 });
    });
    this.root.add(this.keys, this.sharps);
    this.root.add(box(mat.lacquer, [0, this.keyY - 0.03, -0.06], [width + 0.08, 0.04, 0.2]));
    this.root.add(box(mat.lacquer, [width / 2 + 0.035, this.keyY + 0.02, -0.06], [0.035, 0.08, 0.2]));
    this.root.add(box(mat.lacquer, [-width / 2 - 0.035, this.keyY + 0.02, -0.06], [0.035, 0.08, 0.2]));
    this.layoutKeys(new Set());

    // Player on a bench, facing the keyboard.
    this.fig = new Figure({ seed, seated: true, hipY: 0.52, role: "harpsichord" });
    this.fig.root.position.set(0, 0, -0.62);
    const bench = box(mat.darkWood, [0, 0.46, -0.66], [0.7, 0.06, 0.34], [0, 0, 0], true);
    const cushion = box(mat.velvet, [0, 0.5, -0.66], [0.68, 0.03, 0.32]);
    this.fig.root.userData.dynamic = true;
    this.root.add(this.fig.root, bench, cushion);
    mergeStatic(this.root);
  }

  private layoutKeys(down: Set<number>) {
    for (const [m, k] of this.keyIndex) {
      const isSharp = k.mesh === this.sharps;
      const pressed = down.has(m);
      this.dummy.position.set(k.x, this.keyY + (isSharp ? 0.016 : 0) - (pressed ? 0.006 : 0), isSharp ? -0.085 : -0.06);
      this.dummy.rotation.x = pressed ? 0.04 : 0;
      this.dummy.updateMatrix();
      k.mesh.setMatrixAt(k.i, this.dummy.matrix);
    }
    this.keys.instanceMatrix.needsUpdate = true;
    this.sharps.instanceMatrix.needsUpdate = true;
  }

  update(t: number) {
    const dt = Math.min(0.1, Math.abs(t - this.lastT)) || 1 / 60;
    this.lastT = t;
    const notes = this.tl.notes;
    const down = new Set<number>();
    let i = Performance.lastStarted(notes, t);
    let lowest = Infinity;
    let sum = 0;
    let count = 0;
    let onset = 0;
    for (; i >= 0 && notes[i].t0 > t - 4.5; i--) {
      const n = notes[i];
      if (t > n.t1 - 0.05) continue;
      down.add(n.midi);
      if (n.midi < 52) lowest = Math.min(lowest, n.midi);
      else {
        sum += n.midi;
        count++;
      }
      onset = Math.max(onset, 1 - (t - n.t0) / 0.12);
    }
    this.layoutKeys(down);

    // Hands hover over the keys they're playing, local to the player.
    const kx = (m: number) => (this.keyIndex.get(Math.round(m))?.x ?? 0);
    // Kids mode's raccoon is a showman: quicker hands that spring off the keys between notes.
    const virtuoso = this.fig.species === "raccoon";
    const playing = count || lowest < Infinity ? 1 : 0;
    this.flair = damp(this.flair, virtuoso ? playing : 0, 3, dt);
    const press = Math.max(0, onset) * 0.012 * (virtuoso ? 1.6 : 1);
    const hop = virtuoso ? (1 - Math.max(0, onset)) * 0.028 * this.flair : 0;
    const y = this.keyY + 0.035 - press + hop;
    const quick = virtuoso ? 26 : 14;
    if (lowest < Infinity) this.lh.x = damp(this.lh.x, kx(lowest), quick, dt);
    if (count) this.rh.x = damp(this.rh.x, kx(sum / count), quick, dt);
    this.lh.y = damp(this.lh.y, y, 30, dt);
    this.rh.y = damp(this.rh.y, y, 30, dt);
    // Into the figure's frame (it sits 0.62 m back).
    const off = this.fig.root.position;
    const l = this.lh.clone().sub(off);
    l.z = 0.5;
    const r = this.rh.clone().sub(off);
    r.z = 0.5;
    this.fig.reach(0, l, new THREE.Vector3(1, -0.6, -0.2));
    this.fig.reach(1, r, new THREE.Vector3(-1, -0.6, -0.2));
    const ni = Performance.lastStarted(notes, t);
    const nextN = notes[ni + 1];
    const gap = nextN ? nextN.t0 - t : Infinity;
    const rest = ni >= 0 ? t - notes[ni].t1 : Infinity;
    const pres = this.presence;
    pres.update(t, dt, gap, rest, count || lowest < Infinity ? 1 : 0.3);
    // The raccoon rocks into the keys, nods on the notes and tilts its head with the phrase.
    const f = this.flair;
    const bob = Math.max(0, onset) * 0.14 * f;
    this.fig.torso.rotation.set(
      0.12 + pres.lean + f * (0.06 + Math.sin(t * 2.1) * 0.03),
      (this.lh.x + this.rh.x) * (0.25 + f * 0.35),
      pres.sway + Math.sin(t * 0.7) * 0.008 + f * Math.sin(t * 1.6) * 0.05,
    );
    this.fig.head.rotation.set(
      0.3 * (1 - pres.watch) - 0.05 * pres.watch + bob,
      pres.podiumYaw * pres.watch + f * (this.rh.x * 0.6),
      f * Math.sin(t * 2.4 + 0.6) * 0.16,
    );
  }
}

// ---------------------------------------------------------------------------

/** Conductor: beats real time from the tempo map, cues entries, holds the fermata. */
export class Conductor {
  readonly root = new THREE.Group();
  private fig: Figure;
  private baton: THREE.Mesh;
  private lastT = 0;
  private look = 0;
  private entries: { t: number; yaw: number }[];
  private endBeat: number;
  /** Ceremony: turned toward the hall (0 = facing the orchestra, π = the audience), and the depth of the bow. */
  private turn = 0;
  private bow = 0;
  private armsUp = 0;

  private sideR = v3(-0.23, 0.97, 0.07);
  private sideL = v3(0.23, 0.97, 0.07);
  private hangR = v3(-0.25, -0.2, -1);
  private hangL = v3(0.25, -0.2, -1);
  private poleR = new THREE.Vector3();
  private poleL = new THREE.Vector3();
  private sweepL = v3(0.62, 1.28, -0.05);
  private batonDown = v3(-0.15, -1, 0.35).normalize();

  /**
   * Beat patterns. Ictus points in the conductor's own view (x = to their
   * right, y = up), and the rebound height after each beat.
   */
  private static PATTERNS: Record<number, { ictus: [number, number][]; rebound: number[] }> = {
    2: { ictus: [[0, -0.24], [0.12, -0.12]], rebound: [0.16, 0.34] },
    3: { ictus: [[0, -0.24], [0.3, -0.17], [0.06, -0.06]], rebound: [0.13, 0.14, 0.34] },
    4: {
      ictus: [
        [0.0, -0.24], // 1: down
        [-0.27, -0.17], // 2: to the left
        [0.3, -0.17], // 3: to the right
        [0.06, -0.06], // 4: up
      ],
      rebound: [0.13, 0.12, 0.12, 0.34],
    },
  };

  constructor(
    private perf: Performance,
    entryYaw: Record<string, number>,
  ) {
    this.fig = new Figure({ seed: 4, seated: false, hipY: 0.98, role: "conductor" });
    this.root.add(this.fig.root);
    this.baton = new THREE.Mesh(GEO.cyl, mat.baton);
    this.baton.castShadow = true;
    this.fig.root.add(this.baton);
    this.endBeat = perf.score.lengthBeats - 4;
    this.entries = [...perf.parts.values()]
      .filter((p) => p.notes.length && entryYaw[p.part.id] !== undefined)
      .map((p) => ({ t: p.notes[0].t0, yaw: entryYaw[p.part.id] }));
  }

  update(t: number, playing: boolean) {
    const dt = Math.min(0.1, Math.abs(t - this.lastT)) || 1 / 60;
    this.lastT = t;
    const beat = this.perf.tempo.secToBeat(t);
    const phase = stage.phase;
    const pt = phaseTime();
    const started = phase === "music" && (playing || t > 0.01);

    // Dynamic level steers the size of the beat.
    let vel = 0;
    let parts = 0;
    for (const tl of this.perf.parts.values()) {
      const i = Performance.lastStarted(tl.notes, t);
      if (i >= 0 && tl.notes[i].t1 > t - 0.2) {
        vel += tl.notes[i].vel;
        parts++;
      }
    }
    const amp = 0.7 + (parts ? vel / parts : 0.5) * 0.65;

    // The ritual: turn to the hall and bow at the entrance and the ovation; arms raised when poised.
    let turnTo = 0;
    let bowTo = 0;
    let up = 1;
    if (phase === "entrance") {
      const E = CEREMONY.entrance;
      turnTo = pt < E - 1.5 ? Math.PI : 0;
      bowTo = ramp(pt, 1.2, 1.8) * (1 - ramp(pt, 2.5, 3.1));
      up = 0;
    } else if (phase === "ovation") {
      turnTo = pt > 0.8 ? Math.PI : 0;
      // Two bows, the second deeper; then a sweep of the arm to share it with the orchestra.
      bowTo = ramp(pt, 2.0, 2.5) * (1 - ramp(pt, 3.1, 3.6)) * 0.8 + ramp(pt, 4.9, 5.5) * (1 - ramp(pt, 6.3, 6.9));
      up = pt < 0.8 ? 1 - pt / 0.8 : 0;
    } else if (phase === "idle" || phase === "tuning") {
      up = 0;
    }
    this.turn = damp(this.turn, turnTo, 2.4, dt);
    this.bow = damp(this.bow, bowTo, 5, dt);
    this.armsUp = damp(this.armsUp, up, 3, dt);
    this.fig.root.rotation.y = this.turn;

    let cx = 0;
    let cy = 0.12;
    if (phase === "poised") {
      // Arms raised, then the preparatory beat: up, and down into the downbeat.
      const prep = Math.min(CEREMONY.poised - 0.2, 60 / (this.perf.tempo.bpmAt(0) || 80));
      const u = Math.max(0, 1 - (CEREMONY.poised - pt) / prep);
      cy = 0.22 + Math.sin(Math.PI * u) * 0.12 - u * u * 0.46;
    } else if (!started) {
      cy = 0.22;
    } else if (beat < this.endBeat) {
      // Beat the pattern for the current time signature.
      const pos = barPosition(this.perf.score.meter, beat);
      // Compound time (12/8) is beaten in dotted-quarter pulses.
      const pulses = Math.round(pos.beatsPerBar / pos.pulse);
      const pat = Conductor.PATTERNS[pulses] ?? Conductor.PATTERNS[4];
      const n = pat.ictus.length;
      const inPulses = pos.beatInBar / pos.pulse;
      const i = Math.min(n - 1, Math.floor(inPulses));
      const f = Math.min(1, inPulses - i);
      const [ax, ay] = pat.ictus[i];
      const [bx, by] = pat.ictus[(i + 1) % n];
      const ease = f * f * (3 - 2 * f);
      cx = ax + (bx - ax) * ease;
      cy = ay + (by - ay) * ease + Math.sin(Math.PI * Math.pow(f, 0.8)) * pat.rebound[i];
      cx *= amp;
      cy *= amp;
    } else {
      // Fermata on the final chord, then a slow release.
      const hold = beat - this.endBeat;
      cy = hold < 4 ? 0.3 - hold * 0.02 : 0.22 - Math.min(1, (t - this.perf.tempo.beatToSec(this.endBeat + 4)) / 2) * 0.7;
      cx = 0.05;
    }

    // Conductor faces +z locally; their right is −x.
    const a = this.armsUp;
    const right = new THREE.Vector3(-0.14 - cx, 1.42 + cy, 0.38 + Math.abs(cy) * 0.1);
    const left = new THREE.Vector3(0.16 + cx * 0.35, 1.36 + cy * 0.5 + (amp - 1) * 0.15, 0.34);
    // Arms lowered: hands by the sides, baton pointing down along the leg.
    right.lerp(this.sideR, 1 - a);
    left.lerp(this.sideL, 1 - a);
    if (phase === "ovation") {
      // Left arm sweeps out toward the orchestra behind them.
      const sweep = ramp(pt, 3.5, 4.1) * (1 - ramp(pt, 4.6, 5.0));
      left.lerp(this.sweepL, sweep);
    }
    // Raised, the elbows point out and down; lowered, the arms hang with elbows behind.
    this.poleR.set(-1, -0.8, -0.3).lerp(this.hangR, 1 - a);
    this.poleL.set(1, -0.8, -0.3).lerp(this.hangL, 1 - a);
    const hand = this.fig.reach(1, right, this.poleR);
    this.fig.reach(0, left, this.poleL);

    // Baton extends forward and slightly up from the right hand (down along the leg when resting).
    const dir = new THREE.Vector3(0.12 + cx * 0.3, 0.25 + cy * 0.6, 1).normalize().lerp(this.batonDown, 1 - a).normalize();
    const tip = hand.clone().addScaledVector(dir, 0.38);
    this.baton.position.addVectors(hand, tip).multiplyScalar(0.5);
    this.baton.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.baton.scale.set(0.004, 0.38, 0.004);

    // Look toward whichever section is entering (cue), otherwise scan the orchestra.
    let yaw = Math.sin(t * 0.35) * 0.35;
    for (const e of this.entries) if (t > e.t - 1.5 && t < e.t + 3) yaw = e.yaw;
    this.look = damp(this.look, yaw, 3, dt);
    const look = this.look * (1 - this.bow) * (phase === "music" || phase === "poised" || phase === "tuning" ? 1 : 0.3);
    if (this.fig.species === "owl") {
      // An owl's stare: the head turns further to fix each section it cues and holds
      // dead steady on the beat, with the slow, searching tilt owls give a thing they're studying.
      const tilt = Math.sin(t * 0.45) * 0.14 + Math.sin(t * 1.13) * 0.04;
      this.fig.head.rotation.set(0.1 + this.bow * 0.35, look * 1.45, tilt * (1 - this.bow));
    } else this.fig.head.rotation.set(0.12 + (started ? Math.sin(beat * Math.PI * 2) * 0.02 : 0) + this.bow * 0.35, look, 0);
    this.fig.torso.rotation.set(0.04 + (amp - 1) * 0.08 * a + this.bow * 0.62, look * 0.35, 0);
  }
}

// ---------------------------------------------------------------------------

export type WindKind = "flute" | "oboe" | "clarinet" | "bassoon" | "horn" | "trumpet" | "trombone" | "tuba";

interface WindRig {
  build: () => WindInstrument;
  /** Extra tilt of the instrument while playing (player frame, radians). */
  tilt: [number, number, number];
  /** Resting in the lap: where the mouthpiece goes, and the tilt. */
  rest: { pos: THREE.Vector3; tilt: [number, number, number] };
  poleL: THREE.Vector3;
  poleR: THREE.Vector3;
  brass: boolean;
  /** Head turn while playing (flute players look along the flute). */
  headYaw?: number;
}

const WIND: Record<WindKind, WindRig> = {
  flute: { build: buildFlute, tilt: [0, 0.12, 0], rest: { pos: v3(-0.05, 0.74, 0.32), tilt: [0.2, 0.9, -1.2] }, poleL: v3(1, -1, 0.2), poleR: v3(-1, -0.4, -0.2), brass: false, headYaw: -0.18 },
  oboe: { build: buildOboe, tilt: [0, 0, 0], rest: { pos: v3(0, 0.88, 0.36), tilt: [-0.9, 0, 0] }, poleL: v3(0.8, -1, 0), poleR: v3(-0.8, -1, 0), brass: false },
  clarinet: { build: buildClarinet, tilt: [0, 0, 0], rest: { pos: v3(0, 0.88, 0.36), tilt: [-0.9, 0, 0] }, poleL: v3(0.8, -1, 0), poleR: v3(-0.8, -1, 0), brass: false },
  bassoon: { build: buildBassoon, tilt: [0, 0, 0], rest: { pos: v3(-0.05, 1.02, 0.25), tilt: [-0.15, 0, -0.12] }, poleL: v3(1, -0.6, 0.1), poleR: v3(-1, -0.6, 0.1), brass: false },
  horn: { build: buildHorn, tilt: [0, 0, 0], rest: { pos: v3(0.02, 1.0, 0.2), tilt: [0.15, 0, 0] }, poleL: v3(1, -1, 0), poleR: v3(-1, -0.6, -0.4), brass: true },
  trumpet: { build: buildTrumpet, tilt: [0, 0, 0], rest: { pos: v3(-0.05, 0.84, 0.2), tilt: [1.0, 0, 0] }, poleL: v3(1, -1, 0), poleR: v3(-1, -1, 0), brass: true },
  trombone: { build: buildTrombone, tilt: [0, 0, 0], rest: { pos: v3(-0.02, 0.92, 0.15), tilt: [1.15, 0, 0] }, poleL: v3(1, -1, 0), poleR: v3(-1, -0.8, 0), brass: true },
  tuba: { build: buildTuba, tilt: [0, 0, 0], rest: { pos: v3(0.02, 1.08, 0.12), tilt: [0.1, 0, 0] }, poleL: v3(1, -0.6, 0), poleR: v3(-1, -0.6, 0), brass: true },
};

/** Trombone harmonics (B♭ partials); slide position = semitones below the nearest one above. */
const TBN_PARTIALS = [46, 53, 58, 62, 65, 68, 70, 72];
const SLIDE_STEP = 0.075;
const SLIDE_DIR = v3(0, -0.18, 1).normalize();

/**
 * A seated wind or brass player. Breathes before each phrase, raises the
 * instrument shortly before an entry and lowers it to the lap when tacet;
 * fingers move with the notes, brass players' instruments kick slightly on
 * attacks, and the trombone slide goes to the right position for each pitch.
 */
export class WindPlayer {
  readonly root = new THREE.Group();
  private fig: Figure;
  private rig: WindRig;
  private inst: WindInstrument;
  private engage = 0;
  private breath = 0;
  private finger = 0;
  private slideExt = 0;
  private lastT = 0;
  private jitter: number;

  private mouth: THREE.Vector3;
  private m = new THREE.Matrix4();
  private bodyM = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private qPlay: THREE.Quaternion;
  private qRest: THREE.Quaternion;
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private hand = new THREE.Vector3();
  readonly presence: Presence;

  constructor(
    kind: WindKind,
    public tl: PartTimeline,
    seed: number,
  ) {
    this.rig = WIND[kind];
    const hipY = 0.5;
    this.fig = new Figure({ seed, seated: true, hipY, gown: seed % 2 === 1, role: kind });
    this.inst = this.rig.build();
    this.inst.group.matrixAutoUpdate = false;
    this.root.add(this.fig.root, this.inst.group);
    this.mouth = v3(0, hipY + 0.735, 0.085);
    this.qPlay = new THREE.Quaternion().setFromEuler(new THREE.Euler(...this.rig.tilt));
    this.qRest = new THREE.Quaternion().setFromEuler(new THREE.Euler(...this.rig.rest.tilt));
    this.presence = new Presence(seed);
    this.jitter = (((seed * 7919) % 1000) / 1000) * 0.02 - 0.01;
  }

  update(time: number) {
    const dt = Math.min(0.1, Math.abs(time - this.lastT)) || 1 / 60;
    this.lastT = time;
    const t = time + this.jitter;
    const notes = this.tl.notes;
    const i = Performance.lastStarted(notes, t);
    const cur = i >= 0 ? notes[i] : null;
    const next = notes[i + 1];
    const sounding = !!cur && t <= cur.t1;
    const gap = next ? next.t0 - t : Infinity;
    const since = cur ? t - cur.t1 : Infinity;

    const playing = ceremonialEngage(sounding || gap < 1.5 || since < 0.9, gap, since);
    this.engage = damp(this.engage, playing ? 1 : 0, 2.8, dt);
    // Breathe in just before a phrase (visibly, after a rest), let it out while playing.
    const poisedBreath = stage.phase === "poised" && gap < 8 && phaseTime() > CEREMONY.poised - 0.9;
    const inhale = poisedBreath || (!sounding && gap < (since > 1.5 ? 0.8 : 0.6) && (since > 0.15 || !cur));
    this.breath = damp(this.breath, inhale ? 1 : sounding ? 0.25 : 0.1, inhale ? 9 : 1.5, dt);
    const e = this.engage;
    const fig = this.fig;
    const pres = this.presence;
    pres.update(t, dt, gap, cur ? since : Infinity, e);

    // Body: lean in while playing, breathe (shoulders rise on the big breath), sway with the music.
    fig.torso.rotation.set(0.06 * e + pres.lean - this.breath * 0.035, pres.partner * 0.06, pres.sway);
    fig.breathe(this.breath);
    // Blowing, the head stays with the instrument; only the eyes lift. At rest, it turns freely.
    const free = 1 - e * 0.8;
    const look = Math.max(pres.watch, Math.abs(pres.partner)) * free;
    fig.head.rotation.set((0.08 * e + 0.12 * (1 - e)) * (1 - look) - 0.05 * look - this.breath * 0.04, (this.rig.headYaw ?? 0) * e * (1 - look) + (pres.podiumYaw + pres.partner * 0.7) * look, 0);

    // Attack kick for brass.
    const onset = cur && sounding ? Math.max(0, 1 - (t - cur.t0) / 0.1) : 0;
    const kick = this.rig.brass ? onset * 0.006 * (cur?.vel ?? 0) : 0;

    // Instrument transform: mouthpiece at the lips while playing, in the lap at rest.
    this.p.copy(this.rig.rest.pos).lerp(this.mouth, e);
    this.p.z -= kick;
    this.q.slerpQuaternions(this.qRest, this.qPlay, e);
    this.m.compose(this.p, this.q, this.one);
    // Follow the torso's lean, pivoting at the hips.
    const hip = fig.torso.position;
    this.bodyM.makeRotationFromEuler(fig.torso.rotation);
    this.s.set(hip.x, hip.y, hip.z).applyMatrix4(this.bodyM);
    this.bodyM.setPosition(hip.x - this.s.x, hip.y - this.s.y, hip.z - this.s.z);
    this.m.premultiply(this.bodyM);
    this.inst.group.matrix.copy(this.m);
    this.inst.group.matrixWorldNeedsUpdate = true;

    // Fingers: a small shift of the hands for each new pitch.
    const fTarget = cur ? (((cur.midi * 7) % 5) - 2) * 0.004 : 0;
    this.finger = damp(this.finger, fTarget, 30, dt);

    // Trombone slide.
    if (this.inst.slide && cur) {
      const partial = TBN_PARTIALS.find((p) => p >= cur.midi) ?? TBN_PARTIALS[TBN_PARTIALS.length - 1];
      const pos = Math.min(6, partial - cur.midi);
      this.slideExt = damp(this.slideExt, pos * SLIDE_STEP * e, 14, dt);
      this.inst.slide.position.copy(SLIDE_DIR).multiplyScalar(this.slideExt);
    }

    this.hand.copy(this.inst.left).add(this.s.set(0, this.finger * 0.5, this.finger)).applyMatrix4(this.m);
    fig.reach(0, this.hand, this.rig.poleL);
    this.hand.copy(this.inst.right).add(this.s.set(0, -this.finger * 0.5, -this.finger));
    if (this.inst.slide) this.hand.addScaledVector(SLIDE_DIR, this.slideExt);
    this.hand.applyMatrix4(this.m);
    fig.reach(1, this.hand, this.rig.poleR);
  }
}

// ---------------------------------------------------------------------------

/** Timpanist standing behind three kettles (D, G, A), striking with alternating mallets. */
export class TimpaniPlayer {
  readonly root = new THREE.Group();
  private fig: Figure;
  private mallets: THREE.Group[];
  private drums: { pos: THREE.Vector3; r: number; pitch: number }[];
  private handX = [0.2, -0.2];
  private lastT = 0;
  private headH = 0.8;
  readonly presence: Presence;
  private ball = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private dir = v3(0, -0.42, 1).normalize();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(public tl: PartTimeline, seed: number) {
    this.fig = new Figure({ seed, seated: false, hipY: 0.95, role: "timpani" });
    this.presence = new Presence(seed);
    this.root.add(this.fig.root);
    // Low drum on the player's left (+x), as in American setups. Each kettle
    // is tuned to a pitch the part actually uses (lowest pitch on the largest drum).
    const used = [...new Set(tl.notes.map((n) => n.midi))].sort((a, b) => a - b);
    const tuning = used.length >= 3 ? [used[0], used[Math.floor(used.length / 2)], used[used.length - 1]] : used.length === 2 ? [used[0], used[1], used[1] + 2] : used.length === 1 ? [used[0] - 5, used[0], used[0] + 2] : [38, 43, 45];
    this.drums = [
      { pos: v3(0.5, 0, 0.5), r: 0.36, pitch: tuning[0] },
      { pos: v3(0, 0, 0.66), r: 0.33, pitch: tuning[1] },
      { pos: v3(-0.5, 0, 0.5), r: 0.3, pitch: tuning[2] },
    ];
    for (const d of this.drums) {
      const k = buildKettle(d.r, this.headH);
      k.position.copy(d.pos);
      this.root.add(k);
    }
    this.mallets = [buildMallet(), buildMallet()];
    for (const m of this.mallets) m.userData.dynamic = true;
    this.fig.root.userData.dynamic = true;
    this.root.add(...this.mallets);
    mergeStatic(this.root);
  }

  private drumFor(midi: number) {
    return this.drums.reduce((a, b) => (Math.abs(b.pitch - midi) < Math.abs(a.pitch - midi) ? b : a));
  }

  update(t: number) {
    const dt = Math.min(0.1, Math.abs(t - this.lastT)) || 1 / 60;
    this.lastT = t;
    const notes = this.tl.notes;
    const li = Performance.lastStarted(notes, t);
    const fig = this.fig;
    let lean = 0;

    for (let h = 0; h < 2; h++) {
      // Strokes alternate hands: even notes right (h = 0), odd notes left.
      const last = li >= 0 ? (li % 2 === h ? li : li - 1) : -1;
      const nextI = li + 1 + ((li + 1) % 2 === h ? 0 : 1);
      const lastT = last >= 0 ? notes[last].t0 : -Infinity;
      const next = notes[nextI];
      const toNext = next ? next.t0 - t : Infinity;
      const target = next && toNext < 0.6 ? this.drumFor(next.midi) : last >= 0 ? this.drumFor(notes[last].midi) : this.drums[1];

      // Lift after a stroke, fall into the next. Rest low when nothing is coming.
      const idle = toNext > 2.5 && t - lastT > 1.2;
      const up = idle ? 0.1 : Math.min(0.2, (t - lastT) * 2.2, toNext * 2.2);
      const side = h === 0 ? -0.07 : 0.07; // right hand is −x
      this.handX[h] = damp(this.handX[h], target.pos.x + side, 16, dt);
      this.ball.set(this.handX[h], this.headH + 0.03 + up, target.pos.z - target.r * 0.35);
      if (idle) this.ball.set(side * 3, this.headH + 0.05, 0.3);
      this.hand.copy(this.ball).addScaledVector(this.dir, -0.37);
      const reached = fig.reach(h === 0 ? 1 : 0, this.hand, v3(h === 0 ? -1 : 1, -0.8, -0.3));
      this.q.setFromUnitVectors(AXIS_Y, this.dir);
      this.mallets[h].matrix.compose(reached, this.q, this.one);
      this.mallets[h].matrixWorldNeedsUpdate = true;
      lean += idle ? 0 : 0.5;
    }
    const nextN = notes[li + 1];
    const gap = nextN ? nextN.t0 - t : Infinity;
    const rest = li >= 0 ? t - notes[li].t1 : Infinity;
    const pres = this.presence;
    pres.update(t, dt, gap, rest, lean > 0 ? 1 : 0.4);
    fig.torso.rotation.set(0.12 * lean + pres.lean, (this.handX[0] + this.handX[1]) * 0.35, pres.sway * 0.6);
    fig.head.rotation.set(0.35 * (1 - pres.watch), pres.podiumYaw * pres.watch, 0);
  }
}
