// The hope details of #75 (ADR 0006): the hidden groups detail_steady_* and detail_bright_* inside
// `details`. The pure part shows them (figure-preview.ts uses it; #76 replaces it with its
// sceneVariant); the command line checks the seven pictures. The numbers go into the pull request.
// Usage: npx tsx tools/art/details.ts [--scenes a,b] [--base origin/develop]
//        npx tsx tools/art/details.ts --dist <folder>
// Without --dist, for every picture (exit code 1 on a miss):
//  1. the file as authored against the same file without its hope details and against the base ref:
//     0 pixels differ, at 1600 x 1200 and at twice that size (AC 9 a);
//  2. each detail alone (isolateGroup) paints something, and shown in the scene it changes pixels
//     only where it paints (AC 9 b);
//  3. no painted pixel of a detail on a painted pixel of a focal group (AC 5);
//  4. per window: the share of each detail that is in the window, behind a figure box and behind a
//     story box of glass-snapshot.json. On a sideways window a story line and a figure must hide
//     nothing; the option menus and the large and upright windows are information.
// --dist: shows the bright details in every picture of a COPY of a build (for the load measurement
// of the bright pictures); it refuses the dist folder of the repository itself.
// Manual tool with our own headless Edge, not part of npm run check.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FIGURE_BOXES } from "../../src/game/figure-placement";
import { PLACEMENTS } from "../../src/game/figure-placement";
import { coverFit } from "../../src/game/scene-fit";
import { ArtBrowser } from "./browser";
import { isolateGroup, svgDataUri } from "./lib";
import { listOpt, parseCli, parseViewport } from "./scene-metrics";

export type HopeBand = "steady" | "bright";
export type HopeDetail = { id: string; band: HopeBand };

/** The opening tag of a hope detail; detail_patch_* (#81) never matches. */
const OPEN = /<g\b[^>]*\bid="(detail_(steady|bright)_[^"]*)"[^>]*>/g;

/** The hope details of a picture in paint order, with the band read from the id prefix. */
export function hopeDetails(svg: string): HopeDetail[] {
  return [...svg.matchAll(OPEN)].map((m) => ({ id: m[1] as string, band: m[2] as HopeBand }));
}

/** Removes display="none" from the hope details that `want` picks and changes nothing else. */
function show(svg: string, want: (d: HopeDetail) => boolean): string {
  return svg.replace(OPEN, (tag: string, id: string, band: HopeBand) =>
    want({ id, band }) ? tag.replace(/\s+display="none"/, "") : tag,
  );
}

/** The picture of a hope band: steady shows detail_steady_*, bright shows detail_bright_* too. */
export function showHopeDetails(svg: string, band: HopeBand): string {
  return show(svg, (d) => band === "bright" || d.band === "steady");
}

/** The picture with the hope detail groups cut out. */
export function withoutHopeDetails(svg: string): string {
  let out = svg;
  for (const { id } of hopeDetails(svg)) {
    const start = out.search(new RegExp('<g\\b[^>]*\\bid="' + id + '"'));
    let depth = 0;
    for (const m of out.slice(start).matchAll(/<g\b[^>]*>|<\/g>/g)) {
      if (m[0].startsWith("</")) depth--;
      else if (!m[0].endsWith("/>")) depth++;
      if (depth > 0) continue;
      out = out.slice(0, start) + out.slice(start + (m.index ?? 0) + m[0].length);
      break;
    }
  }
  return out;
}

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SCENES = "src/assets/scenes/";
const FILES = [
  "cart_camp",
  "wood_path",
  "wood_clearing",
  "cabin",
  "cabin_loft",
  "manor_gate",
  "manor_gate.hu",
];
/** Nothing of a detail may lie on these (#75 AC 5); a group a file does not have is skipped. */
const FOCAL = [
  "door",
  "lark",
  "stump",
  "rose_hips",
  "guest_book",
  "stripe",
  "sign",
  "house",
  "lantern",
  "trunk",
  "hazelnuts",
  "wall_hole",
  "window_left",
  "window_right",
];
const ALLOWED = new Set(["detail_bright_blue_sky on stripe"]);
const INFO_WINDOWS = ["1280x720", "360x640", "360x800"];

type SnapshotRow = { scene: string; kind: string; window: string; box: number[] };
type Rect = { x0: number; y0: number; x1: number; y1: number };

