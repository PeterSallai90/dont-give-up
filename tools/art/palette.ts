// Palette shade script. Usage: npx tsx tools/art/palette.ts [#RRGGBB extra colours...] [svg files...]
// Prints every palette / skin colour with its one darker shade. Extra colours on the command line
// (for example the proposed hair brown or blush) get their shade too and count as allowed.
// With files, lists each hex found and flags any that is neither allowed nor its shade (and any
// pure black).
import { readFileSync } from "node:fs";
import { PALETTE, darkerShade, extractHexes } from "./lib";

const args = process.argv.slice(2);
const isHex = (a: string): boolean => /^#[0-9a-f]{6}$/i.test(a);
const entries: [string, string][] = [
  ...Object.entries(PALETTE),
  ...args.filter(isHex).map((h, i): [string, string] => [`extra${i + 1}`, h.toUpperCase()]),
];
const allowed = new Map<string, string>();
console.log("name           base     shade");
for (const [name, hex] of entries) {
  const shade = darkerShade(hex);
  allowed.set(hex.toUpperCase(), name);
  allowed.set(shade, `${name} (shade)`);
  console.log(`${name.padEnd(14)} ${hex}  ${shade}`);
}
let bad = 0;
for (const file of args.filter((a) => !isHex(a))) {
  console.log(`\n${file}`);
  for (const hex of extractHexes(readFileSync(file, "utf8"))) {
    const known = allowed.get(hex);
    if (!known) bad++;
    console.log(`  ${hex}  ${known ?? "NOT in palette or shades (new colour: list it in the PR)"}`);
  }
}
if (bad) console.log(`\n${bad} colour(s) outside the palette and its shades.`);
