// The colour scopes of the art (ADR 0006, #65) and the palette shade script.
//
// Usage: npx tsx tools/art/palette.ts [--scope base|details|palette|characters|worn|carter_stills] [--table] [#RRGGBB extra colours...] [svg files...]
//  - base (default): the bleak set of docs/art-style.md, each entry with its one darker shade. This
//    is the only scope allowed outside the `details` group of a scene or prop file.
//  - details: base plus the warm detail subset (old palette roles, #75), with their shades.
//  - palette: the #20 palette and character tones (PALETTE in lib.ts), as before the bleak set; old
//    John (carter.svg) and Patch (dog.svg) keep these.
//  - characters: the post-#74 character table (CHARACTER_SET) for mira.svg, lili.svg and dani.svg:
//    the family tones with one shade each (the per-look rules are checked by checkLooks in lib.ts).
//    --table prints the table as Markdown for docs/art-style.md "Character looks (#74)".
//  - worn (#66): the family tones of the worn look only (the intro stills draw the family worn).
//  - carter_stills (#66): old John in the intro stills, carter.svg's tones without #F77F00 and
//    #B25B00, plus the muted muffler.
// Extra #RRGGBB arguments get a shade too and count as allowed (for a proposal in a pull request).
// With files, lists each hex found and flags any that is outside the scope or its shades (and any
// pure black). The scopes are exported for the Vitest checks (tests/scene-art.test.ts).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PALETTE, darkerShade, extractHexes, type ArtLook } from "./lib";

export type { ArtLook } from "./lib";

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

/** One tone of the post-#74 character table. `looks`: the only looks it may appear in (per-look
 * tones: skin, blush, Mira's scarf); none = the same in every look. `family: false`: not for the
 * family files (old John's muted muffler, used only by the #66 intro stills). */
export type CharacterTone = {
  hex: string;
  looks?: readonly ArtLook[];
  family?: boolean;
  role: string;
};

const tone = (
  hex: string,
  role: string,
  extra: Omit<CharacterTone, "hex" | "role"> = {},
): CharacterTone =>
  Object.freeze({
    hex,
    role,
    ...extra,
    ...(extra.looks ? { looks: Object.freeze([...extra.looks]) } : {}),
  });

/**
 * The post-#74 character table (owner decisions Q3 b and Q4 b on #74): the tones of Mira, Lili and
 * Dani, each with one darker shade made by darkerShade(). Reworked at the first Mira gate (owner,
 * 2026-12-06): worn is paler and greyer than the #20 tones, gaunt paler still, mended clearly warmer. #D62828 (Mira's scarf) only in the mended look; worn and
 * gaunt use the muted red. docs/art-style.md shows this table (`--table`); a test keeps them equal.
 */
export const CHARACTER_SET: Readonly<Record<string, CharacterTone>> = Object.freeze({
  deep_shadow: tone("#2E2347", "coats, legs, boots, pupils, mouth lines; its shade outlines them"),
  snow: tone("#F4E9D8", "eye whites, eye glints, buttons"),
  warm_light: tone(
    "#FFD166",
    "the thin rim on dark parts; Dani's hat (its shade outlines the hat)",
  ),
  cold_blue: tone("#4D9DE0", "skirts, trousers and patches"),
  friendly_green: tone("#5FAD56", "Lili's mittens and accent"),
  hair: tone("#8E4B2C", "family hair; its shade draws brows, hair lines and patch edges"),
  skin_worn: tone("#E1C2A8", "skin, worn look: pale and a little grey", { looks: ["worn"] }),
  skin_gaunt: tone("#D9CCBF", "skin, gaunt look: paler and greyer still", { looks: ["gaunt"] }),
  skin_mended: tone("#F0B98F", "skin, mended look: clearly warmer", { looks: ["mended"] }),
  blush_worn: tone("#D7A49D", "cheeks, worn look: faint", { looks: ["worn"] }),
  blush_gaunt: tone("#CFB4B0", "cheeks, gaunt look: barely there", { looks: ["gaunt"] }),
  blush_mended: tone("#EE9382", "cheeks, mended look: soft rosy", { looks: ["mended"] }),
  scarf_full: tone("#D62828", "Mira's scarf, mended look only (the bible brick-red)", {
    looks: ["mended"],
  }),
  scarf_muted: tone("#B3504D", "Mira's scarf, worn and gaunt: a faded red, not the bleak rust", {
    looks: ["worn", "gaunt"],
  }),
  muffler_muted: tone(
    "#BF7340",
    "old John's muffler in the #66 intro stills only (not in the family files)",
    {
      family: false,
    },
  ),
});

