// Scene load timing in the game (#79 AC 1 and 2; reused by #75, #76 and #90): the production
// build of a base ref and of the new state, measured in one session. Each run is a fresh headless
// Edge of our own (tools/art/browser.ts, GPU route as in the game) that walks the story in the
// chosen language with reduced motion at a phone viewport under DevTools CPU throttle. Hooks on
// Image.decode and drawImage time each scene SVG; long tasks give the whole load task.
// Manual tool, not part of npm run check; the pure parts are in scene-metrics.ts.
import { spawn, spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { cpus } from "node:os";
import { mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ArtBrowser } from "./browser";
import { npmCommand, removeBuildDir } from "./temp-build";
import {
  SCENE_BUDGET,
  cpuBusyShare,
  isSceneAsset,
  listOpt,
  numberOpt,
  parseCli,
  parseViewport,
  sceneNameOf,
  sceneStats,
  statsTable,
  taskOf,
  type LoadSample,
  type Viewport,
} from "./scene-metrics";

const USAGE = [
  "npx tsx tools/art/scene-measure.ts [--base <ref>] [--new worktree|<ref>]",
  "  [--base-dist <dir>] [--new-dist <dir>] [--scenes a,b] [--runs 5] [--throttle 4]",
  "  [--view 360x640@2] [--lang hu] [--step-ms 700] [--max-steps 200] [--max-load 15]",
  "  [--fail <scene,...>] [--json <file>]",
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
export async function serve(dist: string, fail: readonly string[] = []): Promise<Server> {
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
          res.end(data);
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

/** Page hooks: every scene SVG decode and its drawImage, and the long tasks. */
const HOOK =
  PAGE_SHIM +
  "(" +
  (() => {
    const w = window as unknown as Record<string, unknown>;
    const loads: object[] = [];
    const longtasks: [number, number][] = [];
    w["__loads"] = loads;
    w["__longtasks"] = longtasks;
    type Tagged = HTMLImageElement & { __head?: string; __t0?: number; __dec?: number };
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function (this: Tagged): Promise<void> {
      const src = this.src || "";
      if (!src.startsWith("data:image/svg+xml")) return decode.call(this);
      const t0 = performance.now();
      const c = src.indexOf(",");
      let head = src.slice(c + 1, c + 900).replace(/%[0-9A-Fa-f]?$/, "");
      try {
        head = decodeURIComponent(head);
      } catch {
        head = "";
      }
      this.__head = head;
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
        loads.push({ head: img.__head, decode: img.__dec, draw: end - t0, t0: img.__t0, end });
      }
    };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) longtasks.push([e.startTime, e.duration]);
    }).observe({ type: "longtask", buffered: true });
  }).toString() +
  ")()";

/** One click on the first visible control of the story flow; its selector and text, or "none". */
const stepScript = (introSel: string): string =>
  PAGE_SHIM +
  "(" +
  ((introSel: string) => {
    const vis = (b: HTMLButtonElement): boolean =>
      !b.disabled && b.offsetParent !== null && !b.closest("[hidden]");
    const order = [
      ".tutorial-card__close",
      ".mode-card",
      ".minigame-actions__button",
      introSel,
      ".story-screen__continue",
      ".story-choice",
    ];
    for (const sel of order) {
      const bs = [...document.querySelectorAll<HTMLButtonElement>(sel)].filter(vis);
      const b = sel === ".minigame-actions__button" ? bs[bs.length - 1] : bs[0];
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
  ")";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The busy CPU share over one second, in percent. */
async function cpuLoad(): Promise<number> {
  const a = cpus();
  await sleep(1000);
  return Math.round(cpuBusyShare(a, cpus()) * 1000) / 10;
}

type Walk = { samples: LoadSample[]; steps: number; seen: string[] };

async function walk(
  url: string,
  build: string,
  runNo: number,
  view: Viewport,
  o: { throttle: number; scenes: string[]; stepMs: number; maxSteps: number },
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
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await b.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    await b.navigate(url);
    await sleep(1500);
    await b.send("Emulation.setCPUThrottlingRate", { rate: o.throttle });
    // The intro (#19): Skip by default; for the beats Next, which plays the five beats.
    const script = stepScript(
      o.scenes.some((s) => s.startsWith("beat_"))
        ? ".intro-controls__next"
        : ".intro-controls__skip",
    );
    const seen = new Set<string>();
    const route: string[] = [];
    for (let step = 0; step < o.maxSteps; step++) {
      route.push(await b.evaluate<string>(script));
      await sleep(o.stepMs);
      const heads = await b.evaluate<string[]>("window.__loads.map((l) => l.head)");
      for (const h of heads) seen.add(sceneNameOf(h) ?? "?");
      if (o.scenes.every((s) => seen.has(s))) break;
      if (route.length > 6 && route.slice(-6).every((r) => r === "none")) break;
    }
    await sleep(1500);
    const loads =
      await b.evaluate<{ head: string; decode: number; draw: number; t0: number; end: number }[]>(
        "window.__loads",
      );
    const lt = await b.evaluate<[number, number][]>("window.__longtasks");
    const samples = loads.map((l) => ({
      run: runNo,
      build,
      name: sceneNameOf(l.head) ?? "?",
      decode: l.decode,
      draw: l.draw,
      t0: l.t0,
      end: l.end,
      task: taskOf(lt, l.t0, l.end),
    }));
    return { samples, steps: route.length, seen: [...seen] };
  } finally {
    await b.close();
  }
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["help"]) {
    console.log(USAGE);
    return 0;
  }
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
  const builds: { label: string; dist: string; cleanup: () => Promise<void> }[] = [];
  const servers: Server[] = [];
  const samples: LoadSample[] = [];
  const log: { run: number; build: string; load: number; steps: number; seen: string[] }[] = [];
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
      urls.set(bd.label, "http://127.0.0.1:" + port + "/?lang=" + encodeURIComponent(lang));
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
        });
        samples.push(...w.samples);
        log.push({ run: r, build: bd.label, load, steps: w.steps, seen: w.seen });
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
      " | CPU load before runs (%): " +
      log.map((l) => l.load).join(", "),
  );
  console.log(statsTable(stats, scenes, SCENE_BUDGET));
  if (opts["json"]) {
    const meta = { base, next, view, lang, throttle, runs, fail };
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
