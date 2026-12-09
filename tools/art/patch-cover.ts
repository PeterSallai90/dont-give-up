// AC 6 cover measurement of #81 (manual, not CI; ADR 0006 point 7): how much of the hole in the
// cabin wall each patch group leaves open. The tester pastes the table into the test report.
// Usage: npx tsx tools/art/patch-cover.ts [scene.svg]   (default src/assets/scenes/cabin.svg)
// One mask render on a temporary copy, held in memory (the file is never written): the opening
// wall_hole_fill is filled with MARKER at opacity 1, the wall_hole_view_ elements and the light
// layer are hidden, the whole board is drawn at 1600 x 1200 and the pixels within TOLERANCE of
// MARKER in each of R, G and B are counted (anti-aliased edges do not count). N0 is the count
// with no patch group shown, N1 the count with one patch group shown (its display toggled in the
// copy, as #89 does); the open share is N1 / N0. N0 of 0 is an error. The marker is outside the
// palette only because it lives in the copy.
// Targets: good 0, fair 0 with up to 10 percent pixel tolerance, poor 25 to 40 percent.
// Exit 1 on a miss. Uses its own headless Edge (ArtBrowser).
import { readFileSync } from "node:fs";
import { ArtBrowser } from "./browser";
import { svgDataUri } from "./lib";

const MARKER = "#FF00FF";
const TOLERANCE = 16; // per channel
const BOARD = { w: 1600, h: 1200 };
/** Open share per band, as fractions of N0 (AC 6). */
const TARGETS: Record<string, { min: number; max: number; text: string }> = {
  good: { min: 0, max: 0, text: "0" },
  fair: { min: 0, max: 0.1, text: "0 (tolerance 10 percent)" },
  poor: { min: 0.25, max: 0.4, text: "25 to 40 percent" },
};

const file = process.argv[2] ?? "src/assets/scenes/cabin.svg";
const svg = readFileSync(file, "utf8");

/** Rewrites every opening tag whose id passes `want`; throws when none matches. */
function retag(s: string, want: (id: string) => boolean, fix: (tag: string) => string): string {
  let hits = 0;
  const out = s.replace(/<[A-Za-z][^>]*>/g, (tag) => {
    const id = /\sid="([^"]*)"/.exec(tag)?.[1];
    if (id === undefined || !want(id)) return tag;
    hits++;
    return fix(tag);
  });
  if (!hits) throw new Error("no element matches in " + file);
  return out;
}
const dropAttr = (tag: string, name: string): string =>
  tag.replace(new RegExp(`\\s${name}="[^"]*"`, "g"), "");
const hide = (tag: string): string =>
  dropAttr(tag, "display").replace(/\s*(\/?)>$/, ' display="none"$1>');

// the mask copy: the opening in the marker, its view and the light layer hidden
let mask = retag(
  svg,
  (id) => id === "wall_hole_fill",
  (tag) => {
    let t = ["fill", "fill-opacity", "opacity"].reduce(dropAttr, tag);
    t = t.replace(/\s*(\/?)>$/, ` fill="${MARKER}"$1>`);
    return t;
  },
);
mask = retag(mask, (id) => id === "light", hide);
if (mask.includes('id="wall_hole_view_')) {
  mask = retag(mask, (id) => id.startsWith("wall_hole_view_"), hide);
}
const show = (s: string, id: string): string =>
  retag(
    s,
    (x) => x === id,
    (tag) => dropAttr(tag, "display"),
  );

const browser = await ArtBrowser.launch();
let fail = 0;
try {
  await browser.load("<!doctype html><body></body>", 100, 100, 1);
  const [mr, mg, mb] = [1, 3, 5].map((i) => parseInt(MARKER.slice(i, i + 2), 16));
  const count = (s: string): Promise<number> =>
    browser.evaluate<number>(`(async () => {
      const img = new Image(); img.src = ${JSON.stringify(svgDataUri(s))}; await img.decode();
      const c = document.createElement("canvas"); c.width = ${BOARD.w}; c.height = ${BOARD.h};
      const g = c.getContext("2d"); g.drawImage(img, 0, 0, ${BOARD.w}, ${BOARD.h});
      const d = g.getImageData(0, 0, ${BOARD.w}, ${BOARD.h}).data;
      const t = ${TOLERANCE};
      let n = 0;
      for (let k = 0; k < d.length; k += 4) {
        if (Math.abs(d[k] - ${mr}) <= t && Math.abs(d[k + 1] - ${mg}) <= t &&
          Math.abs(d[k + 2] - ${mb}) <= t) n++;
      }
      return n;
    })()`);
  const n0 = await count(mask);
  console.log(file);
  console.log(`  N0 (no patch, marker pixels of wall_hole_fill): ${n0}`);
  if (n0 === 0) throw new Error("N0 is 0: wall_hole_fill shows no marker pixel");
  console.log("  | band | N1 | open share N1 / N0 | target | result |");
  console.log("  | ---- | -- | ------------------ | ------ | ------ |");
  for (const [band, t] of Object.entries(TARGETS)) {
    const n1 = await count(show(mask, "detail_patch_" + band));
    const share = n1 / n0;
    const pass = share >= t.min && share <= t.max;
    if (!pass) fail++;
    const pct = (100 * share).toFixed(1) + " percent";
    console.log(`  | ${band} | ${n1} | ${pct} | ${t.text} | ${pass ? "ok" : "FAIL"} |`);
  }
} finally {
  await browser.close();
}
process.exit(fail ? 1 : 0);
