// The variants page of #132 (variants.html, src/dev): the data it shows and the number report.
//   npx tsx tools/art/box-variants.ts --data
//     writes src/dev/variants-data.json: the screens of the story over a family cast (EN and HU)
//     and
//     the head box of each figure. Run it again when the story or a figure changes; no test
//     compares it with the story, so it never blocks a story or pose issue.
//   npx tsx tools/art/box-variants.ts [--out previews/132] [--dist <dir>] [--screens 640x360,...]
//     [--bundles A,B,C,D,E] [--scenes arrival,menu2,...] [--no-pictures] [--lang en,hu]
//     builds the preview (DGU_DEV_STUB=1) into a temp folder, opens variants.html in our own
//     headless
//     Edge at each screen size, writes the number report (report.md, report.json) and a picture of
//     every bundle and scene (previews/ is git-ignored). Pass or fail per aim, EN and HU each.
// Manual tool, not part of npm run check.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ArtBrowser } from "./browser";
import { isolateGroup } from "./lib";
import { figureBox, type Box } from "./raster";
import { castScreens } from "./story-box";
import { listOpt, parseCli, parseViewport } from "./scene-metrics";
import { serve } from "./scene-measure";
import {
  BUNDLES,
  buttonTextContrast,
  contrastOnWhite,
  edgeTextContrast,
  formatHash,
  FRAME_CONTRAST_MIN,
  ringEdgeContrast,
  SCENE_IDS,
  TEXT_CONTRAST_MIN,
  type SceneId,
} from "../../src/dev/variants-model";
import type { Coverage, GlassNow, Report } from "../../src/dev/variants";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DATA = ROOT + "src/dev/variants-data.json";

/**
 * The head group of each figure file, and of each person in the huddle (sheet px, 1600 x 1200).
 * A pose from behind has an empty row.
 */
const HEADS: Record<string, Record<string, string>> = {
  mira: { mira: "head" },
  lili: { lili: "head" },
  dani: { dani: "head" },
  family_huddle: { mira: "mira_head", lili: "lili_head", dani: "dani_head" },
  family_walk: {},
  mira_basket: { mira: "head" },
  lili_reading: { lili: "head" },
  lili_tag: { lili: "head" },
  dog: { dog: "head" },
  dog_sleep: { dog: "head" },
};

const round = (b: Box): Box => ({
  x: Math.round(b.x),
  y: Math.round(b.y),
  w: Math.round(b.w),
  h: Math.round(b.h),
});

async function writeData(): Promise<void> {
  const screens = castScreens().map((s) => ({
    scene: s.scene,
    cast: s.cast,
    lang: s.lang,
    text: s.text,
    ...(s.options ? { options: s.options } : {}),
  }));
  const heads: Record<string, Record<string, Box>> = {};
  const browser = await ArtBrowser.launch();
  try {
    await browser.load("<!doctype html><body></body>", 1600, 1200, 1);
    for (const [file, parts] of Object.entries(HEADS)) {
      const svg = readFileSync(ROOT + "src/assets/characters/" + file + ".svg", "utf8");
      heads[file] = {};
      for (const [who, group] of Object.entries(parts)) {
        const b = await figureBox(browser, isolateGroup(svg, group), 1, 0);
        if (!b) throw new Error(file + " " + group + " draws nothing");
        heads[file][who] = round(b);
      }
    }
  } finally {
    await browser.close();
  }
  writeFileSync(DATA, JSON.stringify({ screens, heads }) + "\n");
  console.log(screens.length + " screens and " + Object.keys(heads).length + " figure files");
}

const SCREENS = ["640x360", "800x360", "844x390", "667x375", "800x300"];
const PICTURE_SCENES: SceneId[] = ["arrival", "menu2", "menu5", "huddle_cart", "hu_longest_line"];

/** The preview build (the page is in it only with the dev stub flag) into a temp folder. */
function buildPreview(): string {
  if (!existsSync(ROOT + "src/generated")) {
    const s = spawnSync(
      process.execPath,
      [ROOT + "node_modules/tsx/dist/cli.mjs", "tools/compile-story.ts"],
      {
        cwd: ROOT,
        stdio: "inherit",
      },
    );
    if (s.status !== 0) throw new Error("story compile failed");
  }
  const out = mkdtempSync(join(tmpdir(), "dgu-variants-"));
  const env: NodeJS.ProcessEnv = { ...process.env, DGU_DEV_STUB: "1" };
  delete env["GITHUB_EVENT_NAME"];
  const b = spawnSync(
    process.execPath,
    [ROOT + "node_modules/vite/bin/vite.js", "build", "--outDir", out, "--emptyOutDir"],
    { cwd: ROOT, env, encoding: "utf8" },
  );
  if (b.status !== 0) throw new Error("vite build failed: " + b.stdout + b.stderr);
  return out;
}