function atRef(ref: string, path: string): string {
  const r = spawnSync("git", ["show", ref + ":" + path], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) throw new Error("git show " + ref + ":" + path + " failed: " + r.stderr);
  return r.stdout;
}

/** Page helpers: rasters by key, kept in the page so that no pixel crosses the wire. */
const PAGE = `
  const W = 1600, H = 1200, R = new Map();
  async function draw(key, uri, k) {
    const img = new Image(); img.src = uri; await img.decode();
    const c = document.createElement("canvas"); c.width = W * k; c.height = H * k;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, W * k, H * k);
    R.set(key, g.getImageData(0, 0, W * k, H * k).data);
  }
  const same = (a, b, i) =>
    a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3];
  function differ(x, y) {
    const a = R.get(x), b = R.get(y); let n = 0;
    for (let i = 0; i < a.length; i += 4) if (!same(a, b, i)) n++;
    return n;
  }
  // edge: a pixel next to a painted one, whose own coverage is too small for an alpha of 1 of 255
  function changed(base, shown, alone) {
    const a = R.get(base), b = R.get(shown), m = R.get(alone);
    let paint = 0, inside = 0, edge = 0, outside = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (m[i + 3] > 0) paint++;
      if (same(a, b, i)) continue;
      if (m[i + 3] > 0) inside++;
      else if ([-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1].some((n) => m[i + 4 * n + 3] > 0))
        edge++;
      else outside++;
    }
    return { paint, inside, edge, outside };
  }
  function overlap(x, y) {
    const a = R.get(x), b = R.get(y); let n = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] > 0 && b[i] > 0) n++;
    return n;
  }
  function share(key, view, rects) {
    const a = R.get(key); let all = 0, seen = 0, hit = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (a[(y * W + x) * 4 + 3] === 0) continue;
      all++;
      if (x < view.x0 || x >= view.x1 || y < view.y0 || y >= view.y1) continue;
      seen++;
      if (rects.some((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1)) hit++;
    }
    return { seen: seen / all, hit: hit / all };
  }`;

/** A window, or a box in it in CSS px, as a rectangle on the board. */
function onBoard(w: number, h: number, box = [0, 0, w, h]): Rect {
  const f = coverFit(w, h);
  const [x = 0, y = 0, bw = 0, bh = 0] = box;
  return {
    x0: (x - f.x) / f.scale,
    y0: (y - f.y) / f.scale,
    x1: (x + bw - f.x) / f.scale,
    y1: (y + bh - f.y) / f.scale,
  };
}

/** The boxes of every figure with a place in the scene, on the board (mirrored when flipped). */
function figureRects(scene: string): Rect[] {
  return Object.entries(PLACEMENTS[scene] ?? {}).map(([name, p]) => {
    const b = FIGURE_BOXES[name as keyof typeof FIGURE_BOXES];
    if (!b) throw new Error("no figure box for " + name);
    const xs = [b.x, b.x + b.w].map((x) => p.x + (x - 800) * p.scale * (p.flip ? -1 : 1));
    return {
      x0: Math.min(...xs),
      y0: p.y + (b.y - 800) * p.scale,
      x1: Math.max(...xs),
      y1: p.y + (b.y + b.h - 800) * p.scale,
    };
  });
}

const percent = (v: number): string => (v === 0 ? "0" : (100 * v).toFixed(1)) + " %";

