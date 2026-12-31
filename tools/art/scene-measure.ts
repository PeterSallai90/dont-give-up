// Scene load timing in the game (#79 AC 1 and 2; reused by #75, #76 and #90): the production
// build of a base ref and of the new state, measured in one session. Each run is a fresh headless
// Edge of our own (tools/art/browser.ts, GPU route as in the game) that walks the story in the
// chosen language with reduced motion at a phone viewport under DevTools CPU throttle. Hooks on
// Image.decode and drawImage time each scene SVG; long tasks give the whole load task. Character
// files are counted in the walk too, and these loads decide (#107 AC 9, D58); --file measures one
// alone on a blank page, for information.
// Manual tool, not part of npm run check; the pure parts are in scene-metrics.ts.
import { spawn, spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { createHash } from "node:crypto";
import { cpus } from "node:os";
import { mkdir, mkdtemp, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isCastId } from "../../src/game/cast-tag";
import { BANDS, type Band } from "../../src/story/bands";
import { applyLook, dropHiddenLooks, LOOKS, type Look } from "../../src/game/character-look";
import { FIGURE_BOXES, PLACEMENTS, type Box } from "../../src/game/figure-placement";
import { ArtBrowser } from "./browser";
import {
  failed,
  runHopeSets,
  summaryOf,
  type GpuCounts,
  type GpuUse,
  type HopeRun,
  type HopeSet,
  type SetResult,
  type Verdict,
} from "./hope-gate";
import { figureBox, unionBox } from "./raster";
import { npmCommand, removeBuildDir } from "./temp-build";
import {
  SCENE_BUDGET,
  assetNameOf,
  countsTable,
  bandsOf,
  decodedBand,
  decodedFires,
  decodedPatches,
  forceHope,
  optionLabel,
  cpuBusyShare,
  figureTable,
  isSceneAsset,
  listOpt,
  canWalkGate,
  controlVerdict,
  diffMask,
  loadCounted,
  loadCounts,
  loadsOf,
  makeSetMeta,
  ms1,
  numberOpt,
  parseCli,
  parsePick,
  parseViewport,
  partOf,
  partTotals,
  patchesOf,
  pickOption,
  poolSets,
  requestToDrawn,
  sceneStats,
  statsTable,
  taskOf,
  verdictOf,
  visited,
  type ControlVerdict,
  type CpuSample,
  type Load,
  type LoadSample,
  type PartMark,
  type PoolLoad,
  type PoolSet,
  type SetMeta,
  type Viewport,
} from "./scene-metrics";

const USAGE = [
  "npx tsx tools/art/scene-measure.ts [--base <ref>] [--new worktree|<ref>]",
  "  [--base-dist <dir>] [--new-dist <dir>] [--scenes a,b] [--runs 5] [--throttle 4]",
  "  [--view 360x640@2] [--lang hu] [--step-ms 700] [--max-steps 200] [--max-load 15]",
  "  [--fail <scene,...>] [--pick first|last] [--choose <text,...>]",
  "  [--visits cabin,wood_path,cabin] [--json <file>]",
  "npx tsx tools/art/scene-measure.ts --gate <scene> --control cart_camp [--throttle 6]",
  "  [--need 18]",
  "  [--control-loads 9] [--count-limit 30] [--max-walks 80] [--reference] [--pool a.json,b.json]",
  "  [--view 360x640@2] [--lang hu] [--step-ms 700] [--base <ref>] [--new worktree|<ref>]",
  "  [--json f]",
  "npx tsx tools/art/scene-measure.ts --pixels <scene> [--views 360x640@2,1280x720@1]",
  "  [--base <ref>]",
  "  [--new worktree|<ref>] [--base-dist <dir>] [--new-dist <dir>] [--lang hu]",
  "npx tsx tools/art/scene-measure.ts --file <svg,...> [--look gaunt,worn,mended] [--scale 0.95]",
  "  [--runs 5] [--throttle 4] [--view 360x640@2] [--max-load 15] [--warm] [--json <file>]",
  "npx tsx tools/art/scene-measure.ts --hope-sets [--runs 5] [--throttle 4] [--view 360x640@2]",
  "  [--base <ref>] [--new worktree|<ref>] [--base-dist <dir>] [--new-dist <dir>] [--json <file>]",
  "npx tsx tools/art/scene-measure.ts --fire-sets [--only-set 1|2|3|4] [--runs 5] [--throttle 4]",
  "  [--view 360x640@2]",
  "  [--base <ref>] [--new worktree|<ref>] [--base-dist <dir>] [--new-dist <dir>] [--json <file>]",
  "npx tsx tools/art/scene-measure.ts --patch-sets [--only-set 1|2|3] [--runs 5] [--throttle 4]",
  "  [--view 360x640@2]",
  "  [--base <ref>] [--new worktree|<ref>] [--base-dist <dir>] [--new-dist <dir>] [--json <file>]",
].join("\n");

export const MEASURE_DEFAULTS = {
  base: "origin/develop",
  next: "worktree",
  scenes: ["cart_camp", "wood_path", "wood_clearing"],
  fail: [] as string[],
  runs: 5,
  throttle: 4,
  view: "360x640@2",
  lang: "hu",
  stepMs: 700,
  maxSteps: 200,
  maxLoad: 15,
  need: 18,
  controlLoads: 9,
  countLimit: 30,
  maxWalks: 80,
};

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function run(cmd: string, args: string[], cwd: string): void {
  const c = cmd === "npm" ? npmCommand() : { cmd, pre: [] };
  const r = spawnSync(c.cmd, [...c.pre, ...args], { cwd, stdio: "inherit" });
  if (r.status !== 0) throw new Error(cmd + " " + args.join(" ") + " failed in " + cwd);
}

/**
 * The production build of a ref: a clean git archive export in a temp dir (node_modules linked
 * from the repository), built with npm run build. "worktree" builds the repository itself.
 */
export async function buildOf(
  ref: string,
): Promise<{ dist: string; cleanup: () => Promise<void> }> {
  if (ref === "worktree") {
    run("npm", ["run", "build"], ROOT);
    return { dist: join(ROOT, "dist"), cleanup: async () => undefined };
  }
  const dir = await mkdtemp(join(tmpdir(), "dgu-measure-"));
  await new Promise<void>((ok, fail) => {
    const git = spawn("git", ["archive", "--format=tar", ref], { cwd: ROOT });
    const tar = spawn("tar", ["-x", "-C", dir], { stdio: ["pipe", "inherit", "inherit"] });
    git.stdout.pipe(tar.stdin);
    git.on("exit", (c) =>
      c === 0 ? undefined : fail(new Error("git archive " + ref + " failed")),
    );
    tar.on("exit", (c) => (c === 0 ? ok() : fail(new Error("tar failed"))));
  });
  await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"), "junction");
  run("npm", ["run", "build"], dir);
  const cleanup = async (): Promise<void> => {
    await removeBuildDir(dir).catch(() => undefined);
  };
  return { dist: join(dir, "dist"), cleanup };
}

const MIME: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
};

/**
 * A static server for one dist dir (unknown paths get index.html), on a free local port. Files of
 * the scenes in fail get 404 with an empty body, so the game takes its real fallback (#90).
 */
export async function serve(
  dist: string,
  fail: readonly string[] = [],
  rewrite?: (file: string, data: Buffer) => Buffer,
): Promise<Server> {
  const root = resolve(dist);
  const s = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    if (isSceneAsset(u.pathname, fail)) {
      res.writeHead(404);
      res.end();
      return;
    }
    let p = normalize(decodeURIComponent(u.pathname)).replace(/^[\\/]+/, "") || "index.html";
    let file = resolve(root, p);
    if (!file.startsWith(root + sep)) file = join(root, (p = "index.html"));
    readFile(file)
      .catch(() => readFile(join(root, (p = "index.html"))))
      .then(
        (data) => {
          res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
          res.end(rewrite ? rewrite(p, data) : data);
        },
        () => {
          res.writeHead(404);
          res.end();
        },
      );
  });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", () => r()));
  return s;
}