const word = (pass: boolean | undefined): string =>
  pass === undefined ? "-" : pass ? "pass" : "FAIL";
const pct = (v: number): string => Math.round(v * 100) + " %";

/** One Markdown table per screen and language: the aims, a column per bundle. */
function tables(rows: Map<string, Map<string, Report>>, langs: readonly ("en" | "hu")[]): string {
  const out: string[] = [];
  for (const [screen, bundles] of rows) {
    for (const lang of langs) {
      const ids = [...bundles.keys()];
      out.push("### " + screen + ", " + lang.toUpperCase(), "");
      out.push("| aim | " + ids.map((i) => "bundle " + i).join(" | ") + " |");
      out.push("| --- | " + ids.map(() => "---").join(" | ") + " |");
      const line = (name: string, f: (r: Report) => string): void => {
        out.push(
          "| " + name + " | " + ids.map((i) => f(bundles.get(i) as Report)).join(" | ") + " |",
        );
      };
      const cell = (v: string, p: boolean | undefined): string => v + " " + word(p);
      const height = (v: number, r: Report): string =>
        Math.round(v) + " px (" + pct(v / r.window.h) + " of the screen height)";
      line("1 box height, median line", (r) => height(r[lang].lines.median, r));
      line("1 box height, 90th percentile line", (r) => height(r[lang].lines.p90, r));
      line("1 box height, longest line (maximum)", (r) => height(r[lang].lines.max, r));
      line("1 median line, share of the screen area (at most 25 %)", (r) =>
        cell(pct(r[lang].aims.medianArea.value), r[lang].aims.medianArea.pass),
      );
      line("1 longest line, share of the screen area (at most 33 %)", (r) =>
        cell(pct(r[lang].aims.longestArea.value), r[lang].aims.longestArea.pass),
      );
      line("2 faces covered at the arrival (at most 0 %)", (r) =>
        cell(pct(r[lang].aims.faces?.value ?? 0), r[lang].aims.faces?.pass),
      );
      line("3 menu of 2, height in px (at most 159 px)", (r) =>
        cell(String(Math.round(r[lang].aims.menu2.value)), r[lang].aims.menu2.pass),
      );
      line("3 menu of 5, share of the screen height (at most 60 %)", (r) =>
        cell(pct(r[lang].aims.menu5.value), r[lang].aims.menu5.pass),
      );
      line("4 smallest text, px (at least 16 px)", (r) =>
        cell(String(Math.round(r[lang].aims.text.value * 10) / 10), r[lang].aims.text.pass),
      );
      line("4 smallest button, px (at least 44 px)", (r) =>
        cell(String(Math.round(r[lang].aims.targets.value)), r[lang].aims.targets.pass),
      );
      line(
        "Hungarian longest line, share of the screen height (marked over 40 %)",
        (r) => pct(r.hu.input.huLongestBox / r.window.h) + (r[lang].aims.huMarked ? " MARKED" : ""),
      );
      // Worst case: the box colour at this background laid over pure white. A button keeps its own
      // opaque fill, so its text does not move with the background.
      line("3 contrast of the story text against white behind the box (at least 4.5 : 1)", (r) =>
        cell(r.contrast.text.toFixed(2), r.contrast.ok),
      );
      line("contrast of the frame against white behind the box (information, not an aim)", (r) =>
        contrastOnWhite(r.variant.bg, "frame").toFixed(2),
      );
      line("3 contrast of the button text against its fill (at least 4.5 : 1)", () => {
        const v = buttonTextContrast();
        return cell(v.toFixed(2), v >= TEXT_CONTRAST_MIN);
      });
      line(
        "3 contrast of the focus ring against white behind the box " +
          "(at least 3 : 1, or through its dark edge)",
        (r) => {
          // The ring has its own dark edge: where the blue is faint against the box, the edge is
          // what you see, so the ring is visible when either one reaches 3 : 1.
          const v = contrastOnWhite(r.variant.bg, "ring");
          return cell(
            v.toFixed(2),
            v >= FRAME_CONTRAST_MIN || ringEdgeContrast() >= FRAME_CONTRAST_MIN,
          );
        },
      );
      line("3 contrast of the focus ring against its own dark edge (at least 3 : 1)", () => {
        const v = ringEdgeContrast();
        return cell(v.toFixed(2), v >= FRAME_CONTRAST_MIN);
      });
      if (ids.some((i) => bundles.get(i)?.variant.faces === "glass"))
        line(
          "3 contrast of the story text against the dark edge next to the letters, bundle E " +
            "(at least 4.5 : 1; the real pixels are in the glass table)",
          (r) => {
            const v = r.contrast.edge;
            return v === undefined ? "-" : cell(v.toFixed(2), v >= TEXT_CONTRAST_MIN);
          },
        );
      line("gap from the text to Continue beside it, px (info)", (r) =>
        String(Math.round(r[lang].textGap)),
      );
      line("largest height difference inside one menu, px (info)", (r) =>
        String(Math.round(r[lang].uneven)),
      );
      line("hole in the wall: share on screen and not under the 2-menu (info)", (r) =>
        pct(r[lang].aims.focal["hole_under_menu2"] ?? 1),
      );
      line("guest book: share on screen and not under the box in the loft (info)", (r) =>
        pct(r[lang].aims.focal["guest_book_loft"] ?? 1),
      );
      out.push("");
    }
  }
  return out.join("\n");
}