async function check(files: string[], base: string): Promise<number> {
  const snapshot = JSON.parse(readFileSync(ROOT + "tools/art/glass-snapshot.json", "utf8")) as {
    head: { windows: string[] };
    rows: SnapshotRow[];
  };
  const browser = await ArtBrowser.launch();
  let misses = 0;
  const verdict = (ok: boolean): string => {
    if (!ok) misses++;
    return ok ? "ok" : "MISS";
  };
  try {
    for (const name of files) {
      const path = SCENES + name + ".svg";
      const scene = name.replace(/\.hu$/, "");
      const svg = readFileSync(ROOT + path, "utf8");
      const details = hopeDetails(svg);
      // a fresh page per picture frees the rasters of the one before
      await browser.load("<!doctype html><script>" + PAGE + "</script>", 100, 100, 1);
      const ask = <T>(fn: string, ...a: unknown[]): Promise<T> =>
        browser.evaluate<T>(fn + "(" + a.map((v) => JSON.stringify(v)).join() + ")");
      const draw = (key: string, text: string, k = 1): Promise<unknown> =>
        ask("draw", key, svgDataUri(text), k);

      console.log("\n## " + name + " (" + details.length + " hope details)\n");
      const old = atRef(base, path);
      for (const k of [2, 1]) {
        await draw("authored", svg, k);
        await draw("bare", withoutHopeDetails(svg), k);
        await draw("base", old, k);
        const own = await ask<number>("differ", "authored", "bare");
        const ref = await ask<number>("differ", "authored", "base");
        console.log(
          `- ${1600 * k} x ${1200 * k}: ${own} px differ without the hope details, ` +
            `${ref} px differ from ${base}: ${verdict(details.length > 0 && own + ref === 0)}`,
        );
      }

      const focal = FOCAL.filter((id) => svg.includes('id="' + id + '"'));
      for (const id of focal) await draw(id, isolateGroup(svg, id));
      for (const { id } of details) {
        await draw(id, isolateGroup(svg, id));
        await draw(
          "shown",
          show(svg, (d) => d.id === id),
        );
        type Change = { paint: number; inside: number; edge: number; outside: number };
        const c = await ask<Change>("changed", "authored", "shown", id);
        const on: string[] = [];
        let clear = true;
        for (const f of focal) {
          const n = await ask<number>("overlap", id, f);
          if (n === 0) continue;
          const allowed = ALLOWED.has(id + " on " + f);
          clear &&= allowed;
          on.push(n + " px on " + f + (allowed ? " (allowed)" : ""));
        }
        console.log(
          `- ${id}: paints ${c.paint} px, changes ${c.inside} px there, ${c.edge} on its ` +
            `edge and ${c.outside} px elsewhere: ` +
            `${verdict(c.paint > 0 && c.inside > 0 && c.outside === 0)}; focal ` +
            `groups: ${on.join(", ") || "none touched"}: ${verdict(clear)}`,
        );
      }

      console.log("\n| window | detail | in the window | figure | story line | menu | |");
      console.log("| --- | --- | --- | --- | --- | --- | --- |");
      const figures = figureRects(scene);
      for (const window of [...snapshot.head.windows, ...INFO_WINDOWS]) {
        const { w, h } = parseViewport(window);
        const view = onBoard(w, h);
        const boxes = (kind: string): Rect[] =>
          snapshot.rows
            .filter((r) => r.scene === scene && r.window === window && r.kind === kind)
            .map((r) => onBoard(w, h, r.box));
        const sideways = snapshot.head.windows.includes(window);
        for (const { id } of details) {
          type Share = { seen: number; hit: number };
          const f = await ask<Share>("share", id, view, figures);
          const l = await ask<Share>("share", id, view, boxes("line"));
          const m = await ask<Share>("share", id, view, boxes("menu"));
          const cells = [window, id, percent(f.seen), percent(f.hit)];
          cells.push(...(sideways ? [percent(l.hit), percent(m.hit)] : ["-", "-"]));
          cells.push(sideways ? verdict(f.hit === 0 && l.hit === 0) : "info");
          console.log("| " + cells.join(" | ") + " |");
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log("\n" + (misses ? misses + " miss(es)" : "all ok"));
  return misses ? 1 : 0;
}

/** Shows the bright details in the pictures of a build: as files or as text in the scripts. */
function brighten(folder: string): number {
  if (resolve(folder).toLowerCase() === resolve(ROOT, "dist").toLowerCase())
    throw new Error("--dist wants a copy of the build, not dist itself");
  let groups = 0;
  for (const f of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
    if (!/\.(svg|js)$/.test(f)) continue;
    const before = readFileSync(join(folder, f), "utf8");
    const after = before.replace(
      /(id=(\\?["'])detail_(?:steady|bright)_\w+\2)\s+display=\2none\2/g,
      (_all, id: string) => {
        groups++;
        return id;
      },
    );
    if (after !== before) writeFileSync(join(folder, f), after);
  }
  console.log(groups + " hope detail groups shown in " + folder);
  return groups > 0 ? 0 : 1;
}

async function main(argv: string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["dist"]) return brighten(opts["dist"]);
  return check(listOpt(opts["scenes"], FILES), opts["base"] ?? "origin/develop");
}

// Runs only when executed directly, so the tests and tools can import this file.
const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(2);
    },
  );
}