/**
 * tsx (esbuild keepNames) may wrap named functions in __name(); the page has no such helper, so
 * each script stringified from a function defines a no-op one first.
 */
const PAGE_SHIM = "var __name = (f) => f; ";

/**
 * Page hooks: every SVG picture that is drawn into a canvas, and the long tasks. The load starts
 * at decode() (the backdrops) or, for a picture that waits for its load event (the figures,
 * src/render/figure-raster.ts), where src is set, and then lasts until the drawImage.
 */
const HOOK =
  PAGE_SHIM +
  "(" +
  (() => {
    const w = window as unknown as Record<string, unknown>;
    const loads: object[] = [];
    const longtasks: [number, number][] = [];
    const canvases: { head: string; canvas: HTMLCanvasElement }[] = [];
    w["__canvases"] = canvases;
    // The text of every picture drawn, for the band that was really decoded (--hope-sets).
    const sources: [string, string][] = [];
    w["__sources"] = sources;
    // The moment the game asks for a scene file: where "request to drawn" starts (#93).
    const requests: [string, number][] = [];
    w["__requests"] = requests;
    const fetched = window.fetch;
    window.fetch = function (this: unknown, ...a: Parameters<typeof fetch>) {
      try {
        const u = String(a[0] instanceof Request ? a[0].url : a[0]);
        if (/\.svg(\?|$)/.test(u)) requests.push([u, performance.now()]);
      } catch {
        // The hook never breaks a fetch.
      }
      return fetched.apply(this, a);
    } as typeof fetch;
    w["__loads"] = loads;
    w["__longtasks"] = longtasks;
    type Tagged = HTMLImageElement & { __head?: string; __t0?: number; __dec?: number };
    const headOf = (src: string): string => {
      const c = src.indexOf(",");
      try {
        return decodeURIComponent(src.slice(c + 1, c + 900).replace(/%[0-9A-Fa-f]?$/, ""));
      } catch {
        return "";
      }
    };
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...src,
      set(this: Tagged, v: string) {
        if (String(v).startsWith("data:image/svg+xml")) {
          this.__head = headOf(v);
          this.__t0 = performance.now();
        }
        src?.set?.call(this, v);
      },
    });
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function (this: Tagged): Promise<void> {
      const src = this.src || "";
      if (!src.startsWith("data:image/svg+xml")) return decode.call(this);
      const t0 = performance.now();
      this.__head = headOf(src);
      this.__t0 = t0;
      const p = decode.call(this);
      void p.then(() => (this.__dec = performance.now() - t0));
      return p;
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...a: unknown[]
    ): void {
      const img = a[0] as Tagged;
      const t0 = performance.now();
      (draw as (...x: unknown[]) => void).apply(this, a);
      if (img && img.__head !== undefined) {
        const end = performance.now();
        const from = img.__t0 ?? t0;
        const dec = img.__dec ?? t0 - from;
        loads.push({ head: img.__head, decode: dec, draw: end - t0, t0: from, end });
        canvases.push({ head: img.__head, canvas: this.canvas });
        sources.push([img.__head, img.src]);
      }
    };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) longtasks.push([e.startTime, e.duration]);
    }).observe({ type: "longtask", buffered: true });
  }).toString() +
  ")()";

/**
 * One click on the first visible control of the story flow; in a story menu the option of --choose
 * and --pick (pickOption). Returns its selector and text, or "none". The script runs once per step
 * in the same page, so pickOption is a var: a const would fail on the second step.
 */
const stepScript = (
  introSel: string,
  pick: "first" | "last",
  choose: readonly string[],
  bandAt: number,
  ordered: boolean,
): string =>
  PAGE_SHIM +
  "var pickOption = " +
  pickOption.toString() +
  "; (" +
  ((
    introSel: string,
    pick: "first" | "last",
    choose: readonly string[],
    bandAt: number,
    ordered: boolean,
  ) => {
    const vis = (b: HTMLButtonElement): boolean =>
      !b.disabled && b.offsetParent !== null && !b.closest("[hidden]");
    const order = [
      ".tutorial-card__close",
      ".mode-card",
      // The band picker of ?devband=1, its buttons in the order of BANDS.
      ".dev-band .ui-button",
      ".minigame-actions__button",
      introSel,
      ".story-screen__continue",
      ".story-choice",
    ];
    for (const sel of order) {
      const bs = [...document.querySelectorAll<HTMLButtonElement>(sel)].filter(vis);
      const labels = bs.map((b) => b.textContent ?? "");
      let at = 0;
      if (sel === ".minigame-actions__button") at = bs.length - 1;
      if (sel === ".dev-band .ui-button") at = bandAt;
      if (sel === ".story-choice") {
        // --fire-sets: the first of choose that the menu offers, whatever its place there.
        const next = choose.find((text) => labels.some((label) => label.includes(text)));
        at = pickOption(labels, pick, ordered ? (next === undefined ? [] : [next]) : choose);
      }
      const b = bs[at];
      if (b) {
        const txt = (b.textContent ?? "").trim().slice(0, 40);
        b.click();
        return sel + " | " + txt;
      }
    }
    return "none";
  }).toString() +
  ")(" +
  JSON.stringify(introSel) +
  ", " +
  JSON.stringify(pick) +
  ", " +
  JSON.stringify(choose) +
  ", " +
  String(bandAt) +
  ", " +
  String(ordered) +
  ")";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The busy CPU share over one second, in percent. */
async function cpuLoad(): Promise<number> {
  const a = cpus();
  await sleep(1000);
  return Math.round(cpuBusyShare(a, cpus()) * 1000) / 10;
}

/** seen: the files that were decoded; shown: the pictures in the order the player saw them. */
type Walk = {
  samples: LoadSample[];
  steps: number;
  seen: string[];
  shown: string[];
  /** Every long task of the walk (start, length), for the JSON: what a slow load waited for. */
  longtasks: [number, number][];
  /** performance.timeOrigin of the page: page ms plus this is wall-clock ms (the CPU samples). */
  origin: number;
  /** The raw pixels of the picture's canvas, when the walk was asked for them (--pixels). */
  pixels?: Pixels | null | undefined;
  /** --hope-sets: the band of each picture as decoded, in load order. */
  bands?: [string, "low" | "steady" | "bright"][];
  /** --hope-sets: the live WebGL textures and buffers at the end of the walk and at most. */
  gpu?: GpuCounts;
  /** --hope-sets, motion on: the frame intervals (ms) after the click of until. */
  frames?: number[];
  /** --patch-sets: the patch groups of each picture as decoded, in load order. */
  patches?: [string, string[]][];
  /** --fire-sets: the fire groups of each picture as decoded, in load order. */
  fires?: [string, string[]][];
  /** --patch-sets, --fire-sets: every frame of the walk as [time stamp, length]. */
  timedFrames?: [number, number][];
};

type Pixels = { w: number; h: number; b64: string };

type WalkOptions = {
  /** Read the canvas of this picture as soon as it was seen (--pixels). */
  snapshot?: string;
  throttle: number;
  scenes: string[];
  stepMs: number;
  maxSteps: number;
  pick: "first" | "last";
  choose: string[];
  visits: string[];
  /** The picture label of each scene in the language of the walk. */
  alts: ReadonlyMap<string, string>;
  /** With the motion of the game; the default is reduced motion. */
  motion?: boolean;
  /** --hope-sets: record the decoded bands and the WebGL objects. */
  record?: boolean;
  /** Ends the walk some steps after the story option with this label was picked. */
  until?: string;
  /** --patch-sets, --fire-sets: record the decoded result groups and every time-stamped frame. */
  patch?: boolean;
  /** --fire-sets: take the options in the order of choose, not in the order of the menu. */
  ordered?: boolean;
  /** The band to press in the picker of ?devband=1; without one "fair". */
  devBand?: Band;
};