/** One line per window size and language: the worst cover of any bundle and scene, and a count. */
interface CoverRow {
  screen: string;
  lang: string;
  combos: number;
  strip: number;
  show: number;
  none: number;
  worst: { box: number; faces: number; focal: number };
  smallest: number;
}

/**
 * Measures the page's own buttons on the real page for every bundle, all scenes and both
 * languages: what share of the story box, the faces and the focal objects they cover (must be 0).
 */
async function coverageRows(
  browser: ArtBrowser,
  screen: string,
  base: string,
): Promise<CoverRow[]> {
  const out: CoverRow[] = [];
  for (const lang of ["en", "hu"] as const) {
    const row: CoverRow = {
      screen,
      lang,
      combos: 0,
      strip: 0,
      show: 0,
      none: 0,
      worst: { box: 0, faces: 0, focal: 0 },
      smallest: Infinity,
    };
    await browser.evaluate("window.variantsLab.controls(true)");
    for (const b of BUNDLES) {
      for (const scene of SCENE_IDS) {
        const h = formatHash({ variant: b.variant, scene, lang });
        const c = await browser.evaluate<Coverage>(
          "(async () => { window.variantsLab.set(" +
            JSON.stringify(h) +
            "); await new Promise((r) => setTimeout(r, 120));" +
            " return window.variantsLab.coverage(); })()",
        );
        row.combos++;
        row[c.control === "none" ? "none" : c.control]++;
        row.worst.box = Math.max(row.worst.box, c.box);
        row.worst.faces = Math.max(row.worst.faces, c.faces);
        row.worst.focal = Math.max(row.worst.focal, c.focal);
        if (c.control !== "none") row.smallest = Math.min(row.smallest, c.smallest);
      }
    }
    out.push(row);
  }
  void base;
  return out;
}

