// Group check. Usage: npx tsx tools/art/groups.ts <svg files...>
// Lists the named groups per file (pivot, hidden), reports missing required groups for character
// files (by file name) and fails on any <image element (embedded raster) or duplicate id.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { CONTRACTS, checkGroups } from "./lib";

let fail = 0;
for (const f of process.argv.slice(2)) {
  const id = basename(f, ".svg");
  const contract = CONTRACTS[id];
  const rep = checkGroups(readFileSync(f, "utf8"), contract?.required ?? [], contract);
  console.log(`\n${f}`);
  for (const g of rep.groups) {
    console.log(`  #${g.id}${g.hidden ? "  (hidden)" : ""}${g.pivot ? `  pivot ${g.pivot}` : ""}`);
  }
  if (rep.missing.length) console.log(`  MISSING: ${rep.missing.join(", ")}`);
  if (rep.noPivot.length) console.log(`  NO data-pivot: ${rep.noPivot.join(", ")}`);
  if (rep.notHidden.length)
    console.log(`  NOT hidden (display="none"): ${rep.notHidden.join(", ")}`);
  if (rep.duplicates.length) console.log(`  DUPLICATE ids: ${rep.duplicates.join(", ")}`);
  console.log(
    `  <image> elements: ${rep.imageElements}${rep.imageElements ? "  (embedded raster not allowed)" : ""}`,
  );
  if (
    rep.missing.length ||
    rep.noPivot.length ||
    rep.notHidden.length ||
    rep.duplicates.length ||
    rep.imageElements
  )
    fail++;
}
process.exitCode = fail ? 1 : 0;
