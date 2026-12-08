// AC 5 measuring step of #81 (manual, not CI): where the cabin roof cue sits, how big its parts
// are and how it reads on the composed picture. The tester runs it and pastes the output into the
// pull request's test report.
// Usage: npx tsx tools/art/scene-box.ts [--png out.png] [scene.svg]
// (default src/assets/scenes/cabin.svg)
// - Box: roof_cue alone (isolateGroup) on the whole board, every pixel with alpha above 0, so the
//   stroke and the anti-aliased edge are included; it must lie inside the AC 5 target box.
// - Gap and frost: roof_cue_gap and roof_cue_frost alone, drawn at SCALE px per unit, a pixel
//   counts at alpha above 127. Length is the gap's width in x; width is the gap's thickness per
//   column (its run of at least MIN_WIDTH, and its largest); the frost overhang is the smallest
//   distance the frost reaches past the gap's top and bottom edge in any gap column, and past
//   each tip.
// - Luminance (information only, no pass line; the owner judges the look): mean WCAG relative
//   luminance on the whole file as composed (today's lighting, so the light layer's
//   ceiling_dark_fill over the cue is included) of the gap, of the frost where it shows, and of
//   the boards in a BAND-unit ring round the cue; with the contrast ratios.
// --png writes the composed picture round the cue at SCALE px per unit with the target box drawn.
// Exit 1 when the box, the length, the width or the overhang misses its AC 5 number.
// Uses its own headless Edge (ArtBrowser).
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { ArtBrowser } from "./browser";
import { isolateGroup, relativeLuminance, svgDataUri } from "./lib";
import { figureBox, rasterBox, viewBoxOf, withViewBox, type Box } from "./raster";

const GROUP = "roof_cue";
const GAP = "roof_cue_gap";
const FROST = "roof_cue_frost";
const TARGET = { x0: 530, x1: 1070, y0: 150, y1: 236 }; // AC 5 target box (board units)
const MIN_LENGTH = 160; // AC 5: gap length
const MIN_WIDTH = 10; // AC 5: gap width
const MIN_OVERHANG = 6; // AC 5: frost past the gap's edges
const SCALE = 4; // px per board unit for the part measures
const BAND = 24; // board units of boards round the cue for the luminance readout
const MARGIN = 32; // board units round the cue in the measuring window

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
const board = viewBoxOf(svg);
const f1 = (v: number): string => v.toFixed(1);
const ok = (pass: boolean): string => (pass ? "ok" : "FAIL");
let fail = 0;

