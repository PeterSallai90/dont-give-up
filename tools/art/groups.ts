// Group check. Usage: npx tsx tools/art/groups.ts <svg files...>
// Lists the named groups per file (pivot, hidden), reports missing required groups for character
// files (by file name) and fails on any <image element (embedded raster) or duplicate id.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { checkGroups } from "./lib.ts";

const COMMON = [
  "body",
  "head",
  "accent",
  "eyes_open",
  "eyes_closed",
  "face_neutral",
  "face_happy",
  "face_worried",
];
const HUMAN = [...COMMON, "arm_left", "arm_right", "leg_left", "leg_right"];
const REQUIRED: Record<string, string[]> = {
  mira: HUMAN,
  lili: HUMAN,
  dani: HUMAN,
  carter: HUMAN,
  dog: [...COMMON, "ears_up", "ears_down", "tail", "collar"],
};

let fail = 0;
for (const f of process.argv.slice(2)) {
  const id = basename(f, ".svg");
  const rep = checkGroups(readFileSync(f, "utf8"), REQUIRED[id] ?? []);
  console.log(`\n${f}`);
  for (const g of rep.groups) {
    console.log(`  #${g.id}${g.hidden ? "  (hidden)" : ""}${g.pivot ? `  pivot ${g.pivot}` : ""}`);
  }
  if (rep.missing.length) console.log(`  MISSING: ${rep.missing.join(", ")}`);
  if (rep.duplicates.length) console.log(`  DUPLICATE ids: ${rep.duplicates.join(", ")}`);
  console.log(
    `  <image> elements: ${rep.imageElements}${rep.imageElements ? "  (embedded raster not allowed)" : ""}`,
  );
  if (rep.missing.length || rep.duplicates.length || rep.imageElements) fail++;
}
process.exitCode = fail ? 1 : 0;
