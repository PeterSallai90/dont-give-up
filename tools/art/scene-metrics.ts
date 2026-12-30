// Pure logic of the scene gate tools (#79; reused by #75, #76, #90 and #107): scene-diff.ts (pixel
// diff of a scene file against a base) and scene-measure.ts (decode and drawImage timing of scenes
// and character files).
// No browser, no file system, no process: everything here is unit-tested in Node.
import { deflateSync, crc32 } from "node:zlib";
import { coverFit } from "../../src/game/scene-fit";
import type { Box } from "./lib";

// ---- command line

/** Parsed `--name value` options (a bare flag is "true") and the positional arguments. */
export type CliArgs = { opts: Record<string, string>; rest: string[] };

/** Splits argv into `--name value` / `--name=value` options and positional arguments. */
export function parseCli(argv: readonly string[]): CliArgs {
  const opts: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (!a.startsWith("--")) {
      rest.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    if (eq > 0) {
      opts[a.slice(2, eq)] = a.slice(eq + 1);
      continue;
    }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      opts[a.slice(2)] = next;
      i++;
    } else opts[a.slice(2)] = "true";
  }
  return { opts, rest };
}

/** A comma-separated list option, empty entries dropped; `fallback` when the option is missing. */
export function listOpt(value: string | undefined, fallback: readonly string[]): string[] {
  if (value === undefined) return [...fallback];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** A positive number option; `fallback` when missing; throws on anything else. */
export function numberOpt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("--" + name + " needs a positive number");
  return n;
}

// ---- viewports and the scene texture

/** A phone viewport in CSS px and its device pixel ratio, for example 360x640@2. */
export type Viewport = { w: number; h: number; dpr: number; tag: string };

/** "360x640@2", "360x640@2x" or "360x640" (dpr 1). Throws on another form. */
export function parseViewport(s: string): Viewport {
  const m = /^(\d+)x(\d+)(?:@(\d+(?:\.\d+)?)x?)?$/.exec(s.trim());
  if (!m) throw new Error("viewport must look like 360x640@2, got " + JSON.stringify(s));
  const w = Number(m[1]);
  const h = Number(m[2]);
  const dpr = m[3] === undefined ? 1 : Number(m[3]);
  if (w <= 0 || h <= 0 || dpr <= 0) throw new Error("viewport sizes must be positive: " + s);
  return { w, h, dpr, tag: w + "x" + h + "@" + dpr + "x" };
}

/**
 * The scene texture resolution the game picks for a viewport (src/render/scene-layer.ts): the
 * cover-fit scale times the device pixel ratio, rounded up to a quarter, at most 2.
 */
export function textureResolution(v: Viewport): number {
  return Math.min(2, Math.ceil(coverFit(v.w, v.h).scale * v.dpr * 4) / 4);
}

/** A raster frame: the canvas size in device px and where the board is drawn in it. */
export type Frame = { tag: string; W: number; H: number; scale: number; x: number; y: number };

/** The screen picture of a viewport: the board cover-fitted and centred, in device px. */
export function screenFrame(v: Viewport): Frame {
  const f = coverFit(v.w, v.h);
  return {
    tag: v.tag,
    W: Math.round(v.w * v.dpr),
    H: Math.round(v.h * v.dpr),
    scale: f.scale * v.dpr,
    x: f.x * v.dpr,
    y: f.y * v.dpr,
  };
}

/** The whole board at the texture resolution the game rasterises for a viewport. */
export function boardFrame(v: Viewport, board = { w: 1600, h: 1200 }): Frame {
  const r = textureResolution(v);
  return {
    tag: "board-r" + r,
    W: Math.ceil(board.w * r),
    H: Math.ceil(board.h * r),
    scale: r,
    x: 0,
    y: 0,
  };
}

/** Frames for a list of viewports: each screen frame, then each distinct board frame. */
export function framesFor(views: readonly Viewport[]): Frame[] {
  const boards = new Map<string, Frame>();
  for (const v of views) {
    const b = boardFrame(v);
    if (!boards.has(b.tag)) boards.set(b.tag, b);
  }
  return [...views.map(screenFrame), ...boards.values()];
}

// ---- pixel diff

/** RGBA pixels, row by row. */
export type Rgba = { w: number; h: number; data: Uint8Array | Uint8ClampedArray };

/** Pixel rectangle, x1 and y1 exclusive. */
export type PxRect = { x0: number; y0: number; x1: number; y1: number };

/**
 * Per pixel, whether any channel (alpha included) differs; the count of differing pixels and the
 * largest channel difference. Throws when the sizes differ.
 */