const browser = await ArtBrowser.launch();
try {
  await browser.load("<!doctype html><body></body>", 800, 800, 1);
  const box = await figureBox(browser, isolateGroup(svg, GROUP), 2);
  if (!box) throw new Error(GROUP + " draws nothing");
  const inside =
    box.x >= TARGET.x0 &&
    box.x + box.w <= TARGET.x1 &&
    box.y >= TARGET.y0 &&
    box.y + box.h <= TARGET.y1;
  if (!inside) fail++;
  console.log(file);
  console.log(
    `  ${GROUP} box (stroke included): x ${f1(box.x)} to ${f1(box.x + box.w)}, y ${f1(box.y)} to ` +
      `${f1(box.y + box.h)} (${f1(box.w)} x ${f1(box.h)}); ` +
      `target x ${TARGET.x0} to ${TARGET.x1}, ` +
      `y ${TARGET.y0} to ${TARGET.y1}  ${ok(inside)}`,
  );

  // the measuring window: the cue and a margin, clipped to the board, on whole pixels
  const x0 = Math.max(board.x, Math.floor(box.x - MARGIN));
  const y0 = Math.max(board.y, Math.floor(box.y - MARGIN));
  const x1 = Math.min(board.x + board.w, Math.ceil(box.x + box.w + MARGIN));
  const y1 = Math.min(board.y + board.h, Math.ceil(box.y + box.h + MARGIN));
  const win: Box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const H = win.h * SCALE;
  const [whole, cue, gap, frost] = await Promise.all([
    rasterBox(browser, svg, win, H),
    rasterBox(browser, isolateGroup(svg, GROUP), win, H),
    rasterBox(browser, isolateGroup(svg, GAP), win, H),
    rasterBox(browser, isolateGroup(svg, FROST), win, H),
  ]);
  const W = whole.w;
  const a = (r: { data: Uint8ClampedArray }, x: number, y: number): number =>
    r.data[(y * W + x) * 4 + 3] ?? 0;
  const unit = (px: number): number => px / SCALE;

  // gap and frost, column by column
  let gx0 = -1;
  let gx1 = -1;
  let maxW = 0;
  let wideCols = 0;
  let minAbove = Infinity;
  let minBelow = Infinity;
  for (let x = 0; x < W; x++) {
    let top = -1;
    let bottom = -1;
    let count = 0;
    for (let y = 0; y < H; y++) {
      if (a(gap, x, y) > 127) {
        if (top < 0) top = y;
        bottom = y;
        count++;
      }
    }
    if (top < 0) continue;
    if (gx0 < 0) gx0 = x;
    gx1 = x;
    maxW = Math.max(maxW, count);
    if (count >= MIN_WIDTH * SCALE) wideCols++;
    let ftop = -1;
    let fbottom = -1;
    for (let y = 0; y < H; y++) {
      if (a(frost, x, y) > 127) {
        if (ftop < 0) ftop = y;
        fbottom = y;
      }
    }
    minAbove = Math.min(minAbove, ftop < 0 ? 0 : top - ftop);
    minBelow = Math.min(minBelow, fbottom < 0 ? 0 : fbottom - bottom);
  }
  if (gx0 < 0) throw new Error(GAP + " draws nothing");
  let fx0 = W;
  let fx1 = -1;
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++)
      if (a(frost, x, y) > 127) {
        fx0 = Math.min(fx0, x);
        fx1 = Math.max(fx1, x);
      }
  const length = unit(gx1 - gx0 + 1);
  const run = unit(wideCols);
  const left = unit(gx0 - fx0);
  const right = unit(fx1 - gx1);
  const lenOk = length >= MIN_LENGTH && run >= MIN_LENGTH;
  const widthOk = unit(maxW) >= MIN_WIDTH && run >= MIN_LENGTH;
  const overhang = Math.min(unit(minAbove), unit(minBelow), left, right);
  const overOk = overhang >= MIN_OVERHANG;
  fail += [lenOk, widthOk, overOk].filter((v) => !v).length;
  console.log(
    `  ${GAP}: length ${f1(length)} ` +
      `(x ${f1(win.x + unit(gx0))} to ${f1(win.x + unit(gx1 + 1))}), ` +
      `min ${MIN_LENGTH}  ${ok(lenOk)}`,
  );
  console.log(
    `  ${GAP}: width up to ${f1(unit(maxW))}, ` +
      `at least ${MIN_WIDTH} over ${f1(run)} of its length ` +
      `(min ${MIN_LENGTH})  ${ok(widthOk)}`,
  );
  console.log(
    `  ${FROST}: past the gap's top edge at least ${f1(unit(minAbove))}, bottom edge ` +
      `${f1(unit(minBelow))}, left tip ${f1(left)}, right tip ${f1(right)}; min ${MIN_OVERHANG}  ` +
      ok(overOk),
  );

  // luminance on the composed picture (information only)
  const sums = { gap: { sum: 0, n: 0 }, frost: { sum: 0, n: 0 }, boards: { sum: 0, n: 0 } };
  const ring = {
    x0: (box.x - BAND - win.x) * SCALE,
    x1: (box.x + box.w + BAND - win.x) * SCALE,
    y0: (box.y - BAND - win.y) * SCALE,
    y1: (box.y + box.h + BAND - win.y) * SCALE,
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lum = relativeLuminance(
        whole.data[i] ?? 0,
        whole.data[i + 1] ?? 0,
        whole.data[i + 2] ?? 0,
      );
      const add = (k: keyof typeof sums): void => {
        sums[k].sum += lum;
        sums[k].n++;
      };
      if (a(gap, x, y) > 200) add("gap");
      else if (a(frost, x, y) > 200 && a(gap, x, y) === 0) add("frost");
      else if (a(cue, x, y) === 0 && x >= ring.x0 && x < ring.x1 && y >= ring.y0 && y < ring.y1)
        add("boards");
    }
  }
  const mean = (k: keyof typeof sums): number => sums[k].sum / Math.max(1, sums[k].n);
  const ratio = (p: number, q: number): string =>
    ((Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05)).toFixed(2) + ":1";
  const [lg, lf, lb] = [mean("gap"), mean("frost"), mean("boards")];
  console.log(
    `  luminance on the composed file (information only): gap ${lg.toFixed(4)}, frost ` +
      `${lf.toFixed(4)}, boards within ${BAND} of the cue ${lb.toFixed(4)}`,
  );
  console.log(
    `  contrast: gap to boards ${ratio(lg, lb)}, frost to boards ${ratio(lf, lb)}, frost to gap ` +
      ratio(lf, lg),
  );

  if (png) {
    const t = TARGET;
    const view: Box = { x: t.x0 - 20, y: t.y0 - 20, w: t.x1 - t.x0 + 40, h: t.y1 - t.y0 + 40 };
    const s = 2;
    const rect =
      `left:${20 * s}px;top:${20 * s}px;width:${(t.x1 - t.x0) * s - 2}px;` +
      `height:${(t.y1 - t.y0) * s - 2}px`;
    const uri = svgDataUri(withViewBox(svg, view));
    await browser.load(
      `<!doctype html><style>html,body{margin:0}</style><div style="position:relative">` +
        `<img src="${uri}" style="display:block;width:${view.w * s}px;height:${view.h * s}px">` +
        `<div style="position:absolute;${rect};border:1px dashed #ECEFF1"></div></div>`,
      view.w * s,
      view.h * s,
      1,
    );
    await writeFile(png, await browser.screenshot());
    console.log("  wrote " + png);
  }
} finally {
  await browser.close();
}
process.exit(fail ? 1 : 0);
