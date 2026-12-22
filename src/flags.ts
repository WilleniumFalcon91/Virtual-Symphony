/**
 * Feature flags. A flag is on when the build sets VITE_FEATURE_<NAME>=1, or
 * when the visitor opens the site with ?feature=<name> (remembered on this
 * device; ?feature=-<name> forgets it). Everything else is off.
 */
const KEY = "vs.features";

function local(): Set<string> {
  const set = new Set<string>();
  try {
    for (const f of JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[])
      set.add(f);
    const params = new URLSearchParams(location.search);
    for (const raw of params.getAll("feature").flatMap((v) => v.split(","))) {
      const f = raw.trim();
      if (f.startsWith("-")) set.delete(f.slice(1));
      else if (f) set.add(f);
    }
    localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    // Private mode or no storage: URL flags still apply for this visit.
  }
  return set;
}

const on = local();
const env = import.meta.env as Record<string, string | undefined>;
const flag = (name: string) =>
  env[`VITE_FEATURE_${name.toUpperCase()}`] === "1" || on.has(name);

export const FEATURES = {
  /** "Ask the Maestro": compose new pieces from a prompt. Hidden for now. */
  maestro: flag("maestro"),
} as const;