/** Page hooks of --hope-sets: every live WebGL texture and buffer with its size. */
const GPU_HOOK =
  PAGE_SHIM +
  "(" +
  (() => {
    const zero = (): GpuUse => ({ textures: 0, textureBytes: 0, buffers: 0, bufferBytes: 0 });
    const gpu: GpuCounts = { rest: zero(), max: zero() };
    (window as unknown as Record<string, unknown>)["__gpu"] = gpu;
    const sizes = new Map<object, { kind: "texture" | "buffer"; bytes: number }>();
    const bound = new Map<string, object>();
    const elements = new Map<object | null, object>();
    let unit = 0;
    let vao: object | null = null;
    const count = (): void => {
      const now = zero();
      for (const s of sizes.values()) {
        now[s.kind === "texture" ? "textures" : "buffers"]++;
        now[s.kind === "texture" ? "textureBytes" : "bufferBytes"] += s.bytes;
      }
      gpu.rest = now;
      for (const k of Object.keys(now) as (keyof GpuUse)[])
        gpu.max[k] = Math.max(gpu.max[k], now[k]);
    };
    const proto = WebGL2RenderingContext.prototype as unknown as Record<
      string,
      (...a: unknown[]) => unknown
    >;
    const wrap = (name: string, after: (a: unknown[], result: unknown) => void): void => {
      const real = proto[name] as (...a: unknown[]) => unknown;
      proto[name] = function (this: unknown, ...a: unknown[]): unknown {
        const result = real.apply(this, a);
        after(a, result);
        return result;
      };
    };
    const set = (key: object | undefined, bytes: number): void => {
      const s = key && sizes.get(key);
      if (!s) return;
      s.bytes = bytes;
      count();
    };
    const gone = (a: unknown[]): void => {
      sizes.delete(a[0] as object);
      count();
    };
    wrap(
      "createTexture",
      (_a, r) => (sizes.set(r as object, { kind: "texture", bytes: 0 }), count()),
    );
    wrap(
      "createBuffer",
      (_a, r) => (sizes.set(r as object, { kind: "buffer", bytes: 0 }), count()),
    );
    wrap("deleteTexture", gone);
    wrap("deleteBuffer", gone);
    wrap("activeTexture", (a) => (unit = a[0] as number));
    wrap("bindTexture", (a) => bound.set(unit + ":" + String(a[0]), a[1] as object));
    wrap("bindVertexArray", (a) => (vao = a[0] as object | null));
    wrap("bindBuffer", (a) => {
      if (a[0] === 0x8893) elements.set(vao, a[1] as object);
      else bound.set("buffer:" + String(a[0]), a[1] as object);
    });
    wrap("bufferData", (a) => {
      const size = typeof a[1] === "number" ? a[1] : (a[1] as ArrayBufferView).byteLength;
      set(a[0] === 0x8893 ? elements.get(vao) : bound.get("buffer:" + String(a[0])), size);
    });
    // Level 0 only, 4 bytes a pixel.
    const image = (a: unknown[]): void => {
      if (a[1] !== 0) return;
      const source = a[5] as { width: number; height: number };
      const [w, h] =
        a.length >= 9 ? [a[3] as number, a[4] as number] : [source.width, source.height];
      set(bound.get(unit + ":" + String(a[0])), w * h * 4);
    };
    wrap("texImage2D", image);
    wrap("texStorage2D", (a) =>
      set(bound.get(unit + ":" + String(a[0])), (a[3] as number) * (a[4] as number) * 4),
    );
  }).toString() +
  ")()";

/** The frame intervals of the next span ms. */
const FRAMES = (span: number): string =>
  "new Promise((done) => { const out = []; let last; const end = performance.now() + " +
  span +
  "; const tick = (t) => { if (last !== undefined) out.push(t - last); last = t;" +
  " if (t < end) requestAnimationFrame(tick); else done(out); }; requestAnimationFrame(tick); })";

/** Every frame from now to the end of the page, as [time stamp, length]. */
const RECORD_FRAMES =
  "(() => { const out = (window.__frames = []); let last; const tick = (t) => {" +
  " if (last !== undefined) out.push([t, t - last]); last = t; requestAnimationFrame(tick); };" +
  " requestAnimationFrame(tick); })()";

/** The steps a walk goes on after the click of until, so the change has landed. */
const AFTER_UNTIL = 4;

/** The result buttons of a round are armed 0.8 s after the result (#21). */
const RESULT_ARM_MS = 900;

/**
 * --patch-sets: the patch shows two taps after the pick, then a tutorial card may open; the click
 * of the picker, Continue and one step while the round opens come on top.
 */
const AFTER_PATCH_PICKER = 8;

/** Scene id by its picture label (scene.<id>.alt); a later sentence about the cast may follow. */
async function sceneAlts(lang: string): Promise<Map<string, string>> {
  const file = join(ROOT, "src/i18n/" + lang + ".json");
  const keys = JSON.parse(await readFile(file, "utf8")) as Record<string, string>;
  return new Map(
    Object.entries(keys).flatMap(([k, v]) => {
      const id = /^scene\.([a-z_]+)\.alt$/.exec(k)?.[1];
      return id === undefined ? [] : [[v, id] as [string, string]];
    }),
  );
}

type PageLoad = { head: string; decode: number; draw: number; t0: number; end: number };

/** True for a part that is not the last one. */
const early = (head: string): boolean => {
  const p = partOf(head);
  return p !== null && p.part < p.of;
};

/** The loads the hooks saw in the page, with the long task round each. */
async function pageLoads(b: ArtBrowser, run: number, build: string): Promise<LoadSample[]> {
  const loads = await b.evaluate<PageLoad[]>("window.__loads");
  const lt = await b.evaluate<[number, number][]>("window.__longtasks");
  const asks = await b.evaluate<[string, number][]>("window.__requests");
  const requestOf = (name: string, t0: number): number | undefined => {
    const own = asks.filter(([u, t]) => {
      const f = /\/([a-z0-9_]+?)(?:\.[a-z]{2})?-[\w-]+\.svg/.exec(u)?.[1];
      return f === name.split(".")[0] && t <= t0;
    });
    return own.length ? Math.max(...own.map(([, t]) => t)) : undefined;
  };
  return loads.map((l) => ({
    run,
    build,
    name: assetNameOf(l.head) ?? "?",
    decode: l.decode,
    draw: l.draw,
    t0: l.t0,
    end: l.end,
    // Part 1 ends with its decode: its drawImage runs in the task of the last part.
    task: taskOf(lt, l.t0, early(l.head) ? l.t0 + l.decode : l.end),
    ...(partOf(l.head) ? { part: partOf(l.head) as PartMark } : {}),
    ...(requestOf(assetNameOf(l.head) ?? "?", l.t0) === undefined
      ? {}
      : { request: requestOf(assetNameOf(l.head) ?? "?", l.t0) as number }),
  }));
}

