// The colour scopes of the art (ADR 0006, #65) and the palette shade script.
//
// Usage: npx tsx tools/art/palette.ts [--scope base|details|palette] [#RRGGBB extra colours...] [svg files...]
//  - base (default): the bleak set of docs/art-style.md, each entry with its one darker shade. This
//    is the only scope allowed outside the `details` group of a scene or prop file.
//  - details: base plus the warm detail subset (old palette roles, #75), with their shades.
//  - palette: the #20 palette and character tones (PALETTE in lib.ts), as before the bleak set; the
//    character files keep these until #74.
// Extra #RRGGBB arguments get a shade too and count as allowed (for a proposal in a pull request).
// With files, lists each hex found and flags any that is outside the scope or its shades (and any
// pure black). The scopes are exported for the Vitest checks (tests/scene-art.test.ts).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PALETTE, darkerShade, extractHexes } from "./lib";

/**
 * The bleak set (owner decision b, 2026-11-29): cold grey-blues, fog, ash, dead wood and one muted
 * warm accent. Light tones (fog, ash, frost) are entries in their own right; each entry has exactly
 * one darker shade, made by darkerShade(), never picked by eye. Roles: docs/art-style.md.
 */
export const BLEAK_SET: Record<string, string> = {
  night_slate: "#1D222B",
  deep_slate: "#2E3642",
  shadow_blue: "#435065",
  storm_grey: "#66717F",
  mist_blue: "#8D99A7",
  fog: "#B8C1CA",
  ash: "#D6DBDF",
  frost: "#ECEFF1",
  pine_shade: "#2D3A38",
  lichen: "#6C786F",
  dead_wood: "#56524E",
  weathered_wood: "#8A857F",
  rust: "#9A4B3C",
};

/** The one muted warm accent of the bleak set: at most one small anchor per place, never a light. */
export const BLEAK_ACCENT = "rust";

/** Old palette roles (PALETTE in lib.ts) kept for the swappable detail groups of #75, only inside `details`. */
export const DETAIL_WARM: readonly string[] = [
  "warmLight",
  "fire",
  "brick",
  "friendlyGreen",
  "coldBlue",
];

const withShades = (hexes: string[]): string[] =>
  hexes.flatMap((h) => [h.toUpperCase(), darkerShade(h).toUpperCase()]);

/** Hexes allowed in a scope: the entries and one darker shade of each. Never #000000. */
export function allowedHexes(scope: "base" | "details"): Set<string> {
  const base = withShades(Object.values(BLEAK_SET));
  if (scope === "base") return new Set(base);
  const warm = DETAIL_WARM.map((k) => {
    const hex = PALETTE[k];
    if (!hex) throw new Error(`DETAIL_WARM names an unknown palette role: ${k}`);
    return hex;
  });
  return new Set([...base, ...withShades(warm)]);
}

type Scope = "base" | "details" | "palette";

function main(args: string[]): void {
  const scopeAt = args.indexOf("--scope");
  const scope = (scopeAt >= 0 ? args[scopeAt + 1] : "base") as Scope;
  if (!["base", "details", "palette"].includes(scope)) {
    console.log("--scope must be base, details or palette");
    process.exit(1);
  }
  const rest = scopeAt < 0 ? args : args.filter((_, i) => i !== scopeAt && i !== scopeAt + 1);
  const isHex = (a: string): boolean => /^#[0-9a-f]{6}$/i.test(a);
  const named: [string, string][] =
    scope === "palette"
      ? Object.entries(PALETTE)
      : [
          ...Object.entries(BLEAK_SET).map(([n, h]): [string, string] => [
            n === BLEAK_ACCENT ? n + " (accent)" : n,
            h,
          ]),
          ...(scope === "details"
            ? DETAIL_WARM.map((k): [string, string] => [k + " (details)", PALETTE[k] ?? ""])
            : []),
        ];
  const entries: [string, string][] = [
    ...named,
    ...rest.filter(isHex).map((h, i): [string, string] => [`extra${i + 1}`, h.toUpperCase()]),
  ];
  const allowed = new Map<string, string>();
  console.log(`scope: ${scope}`);
  console.log("name                     base     shade");
  for (const [name, hex] of entries) {
    const shade = darkerShade(hex);
    allowed.set(hex.toUpperCase(), name);
    allowed.set(shade, `${name} (shade)`);
    console.log(`${name.padEnd(24)} ${hex.toUpperCase()}  ${shade}`);
  }
  let bad = 0;
  for (const file of rest.filter((a) => !isHex(a))) {
    console.log(`\n${file}`);
    for (const hex of extractHexes(readFileSync(file, "utf8"))) {
      const known = hex === "#000000" ? undefined : allowed.get(hex);
      if (!known) bad++;
      console.log(`  ${hex}  ${known ?? `NOT in the ${scope} scope or its shades`}`);
    }
  }
  if (bad) {
    console.log(`\n${bad} colour(s) outside the ${scope} scope and its shades.`);
    process.exitCode = 1;
  }
}

// Runs only when executed directly, so the tests can import the scopes without side effects.
const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2));
}
