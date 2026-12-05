// Character looks check (#74 AC 1 to 4 and 17): per family character file, the gzip size, the
// look rules (checkLooks), the height of each look against worn and the pixel difference of each
// pair of looks.
// Usage: npx tsx tools/art/looks.ts <mira.svg> [lili.svg dani.svg]
// Render (AC 4): applyLook, face_neutral and eyes_open as authored, transparent background, the
// union bounding box of the three looks drawn RENDER_HEIGHT px high with the same transform for all
// three. Heights (AC 17): bounding box (alpha above 127) of each look on the whole board at 1 px per
// unit, as measure.ts. Exit 1 on any limit. The limits are starting values (#74 AC 4); a tuned value
// needs a reason in the pull request. Uses its own headless Edge.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { ArtBrowser } from "./browser";
import { ART_LOOKS, applyLook, checkLooks, gzipBytes, pixelDifference, type ArtLook } from "./lib";
import { CHARACTER_SET } from "./palette";
import { figureBox, rasterBox, unionBox, type Box } from "./raster";

const BUDGET_BYTES = 60 * 1024; // AC 3, docs/art-style.md character budget
const RENDER_HEIGHT = 360; // AC 4
const MIN_PAIR_DIFF = 0.03; // AC 4: at least 3 % of the union of the non-transparent pixels
const TOLERANCE = { channel: 8, alpha: 64 }; // AC 4
const MAX_HEIGHT_DEVIATION = 1; // AC 17: percent of the worn height

const files = process.argv.slice(2);
if (files.length === 0) {
  console.log("usage: tsx tools/art/looks.ts <svg...>");
  process.exit(1);
}
const pct = (v: number): string => (v * 100).toFixed(1) + " %";
let fail = 0;
const browser = await ArtBrowser.launch();
try {
  await browser.load("<!doctype html><body></body>", 800, 800, 1);
  for (const f of files) {
    const svg = readFileSync(f, "utf8");
    console.log(`\n${basename(f)}`);
    const gz = gzipBytes(svg);
    const gzOk = gz < BUDGET_BYTES;
    if (!gzOk) fail++;
    console.log(
      `  gzip level 9: ${gz} bytes (${(gz / 1024).toFixed(1)} KB), budget 60 KB  ${gzOk ? "ok" : "OVER BUDGET"}`,
    );
    const { problems } = checkLooks(svg, CHARACTER_SET);
    if (!/id="look_worn_/.test(svg)) problems.push("no look variants");
    fail += problems.length;
    console.log(`  look rules: ${problems.length ? problems.length + " problem(s)" : "ok"}`);
    for (const p of problems) console.log(`    ${p}`);
    if (problems.length) continue;

    const looks = new Map<ArtLook, string>(ART_LOOKS.map((l) => [l, applyLook(svg, l)]));
    const heights = new Map<ArtLook, number>();
    const boxes: Box[] = [];
    for (const [l, text] of looks) {
      const solid = await figureBox(browser, text, 1, 127);
      const any = await figureBox(browser, text, 1, 0);
      if (!solid || !any) throw new Error(`${f} ${l}: empty picture`);
      heights.set(l, solid.h);
      boxes.push(any);
    }
    const worn = heights.get("worn") ?? 0;
    console.log(`  height (AC 17, limit ${MAX_HEIGHT_DEVIATION} % of worn):`);
    for (const l of ART_LOOKS) {
      const h = heights.get(l) ?? 0;
      const dev = (Math.abs(h - worn) / worn) * 100;
      const ok = dev <= MAX_HEIGHT_DEVIATION;
      if (!ok) fail++;
      console.log(
        `    ${l.padEnd(7)} ${h} units  ${((h / worn) * 100).toFixed(1)} % of worn  ${ok ? "ok" : "OUT OF RANGE"}`,
      );
    }
    const box = unionBox(boxes, 2);
    const px = new Map<ArtLook, Uint8ClampedArray>();
    for (const [l, text] of looks)
      px.set(l, (await rasterBox(browser, text, box, RENDER_HEIGHT)).data);
    console.log(
      `  pixel difference (AC 4, ${RENDER_HEIGHT} px high, channel > ${TOLERANCE.channel}, alpha > ${TOLERANCE.alpha}, minimum ${MIN_PAIR_DIFF * 100} %):`,
    );
    const pairs: [ArtLook, ArtLook][] = [
      ["worn", "gaunt"],
      ["worn", "mended"],
      ["gaunt", "mended"],
    ];
    for (const [a, b] of pairs) {
      const d = pixelDifference(
        px.get(a) as Uint8ClampedArray,
        px.get(b) as Uint8ClampedArray,
        TOLERANCE,
      );
      const ok = d >= MIN_PAIR_DIFF;
      if (!ok) fail++;
      console.log(`    ${(a + " / " + b).padEnd(16)} ${pct(d)}  ${ok ? "ok" : "TOO SIMILAR"}`);
    }
  }
} finally {
  await browser.close();
}
console.log(fail ? `\n${fail} finding(s) over a limit` : "\nall limits ok");
process.exitCode = fail ? 1 : 0;
