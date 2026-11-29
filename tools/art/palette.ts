// Palette shade script. Usage: npx tsx tools/art/palette.ts [svg files to check]
// Prints every palette / skin colour with its one darker shade. With files, lists each hex found
// and flags any that is neither a palette colour nor its shade (and any pure black).
import { readFileSync } from "node:fs";
import { PALETTE, darkerShade, extractHexes } from "./lib.ts";

const allowed = new Map<string, string>();
console.log("name           base     shade");
for (const [name, hex] of Object.entries(PALETTE)) {
  const shade = darkerShade(hex);
  allowed.set(hex.toUpperCase(), name);
  allowed.set(shade, `${name} (shade)`);
  console.log(`${name.padEnd(14)} ${hex}  ${shade}`);
}
let bad = 0;
for (const file of process.argv.slice(2)) {
  console.log(`\n${file}`);
  for (const hex of extractHexes(readFileSync(file, "utf8"))) {
    const known = allowed.get(hex);
    if (!known) bad++;
    console.log(`  ${hex}  ${known ?? "NOT in palette or shades (new colour: list it in the PR)"}`);
  }
}
if (bad) console.log(`\n${bad} colour(s) outside the palette and its shades.`);
