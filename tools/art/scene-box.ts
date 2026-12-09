// AC 5 measuring step of #81 (manual, not CI): where the hole in the cabin wall and the three
// patch groups sit, and how big the hole is. The tester runs it and pastes the output into the
// pull request's test report.
// Usage: npx tsx tools/art/scene-box.ts [--png out.png] [scene.svg]
// (default src/assets/scenes/cabin.svg)
// - wall_hole alone (isolateGroup) on the whole board at SCALE px per unit; its box holds every
//   pixel at least half covered (alpha above 127), so strokes count. It must lie inside APPROVED,
//   the box of the owner-approved placement rough (issue #81, comment 7546538434).
// - The opening, wall_hole_fill alone, measured the same way: at least MIN_OPENING. The frame is
//   the distance from the opening's box to the hole's box on each side, at least MIN_FRAME.
// - Each detail_patch_* group alone (isolateGroup shows the hidden group; the sag, the drop and
//   the shade copy included) must lie inside APPROVED.
// - Portrait (information only): the share of the opening's width that the portrait crop
//   (PORTRAIT, the board at fit "cover" on a tall phone) shows.
// --png writes the composed picture round APPROVED (light included) at 2 px per unit with the box
// drawn, once per state: out-open.png and out-poor.png, out-fair.png, out-good.png.
// Exit 1 when a box, the opening or the frame misses. Uses its own headless Edge (ArtBrowser).
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { ArtBrowser } from "./browser";
import { isolateGroup, svgDataUri } from "./lib";
import { figureBox, withViewBox, type Box } from "./raster";

const HOLE = "wall_hole";
const OPENING = "wall_hole_fill";
const PATCHES = ["detail_patch_poor", "detail_patch_fair", "detail_patch_good"];
/** The owner-approved box (placement rough B, 2026-12-09), board units: hole and every patch. */
const APPROVED = { x0: 420, x1: 608, y0: 279, y1: 384 };
const MIN_OPENING = { w: 164, h: 52 }; // AC 5: the grey daylight
const MIN_FRAME = 8; // AC 5: frame per side
const PORTRAIT = { x0: 523, x1: 1077 }; // the portrait crop of the board (information only)
const SCALE = 2; // px per board unit
const HALF = 127; // alpha above this counts: the pixel is at least half covered

const argv = process.argv.slice(2);
const pngAt = argv.indexOf("--png");
const png = pngAt >= 0 ? argv[pngAt + 1] : undefined;
const files = argv.filter((_, i) => pngAt < 0 || (i !== pngAt && i !== pngAt + 1));
const file = files[0] ?? "src/assets/scenes/cabin.svg";
if (pngAt >= 0 && !png) {
  console.log("usage: tsx tools/art/scene-box.ts [--png out.png] [scene.svg]");
  process.exit(1);
}

const svg = readFileSync(file, "utf8");
const f1 = (v: number): string => v.toFixed(1);
const ok = (pass: boolean): string => (pass ? "ok" : "FAIL");
const span = (b: Box): string =>
  `x ${f1(b.x)} to ${f1(b.x + b.w)}, y ${f1(b.y)} to ${f1(b.y + b.h)} (${f1(b.w)} x ${f1(b.h)})`;
const inside = (b: Box): boolean =>
  b.x >= APPROVED.x0 && b.x + b.w <= APPROVED.x1 && b.y >= APPROVED.y0 && b.y + b.h <= APPROVED.y1;
/** The file with one hidden detail group shown (its display="none" dropped), as #89 does. */
const showGroup = (s: string, id: string): string => {
  const tag = `<g id="${id}" display="none">`;
  if (!s.includes(tag)) throw new Error(`no hidden group ${id}`);
  return s.replace(tag, `<g id="${id}">`);
};
let fail = 0;

const browser = await ArtBrowser.launch();
try {
  await browser.load("<!doctype html><body></body>", 800, 800, 1);
  const measure = async (id: string): Promise<Box> => {
    const b = await figureBox(browser, isolateGroup(svg, id), SCALE, HALF);
    if (!b) throw new Error(id + " draws nothing");
    return b;
  };
  const target = `x ${APPROVED.x0} to ${APPROVED.x1}, y ${APPROVED.y0} to ${APPROVED.y1}`;
  console.log(file);
  console.log(`  approved box (issue #81, comment 7546538434): ${target}`);

  const hole = await measure(HOLE);
  const open = await measure(OPENING);
  const holeIn = inside(hole);
  if (!holeIn) fail++;
  console.log(`  ${HOLE} (strokes included): ${span(hole)}  ${ok(holeIn)}`);
  const sizeOk = open.w >= MIN_OPENING.w && open.h >= MIN_OPENING.h;
  if (!sizeOk) fail++;
  console.log(
    `  ${OPENING}: ${span(open)}; min ${MIN_OPENING.w} x ${MIN_OPENING.h}  ${ok(sizeOk)}`,
  );
  const sides = {
    left: open.x - hole.x,
    right: hole.x + hole.w - (open.x + open.w),
    top: open.y - hole.y,
    bottom: hole.y + hole.h - (open.y + open.h),
  };
  const frameOk = Object.values(sides).every((v) => v >= MIN_FRAME);
  if (!frameOk) fail++;
  console.log(
    `  frame: left ${f1(sides.left)}, right ${f1(sides.right)}, top ${f1(sides.top)}, ` +
      `bottom ${f1(sides.bottom)}; min ${MIN_FRAME}  ${ok(frameOk)}`,
  );

  for (const id of PATCHES) {
    const b = await measure(id);
    const pass = inside(b);
    if (!pass) fail++;
    console.log(`  ${id} (shade copy and drop included): ${span(b)}  ${ok(pass)}`);
  }

  const seen = Math.max(0, Math.min(open.x + open.w, PORTRAIT.x1) - Math.max(open.x, PORTRAIT.x0));
  console.log(
    `  portrait crop x ${PORTRAIT.x0} to ${PORTRAIT.x1} (information only): shows ${f1(seen)} ` +
      `of the opening's ${f1(open.w)} width (${Math.round((100 * seen) / open.w)} percent)`,
  );

  if (png) {
    const m = 24;
    const view: Box = {
      x: APPROVED.x0 - m,
      y: APPROVED.y0 - m,
      w: APPROVED.x1 - APPROVED.x0 + 2 * m,
      h: APPROVED.y1 - APPROVED.y0 + 2 * m,
    };
    const s = 2;
    const rect =
      `left:${m * s}px;top:${m * s}px;width:${(APPROVED.x1 - APPROVED.x0) * s - 2}px;` +
      `height:${(APPROVED.y1 - APPROVED.y0) * s - 2}px`;
    const states: [string, string][] = [
      ["open", svg],
      ...PATCHES.map((id): [string, string] => [
        id.replace("detail_patch_", ""),
        showGroup(svg, id),
      ]),
    ];
    for (const [state, src] of states) {
      const uri = svgDataUri(withViewBox(src, view));
      await browser.load(
        `<!doctype html><style>html,body{margin:0}</style><div style="position:relative">` +
          `<img src="${uri}" style="display:block;width:${view.w * s}px;height:${view.h * s}px">` +
          `<div style="position:absolute;${rect};border:1px dashed #ECEFF1"></div></div>`,
        view.w * s,
        view.h * s,
        1,
      );
      const out = png.replace(/(\.png)?$/i, `-${state}.png`);
      await writeFile(out, await browser.screenshot());
      console.log("  wrote " + out);
    }
  }
} finally {
  await browser.close();
}
process.exit(fail ? 1 : 0);
