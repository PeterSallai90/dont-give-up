// Gzip measure. Usage: npx tsx tools/art/gzip.ts <svg files...>
// Level 9 gzip size per file. Budgets (#20): 60 KB per character, 150 KB per scene; an intro
// still layer under intro/ (#66) gets the scene budget.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { gzipBytes } from "./lib";

const files = process.argv.slice(2);
if (!files.length) console.log("usage: tsx tools/art/gzip.ts <svg files...>");
let over = 0;
for (const f of files) {
  const raw = readFileSync(f);
  const gz = gzipBytes(raw);
  const budget = /\/(scenes|intro)\//.test(f.replace(/\\/g, "/")) ? 150 * 1024 : 60 * 1024;
  const flag = gz > budget ? "OVER BUDGET" : "ok";
  if (gz > budget) over++;
  console.log(
    `${basename(f).padEnd(16)} raw ${raw.length} B  gzip ${gz} B (${(gz / 1024).toFixed(1)} KB)  budget ${budget / 1024} KB  ${flag}`,
  );
}
process.exitCode = over ? 1 : 0;
