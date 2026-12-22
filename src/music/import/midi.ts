/**
 * A small, dependency-free Standard MIDI File reader (formats 0 and 1).
 *
 * It keeps what a score needs: notes with onset and length in ticks, tempo
 * and time-signature changes, track and instrument names, programs and
 * channels. Everything else (controllers, SysEx, lyrics) is skipped.
 */

export interface MidiNote {
  midi: number;
  tick: number;
  durTicks: number;
  vel: number; // 1–127
  channel: number;
}

export interface MidiTrack {
  index: number;
  name: string;
  instrument: string;
  program: number | null;
  notes: MidiNote[];
}

export interface MidiFile {
  format: number;
  ppq: number;
  tracks: MidiTrack[];
  tempos: { tick: number; usPerQuarter: number }[];
  timeSigs: { tick: number; num: number; den: number }[];
  /** Tick of the last event in any track. */
  endTick: number;
}

class Reader {
  pos = 0;
  constructor(private view: DataView) {}
  get length() {
    return this.view.byteLength;
  }
  u8() {
    return this.view.getUint8(this.pos++);
  }
  u16() {
    const v = this.view.getUint16(this.pos);
    this.pos += 2;
    return v;
  }
  u32() {
    const v = this.view.getUint32(this.pos);
    this.pos += 4;
    return v;
  }
  ascii(n: number) {
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.u8());
    return s;
  }
  vlq() {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.u8();
      v = (v << 7) | (b & 0x7f);
      if (!(b & 0x80)) break;
    }
    return v;
  }
}

export function parseMidi(data: ArrayBuffer | Uint8Array): MidiFile {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const r = new Reader(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  if (r.ascii(4) !== "MThd") throw new Error("Not a MIDI file");
  const headerLen = r.u32();
  const format = r.u16();
  const ntrks = r.u16();
  const division = r.u16();
  if (division & 0x8000) throw new Error("SMPTE time division is not supported");
  r.pos = 8 + headerLen;

  const out: MidiFile = { format, ppq: division, tracks: [], tempos: [], timeSigs: [], endTick: 0 };
  for (let t = 0; t < ntrks && r.pos < r.length; t++) {
    const id = r.ascii(4);
    const len = r.u32();
    const end = r.pos + len;
    if (id !== "MTrk") {
      r.pos = end;
      continue;
    }
    const track: MidiTrack = { index: t, name: "", instrument: "", program: null, notes: [] };
    const open = new Map<number, { tick: number; vel: number }[]>(); // key: channel*128+note
    let tick = 0;
    let status = 0;
    const noteOff = (ch: number, note: number) => {
      const stack = open.get(ch * 128 + note);
      const on = stack?.shift();
      if (on) track.notes.push({ midi: note, tick: on.tick, durTicks: Math.max(1, tick - on.tick), vel: on.vel, channel: ch });
    };
    while (r.pos < end) {
      tick += r.vlq();
      let b = r.u8();
      if (b === 0xff) {
        const type = r.u8();
        const n = r.vlq();
        const at = r.pos;
        if (type === 0x03 && !track.name) track.name = r.ascii(n).trim();
        else if (type === 0x04 && !track.instrument) track.instrument = r.ascii(n).trim();
        else if (type === 0x51 && n === 3) out.tempos.push({ tick, usPerQuarter: (r.u8() << 16) | (r.u8() << 8) | r.u8() });
        else if (type === 0x58 && n >= 2) out.timeSigs.push({ tick, num: r.u8(), den: 2 ** r.u8() });
        r.pos = at + n;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        r.pos += r.vlq();
        continue;
      }
      if (b & 0x80) status = b;
      else r.pos--; // running status: this byte is data
      b = status;
      const kind = b & 0xf0;
      const ch = b & 0x0f;
      if (kind === 0x90 || kind === 0x80) {
        const note = r.u8();
        const vel = r.u8();
        if (kind === 0x90 && vel > 0) {
          const key = ch * 128 + note;
          // A repeated note-on without an off ends the previous one.
          if (open.get(key)?.length) noteOff(ch, note);
          if (!open.has(key)) open.set(key, []);
          open.get(key)!.push({ tick, vel });
        } else noteOff(ch, note);
      } else if (kind === 0xc0) track.program ??= r.u8();
      else if (kind === 0xd0) r.u8();
      else r.pos += 2; // 0xA0 aftertouch, 0xB0 controller, 0xE0 pitch bend
    }
    for (const [key, stack] of open) for (const _ of stack) noteOff(Math.floor(key / 128), key % 128);
    r.pos = end;
    track.notes.sort((a, b) => a.tick - b.tick || a.midi - b.midi);
    out.endTick = Math.max(out.endTick, tick);
    out.tracks.push(track);
  }
  out.tempos.sort((a, b) => a.tick - b.tick);
  out.timeSigs.sort((a, b) => a.tick - b.tick);
  return out;
}