/** The pixels of the newest canvas a picture was drawn into, or null when it is gone or empty. */
async function readPixels(b: ArtBrowser, name: string): Promise<Pixels | null> {
  const heads = await b.evaluate<string[]>("window.__canvases.map((c) => c.head)");
  const at = heads.map((h) => assetNameOf(h)).lastIndexOf(name);
  if (at < 0) return null;
  const read =
    PAGE_SHIM +
    "(" +
    ((i: number) => {
      const w = window as unknown as { __canvases: { canvas: HTMLCanvasElement }[] };
      const c = w.__canvases[i]?.canvas;
      if (!c || !c.width || !c.height) return null;
      const ctx = c.getContext("2d") as CanvasRenderingContext2D;
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let s = "";
      for (let k = 0; k < d.length; k += 0x8000) {
        s += String.fromCharCode.apply(null, d.subarray(k, k + 0x8000) as unknown as number[]);
      }
      return { w: c.width, h: c.height, b64: btoa(s) };
    }).toString() +
    ")(" +
    at +
    ")";
  return await b.evaluate<Pixels | null>(read);
}

async function walk(
  url: string,
  build: string,
  runNo: number,
  view: Viewport,
  o: WalkOptions,
): Promise<Walk> {
  const b = await ArtBrowser.launch({ gpu: true });
  try {
    b.on("Page.javascriptDialogOpening", () => {
      void b.send("Page.handleJavaScriptDialog", { accept: true });
    });
    await b.send("Runtime.enable");
    await b.send("Emulation.setDeviceMetricsOverride", {
      width: view.w,
      height: view.h,
      deviceScaleFactor: view.dpr,
      mobile: true,
    });
    await b.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: o.motion ? "no-preference" : "reduce" }],
    });
    await b.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    if (o.record) await b.send("Page.addScriptToEvaluateOnNewDocument", { source: GPU_HOOK });
    await b.navigate(url);
    const origin = await b.evaluate<number>("performance.timeOrigin");
    await sleep(1500);
    await b.send("Emulation.setCPUThrottlingRate", { rate: o.throttle });
    // The intro (#19): Skip by default; for the beats Next, which plays the five beats.
    const script = stepScript(
      o.scenes.some((s) => s.startsWith("beat_"))
        ? ".intro-controls__next"
        : ".intro-controls__skip",
      o.pick,
      o.choose,
      // Every round goes through the picker (#21); without a band of its own a walk presses "fair".
      BANDS.indexOf(o.devBand ?? "fair"),
      o.ordered === true,
    );
    // From before the first cabin load: its pause shows that the recorder sees one.
    if (o.patch) await b.evaluate(RECORD_FRAMES);
    const seen = new Set<string>();
    const shown: string[] = [];
    const route: string[] = [];
    let pixels: Pixels | null | undefined;
    let frames: number[] | undefined;
    let left: number | undefined;
    for (let step = 0; step < o.maxSteps; step++) {
      route.push(await b.evaluate<string>(script));
      const picked =
        o.until !== undefined &&
        left === undefined &&
        route.at(-1)?.includes(o.until.slice(0, 30)) === true;
      if (picked) left = o.patch ? AFTER_PATCH_PICKER : AFTER_UNTIL;
      else if (left !== undefined) left--;
      if (picked && o.motion && !o.patch) frames = await b.evaluate<number[]>(FRAMES(1500));
      await sleep(o.stepMs);
      if (route.at(-1)?.startsWith(".dev-band")) await sleep(RESULT_ARM_MS);
      const heads = await b.evaluate<string[]>("window.__loads.map((l) => l.head)");
      for (const h of heads) seen.add(assetNameOf(h) ?? "?");
      const label = await b.evaluate<string>(
        "document.querySelector('.story-screen__scene')?.getAttribute('aria-label') ?? ''",
      );
      const now = [...o.alts].find(([alt]) => label.startsWith(alt))?.[1];
      if (now !== undefined && now !== shown.at(-1)) shown.push(now);
      const done =
        o.until !== undefined
          ? left !== undefined && left <= 0
          : o.visits.length
            ? visited(shown, o.visits)
            : o.scenes.every((s) => seen.has(s));
      if (done) {
        if (o.snapshot !== undefined) pixels = await readPixels(b, o.snapshot);
        break;
      }
      if (route.length > 6 && route.slice(-6).every((r) => r === "none")) break;
    }
    await sleep(1500);
    const samples = await pageLoads(b, runNo, build);
    for (const s of samples) seen.add(s.name);
    const longtasks = await b.evaluate<[number, number][]>("window.__longtasks");
    const recorded = o.record
      ? {
          bands: bandsOf(
            await b.evaluate<[string, "low" | "steady" | "bright" | null][]>(
              PAGE_SHIM +
                "var band = " +
                decodedBand.toString() +
                "; window.__sources.map(([head, src]) => [head, band(decodeURIComponent(" +
                "src.slice(src.indexOf(',') + 1)))])",
            ),
          ).map(([head, band]): [string, typeof band] => [assetNameOf(head) ?? "?", band]),
          gpu: await b.evaluate<GpuCounts>("window.__gpu"),
          ...(frames ? { frames } : {}),
          ...(o.patch
            ? {
                patches: patchesOf(
                  await b.evaluate<[string, string[] | null][]>(
                    PAGE_SHIM +
                      "var patches = " +
                      decodedPatches.toString() +
                      "; window.__sources.map(([head, src]) => [head, patches(" +
                      "decodeURIComponent(src.slice(src.indexOf(',') + 1)))])",
                  ),
                ).map(([head, shown]): [string, string[]] => [assetNameOf(head) ?? "?", shown]),
                fires: patchesOf(
                  await b.evaluate<[string, string[] | null][]>(
                    PAGE_SHIM +
                      "var fires = " +
                      decodedFires.toString() +
                      "; window.__sources.map(([head, src]) => [head, fires(" +
                      "decodeURIComponent(src.slice(src.indexOf(',') + 1)))])",
                  ),
                ).map(([head, shown]): [string, string[]] => [assetNameOf(head) ?? "?", shown]),
                timedFrames: await b.evaluate<[number, number][]>("window.__frames ?? []"),
              }
            : {}),
        }
      : {};
    const got = { samples, steps: route.length, seen: [...seen], shown, longtasks, origin, pixels };
    return { ...got, ...recorded };
  } finally {
    await b.close();
  }
}

/** The two pure functions of src/render/figure-raster.ts that make the picture text of the game. */
type RasterModule = {
  cropFigure(svg: string, box: Box, px: { w: number; h: number }): string;
  figureResolution(w: number, h: number, dpr: number, placeScale: number): number;
};

/**
 * The game's own raster code, loaded through Vite: the module lists the character files with
 * import.meta.glob, which Node alone does not know. So the tool never has a second copy of it.
 */
async function rasterModule(): Promise<{ mod: RasterModule; close: () => Promise<void> }> {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    root: ROOT,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const mod = (await vite.ssrLoadModule("/src/render/figure-raster.ts")) as RasterModule;
  return { mod, close: () => vite.close() };
}

/** The sheet box of a character file: its row in FIGURE_BOXES, else measured over the looks. */
async function boxOfFile(id: string, svg: string): Promise<Box> {
  const known = isCastId(id) ? FIGURE_BOXES[id] : undefined;
  if (known) return known;
  const b = await ArtBrowser.launch();
  try {
    await b.load("<!doctype html><body></body>", 100, 100, 1);
    const all: Box[] = [];
    for (const l of LOOKS) {
      const box = await figureBox(b, applyLook(svg, l));
      if (box) all.push(box);
    }
    const box = unionBox(all);
    console.log(id + " has no row in FIGURE_BOXES; measured " + JSON.stringify(box));
    return box;
  } finally {
    await b.close();
  }
}

/**
 * One cold browser, a blank page, one figure. The first SVG a page draws into a canvas also starts
 * the browser's canvas and GPU code, which the game has long done for its backdrops; warm draws an
 * empty picture first, so the difference shows how much of a run is that start.
 */
