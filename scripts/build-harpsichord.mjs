/**
 * Self-hosted harpsichord: turns public/samples/harpsichord/harpsichord.sfz
 * (Versilian Community Sample Library, CC0: "Harpsichord, Flemish - 8'") into
 * the sampler preset src/audio/harpsichord.json, pointing at the Ogg files
 * beside it. smplr's Versilian() would fetch the same files from
 * smpldsnds.github.io at runtime, which some networks block.
 *
 * The SFZ is read with smplr's own parser (not exported, so it is lifted out
 * of the installed bundle), so the instrument sounds exactly as before.
 *
 *   node scripts/build-harpsichord.mjs
 */
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "../..");
const DIR = join(ROOT, "public/samples/harpsichord");

// smplr's bundle, with its private sfzToPreset exported for this script only.
const bundle = readFileSync(join(ROOT, "node_modules/smplr/dist/index.mjs"), "utf8");
if (!/function sfzToPreset\(/.test(bundle)) throw new Error("smplr no longer has sfzToPreset; update this script");
const tmp = join(mkdtempSync(join(tmpdir(), "harpsichord-")), "smplr.mjs");
writeFileSync(tmp, bundle.replace(/\/\/# sourceMappingURL=.*$/m, "") + "\nexport { sfzToPreset as __sfzToPreset };\n");
const { __sfzToPreset: sfzToPreset } = await import(pathToFileURL(tmp).href);

/** File names on disk: no '#', spaces or commas, which a URL would mangle. */
const safe = (name) => basename(name).replace(/#/g, "s").replace(/[^A-Za-z0-9_-]/g, "_");

const sfz = readFileSync(join(DIR, "harpsichord.sfz"), "utf8");
const preset = sfzToPreset(sfz, {
  baseUrl: "samples/harpsichord",
  pathFromSampleName: (name) => name.replace(/\.wav$/i, ""),
  formats: ["ogg"],
});
const map = {};
for (const group of preset.groups) {
  for (const region of group.regions) {
    const file = safe(region.sample);
    if (!existsSync(join(DIR, `${file}.ogg`))) throw new Error(`missing sample ${file}.ogg`);
    map[region.sample] = file;
  }
}
preset.samples.map = map;
writeFileSync(join(ROOT, "src/audio/harpsichord.json"), JSON.stringify(preset, null, 1) + "\n");
console.log(`harpsichord: ${Object.keys(map).length} samples, ${preset.groups.length} groups`);