function coverTable(rows: readonly CoverRow[]): string {
  const out = [
    "### The page's own buttons: cover of the story box, faces and focal objects " +
      "(all 5 bundles, 12 scenes)",
    "",
    "| window | lang | combinations | strip | small button | none | box | faces | focal " +
      "| smallest button px |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const r of rows)
    out.push(
      "| " +
        [
          r.screen,
          r.lang.toUpperCase(),
          r.combos,
          r.strip,
          r.show,
          r.none,
          pct(r.worst.box),
          pct(r.worst.faces),
          pct(r.worst.focal),
          Math.round(r.smallest),
        ].join(" | ") +
        " |",
    );
  return out.join("\n");
}

/** One scene of bundle E at one size and device pixel ratio, as measured on the real page. */
interface GlassRow {
  screen: string;
  dpr: number;
  lang: string;
  scene: string;
  box: number;
  glass: boolean;
  faces: { who: string; covered: number; clear: number }[];
  /** The background next to the letters, with the edge and without it (undefined: not measured). */
  near?: Near;
}

interface NearValue {
  /** The lowest value of the eye (linear light over a 1 css px circle) : the gate. */
  lowest: number;
  /** The lowest single device pixel, for information. */
  raw: number;
  /** Background pixels whose eye value is under 4.5. */
  under: number;
}

interface Near {
  ring: number;
  withEdge: NearValue;
  plain: NearValue;
}

/** The lowest value that passes (WCAG 4.5 : 1) and the one the architect wants (margin). */
const NEAR_MIN = TEXT_CONTRAST_MIN;
const NEAR_WANTED = 5.0;
/** The device pixel ratios of the glass table: phones are 2 to 3; 2.625 is common on Android. */
const GLASS_DPRS = [2, 2.625, 3];

/**
 * Runs in the page. The definition (addendum 2 of #132, WCAG 2.2 G18):
 * - letter: glyph coverage of 40 % or more, measured as white on black (m = the mask shot);
 *   rim pixels of 2 to 40 % are anti-aliasing and count neither as letter nor as background;
 * - background: every pixel the letter does not touch, up to 1.5 css px from the letter outline;
 * - value: linear light averaged over a 1 css px circle, against the letter colour;
 * - the lowest value counts (e = the picture with the edge and transparent letters, p = the same
 *   without the edge); the lowest single device pixel is shown as information.
 */
const NEAR_SCRIPT = `(async (m64, e64, p64, rects, dpr, frost) => {
  const load = async (s) => {
    const img = new Image();
    img.src = "data:image/png;base64," + s;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    return { w: cv.width, h: cv.height, d: g.getImageData(0, 0, cv.width, cv.height).data };
  };
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lumOf = (I) => {
    const o = new Float64Array(I.w * I.h);
    for (let i = 0; i < o.length; i++)
      o[i] =
        0.2126 * f(I.d[i * 4]) + 0.7152 * f(I.d[i * 4 + 1]) + 0.0722 * f(I.d[i * 4 + 2]);
    return o;
  };
  const [M, E, P] = [await load(m64), await load(e64), await load(p64)];
  const W = M.w, H = M.h;
  const K = 0.2126 * f(frost[0]) + 0.7152 * f(frost[1]) + 0.0722 * f(frost[2]) + 0.05;
  const cov = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++)
    cov[i] = Math.max(M.d[i * 4], M.d[i * 4 + 1], M.d[i * 4 + 2]) / 255;
  const area = new Uint8Array(W * H);
  const from = (a) => Math.max(0, Math.floor((a - 4) * dpr));
  const to = (b, max) => Math.min(max, (b + 4) * dpr);
  for (const r of rects)
    for (let y = from(r.y); y < to(r.y + r.h, H); y++)
      for (let x = from(r.x); x < to(r.x + r.w, W); x++) area[y * W + x] = 1;
  const m = Math.ceil(3.5 * dpr), off = [];
  for (let dy = -m; dy <= m; dy++)
    for (let dx = -m; dx <= m; dx++) off.push([dx, dy, Math.hypot(dx, dy)]);
  off.sort((a, b) => a[2] - b[2]);
  // distance from the letter outline in css px (centre of a pixel to the edge of a letter pixel)
  const dist = new Float32Array(W * H).fill(99);
  for (let y = m; y < H - m; y++) for (let x = m; x < W - m; x++) {
    const i = y * W + x;
    if (!area[i]) continue;
    if (cov[i] >= 0.4) { dist[i] = 0; continue; }
    for (const o of off)
      if (cov[(y + o[1]) * W + x + o[0]] >= 0.4) { dist[i] = (o[2] - 0.5) / dpr; break; }
  }
  const bgd = (i) => area[i] === 1 && cov[i] <= 0.02 && dist[i] <= 1.5;
  const rad = 0.5 * dpr, mm = Math.floor(rad), circle = [];
  for (let dy = -mm; dy <= mm; dy++)
    for (let dx = -mm; dx <= mm; dx++)
      if (Math.hypot(dx, dy) <= rad + 1e-6) circle.push(dy * W + dx);
  let ring = 0;
  for (let i = 0; i < W * H; i++) if (bgd(i)) ring++;
  const run = (I) => {
    const l = lumOf(I);
    const out = { lowest: 99, raw: 99, under: 0 };
    for (let i = 0; i < W * H; i++) {
      if (!bgd(i)) continue;
      out.raw = Math.min(out.raw, K / (l[i] + 0.05));
      let s = 0, k = 0;
      for (const o of circle) if (bgd(i + o)) { s += l[i + o]; k++; }
      const q = K / (s / k + 0.05);
      out.lowest = Math.min(out.lowest, q);
      if (q < 4.5) out.under++;
    }
    return out;
  };
  return { ring, withEdge: run(E), plain: run(P) };
})`;

/**
 * The background next to the letters of the story line on show, with the edge and without it.
 * Three shots: the mask (the line white on black, everything else hidden), the picture with the
 * edge and transparent letters, and the same without the edge.
 */
async function nearLetters(browser: ArtBrowser): Promise<Near | undefined> {
  const rects = await browser.evaluate<{ x: number; y: number; w: number; h: number }[]>(
    "(() => { const r = document.createRange();" +
      " r.selectNodeContents(document.querySelector('.story-screen__line'));" +
      " return [...r.getClientRects()].filter((q) => q.width > 0)" +
      ".map((q) => ({ x: q.left, y: q.top, w: q.width, h: q.height })); })()",
  );
  if (rects.length === 0) return undefined;
  const dpr = await browser.evaluate<number>("window.devicePixelRatio");
  const style = (css: string): Promise<unknown> =>
    browser.evaluate(
      "(async () => { let s = document.getElementById('probe');" +
        " if (!s) { s = document.createElement('style'); s.id = 'probe';" +
        " document.head.append(s); }" +
        " s.textContent = " +
        JSON.stringify(css) +
        "; await new Promise((r) => setTimeout(r, 150)); })()",
    );
  const box = ".story-screen .story-screen__box.story-screen__box.story-screen__box";
  const line = ".story-screen__line";
  await style(
    box +
      " { background: transparent !important; border-color: transparent !important;" +
      " box-shadow: none !important; }" +
      line +
      " { text-shadow: none !important; color: #fff !important; will-change: transform; }" +
      "html, body, #app, #ui-root { background: #000 !important; }" +
      "canvas, " +
      box +
      " button, .settings-button { visibility: hidden !important; }",
  );
  const m = (await browser.screenshot()).toString("base64");
  await style(line + " { color: transparent !important; }");
  const e = (await browser.screenshot()).toString("base64");
  await style(line + " { text-shadow: none !important; color: transparent !important; }");
  const p = (await browser.screenshot()).toString("base64");
  await browser.evaluate("document.getElementById('probe')?.remove()");
  const frost = [0xec, 0xef, 0xf1];
  const near = await browser.evaluate<Near>(
    NEAR_SCRIPT +
      "(" +
      [m, e, p].map((x) => JSON.stringify(x)).join(",") +
      "," +
      JSON.stringify(rects) +
      "," +
      dpr +
      "," +
      JSON.stringify(frost) +
      ")",
  );
  return near.ring > 0 ? near : undefined;
}

/**
 * Bundle E on the real page: for every scene, the box height, whether the box is see-through, the
 * covered faces with their share behind clear glass (information), and, where it is see-through
 * (and in the picture scenes), the contrast of the pixels next to the letters.
 */
async function glassRows(browser: ArtBrowser, screen: string, dpr: number): Promise<GlassRow[]> {
  const out: GlassRow[] = [];
  const e = BUNDLES.find((b) => b.variant.faces === "glass");
  if (!e) return out;
  await browser.evaluate(
    "window.variantsLab.controls(false);" +
      " document.querySelector('.lab-show').style.display = 'none'",
  );
  for (const lang of ["en", "hu"] as const)
    for (const scene of SCENE_IDS) {
      const h = formatHash({ variant: e.variant, scene, lang });
      await browser.evaluate("window.variantsLab.set(" + JSON.stringify(h) + ")");
      await browser.evaluate("new Promise((r) => setTimeout(r, 900))");
      const g = await browser.evaluate<GlassNow>("window.variantsLab.glass()");
      const box = await browser.evaluate<number>(
        "document.querySelector('.story-screen__box').getBoundingClientRect().height",
      );
      const row: GlassRow = { screen, dpr, lang, scene, box, glass: g.on, faces: g.faces };
      if (g.on || PICTURE_SCENES.includes(scene)) {
        const near = await nearLetters(browser);
        if (near) row.near = near;
      }
      out.push(row);
    }
  await browser.evaluate("document.querySelector('.lab-show').style.display = ''");
  return out;
}

function glassTable(rows: readonly GlassRow[]): string {
  const out = [
    "### Bundle E on the real page: where the box is see-through (50 %), and the letters",
    "",
    "Covered and clear are shares of one face (clear = behind clear glass, not behind a text " +
      "line or a button; information only, aim 2 still counts a covered face as covered). Next " +
      "to the letters (addendum 2): letter = glyph coverage of 40 % or more, background = " +
      "pixels up to 1.5 css px from the outline (rim pixels of 2 to 40 % skipped), value = " +
      "linear light over a 1 css px circle against the text colour; the lowest value counts, " +
      "with the dark edge and without it (the lowest single device pixel and the share of " +
      "background pixels under 4.5 : 1 in brackets). Fails under 4.5 : 1; 5.0 is wanted.",
    "",
    "| window | ratio | lang | scene | box px | 50 % | faces (covered / clear) " +
      "| next to the letters, with edge | without edge (info) | pixels measured |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const r of rows) {
    const faces = r.faces.length
      ? r.faces.map((f) => f.who + " " + pct(f.covered) + " / " + pct(f.clear)).join(", ")
      : "-";
    const n = r.near;
    const cell = (v: NearValue, ring: number): string =>
      v.lowest.toFixed(1) +
      " (raw " +
      v.raw.toFixed(1) +
      ", " +
      ((v.under / ring) * 100).toFixed(1) +
      " % under)";
    out.push(
      "| " +
        [
          r.screen,
          r.dpr,
          r.lang.toUpperCase(),
          r.scene,
          Math.round(r.box),
          r.glass ? "YES" : "no",
          faces,
          n
            ? cell(n.withEdge, n.ring) +
              (n.withEdge.lowest < NEAR_MIN
                ? " FAIL"
                : n.withEdge.lowest < NEAR_WANTED
                  ? " low"
                  : " ok")
            : "-",
          n ? cell(n.plain, n.ring) : "-",
          n ? n.ring : "-",
        ].join(" | ") +
        " |",
    );
  }
  out.push(
    "",
    "The edge against the letter colour on its own (an edge pixel fully covered): " +
      edgeTextContrast().toFixed(2) +
      " : 1.",
  );
  return out.join("\n");
}

/** The page's own buttons and panel as the owner sees them: panel top, panel bottom, hidden. */
async function labShots(browser: ArtBrowser, id: string, outDir: string): Promise<void> {
  const run = (js: string): Promise<unknown> => browser.evaluate("(async () => { " + js + " })()");
  const wait = "await new Promise((r) => setTimeout(r, 400));";
  const shot = async (name: string): Promise<void> => {
    writeFileSync(join(outDir, "lab-" + id + "-" + name + ".png"), await browser.screenshot());
  };
  await run(
    "window.variantsLab.set('box=low&button=beside&bg=90&choices=side&scene=menu2&lang=hu');" +
      "window.variantsLab.controls(true);" +
      wait,
  );
  await shot("strip");
  // The strip or, where it has no clear spot, the small button opens the panel.
  await run(
    "(document.querySelector('.lab-strip:not([hidden]) button:nth-child(3)')" +
      " || document.querySelector('.lab-show')).click();" +
      wait,
  );
  await shot("panel-top");
  await run("const p = document.querySelector('.lab-panel'); p.scrollTop = p.scrollHeight;" + wait);
  await shot("panel-bottom");
  await run("document.querySelector('.lab-panel').scrollTop = 0;" + wait);
  await run(
    "[...document.querySelectorAll('.lab-choice')]" +
      ".find((b) => /Hide|elrejt/.test(b.textContent)).click();" +
      wait,
  );
  await shot("hidden");
  await run("window.variantsLab.controls(true);" + wait);
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["data"]) {
    await writeData();
    return 0;
  }
  const outDir = resolve(ROOT, opts["out"] ?? "previews/132");
  mkdirSync(outDir, { recursive: true });
  const screens = listOpt(opts["screens"], SCREENS);
  const ids = listOpt(
    opts["bundles"],
    BUNDLES.map((b) => b.id),
  );
  const scenes = listOpt(opts["scenes"], PICTURE_SCENES);
  const langs = listOpt(opts["lang"], ["en", "hu"]).filter(
    (l): l is "en" | "hu" => l === "en" || l === "hu",
  );
  const pictures = opts["no-pictures"] === undefined;
  const given = opts["dist"] ? resolve(opts["dist"]) : undefined;
  if (given && !existsSync(join(given, "variants.html")))
    throw new Error(
      "--dist " +
        given +
        " has no variants.html (the folder is missing or not a preview build);" +
        " leave --dist out to build one",
    );
  const built = given ? undefined : buildPreview();
  const dist = given ?? (built as string);
  const server = await serve(dist);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server port");
  const base = "http://127.0.0.1:" + address.port + "/variants.html";
  const browser = await ArtBrowser.launch();
  const rows = new Map<string, Map<string, Report>>();
  const covers: CoverRow[] = [];
  const glass: GlassRow[] = [];
  try {
    await browser.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    for (const id of screens) {
      const view = parseViewport(id);
      const open = async (dpr: number): Promise<void> => {
        await browser.send("Emulation.setDeviceMetricsOverride", {
          width: view.w,
          height: view.h,
          deviceScaleFactor: dpr,
          mobile: false,
        });
        await browser.navigate(base + "#lang=en");
        await browser.evaluate("new Promise((r) => setTimeout(r, 800))");
      };
      // The glass table at the phone ratios (a desktop window has ratio 1 only).
      if (BUNDLES.some((b) => b.variant.faces === "glass" && ids.includes(b.id)))
        for (const dpr of view.w < 1000 ? GLASS_DPRS : [1]) {
          await open(dpr);
          glass.push(...(await glassRows(browser, id, dpr)));
        }
      await open(view.w < 1000 ? 2 : 1);
      covers.push(...(await coverageRows(browser, id, base)));
      const perBundle = new Map<string, Report>();
      rows.set(id, perBundle);
      for (const b of BUNDLES.filter((x) => ids.includes(x.id))) {
        const hash = (scene: SceneId, lang: string): string =>
          formatHash({ variant: b.variant, scene, lang: lang as "en" | "hu" });
        await browser.evaluate(
          "window.variantsLab.set(" + JSON.stringify(hash("arrival", "en")) + ")",
        );
        perBundle.set(b.id, await browser.evaluate<Report>("window.variantsLab.report()"));
        if (!pictures) continue;
        await browser.evaluate(
          "window.variantsLab.controls(false);" +
            "document.querySelector('.lab-show').style.display = 'none'",
        );
        for (const scene of scenes) {
          if (!(SCENE_IDS as readonly string[]).includes(scene))
            throw new Error("unknown scene " + scene);
          for (const lang of scene === "hu_longest_line" ? ["hu"] : langs) {
            await browser.evaluate(
              "window.variantsLab.set(" + JSON.stringify(hash(scene as SceneId, lang)) + ")",
            );
            await browser.evaluate("new Promise((r) => setTimeout(r, 1300))");
            const file = join(outDir, id + "-" + b.id + "-" + scene + "-" + lang + ".png");
            writeFileSync(file, await browser.screenshot());
          }
        }
        await browser.evaluate("document.querySelector('.lab-show').style.display = ''");
      }
      if (pictures) await labShots(browser, id, outDir);
    }
  } finally {
    await browser.close();
    server.close();
    if (built) rmSync(built, { recursive: true, force: true });
  }
  const text =
    tables(rows, langs) +
    "\n\n" +
    coverTable(covers) +
    (glass.length ? "\n\n" + glassTable(glass) : "");
  const uncovered = covers.some(
    (r) =>
      r.worst.box > 0 ||
      r.worst.faces > 0 ||
      r.worst.focal > 0 ||
      (r.strip + r.show > 0 && r.smallest < 44),
  );
  writeFileSync(join(outDir, "report.md"), text + "\n");
  writeFileSync(
    join(outDir, "report.json"),
    JSON.stringify(
      [...rows].map(([k, v]) => [k, [...v]]),
      null,
      2,
    ),
  );
  console.log(text);
  console.log("pictures and report in " + outDir);
  if (uncovered)
    console.log("FAIL: the page's own buttons cover something or are smaller than 44 px");
  return uncovered ? 1 : 0;
}

const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e);
      process.exit(2);
    },
  );
}