async function fileRun(
  svg: string,
  px: { w: number; h: number },
  at: { run: number; look: Look; view: Viewport; throttle: number; warm: boolean },
): Promise<LoadSample[]> {
  const b = await ArtBrowser.launch({ gpu: true });
  try {
    await b.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    await b.load("<!doctype html><body></body>", at.view.w, at.view.h, at.view.dpr);
    await b.send("Emulation.setCPUThrottlingRate", { rate: at.throttle });
    await sleep(500);
    // drawn(text, w, h): the steps of createFigureRaster(...).load after the text is made.
    await b.evaluate(
      "window.__drawn = async (svg, w, h) => { const img = new Image();" +
        " const ok = new Promise((r, j) => { img.onload = () => r();" +
        " img.onerror = () => j(new Error('no decode')); });" +
        " img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await ok;" +
        " const c = document.createElement('canvas'); c.width = w; c.height = h;" +
        " c.getContext('2d').drawImage(img, 0, 0, w, h); }",
    );
    if (at.warm) {
      const dot =
        "<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'>" +
        "<path d='M0 0h9v9z'/></svg>";
      await b.evaluate("window.__drawn(" + JSON.stringify(dot) + ", 300, 300)");
      await sleep(300);
    }
    await b.evaluate(`window.__drawn(${JSON.stringify(svg)}, ${px.w}, ${px.h})`);
    await sleep(300);
    return (await pageLoads(b, at.run, at.look)).filter((s) => s.name !== "?");
  } finally {
    await b.close();
  }
}

/**
 * --file: character files alone, each look, the raster the game makes at the largest placement.
 * Information only: the loads in the game's walk decide (D58).
 */
async function measureFiles(opts: Record<string, string>): Promise<number> {
  const files = listOpt(opts["file"], []);
  const looks = listOpt(opts["look"], LOOKS).map((l) => {
    const look = LOOKS.find((x) => x === l);
    if (!look) throw new Error("--look needs gaunt, worn or mended, got " + JSON.stringify(l));
    return look;
  });
  const runs = numberOpt(opts["runs"], MEASURE_DEFAULTS.runs, "runs");
  const throttle = numberOpt(opts["throttle"], MEASURE_DEFAULTS.throttle, "throttle");
  const maxLoad = numberOpt(opts["max-load"], MEASURE_DEFAULTS.maxLoad, "max-load");
  const view = parseViewport(opts["view"] ?? MEASURE_DEFAULTS.view);
  const warm = opts["warm"] !== undefined;
  const jobs: { look: Look; svg: string; px: { w: number; h: number } }[] = [];
  const raster = await rasterModule();
  try {
    for (const f of files) {
      const source = await readFile(f, "utf8");
      const id = basename(f, ".svg");
      const box = await boxOfFile(id, source);
      const placed = Object.values(PLACEMENTS).flatMap((rows) =>
        isCastId(id) ? (rows[id]?.scale ?? []) : [],
      );
      const largest = placed.length ? Math.max(...placed) : 0.95;
      const scale = numberOpt(opts["scale"], largest, "scale");
      const res = raster.mod.figureResolution(view.w, view.h, view.dpr, scale);
      const px = { w: Math.ceil(box.w * res), h: Math.ceil(box.h * res) };
      console.log(`${id}: scale ${scale}, texture ${px.w} x ${px.h} px (resolution ${res})`);
      for (const look of looks) {
        const text = dropHiddenLooks(applyLook(source, look));
        jobs.push({ look, px, svg: raster.mod.cropFigure(text, box, px) });
      }
    }
  } finally {
    await raster.close();
  }
  const samples: LoadSample[] = [];
  const loads: number[] = [];
  for (let run = 0; run < runs; run++) {
    const load = await cpuLoad();
    loads.push(load);
    if (load > maxLoad) console.warn("run " + run + ": CPU load " + load + " %");
    for (const j of run % 2 ? [...jobs].reverse() : jobs)
      samples.push(...(await fileRun(j.svg, j.px, { run, look: j.look, view, throttle, warm })));
  }
  console.log(
    `${view.tag} | throttle ${throttle}x | runs ${runs} | ${warm ? "warm" : "cold"} canvas` +
      " | CPU load before runs (%): " +
      loads.join(", "),
  );
  console.log(figureTable(samples));
  if (opts["json"]) {
    const meta = { files, looks, view, throttle, runs, warm, loads };
    await writeFile(opts["json"], JSON.stringify({ meta, samples }, null, 2));
  }
  return 0;
}

/** The whole-machine CPU share, sampled in the background; times are wall-clock ms. */
function startCpuSampler(everyMs = 150): { samples: CpuSample[]; stop: () => void } {
  const samples: CpuSample[] = [];
  let prev = cpus();
  let t = Date.now();
  const timer = setInterval(() => {
    const now = cpus();
    const tn = Date.now();
    samples.push({ from: t, to: tn, busy: Math.round(cpuBusyShare(prev, now) * 1000) / 10 });
    prev = now;
    t = tn;
  }, everyMs);
  return { samples, stop: () => clearInterval(timer) };
}

/** One load seen in a gate walk, with the verdict of the counting rule. */
type GateLoad = PoolLoad & {
  reasons: string[];
  /** The CPU readings (percent) in the second before and after the load. */
  cpu: { before: number[]; after: number[] };
};

/** The first load of a scene in a walk with the counting rule applied (page ms). */
function gateLoad(
  w: Walk,
  build: string,
  role: GateLoad["role"],
  name: string,
  run: number,
  cpu: readonly CpuSample[],
  limit: number,
): GateLoad | null {
  const load: Load | undefined = loadsOf(w.samples).find((l) => l.name === name);
  if (!load) return null;
  const page = cpu.map((s) => ({ ...s, from: s.from - w.origin, to: s.to - w.origin }));
  const verdict = loadCounted(load, page, limit);
  const reasons = load.complete ? verdict.reasons : [...verdict.reasons, "a part is missing"];
  const near = (from: number, to: number): number[] =>
    page.filter((s) => s.from >= from && s.to <= to).map((s) => s.busy);
  return {
    build,
    role,
    run,
    counted: reasons.length === 0,
    reasons,
    cpu: { before: near(load.t0 - 1000, load.t0), after: near(load.end, load.end + 1000) },
    samples: load.parts.map((p) => ({ ...p, build, run })),
  };
}

/** The decode plus drawImage of a control load (a whole file). */
const controlMs = (g: GateLoad): number => g.samples.reduce((n, s) => n + s.decode + s.draw, 0);

const cpuText = (v: readonly number[]): string =>
  v.length ? v.map((x) => x.toFixed(0)).join(" ") : "-";

/**
 * Per-load lines, control loads too: each part (part 1 its decode, the last part its decode plus
 * the draws), the sum, request to drawn, the long task of each part, the CPU samples (percent) in
 * the second before and after, and whether it counted.
 */
