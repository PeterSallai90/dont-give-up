// Scene pixel diff (#79 AC 3; reused by #75, #76 and #90): each scene file against a base (a git
// ref or a file), rasterised in our own headless Edge (tools/art/browser.ts) at the screen picture
// of each viewport and at the texture size the game draws for it. Reports the differing pixels of
// the whole picture and of one box per protected id, and writes before | after | marked PNGs.
// Manual tool, not part of npm run check; the pure parts are in scene-metrics.ts.
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ArtBrowser } from "./browser";
import { groupBox, svgDataUri } from "./lib";
import {
  boxToPixels,
  countInRect,
  diffMask,
  encodePng,
  framesFor,
  listOpt,
  markDiff,
  numberOpt,
  parseCli,
  parseViewport,
  sceneIds,
  shrink,
  sideBySide,
  type Frame,
  type Rgba,
} from "./scene-metrics";

const USAGE = [
  "npx tsx tools/art/scene-diff.ts [--scenes a,b] [--base <ref>] [--new worktree|<ref>]",
  "  [--views 360x640@2,412x915@2] [--ids id,id] [--pad 6] [--dir src/assets/scenes]",
  "  [--out previews/scene-diff] [--json <file>] [--strict]",
].join("\n");

export const DIFF_DEFAULTS = {
  scenes: ["cart_camp", "wood_path", "wood_clearing"],
  base: "origin/develop",
  next: "worktree",
  views: ["360x640@2", "412x915@2"],
  dir: "src/assets/scenes",
  out: "previews/scene-diff",
  pad: 6,
};

/** The text of a file at a git ref ("worktree": the file on disk). */
async function fileAt(ref: string, path: string): Promise<string> {
  if (ref === "worktree") return readFile(path, "utf8");
  const r = spawnSync("git", ["show", ref + ":" + path.replace(/\\/g, "/")], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error("git show " + ref + ":" + path + " failed: " + r.stderr);
  return r.stdout;
}

/** Pulls a large typed array from the page in base64 chunks. */
async function pull(b: ArtBrowser, expr: string, bytes: number): Promise<Uint8Array> {
  const out = new Uint8Array(bytes);
  const step = 6 * 1024 * 1024;
  for (let at = 0; at < bytes; at += step) {
    const b64 = await b.evaluate<string>(
      "(() => { const d = " +
        expr +
        ".subarray(" +
        at +
        ", " +
        Math.min(bytes, at + step) +
        ");" +
        " let s = ''; for (let i = 0; i < d.length; i += 0x8000)" +
        " s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s); })()",
    );
    out.set(Buffer.from(b64, "base64"), at);
  }
  return out;
}

/** Both pictures of one frame, rendered from the images loaded as window.__A and window.__B. */
async function renderPair(b: ArtBrowser, f: Frame): Promise<[Rgba, Rgba]> {
  await b.evaluate<number>(
    "(() => { const f = " +
      JSON.stringify(f) +
      "; const px = (img) => {" +
      " const c = document.createElement('canvas'); c.width = f.W; c.height = f.H;" +
      " const g = c.getContext('2d', { willReadFrequently: true });" +
      " g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';" +
      " g.drawImage(img, f.x, f.y, 1600 * f.scale, 1200 * f.scale);" +
      " return g.getImageData(0, 0, f.W, f.H).data; };" +
      " window.__pa = px(window.__A); window.__pb = px(window.__B); return 0; })()",
  );
  const n = f.W * f.H * 4;
  const a = await pull(b, "window.__pa", n);
  const c = await pull(b, "window.__pb", n);
  return [
    { w: f.W, h: f.H, data: a },
    { w: f.W, h: f.H, data: c },
  ];
}

export type FrameResult = {
  frame: string;
  size: string;
  differing: number;
  total: number;
  maxChannel: number;
  boxes: Record<string, { differing: number; of: number } | null>;
};

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["help"]) {
    console.log(USAGE);
    return 0;
  }
  const scenes = listOpt(opts["scenes"], DIFF_DEFAULTS.scenes);
  const base = opts["base"] ?? DIFF_DEFAULTS.base;
  const next = opts["new"] ?? DIFF_DEFAULTS.next;
  const views = listOpt(opts["views"], DIFF_DEFAULTS.views).map(parseViewport);
  const dir = opts["dir"] ?? DIFF_DEFAULTS.dir;
  const out = opts["out"] ?? DIFF_DEFAULTS.out;
  const pad = numberOpt(opts["pad"], DIFF_DEFAULTS.pad, "pad");
  const frames = framesFor(views);
  await mkdir(out, { recursive: true });
  const result: Record<string, FrameResult[]> = {};
  const browser = await ArtBrowser.launch();
  let differing = 0;
  try {
    await browser.load("<!doctype html><body></body>", 800, 600, 1);
    for (const scene of scenes) {
      const path = join(dir, scene + ".svg");
      const [a, b] = await Promise.all([fileAt(base, path), fileAt(next, path)]);
      const ids = listOpt(opts["ids"], sceneIds(a)).filter((id) => sceneIds(a).includes(id));
      const boxes = new Map(ids.map((id) => [id, groupBox(a, id)] as const));
      await browser.evaluate<number>(
        "(async () => { const load = async (u) => { const i = new Image(); i.src = u;" +
          " await i.decode(); return i; }; window.__A = await load(" +
          JSON.stringify(svgDataUri(a)) +
          "); window.__B = await load(" +
          JSON.stringify(svgDataUri(b)) +
          "); return 0; })()",
      );
      result[scene] = [];
      for (const f of frames) {
        const [pa, pb] = await renderPair(browser, f);
        const d = diffMask(pa, pb);
        differing += d.count;
        const boxResult: FrameResult["boxes"] = {};
        for (const [id, box] of boxes) {
          const r = box ? boxToPixels(box, f, pad) : null;
          boxResult[id] = r
            ? { differing: countInRect(d.mask, f.W, r), of: (r.x1 - r.x0) * (r.y1 - r.y0) }
            : null;
        }
        result[scene].push({
          frame: f.tag,
          size: f.W + "x" + f.H,
          differing: d.count,
          total: f.W * f.H,
          maxChannel: d.max,
          boxes: boxResult,
        });
        const board = f.tag.startsWith("board-");
        const strip = sideBySide([pa, pb, markDiff(pb, d.mask, board ? 2 : 1)]);
        const name = scene + "-" + f.tag + "-before-after-diff.png";
        await writeFile(join(out, name), encodePng(board ? shrink(strip, 2) : strip));
        if (board && d.count > 0) {
          const full = scene + "-" + f.tag + "-diff-full.png";
          await writeFile(join(out, full), encodePng(markDiff(pb, d.mask, 0)));
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log("base " + base + " | new " + next + " | PNGs in " + out);
  for (const [scene, rows] of Object.entries(result))
    for (const r of rows) {
      const hit = Object.entries(r.boxes)
        .filter(([, v]) => v && v.differing > 0)
        .map(([id, v]) => id + " " + (v?.differing ?? 0));
      console.log(
        [
          scene,
          r.frame,
          r.size,
          r.differing + " of " + r.total + " px differ",
          "max channel " + r.maxChannel,
          "boxes " +
            Object.keys(r.boxes).length +
            (hit.length ? ": " + hit.join(", ") : ", none differ"),
        ].join(" | "),
      );
    }
  if (opts["json"]) await writeFile(opts["json"], JSON.stringify({ base, next, result }, null, 2));
  return opts["strict"] && differing > 0 ? 1 : 0;
}

// Runs only when executed directly, so the tests can import this file without side effects.
const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      console.error(USAGE);
      process.exit(2);
    },
  );
}