export function diffMask(a: Rgba, b: Rgba): { mask: Uint8Array; count: number; max: number } {
  if (a.w !== b.w || a.h !== b.h || a.data.length !== b.data.length)
    throw new Error("diffMask: sizes differ");
  if (a.data.length !== a.w * a.h * 4) throw new Error("diffMask: data is not w*h*4 bytes");
  const mask = new Uint8Array(a.w * a.h);
  let count = 0;
  let max = 0;
  for (let k = 0, i = 0; k < mask.length; k++, i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c++) {
      d = Math.max(d, Math.abs((a.data[i + c] ?? 0) - (b.data[i + c] ?? 0)));
    }
    if (d > 0) {
      mask[k] = 1;
      count++;
      if (d > max) max = d;
    }
  }
  return { mask, count, max };
}

/**
 * The pixel rectangle of a board box (board units) in a frame: padded by pad units, scaled and
 * moved like the board, widened to whole pixels and clamped to the frame. Null when nothing is
 * left.
 */
export function boxToPixels(box: Box, frame: Frame, pad = 0): PxRect | null {
  const x0 = Math.max(0, Math.floor(frame.x + (box.x0 - pad) * frame.scale));
  const y0 = Math.max(0, Math.floor(frame.y + (box.y0 - pad) * frame.scale));
  const x1 = Math.min(frame.W, Math.ceil(frame.x + (box.x1 + pad) * frame.scale));
  const y1 = Math.min(frame.H, Math.ceil(frame.y + (box.y1 + pad) * frame.scale));
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** The number of set mask pixels inside a rectangle (the mask is w pixels wide). */
export function countInRect(mask: Uint8Array, w: number, r: PxRect): number {
  let n = 0;
  for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) n += mask[y * w + x] ?? 0;
  return n;
}

/** The picture dimmed to grey with every differing pixel (grown by grow px) in magenta. */
export function markDiff(img: Rgba, mask: Uint8Array, grow = 1): Rgba {
  const { w, h } = img;
  const out = new Uint8Array(w * h * 4);
  for (let k = 0, i = 0; k < w * h; k++, i += 4) {
    const r = img.data[i] ?? 0;
    const g = img.data[i + 1] ?? 0;
    const b = img.data[i + 2] ?? 0;
    const grey = Math.round((r * 0.3 + g * 0.59 + b * 0.11) * 0.35);
    out[i] = out[i + 1] = out[i + 2] = grey;
    out[i + 3] = 255;
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -grow; dy <= grow; dy++)
        for (let dx = -grow; dx <= grow; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4;
          out[j] = 255;
          out[j + 1] = 0;
          out[j + 2] = 255;
        }
    }
  return { w, h, data: out };
}

/** Pictures of one height side by side, gap px of the RGBA fill between them. */
export function sideBySide(
  imgs: readonly Rgba[],
  gap = 12,
  fill: readonly [number, number, number, number] = [255, 0, 255, 255],
): Rgba {
  const h = imgs[0]?.h ?? 0;
  if (imgs.some((m) => m.h !== h)) throw new Error("sideBySide: heights differ");
  const w = imgs.reduce((s, m) => s + m.w, 0) + gap * Math.max(0, imgs.length - 1);
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  let left = 0;
  for (const m of imgs) {
    for (let y = 0; y < h; y++) {
      data.set(m.data.subarray(y * m.w * 4, (y + 1) * m.w * 4), (y * w + left) * 4);
    }
    left += m.w + gap;
  }
  return { w, h, data };
}

/** Every step-th pixel in both directions (nearest neighbour, for small preview strips). */
export function shrink(img: Rgba, step: number): Rgba {
  if (step <= 1) return img;
  const w = Math.ceil(img.w / step);
  const h = Math.ceil(img.h / step);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (y * step * img.w + x * step) * 4;
      data.set(img.data.subarray(s, s + 4), (y * w + x) * 4);
    }
  return { w, h, data };
}

