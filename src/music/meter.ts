import type { MeterPoint } from "./types";

/** Where a beat falls in the bar structure. */
export interface BarPosition {
  /** 1-based bar number. */
  bar: number;
  /** Beat within the bar, 0-based and fractional. */
  beatInBar: number;
  beatsPerBar: number;
  /** Quarter-notes per conducted beat. */
  pulse: number;
}

export function barPosition(meter: MeterPoint[], beat: number): BarPosition {
  let bar = 1;
  for (let i = 0; i < meter.length; i++) {
    const m = meter[i];
    const next = meter[i + 1];
    if (next && beat >= next.beat) {
      bar += Math.ceil((next.beat - m.beat) / m.beatsPerBar - 1e-9);
      continue;
    }
    const into = Math.max(0, beat - m.beat);
    const whole = Math.floor(into / m.beatsPerBar);
    return { bar: bar + whole, beatInBar: into - whole * m.beatsPerBar, beatsPerBar: m.beatsPerBar, pulse: m.pulse ?? 1 };
  }
  return { bar, beatInBar: 0, beatsPerBar: meter[0]?.beatsPerBar ?? 4, pulse: meter[0]?.pulse ?? 1 };
}
