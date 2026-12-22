#!/usr/bin/env node
/**
 * Builds the orchestra's sample set from VSCO 2 Community Edition (CC0).
 *
 *   node scripts/build-samples.mjs <raw-wav-dir> <picks.json>
 *
 * For each chosen WAV: trim leading silence, cap the length with a fade,
 * normalise, encode to Ogg Vorbis, and write public/samples/<instrument>/<note>.ogg
 * plus src/audio/samples.json (instrument → { noteName: url }).
 *
 * VSCO names notes with middle C = C3; we convert to scientific pitch (C4).
 * Timpani files are unpitched in their names, so their pitch is measured.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createOggEncoder } from "wasm-media-encoders";
import wav from "wav-decoder";

const [rawDir, picksPath] = process.argv.slice(2);
if (!rawDir || !picksPath) {
  console.error("usage: build-samples.mjs <raw-wav-dir> <picks.json>");
  process.exit(1);
}
const ROOT = resolve(new URL("..", import.meta.url).pathname);
const OUT = join(ROOT, "public", "samples");
const picks = JSON.parse(readFileSync(picksPath, "utf8"));

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const PC = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const toMidi = (n) => {
  const m = /^([A-G]#?)(-?\d)$/.exec(n);
  return (Number(m[2]) + 1) * 12 + PC[m[1]];
};
const noteName = (m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
const fileName = (n) => n.replace("#", "s");

/** Seconds kept per instrument: long enough for held notes, short enough to stream. */
const MAX_SECONDS = { timpani: 4.5, "violin-pizz": 2.5, "viola-pizz": 2.5, "cello-pizz": 3, "contrabass-pizz": 3, default: 6.0 };
const FADE = 0.35;

function trimAndShape(channels, sampleRate, maxSeconds) {
  // Leading silence: first sample above −48 dBFS on any channel, minus 4 ms.
  const thresh = 10 ** (-48 / 20);
  let start = 0;
  outer: for (let i = 0; i < channels[0].length; i++) {
    for (const ch of channels) if (Math.abs(ch[i]) > thresh) {
      start = i;
      break outer;
    }
  }
  start = Math.max(0, start - Math.floor(0.004 * sampleRate));
  const len = Math.min(channels[0].length - start, Math.floor(maxSeconds * sampleRate));
  const fade = Math.floor(FADE * sampleRate);
  let peak = 0;
  const out = channels.map((ch) => {
    const o = ch.slice(start, start + len);
    for (let i = 0; i < o.length; i++) peak = Math.max(peak, Math.abs(o[i]));
    return o;
  });
  const gain = peak > 0 ? 0.89 / peak : 1;
  for (const o of out)
    for (let i = 0; i < o.length; i++) {
      const tail = o.length - i;
      o[i] *= gain * (tail < fade ? tail / fade : 1);
    }
  return out;
}

/** Fundamental frequency by autocorrelation (for timpani), 40–250 Hz. */
function detectPitch(ch, sampleRate) {
  const from = Math.floor(0.08 * sampleRate);
  const n = Math.min(ch.length - from, Math.floor(0.5 * sampleRate));
  const x = ch.subarray(from, from + n);
  let best = 0;
  let bestLag = 0;
  for (let lag = Math.floor(sampleRate / 250); lag <= Math.floor(sampleRate / 40); lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i += 2) s += x[i] * x[i + lag];
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  return sampleRate / bestLag;
}

const encoder = await createOggEncoder();

async function encode(channels, sampleRate) {
  encoder.configure({ channels: channels.length, sampleRate, vbrQuality: 3 });
  const parts = [];
  const block = 4096;
  for (let i = 0; i < channels[0].length; i += block) parts.push(encoder.encode(channels.map((c) => c.subarray(i, i + block))).slice());
  parts.push(encoder.finalize().slice());
  const total = parts.reduce((a, p) => a + p.length, 0);
  const buf = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    buf.set(p, o);
    o += p.length;
  }
  return buf;
}

const manifest = {};
let bytes = 0;
for (const [inst, list] of Object.entries(picks)) {
  mkdirSync(join(OUT, inst), { recursive: true });
  manifest[inst] = {};
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    const src = join(rawDir, `${inst}__${fileName(entry.name ?? `drum${i + 1}`)}.wav`);
    const decoded = await wav.decode(readFileSync(src));
    const chans = decoded.channelData.slice(0, 2);
    let midi;
    if (inst === "timpani") {
      const hz = detectPitch(chans[0], decoded.sampleRate);
      midi = Math.round(69 + 12 * Math.log2(hz / 440));
    } else {
      midi = toMidi(entry.name) + 12;
    }
    const name = noteName(midi);
    if (manifest[inst][name]) continue;
    const shaped = trimAndShape(chans, decoded.sampleRate, MAX_SECONDS[inst] ?? MAX_SECONDS.default);
    const ogg = await encode(shaped, decoded.sampleRate);
    const rel = `samples/${inst}/${fileName(name)}.ogg`;
    writeFileSync(join(ROOT, "public", rel), ogg);
    manifest[inst][name] = rel;
    bytes += ogg.length;
  }
  console.log(`${inst.padEnd(11)} ${Object.keys(manifest[inst]).join(" ")}`);
}
writeFileSync(join(ROOT, "src", "audio", "samples.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(`wrote ${Object.values(manifest).reduce((a, m) => a + Object.keys(m).length, 0)} samples, ${(bytes / 1e6).toFixed(1)} MB`);