/** An RGBA PNG (8 bit, no row filter, zlib level 9). */
export function encodePng(img: Rgba): Buffer {
  const chunk = (type: string, body: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, "ascii"), body]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(tb) >>> 0);
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0);
  ihdr.writeUInt32BE(img.h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) {
    raw.set(img.data.subarray(y * img.w * 4, (y + 1) * img.w * 4), y * (img.w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The ids of a scene file outside <defs>, in document order (the default protected boxes). */
export function sceneIds(svg: string): string[] {
  const body = svg.replace(/<defs>[\s\S]*?<\/defs>/g, "");
  return [...body.matchAll(/<[a-zA-Z]+\b[^>]*?\sid="([^"]+)"/g)].map((m) => m[1] ?? "");
}

// ---- timing

export type Spread = { n: number; min: number; median: number; max: number };

/** min, median (mean of the middle two for an even count) and max. Throws on an empty list. */
export function spread(values: readonly number[]): Spread {
  if (values.length === 0) throw new Error("spread of no values");
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const median = s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
  return { n: s.length, min: s[0] ?? 0, median, max: s[s.length - 1] ?? 0 };
}

/**
 * The scene name of a scene SVG from its leading comment ("<!-- cart_camp: ..."; a language
 * suffix such as ".hu" is kept), or null.
 */
export function sceneNameOf(svgHead: string): string | null {
  const named = /<!--\s*([a-z_]+(?:\.[a-z]{2})?):/.exec(svgHead)?.[1];
  if (named !== undefined) return named;
  // An intro beat (#19) has no name comment: its root id is the name.
  return /<svg\b[^>]*\sid="(beat_[1-5])"/.exec(svgHead)?.[1] ?? null;
}

/**
 * The scene name, or the cast id of a character file: the standing figures open with
 * "<!-- Mira (mira), base pose", a pose file with "<!-- family_huddle: ..." (#107). Or null.
 */
export function assetNameOf(svgHead: string): string | null {
  return sceneNameOf(svgHead) ?? /<!--\s*[A-Z][a-z]+ \(([a-z_]+)\)/.exec(svgHead)?.[1] ?? null;
}

/** --pick: which story option the walk takes; first by default, throws on another word. */
export function parsePick(value: string | undefined): "first" | "last" {
  if (value === undefined || value === "first") return "first";
  if (value === "last") return "last";
  throw new Error("--pick needs first or last, got " + JSON.stringify(value));
}

/**
 * --choose: the option of a menu that the walk takes: the first whose label holds one of the texts,
 * else the first or last (--pick). scene-measure.ts puts this function into the page as text, so it
 * uses nothing from outside.
 */
export function pickOption(
  labels: readonly string[],
  pick: "first" | "last",
  choose: readonly string[],
): number {
  const at = labels.findIndex((label) => choose.some((text) => label.includes(text)));
  if (at >= 0) return at;
  return pick === "last" ? labels.length - 1 : 0;
}

/** True when the wanted pictures were shown in this order, others in between allowed (#107). */
export function visited(shown: readonly string[], wanted: readonly string[]): boolean {
  let at = 0;
  for (const s of shown) if (at < wanted.length && s === wanted[at]) at++;
  return at === wanted.length;
}

/**
 * True when a URL path is a built scene file of one of the scenes (#90, --fail): /assets/<scene>-
 * <hash>.svg or /assets/<scene>.<lang>-<hash>.svg. The name must match whole.
 */
export function isSceneAsset(pathname: string, scenes: readonly string[]): boolean {
  const m = /^\/assets\/([a-z0-9_]+?)(?:\.[a-z]{2})?-[\w-]+\.svg$/.exec(pathname);
  return m !== null && scenes.includes(m[1] ?? "");
}

/** Which part of a picture loaded in parts a sample is (read from data-part, #93). */
export type PartMark = { part: number; of: number };

/** One scene load seen in the game: decode and drawImage in ms, the load window, its task. */
export type LoadSample = {
  run: number;
  build: string;
  name: string;
  decode: number;
  draw: number;
  t0: number;
  end: number;
  /** The whole load task (ms) when it was a long task (50 ms or more), else null. */
  task: number | null;
  /** Set when the file was loaded in parts (#93); a whole file has none. */
  part?: PartMark;
  /** Page ms when the game asked for the file (the fetch), when the hook saw it (#93). */
  request?: number;
};

/** The part mark on the root tag of a picture text (its head is enough), or null. */
export function partOf(head: string): PartMark | null {
  const root = /<svg\b[^>]*>/u.exec(head)?.[0] ?? "";
  const m = /\sdata-part="(\d+)\/(\d+)"/u.exec(root);
  return m ? { part: Number(m[1]), of: Number(m[2]) } : null;
}

/** The longest long task (ms) that overlaps [t0, end], or null when none did (under 50 ms). */
export function taskOf(
  longtasks: readonly (readonly [number, number])[],
  t0: number,
  end: number,
): number | null {
  let best: number | null = null;
  for (const [start, dur] of longtasks) {
    if (start <= end && start + dur >= t0) best = Math.max(best ?? 0, dur);
  }
  return best;
}

/** One load of a file: its parts in order (a whole file is one part). */
export type Load = {
  build: string;
  name: string;
  run: number;
  parts: LoadSample[];
  /** False when a part is missing (the walk ended or the load failed between the parts). */
  complete: boolean;
  /** From the start of the first part to the end of the last drawImage. */
  t0: number;
  end: number;
};

function loadOf(s: LoadSample): Load {
  return {
    build: s.build,
    name: s.name,
    run: s.run,
    parts: [s],
    complete: s.part === undefined || s.part.of === 1,
    t0: s.t0,
    end: s.end,
  };
}

/**
 * Joins the samples of the parts of one load (#93). Part 1 starts a load, part 2 joins the open
 * load of the same file in the same walk; another file in between does not matter. The loads are
 * in the order of their first sample.
 */
export function loadsOf(samples: readonly LoadSample[]): Load[] {
  const out: Load[] = [];
  const open = new Map<string, Load>();
  for (const s of samples) {
    const key = JSON.stringify([s.build, s.run, s.name]);
    const mine = open.get(key);
    const joins =
      s.part !== undefined &&
      s.part.part > 1 &&
      mine !== undefined &&
      mine.parts.every((p) => p.part?.part !== s.part?.part);
    if (!joins || mine === undefined) {
      const l = loadOf(s);
      out.push(l);
      if (s.part !== undefined) open.set(key, l);
      continue;
    }
    mine.parts.push(s);
    mine.t0 = Math.min(mine.t0, s.t0);
    mine.end = Math.max(mine.end, s.end);
    mine.complete = mine.parts.length === s.part?.of;
  }
  return out;
}

/**
 * The time of each part of a load that D36 counts: a whole file is its decode plus its drawImage;
 * of a picture in parts, part 1 is its decode, the last part is its decode plus every drawImage of
 * the load, because both are drawn in the task of the last part (#93).
 */
export function partTotals(load: Load): number[] {
  const draws = load.parts.reduce((n, p) => n + p.draw, 0);
  return load.parts.map((p) => {
    if (p.part === undefined) return p.decode + p.draw;
    return p.part.part === p.part.of && p.part.of > 1 ? p.decode + draws : p.decode;
  });
}

/** The name of a part row in the tables: "wood_path 1/2"; a whole file has its own name. */
export const partName = (s: LoadSample): string =>
  s.part === undefined ? s.name : s.name + " " + s.part.part + "/" + s.part.of;

/** Per build and scene (and part): decode, decode plus drawImage and the whole task. */
export type SceneStats = {
  build: string;
  name: string;
  runs: number;
  decode: Spread;
  decodeDraw: Spread;
  /** Whole load task: runs with a long task (50 ms or more) and the longest; null when none. */
  task: { over50: number; max: number | null };
};

/**
 * Groups samples by build and scene (a picture in parts: by part) and gives the spreads; only the
 * first load of a scene in each run counts (a later load of the same scene hits a cache).
 */
export function sceneStats(samples: readonly LoadSample[]): SceneStats[] {
  const first = new Map<string, Load>();
  for (const l of loadsOf(samples)) {
    const k = JSON.stringify([l.build, l.name, l.run]);
    if (!first.has(k)) first.set(k, l);
  }
  type Row = { s: LoadSample; total: number };
  const groups = new Map<string, Row[]>();
  for (const l of first.values()) {
    const totals = partTotals(l);
    l.parts.forEach((s, i) => {
      const k = JSON.stringify([s.build, partName(s)]);
      groups.set(k, [...(groups.get(k) ?? []), { s, total: totals[i] ?? 0 }]);
    });
  }
  return [...groups.values()].map((g) => {
    const tasks = g.map((r) => r.s.task).filter((t): t is number => t !== null);
    return {
      build: g[0]?.s.build ?? "",
      name: g[0] ? partName(g[0].s) : "",
      runs: g.length,
      decode: spread(g.map((r) => r.s.decode)),
      decodeDraw: spread(g.map((r) => r.total)),
      task: { over50: tasks.length, max: tasks.length ? Math.max(...tasks) : null },
    };
  });
}

/** A per-scene budget; SCENE_BUDGET is #79's (AC 1 and 2), #75, #76 and #90 can pass their own. */
export type Budget = { decodeMedian: number; decodeMax: number; decodeDrawMax: number };
export const SCENE_BUDGET: Budget = { decodeMedian: 40, decodeMax: 45, decodeDrawMax: 50 };

/**
 * Whether one scene meets the budget: decode median under decodeMedian and no run over
 * decodeMax; decode plus drawImage under decodeDrawMax in every run.
 */
export function meetsBudget(
  s: SceneStats,
  b: Budget = SCENE_BUDGET,
): { decode: boolean; decodeDraw: boolean } {
  return {
    decode: s.decode.median < b.decodeMedian && s.decode.max <= b.decodeMax,
    decodeDraw: s.decodeDraw.max < b.decodeDrawMax,
  };
}

/** Milliseconds with one decimal. */
export const ms1 = (v: number): string => (Math.round(v * 10) / 10).toFixed(1);
const triple = (s: Spread): string => ms1(s.min) + " / " + ms1(s.median) + " / " + ms1(s.max);

/**
 * The Markdown table of the stats: scenes in the given order (others after, by name), each
 * scene's builds by name.
 */
export function statsTable(
  stats: readonly SceneStats[],
  order: readonly string[] = [],
  b: Budget = SCENE_BUDGET,
): string {
  const rank = (n: string): number => (order.includes(n) ? order.indexOf(n) : order.length);
  const rows = [...stats].sort(
    (x, y) =>
      rank(x.name) - rank(y.name) || x.name.localeCompare(y.name) || x.build.localeCompare(y.build),
  );
  const head = [
    "| scene | build | runs | decode min / median / max (ms) " +
      "| decode + drawImage min / median / max (ms) | whole task: runs at 50 ms or more, max " +
      "| budget |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  const lines = rows.map((s) => {
    const ok = meetsBudget(s, b);
    const task = s.task.max === null ? "0, -" : s.task.over50 + ", " + ms1(s.task.max);
    const verdict =
      (ok.decode ? "decode ok" : "decode over") +
      ", " +
      (ok.decodeDraw ? "decode + drawImage ok" : "decode + drawImage over");
    const cells = [s.name, s.build, s.runs, triple(s.decode), triple(s.decodeDraw), task, verdict];
    return "| " + cells.join(" | ") + " |";
  });
  return [...head, ...lines].join("\n");
}

/**
 * Share of busy CPU time between two os.cpus() samples, 0 to 1 (the quiet-machine check of the
 * measurement method wants under 0.15).
 */
export function cpuBusyShare(
  before: readonly { times: Record<string, number> }[],
  after: readonly { times: Record<string, number> }[],
): number {
  let busy = 0;
  let all = 0;
  after.forEach((c, i) => {
    const b = before[i];
    if (!b) return;
    for (const [k, v] of Object.entries(c.times)) {
      const d = v - (b.times[k] ?? 0);
      all += d;
      if (k !== "idle") busy += d;
    }
  });
  return all > 0 ? busy / all : 0;
}

// ---- loads per file and the character budget (#107 AC 9)

/** How often a file was decoded in one walk, over the runs of a build, and its slowest load. */
export type LoadCount = { build: string; name: string; perRun: Spread; slowest: number };

/**
 * Every load counts here, not only the first of a run. runs: the number of walks per build; a walk
 * without the file counts as 0.
 */
export function loadCounts(
  samples: readonly LoadSample[],
  runs: Readonly<Record<string, number>>,
): LoadCount[] {
  const groups = new Map<string, Load[]>();
  for (const l of loadsOf(samples)) {
    const k = JSON.stringify([l.build, l.name]);
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  return [...groups.values()].map((g) => {
    const perRun = new Map<number, number>();
    for (const l of g) perRun.set(l.run, (perRun.get(l.run) ?? 0) + 1);
    const build = g[0]?.build ?? "";
    const none = Math.max(0, (runs[build] ?? 0) - perRun.size);
    return {
      build,
      name: g[0]?.name ?? "",
      perRun: spread([...perRun.values(), ...Array.from({ length: none }, () => 0)]),
      slowest: Math.max(...g.flatMap((l) => partTotals(l))),
    };
  });
}

/** The Markdown table of the load counts, by name and then by build. */
export function countsTable(counts: readonly LoadCount[]): string {
  const rows = [...counts].sort(
    (x, y) => x.name.localeCompare(y.name) || x.build.localeCompare(y.build),
  );
  return [
    "| file | build | decodes per walk min / median / max | slowest decode + drawImage (ms) |",
    "| --- | --- | --- | --- |",
    ...rows.map((c) => {
      const n = [c.perRun.min, c.perRun.median, c.perRun.max].join(" / ");
      return "| " + [c.name, c.build, n, ms1(c.slowest)].join(" | ") + " |";
    }),
  ].join("\n");
}

/** #107 AC 9 (D36): decode plus drawImage, the median under 40 ms and every run under 50 ms. */
export const FIGURE_BUDGET = { median: 40, max: 50 };

/** Whether one character file in one look meets the budget. */
export function meetsFigureBudget(total: Spread, b = FIGURE_BUDGET): boolean {
  return total.median < b.median && total.max < b.max;
}

/** The Markdown table of --file: one row per file and look (the look is the build of a sample). */
export function figureTable(samples: readonly LoadSample[]): string {
  const rows = sceneStats(samples).map((s) => {
    const mine = samples.filter((x) => x.name === s.name && x.build === s.build);
    const each = mine.map((x) => ms1(x.decode + x.draw)).join(", ");
    const verdict = meetsFigureBudget(s.decodeDraw) ? "ok" : "OVER";
    const cells = [s.name, s.build, triple(s.decode), triple(s.decodeDraw), each, verdict];
    return "| " + cells.join(" | ") + " |";
  });
  return [
    "| file | look | decode min / median / max (ms) | decode + drawImage min / median / max (ms) " +
      "| each run (ms) | budget |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

// ---- the counting rule, the control run and the verdict (#93, #90)

/** One reading of the whole-machine CPU between two moments in page ms; busy in percent. */
export type CpuSample = { from: number; to: number; busy: number };

/** Samples needed in each one-second window round a load, and the longest gap between them. */
export const WINDOW_MS = 1000;
export const MIN_WINDOW_SAMPLES = 4;
export const MAX_GAP_MS = 300;

function windowReasons(
  label: string,
  from: number,
  to: number,
  cpu: readonly CpuSample[],
  limit: number,
): string[] {
  const own = cpu.filter((s) => s.from >= from && s.to <= to).sort((x, y) => x.from - y.from);
  const out: string[] = [];
  if (own.length < MIN_WINDOW_SAMPLES) {
    out.push(
      own.length +
        " sample" +
        (own.length === 1 ? "" : "s") +
        " " +
        label +
        " the load, need " +
        MIN_WINDOW_SAMPLES,
    );
  }
  let at = from;
  let gap = 0;
  for (const s of own) {
    gap = Math.max(gap, s.from - at);
    at = Math.max(at, s.to);
  }
  gap = Math.max(gap, to - at);
  if (own.length > 0 && gap > MAX_GAP_MS) out.push("gap of " + Math.round(gap) + " ms " + label);
  const hot = own.filter((s) => s.busy >= limit).map((s) => s.busy);
  if (hot.length > 0) {
    out.push("CPU " + Math.max(...hot) + " % " + label + " the load (limit " + limit + " %)");
  }
  return out;
}

/**
 * The counting rule: a load counts when, in the second before its start and the second after its
 * end, there are at least 4 samples that lie fully inside, no gap over 300 ms and every sample
 * under the limit (percent). The tool decides; the reasons say why not.
 */
export function loadCounted(
  window: { t0: number; end: number },
  cpu: readonly CpuSample[],
  limit = 30,
): { counted: boolean; reasons: string[] } {
  const reasons = [
    ...windowReasons("before", window.t0 - WINDOW_MS, window.t0, cpu, limit),
    ...windowReasons("after", window.end, window.end + WINDOW_MS, cpu, limit),
  ];
  return { counted: reasons.length === 0, reasons };
}

/** The control scene's decode plus drawImage median must lie in this band (ms), ends included. */
export const CONTROL_BAND = { min: 28, max: 35 };

export const inControlBand = (median: number): boolean =>
  median >= CONTROL_BAND.min && median <= CONTROL_BAND.max;

/** The throttle to try next, in half steps: up when the control is too fast; null when in band. */
export function nextThrottle(throttle: number, median: number): number | null {
  if (inControlBand(median)) return null;
  return median < CONTROL_BAND.min ? throttle + 0.5 : Math.max(0.5, throttle - 0.5);
}

export type ControlVerdict = {
  valid: boolean;
  medians: { before: number | null; after: number | null };
  reasons: string[];
  next: number | null;
};

/** Whether a set is valid: enough counted control loads before and after, both medians in band. */
export function controlVerdict(c: {
  before: readonly number[];
  after: readonly number[];
  throttle: number;
  need?: number;
}): ControlVerdict {
  const need = c.need ?? 9;
  const med = (v: readonly number[]): number | null => (v.length ? spread(v).median : null);
  const medians = { before: med(c.before), after: med(c.after) };
  const reasons: string[] = [];
  for (const [label, list] of [
    ["before", c.before],
    ["after", c.after],
  ] as const) {
    if (list.length < need) {
      reasons.push("only " + list.length + " counted control loads " + label + ", need " + need);
    }
  }
  if (reasons.length > 0) return { valid: false, medians, reasons, next: null };
  const centre = (CONTROL_BAND.min + CONTROL_BAND.max) / 2;
  const off = [medians.before, medians.after].filter(
    (v): v is number => v !== null && !inControlBand(v),
  );
  for (const [label, v] of [
    ["before", medians.before],
    ["after", medians.after],
  ] as const) {
    if (v !== null && !inControlBand(v)) {
      reasons.push("control median " + label + " is " + ms1(v) + " ms, the band is 28 to 35");
    }
  }
  const far = [...off].sort((x, y) => Math.abs(y - centre) - Math.abs(x - centre))[0];
  return {
    valid: off.length === 0,
    medians,
    reasons,
    next: far === undefined ? null : nextThrottle(c.throttle, far),
  };
}

/** The exit code: 0 passed, 1 a criterion failed, 3 an invalid set (wins over a failure). */
export function exitCodeOf(r: { invalid: boolean; failed: boolean }): 0 | 1 | 3 {
  if (r.invalid) return 3;
  return r.failed ? 1 : 0;
}

// ---- the set of a gate run, pooling and the final verdict (#93 review M1)

/** One load of a gate walk as the tool stores it in the JSON of a set. */
export type PoolLoad = {
  build: string;
  role: "control" | "gate";
  run: number;
  counted: boolean;
  samples: LoadSample[];
};

/** What a set was measured with; pooling needs all of it to agree. */
export type SetMeta = {
  target: string;
  view: string;
  lang: string;
  throttle: number;
  reference: boolean;
  limit: number;
  builds: { base: string; new: string };
  control: ControlVerdict | null;
};

export function makeSetMeta(m: SetMeta): SetMeta {
  return { ...m, builds: { ...m.builds } };
}

export type PoolSet = { id: string; meta: SetMeta; loads: PoolLoad[] };

/**
 * The counted gate loads of the earlier sets that fit the current one (same picture, view,
 * language, throttle, reference setting, count limit and builds, and a valid control unless it is
 * a reference run); the others are refused with a reason. The same id counts once; runs are made
 * unique.
 */
export function poolSets(
  current: SetMeta,
  sets: readonly PoolSet[],
): { loads: PoolLoad[]; refused: { id: string; reason: string }[] } {
  const loads: PoolLoad[] = [];
  const refused: { id: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const s of sets) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const m = s.meta;
    const why =
      m.reference !== current.reference
        ? "another reference setting"
        : !m.reference && (m.control === null || !m.control.valid)
          ? "its control run was missing or not valid"
          : m.target !== current.target
            ? "another picture (target)"
            : m.view !== current.view
              ? "another view"
              : m.lang !== current.lang
                ? "another language"
                : m.throttle !== current.throttle
                  ? "another throttle"
                  : m.limit !== current.limit
                    ? "another count limit"
                    : m.builds.base !== current.builds.base || m.builds.new !== current.builds.new
                      ? "another build"
                      : null;
    if (why !== null) {
      refused.push({ id: s.id, reason: s.id + ": " + why });
      continue;
    }
    const k = seen.size;
    for (const l of s.loads) {
      if (l.role !== "gate" || !l.counted) continue;
      const run = 100000 * k + l.run;
      loads.push({ ...l, run, samples: l.samples.map((x) => ({ ...x, run })) });
    }
  }
  return { loads, refused };
}

/** The final verdict of a gate set; loads are all counted gate loads (new, base and pooled). */
export function verdictOf(v: {
  target: string;
  need: number;
  reference: boolean;
  control: ControlVerdict | null;
  loads: readonly PoolLoad[];
  walks: number;
  maxWalks: number;
}): {
  passed: boolean;
  invalid: boolean;
  failed: boolean;
  code: 0 | 1 | 3;
  newCount: number;
  reasons: string[];
} {
  const mine = v.loads.filter((l) => l.role === "gate" && l.counted && l.build === "new");
  const reasons: string[] = [];
  let invalid = false;
  let failed = false;
  if (!v.reference) {
    if (v.control === null) {
      invalid = true;
      reasons.push("no control run");
    } else if (!v.control.valid) {
      invalid = true;
      reasons.push(...v.control.reasons.map((r) => "control: " + r));
    }
  }
  if (mine.length < v.need) {
    invalid = true;
    reasons.push(
      "only " +
        mine.length +
        " counted loads of the new build, need " +
        v.need +
        (v.walks >= v.maxWalks ? " (--max-walks " + v.maxWalks + " used up)" : ""),
    );
  }
  const rows = sceneStats(mine.flatMap((l) => l.samples)).filter((s) =>
    s.name.startsWith(v.target),
  );
  for (const n of [1, 2]) {
    if (mine.length > 0 && !rows.some((s) => s.name === v.target + " " + n + "/2")) {
      failed = true;
      reasons.push("the new build has no part " + n + "/2 rows: it did not load in two parts");
    }
  }
  for (const s of rows) {
    const ok = meetsBudget(s);
    if (!ok.decode || !ok.decodeDraw) {
      failed = true;
      reasons.push(s.name + " is over the limit");
    }
  }
  const code = exitCodeOf({ invalid, failed });
  return { passed: code === 0, invalid, failed, code, newCount: mine.length, reasons };
}

/** May another gate walk start while the walks of the closing control stay reserved. */
export function canWalkGate(w: {
  walks: number;
  maxWalks: number;
  controlLoads: number;
  reference: boolean;
}): boolean {
  const reserve = w.reference ? 0 : w.controlLoads;
  return w.walks + 1 + reserve <= w.maxWalks;
}

/** From the request of the file (else the start of part 1) to the end of the last drawImage. */
export function requestToDrawn(load: Load): number {
  const asked = load.parts.map((p) => p.request).filter((r): r is number => r !== undefined);
  return load.end - (asked.length ? Math.min(...asked) : load.t0);
}

// ---- the walks of the hope bands (#76 AC 30, --hope-sets) ---------------------------------------

/**
 * The compiled story with another start value of `hope`: the number before its global
 * declaration. count says how many places were found; the caller wants exactly one.
 */
export function forceHope(text: string, value: number): { text: string; count: number } {
  let count = 0;
  const out = text.replace(
    /\b\d+(?=,\{["'`]VAR=["'`]:["'`]hope["'`]\})/g,
    () => (count++, String(value)),
  );
  return { text: out, count };
}

/** The label of the story option that diverts to the target, read from the ink source. */
export function optionLabel(ink: string, target: string): string {
  const at = new RegExp(
    "^\\s*[*+][^\\[\\n]*\\[([^\\]\\n]*)\\]\\s*->\\s*" + target + "\\s*$",
    "m",
  ).exec(ink)?.[1];
  if (at === undefined) throw new Error("no option diverts to " + target);
  return at;
}

/**
 * The hope band of an SVG text that was decoded: the highest hope detail group it shows, low when
 * every group is hidden, null when it has none. The page gets this function as text, so it uses
 * nothing from outside.
 */
export function decodedBand(svg: string): "low" | "steady" | "bright" | null {
  const tags = svg.match(/<g\b[^>]*\bid="detail_(?:steady|bright)_[^"]*"[^>]*>/g);
  if (!tags) return null;
  const shown = tags.filter((t) => !/\sdisplay="none"/.test(t));
  if (shown.some((t) => t.includes('id="detail_bright_'))) return "bright";
  return shown.length ? "steady" : "low";
}

/**
 * One band per load, with the head of its picture: the parts of one load give the highest of
 * them. Pictures without hope details are left out.
 */
export function bandsOf(
  loads: readonly (readonly [string, "low" | "steady" | "bright" | null])[],
): [string, "low" | "steady" | "bright"][] {
  const rank = { low: 0, steady: 1, bright: 2 };
  const out: [string, "low" | "steady" | "bright"][] = [];
  let open: [string, "low" | "steady" | "bright"] | undefined;
  for (const [head, band] of loads) {
    const part = partOf(head);
    if (part === null || part.part === 1) open = undefined;
    if (band === null) continue;
    if (!open) out.push((open = [head, band]));
    else if (rank[band] > rank[open[1]]) open[1] = band;
  }
  return out;
}

/**
 * The patch groups an SVG text that was decoded shows (#89), null when it has no patch group. The
 * page gets this function as text, so it uses nothing from outside.
 */
export function decodedPatches(svg: string): string[] | null {
  const tags = svg.match(/<g\b[^>]*\bid="detail_patch_[^"]*"[^>]*>/g);
  if (!tags) return null;
  return tags
    .filter((t) => !/\sdisplay="none"/.test(t))
    .map((t) => /id="detail_patch_([^"]*)"/.exec(t)?.[1] ?? "?");
}

/** The same for the fire groups of the lit stove (#166); the page gets it as text too. */
export function decodedFires(svg: string): string[] | null {
  const tags = svg.match(/<g\b[^>]*\bid="detail_fire_[^"]*"[^>]*>/g);
  if (!tags) return null;
  return tags
    .filter((t) => !/\sdisplay="none"/.test(t))
    .map((t) => /id="detail_fire_([^"]*)"/.exec(t)?.[1] ?? "?");
}

/**
 * One entry per load with patch or fire groups, with the head of its picture: the parts of one load
 * give every group one of them shows.
 */
export function patchesOf(
  loads: readonly (readonly [string, readonly string[] | null])[],
): [string, string[]][] {
  const out: [string, string[]][] = [];
  let open: [string, string[]] | undefined;
  for (const [head, patches] of loads) {
    const part = partOf(head);
    if (part === null || part.part === 1) open = undefined;
    if (patches === null) continue;
    if (!open) out.push((open = [head, []]));
    for (const p of patches) if (!open[1].includes(p)) open[1].push(p);
  }
  return out;
}

/**
 * The longest frame interval (ms) that overlaps the window, 0 when none does. A frame is its time
 * stamp (its end) and its length.
 */
export function longestFrame(
  frames: readonly (readonly [number, number])[],
  from: number,
  to: number,
): number {
  return frames.reduce(
    (max, [end, length]) => (end > from && end - length < to ? Math.max(max, length) : max),
    0,
  );
}

/** The longest long task (ms) that overlaps the window, 0 when there is none. */
export function longestTask(
  longtasks: readonly (readonly [number, number])[],
  from: number,
  to: number,
): number {
  return longtasks.reduce(
    (max, [start, length]) => (start < to && start + length > from ? Math.max(max, length) : max),
    0,
  );
}