const withShades = (hexes: string[]): string[] =>
  hexes.flatMap((h) => [h.toUpperCase(), darkerShade(h).toUpperCase()]);

/** Hexes allowed in a scope: the entries and one darker shade of each. Never #000000. */
/**
 * Old John's tones in the #66 intro stills: the #20 palette and character tones of carter.svg
 * without the full orange muffler (#F77F00 and its shade #B25B00), plus `muffler_muted` (owner
 * decision Q4 b on #74). Each with its one darker shade, as everywhere.
 */
export const JOHN_STILL_TONES: readonly string[] = Object.freeze([
  PALETTE["deepShadow"] ?? "#2E2347",
  PALETTE["snow"] ?? "#F4E9D8",
  PALETTE["warmLight"] ?? "#FFD166",
  PALETTE["coldBlue"] ?? "#4D9DE0",
  PALETTE["skinJohn"] ?? "#C68B5E",
  "#C4604C", // old John's blush (docs/art-style.md, Character tones)
  CHARACTER_SET["muffler_muted"]?.hex ?? "#BF7340",
]);

export type Scope = "base" | "details" | "palette" | "characters" | "worn" | "carter_stills";

/**
 * Hexes allowed in a scope: the entries and one darker shade of each. Never #000000.
 * - worn (#66): the family tones of the character table that are shared by every look or belong
 *   to worn (no gaunt or mended skin, blush or scarf, no muffler).
 * - carter_stills (#66): JOHN_STILL_TONES.
 */
export function allowedHexes(scope: Exclude<Scope, "palette">): Set<string> {
  if (scope === "worn")
    return new Set(
      withShades(
        Object.values(CHARACTER_SET)
          .filter((t) => t.family !== false && (!t.looks || t.looks.includes("worn")))
          .map((t) => t.hex),
      ),
    );
  if (scope === "carter_stills") return new Set(withShades([...JOHN_STILL_TONES]));
  if (scope === "characters")
    return new Set(
      withShades(
        Object.values(CHARACTER_SET)
          .filter((t) => t.family !== false)
          .map((t) => t.hex),
      ),
    );
  const base = withShades(Object.values(BLEAK_SET));
  if (scope === "base") return new Set(base);
  const warm = DETAIL_WARM.map((k) => {
    const hex = PALETTE[k];
    if (!hex) throw new Error(`DETAIL_WARM names an unknown palette role: ${k}`);
    return hex;
  });
  return new Set([...base, ...withShades(warm)]);
}

/** The character table as Markdown (docs/art-style.md "Character looks (#74)"). */
export function characterTable(): string {
  const rows = Object.entries(CHARACTER_SET).map(([name, t]) => [
    name,
    t.hex.toUpperCase(),
    darkerShade(t.hex),
    t.looks ? t.looks.join(", ") : t.family === false ? "none (old John, #66 stills)" : "all",
    t.role,
  ]);
  const head = ["Name", "Hex", "Shade", "Looks", "Role"];
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (cells: string[]): string =>
    "| " + cells.map((c, i) => c.padEnd(w[i] ?? 0)).join(" | ") + " |";
  return [line(head), line(w.map((n) => "-".repeat(n))), ...rows.map(line)].join("\n");
}

function main(args: string[]): void {
  const scopeAt = args.indexOf("--scope");
  const scope = (scopeAt >= 0 ? args[scopeAt + 1] : "base") as Scope;
  if (!["base", "details", "palette", "characters", "worn", "carter_stills"].includes(scope)) {
    console.log("--scope must be base, details, palette, characters, worn or carter_stills");
    process.exit(1);
  }
  if (args.includes("--table")) {
    console.log(characterTable());
    return;
  }
  const rest = scopeAt < 0 ? args : args.filter((_, i) => i !== scopeAt && i !== scopeAt + 1);
  const isHex = (a: string): boolean => /^#[0-9a-f]{6}$/i.test(a);
  const named: [string, string][] =
    scope === "worn" || scope === "carter_stills"
      ? [...allowedHexes(scope)]
          .filter((h, i) => i % 2 === 0)
          .map((h): [string, string] => [
            Object.entries(CHARACTER_SET).find(([, t]) => t.hex.toUpperCase() === h)?.[0] ??
              Object.entries(PALETTE).find(([, p]) => p.toUpperCase() === h)?.[0] ??
              "john_blush",
            h,
          ])
      : scope === "palette"
        ? Object.entries(PALETTE)
        : scope === "characters"
          ? Object.entries(CHARACTER_SET)
              .filter(([, t]) => t.family !== false)
              .map(([n, t]): [string, string] => [
                t.looks ? `${n} (${t.looks.join(", ")})` : n,
                t.hex,
              ])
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