function loadLines(loads: readonly GateLoad[]): string {
  const rows = loads.map((g) => {
    const l = loadsOf(g.samples)[0];
    if (!l) return "";
    const totals = partTotals(l);
    const tasks = l.parts.map((p) => (p.task === null ? "-" : ms1(p.task)));
    return (
      "| " +
      [
        g.role,
        g.build,
        g.run,
        totals.map(ms1).join(" + "),
        ms1(totals.reduce((a, b) => a + b, 0)),
        ms1(requestToDrawn(l)),
        tasks.join(" / "),
        cpuText(g.cpu.before) + " / " + cpuText(g.cpu.after),
        g.counted ? "counted" : "not counted: " + g.reasons.join("; "),
      ].join(" | ") +
      " |"
    );
  });
  return [
    "| role | build | walk | parts (ms) | sum | request to drawn | task of each part " +
      "| CPU % before / after | counted |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

/** A short identity of a build: its file names (they carry content hashes) and its index. */
async function buildId(dist: string): Promise<string> {
  const names = (await readdir(join(dist, "assets"))).sort();
  const index = await readFile(join(dist, "index.html"), "utf8");
  return createHash("sha1").update(names.join("\n")).update(index).digest("hex").slice(0, 12);
}

type Builds = {
  urls: Map<string, string>;
  dists: Map<string, string>;
  close: () => Promise<void>;
};

/** Builds (or takes the dist of) base and new and serves both; close stops what it started. */
async function startBuilds(
  opts: Record<string, string>,
  fail: string[],
  lang: string,
): Promise<Builds> {
  const builds: { label: string; dist: string; cleanup: () => Promise<void> }[] = [];
  const servers: Server[] = [];
  const urls = new Map<string, string>();
  const dists = new Map<string, string>();
  const close = async (): Promise<void> => {
    for (const s of servers) s.close();
    for (const bd of builds) await bd.cleanup();
  };
  try {
    for (const [label, ref, dist] of [
      ["base", opts["base"] ?? MEASURE_DEFAULTS.base, opts["base-dist"]],
      ["new", opts["new"] ?? MEASURE_DEFAULTS.next, opts["new-dist"]],
    ] as const) {
      if (dist) builds.push({ label, dist, cleanup: async () => undefined });
      else builds.push({ label, ...(await buildOf(ref)) });
    }
    for (const bd of builds) {
      dists.set(bd.label, bd.dist);
      const s = await serve(bd.dist, fail);
      servers.push(s);
      const port = (s.address() as { port: number }).port;
      urls.set(
        bd.label,
        "http://127.0.0.1:" + port + "/?devband=1&lang=" + encodeURIComponent(lang),
      );
    }
  } catch (e) {
    await close();
    throw e;
  }
  return { urls, dists, close };
}

/**
 * --gate: the timing gate of a picture loaded in parts (#93). Control walks of the control scene
 * on the base build, then walks of the picture (one base walk for every three new ones), then
 * control walks again. Every load is judged by the counting rule; only counted loads make the
 * tables. Exit code: 0 passed, 1 a criterion failed, 3 an invalid set.
 */
async function measureGate(opts: Record<string, string>): Promise<number> {
  const target = opts["gate"] ?? "";
  const control = opts["control"] ?? "cart_camp";
  const reference = opts["reference"] !== undefined;
  const throttle = numberOpt(opts["throttle"], 6, "throttle");
  const need = numberOpt(opts["need"], MEASURE_DEFAULTS.need, "need");
  const controlLoads = numberOpt(
    opts["control-loads"],
    MEASURE_DEFAULTS.controlLoads,
    "control-loads",
  );
  const limit = numberOpt(opts["count-limit"], MEASURE_DEFAULTS.countLimit, "count-limit");
  const maxWalks = numberOpt(opts["max-walks"], MEASURE_DEFAULTS.maxWalks, "max-walks");
  const view = parseViewport(opts["view"] ?? MEASURE_DEFAULTS.view);
  const lang = opts["lang"] ?? MEASURE_DEFAULTS.lang;
  const stepMs = numberOpt(opts["step-ms"], MEASURE_DEFAULTS.stepMs, "step-ms");
  const maxSteps = numberOpt(opts["max-steps"], MEASURE_DEFAULTS.maxSteps, "max-steps");
  const alts = await sceneAlts(lang);
  const all: GateLoad[] = [];
  const sampler = startCpuSampler();
  const b = await startBuilds(opts, [], lang);
  const builds = {
    base: await buildId(b.dists.get("base") ?? ""),
    new: await buildId(b.dists.get("new") ?? ""),
  };
  const metaOf = (c: ControlVerdict | null): SetMeta =>
    makeSetMeta({ target, view: view.tag, lang, throttle, reference, limit, builds, control: c });
  const sets: PoolSet[] = [];
  for (const f of listOpt(opts["pool"], [])) {
    const old = JSON.parse(await readFile(f, "utf8")) as { meta: SetMeta; loads: PoolLoad[] };
    sets.push({ id: resolve(f), meta: old.meta, loads: old.loads });
  }
  const pool = poolSets(metaOf(null), sets);
  for (const r of pool.refused) console.warn("--pool refused " + r.reason);
  const pooled = pool.loads as GateLoad[];
  let walks = 0;
  const save = async (c: ControlVerdict | null): Promise<void> => {
    if (!opts["json"]) return;
    const info = { control, need, controlLoads, maxWalks, walks };
    await writeFile(opts["json"], JSON.stringify({ meta: metaOf(c), info, loads: all }, null, 2));
  };
  const once = async (
    build: string,
    role: GateLoad["role"],
    name: string,
  ): Promise<GateLoad | null> => {
    walks++;
    const w = await walk(b.urls.get(build) ?? "", build, walks, view, {
      throttle,
      scenes: [name],
      stepMs,
      maxSteps,
      pick: "first",
      choose: [],
      visits: [],
      alts,
    });
    await sleep(200);
    const g = gateLoad(w, build, role, name, walks, sampler.samples, limit);
    if (g) all.push(g);
    const text = !g
      ? "no load seen"
      : g.counted
        ? "counted"
        : "not counted: " + g.reasons.join("; ");
    console.log("walk " + walks + " " + build + " " + name + ": " + text);
    if (g)
      console.log("  CPU % before: " + cpuText(g.cpu.before) + " | after: " + cpuText(g.cpu.after));
    await save(null);
    return g;
  };
  const counted = (role: GateLoad["role"], build: string, from = 0): GateLoad[] =>
    all.slice(from).filter((g) => g.role === role && g.build === build && g.counted);
  const controlRound = async (): Promise<GateLoad[]> => {
    const from = all.length;
    while (counted("control", "base", from).length < controlLoads && walks < maxWalks)
      await once("base", "control", control);
    return counted("control", "base", from);
  };
  try {
    const before = reference ? [] : await controlRound();
    let n = 0;
    while (
      counted("gate", "new").length + pooled.filter((l) => l.build === "new").length < need &&
      canWalkGate({ walks, maxWalks, controlLoads, reference })
    ) {
      await once(n % 4 === 3 ? "base" : "new", "gate", target);
      n++;
    }
    const after = reference ? [] : await controlRound();
    const control_ = reference
      ? null
      : controlVerdict({
          before: before.map(controlMs),
          after: after.map(controlMs),
          throttle,
          need: controlLoads,
        });
    await save(control_);
    const mine = [...counted("gate", "new"), ...counted("gate", "base"), ...pooled];
    const v = verdictOf({
      target,
      need,
      reference,
      control: control_,
      loads: mine,
      walks,
      maxWalks,
    });
    const stats = sceneStats(mine.flatMap((g) => g.samples)).filter((s) =>
      s.name.startsWith(target),
    );
    const med = (x: number | null | undefined): string => (x == null ? "-" : ms1(x));
    console.log("\n" + view.tag + " | " + lang + " | throttle " + throttle + "x | walks " + walks);
    console.log(
      "control " +
        control +
        " median before / after (ms): " +
        med(control_?.medians.before) +
        " / " +
        med(control_?.medians.after) +
        " (counted " +
        before.length +
        " / " +
        after.length +
        ")",
    );
    console.log(
      "counted new loads: " + v.newCount + " (need " + need + "), pooled " + pooled.length,
    );
    console.log(statsTable(stats, [target], SCENE_BUDGET));
    console.log("\n" + loadLines(all));
    if (control_ && control_.next !== null) console.log("try --throttle " + control_.next);
    for (const r of v.reasons) console.log((v.invalid ? "INVALID: " : "FAILED: ") + r);
    console.log(v.passed ? "PASSED" : "exit code " + v.code);
    return v.code;
  } finally {
    sampler.stop();
    await b.close();
  }
}

/**
 * --pixels: the real texture of a picture inside the running game, base build against new build,
 * at each viewport, with no CPU throttle. Any difference above 0 pixels fails (exit 1).
 */
async function measurePixels(opts: Record<string, string>): Promise<number> {
  const target = opts["pixels"] ?? "";
  const views = listOpt(opts["views"], ["360x640@2", "1280x720@1"]).map(parseViewport);
  const lang = opts["lang"] ?? MEASURE_DEFAULTS.lang;
  const alts = await sceneAlts(lang);
  const b = await startBuilds(opts, [], lang);
  let failed = false;
  try {
    for (const view of views) {
      const got = new Map<string, Pixels | null | undefined>();
      for (const build of ["base", "new"]) {
        const w = await walk(b.urls.get(build) ?? "", build, 1, view, {
          snapshot: target,
          throttle: 1,
          scenes: [target],
          stepMs: numberOpt(opts["step-ms"], MEASURE_DEFAULTS.stepMs, "step-ms"),
          maxSteps: MEASURE_DEFAULTS.maxSteps,
          pick: "first",
          choose: [],
          visits: [],
          alts,
        });
        got.set(build, w.pixels);
      }
      const [a, n] = [got.get("base"), got.get("new")];
      if (!a || !n) {
        console.log(view.tag + ": no canvas read (base " + !!a + ", new " + !!n + ")");
        failed = true;
        continue;
      }
      const pix = (p: Pixels): { w: number; h: number; data: Uint8Array } => ({
        w: p.w,
        h: p.h,
        data: Uint8Array.from(Buffer.from(p.b64, "base64")),
      });
      const d = diffMask(pix(a), pix(n));
      console.log(
        view.tag + ": " + a.w + "x" + a.h + ", " + d.count + " pixels differ (max " + d.max + ")",
      );
      if (d.count > 0) failed = true;
    }
  } finally {
    await b.close();
  }
  console.log(failed ? "PIXELS DIFFER OR MISSING" : "0 pixels differ");
  return failed ? 1 : 0;
}

// ---- the walks of the hope bands (#76 AC 30) -------------------------------------------------

export type { HopeSet };

/** The four sets of the technical plan, in the order they run; cart_camp is the known risk. */
export const HOPE_SETS: readonly HopeSet[] = [
  {
    name: "1 cart_camp bright",
    lang: "hu",
    scenes: ["cart_camp"],
    choose: [],
    motion: false,
    bright: true,
  },
  {
    name: "2 bright, Hungarian",
    lang: "hu",
    scenes: ["cart_camp", "wood_path", "wood_clearing", "cabin", "cabin_loft", "manor_gate"],
    choose: ["forage", "loft"],
    motion: false,
    bright: true,
  },
  {
    name: "3 bright, English",
    lang: "en",
    scenes: ["manor_gate"],
    choose: [],
    motion: false,
    bright: true,
  },
  {
    name: "4 cabin low to steady",
    lang: "hu",
    scenes: ["cabin"],
    choose: ["stay", "rest_play"],
    until: "rest_play",
    motion: true,
    bright: false,
  },
];

/**
 * The sets of #89. Sets 1 and 2 (technical plan, section 4): Stay, then Patch with the fair patch
 * (pressed in the picker, #21), at low and at bright. Set 3 is the worst moment of AC 8: Stay,
 * the fire, then the patch, both "good" in the dev picker, so the patch and the step from low to
 * steady land together.
 */
export const PATCH_SETS: readonly HopeSet[] = [
  ...[false, true].map((bright): HopeSet => ({
    name: bright ? "2 cabin patch at bright" : "1 cabin patch at low",
    lang: "hu",
    scenes: ["cabin"],
    choose: ["stay", "patch"],
    until: "patch",
    motion: true,
    bright,
    patch: { patch: "fair", band: bright ? "bright" : "low" },
  })),
  {
    name: "3 cabin patch and low to steady",
    lang: "hu",
    scenes: ["cabin"],
    choose: ["stay", "fire", "patch"],
    until: "patch",
    motion: true,
    bright: false,
    patch: { patch: "good", band: "steady" },
    devBand: "good",
  },
];

/**
 * The sets of #166 (technical plan, section 4, and amendment 1): the fire alone at low (1) and at
 * bright (2), and the two steps with a change of hope band, low to steady (3) and steady to bright
 * (4). "poor" in the picker: it draws more shapes than "good" and gives the same hope.
 */
export const FIRE_SETS: readonly HopeSet[] = (
  [
    ["1 cabin fire at low", "low", "low", 171],
    ["2 cabin fire at bright", "bright", "bright", 171],
    ["3 cabin fire, low to steady", "low", "steady", 210],
    ["4 cabin fire, steady to bright", "steady", "bright", 210],
  ] as const
).map(([name, from, band, frameMs], i): HopeSet => ({
  name,
  lang: "hu",
  scenes: ["cabin"],
  choose: i === 0 ? ["stay", "fire"] : ["stay", "patch", "fire"],
  until: "fire",
  motion: true,
  bright: name.startsWith("2"),
  ...(i === 3 ? { hope: 5 } : {}),
  devBand: i === 0 ? "fair" : "poor",
  fire: { ...(i === 0 ? { fire: "fair" } : { fire: "poor", patch: "poor" }), from, band, frameMs },
}));

/** The start value of a forced walk: by the end of any path it is still in the bright band. */
const FORCED_HOPE = 10;

/**
 * A server of a dist dir whose story starts at this hope. Every script that declares hope must do
 * so exactly once, and there must be one story per language.
 */
async function brightServer(dist: string, hope = FORCED_HOPE): Promise<Server> {
  let stories = 0;
  for (const f of await readdir(join(dist, "assets"))) {
    if (!f.endsWith(".js")) continue;
    const { count } = forceHope(await readFile(join(dist, "assets", f), "utf8"), hope);
    if (count > 1) throw new Error("hope is declared " + count + " times in " + f);
    stories += count;
  }
  if (stories !== 2) throw new Error("expected one start value of hope per language: " + stories);
  return serve(dist, [], (file, data) =>
    file.endsWith(".js") ? Buffer.from(forceHope(data.toString("utf8"), hope).text, "utf8") : data,
  );
}

type MeasuredRun = HopeRun & { load: number } & Walk;

/**
 * --hope-sets, --patch-sets and --fire-sets: develop and the branch are built once, then the sets
 * run in one session, both builds in turn. --hope-sets stops after set 1 when cart_camp misses.
 * Exit code 1 on a miss.
 */
async function measureSets(
  opts: Record<string, string>,
  sets: readonly HopeSet[],
  file: string,
): Promise<number> {
  const runs = numberOpt(opts["runs"], MEASURE_DEFAULTS.runs, "runs");
  const throttle = numberOpt(opts["throttle"], MEASURE_DEFAULTS.throttle, "throttle");
  const view = parseViewport(opts["view"] ?? MEASURE_DEFAULTS.view);
  const stepMs = numberOpt(opts["step-ms"], MEASURE_DEFAULTS.stepMs, "step-ms");
  const maxSteps = numberOpt(opts["max-steps"], MEASURE_DEFAULTS.maxSteps, "max-steps");
  const maxLoad = numberOpt(opts["max-load"], MEASURE_DEFAULTS.maxLoad, "max-load");
  const b = await startBuilds(opts, [], "hu");
  const servers: Server[] = [];
  const json = resolve(opts["json"] ?? join(ROOT, ".claude/state/" + file));
  await mkdir(dirname(json), { recursive: true });
  const meta = { view, throttle, runs, sets };
  const save = (results: readonly SetResult<MeasuredRun>[]): Promise<void> =>
    writeFile(json, JSON.stringify({ meta, results }, null, 2));
  let verdict: Verdict;
  try {
    const startOf = (set: HopeSet): number | undefined =>
      set.hope ?? (set.bright ? FORCED_HOPE : undefined);
    const forced = new Map<string, string>();
    for (const [build, dist] of b.dists)
      for (const hope of new Set(sets.map(startOf))) {
        if (hope === undefined) continue;
        const s = await brightServer(dist, hope);
        servers.push(s);
        const port = (s.address() as { port: number }).port;
        forced.set(build + " " + hope, "http://127.0.0.1:" + port + "/");
      }
    const walkSet = async (set: HopeSet, got: MeasuredRun[]): Promise<void> => {
      const ink = await readFile(join(ROOT, "story", set.lang, "main.ink"), "utf8");
      const alts = await sceneAlts(set.lang);
      for (let r = 0; r < runs; r++) {
        for (const build of r % 2 ? ["new", "base"] : ["base", "new"]) {
          const hope = startOf(set);
          const served = hope === undefined ? b.urls.get(build) : forced.get(build + " " + hope);
          const origin = new URL("/", served ?? "").href;
          const load = await cpuLoad();
          if (load > maxLoad) console.warn("walk " + r + " " + build + ": CPU load " + load + " %");
          console.log("set " + set.name + ", walk " + r + ", " + build);
          const query = "?lang=" + set.lang + "&devband=1";
          const w = await walk(origin + query, build, r, view, {
            throttle,
            scenes: set.scenes,
            stepMs,
            maxSteps,
            pick: "first",
            choose: set.choose.map((k) => optionLabel(ink, k)),
            visits: [],
            alts,
            motion: set.motion,
            record: true,
            ...(set.patch || set.fire ? { patch: true } : {}),
            ...(set.fire ? { ordered: true } : {}),
            ...(set.devBand ? { devBand: set.devBand } : {}),
            ...(set.until === undefined ? {} : { until: optionLabel(ink, set.until) }),
          });
          got.push({ ...w, build, run: r, load });
        }
      }
    };
    verdict = await runHopeSets(sets, walkSet, save, console.log);
  } finally {
    for (const s of servers) s.close();
    await b.close();
  }
  console.log(summaryOf(verdict));
  console.log("\nwritten: " + json);
  return failed(verdict) ? 1 : 0;
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["help"]) {
    console.log(USAGE);
    return 0;
  }
  // A walk plays the minigame rounds through the dev picker, never a real one (#21), so every build
  // has it (given dists must have it too).
  process.env["DGU_DEV_STUB"] = "1";
  if (opts["hope-sets"] !== undefined) return measureSets(opts, HOPE_SETS, "hope-sets.json");
  if (opts["fire-sets"] !== undefined) {
    const only = opts["only-set"];
    const sets = FIRE_SETS.filter((s) => only === undefined || s.name.startsWith(only + " "));
    if (!sets.length) throw new Error("--only-set takes 1, 2, 3 or 4");
    return measureSets(opts, sets, "fire-sets.json");
  }
  if (opts["patch-sets"] !== undefined) {
    const only = opts["only-set"];
    const sets = PATCH_SETS.filter((s) => only === undefined || s.name.startsWith(only + " "));
    if (!sets.length) throw new Error("--only-set takes 1, 2 or 3");
    return measureSets(opts, sets, "patch-sets.json");
  }
  if (opts["file"]) return measureFiles(opts);
  if (opts["gate"]) return measureGate(opts);
  if (opts["pixels"]) return measurePixels(opts);
  const pick = parsePick(opts["pick"]);
  const choose = listOpt(opts["choose"], []);
  const visits = listOpt(opts["visits"], []);
  const base = opts["base"] ?? MEASURE_DEFAULTS.base;
  const next = opts["new"] ?? MEASURE_DEFAULTS.next;
  const scenes = listOpt(opts["scenes"], MEASURE_DEFAULTS.scenes);
  const fail = listOpt(opts["fail"], MEASURE_DEFAULTS.fail);
  const runs = numberOpt(opts["runs"], MEASURE_DEFAULTS.runs, "runs");
  const throttle = numberOpt(opts["throttle"], MEASURE_DEFAULTS.throttle, "throttle");
  const view = parseViewport(opts["view"] ?? MEASURE_DEFAULTS.view);
  const lang = opts["lang"] ?? MEASURE_DEFAULTS.lang;
  const stepMs = numberOpt(opts["step-ms"], MEASURE_DEFAULTS.stepMs, "step-ms");
  const maxSteps = numberOpt(opts["max-steps"], MEASURE_DEFAULTS.maxSteps, "max-steps");
  const maxLoad = numberOpt(opts["max-load"], MEASURE_DEFAULTS.maxLoad, "max-load");
  const alts = await sceneAlts(lang);
  const builds: { label: string; dist: string; cleanup: () => Promise<void> }[] = [];
  const servers: Server[] = [];
  const samples: LoadSample[] = [];
  const log: ({ run: number; build: string; load: number } & Omit<Walk, "samples">)[] = [];
  try {
    for (const [label, ref, dist] of [
      ["base", base, opts["base-dist"]],
      ["new", next, opts["new-dist"]],
    ] as const) {
      if (dist) builds.push({ label, dist, cleanup: async () => undefined });
      else builds.push({ label, ...(await buildOf(ref)) });
    }
    const urls = new Map<string, string>();
    for (const bd of builds) {
      const s = await serve(bd.dist, fail);
      servers.push(s);
      const port = (s.address() as { port: number }).port;
      urls.set(
        bd.label,
        "http://127.0.0.1:" + port + "/?devband=1&lang=" + encodeURIComponent(lang),
      );
    }
    for (let r = 0; r < runs; r++) {
      const order = r % 2 ? [...builds].reverse() : builds;
      for (const bd of order) {
        const load = await cpuLoad();
        if (load > maxLoad) console.warn("run " + r + " " + bd.label + ": CPU load " + load + " %");
        const w = await walk(urls.get(bd.label) ?? "", bd.label, r, view, {
          throttle,
          scenes,
          stepMs,
          maxSteps,
          pick,
          choose,
          visits,
          alts,
        });
        const { samples: own, ...rest } = w;
        samples.push(...own);
        log.push({ run: r, build: bd.label, load, ...rest });
        if (visits.length && !visited(w.shown, visits))
          console.warn("run " + r + " " + bd.label + ": pictures shown were only " + w.shown);
        const missing = scenes.filter((s) => !w.seen.includes(s));
        if (missing.length) console.warn("run " + r + " " + bd.label + ": not seen " + missing);
      }
    }
  } finally {
    for (const s of servers) s.close();
    for (const bd of builds) await bd.cleanup();
  }
  const stats = sceneStats(samples);
  console.log(
    "base " +
      (opts["base-dist"] ?? base) +
      " | new " +
      (opts["new-dist"] ?? next) +
      " | " +
      view.tag +
      " | " +
      lang +
      " | throttle " +
      throttle +
      "x | runs " +
      runs +
      " | fail " +
      (fail.length ? fail.join(",") : "none") +
      " | pick " +
      pick +
      " | choose " +
      (choose.length ? choose.join(",") : "none") +
      " | CPU load before runs (%): " +
      log.map((l) => l.load).join(", "),
  );
  console.log(statsTable(stats, scenes, SCENE_BUDGET));
  const walks = Object.fromEntries(
    builds.map((b) => [b.label, log.filter((l) => l.build === b.label).length]),
  );
  console.log("\n" + countsTable(loadCounts(samples, walks)));
  console.log("\npictures shown: " + [...new Set(log.map((l) => l.shown.join(" > ")))].join(" | "));
  if (opts["json"]) {
    const meta = { base, next, view, lang, throttle, runs, fail, pick, choose, visits };
    await writeFile(opts["json"], JSON.stringify({ meta, log, samples, stats }, null, 2));
  }
  return 0;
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
