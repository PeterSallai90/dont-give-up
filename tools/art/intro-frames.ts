// Frame times of the intro (#100 AC 8): the #19 build (base) against the snow build with the stored
// switch On and with it Off, five alternating runs each, in a phone viewport portrait and
// landscape under DevTools CPU throttle, motion allowed (reduced motion is NOT emulated). The
// window runs from the first line of the intro to the moment the live line becomes line 5; the
// requestAnimationFrame intervals inside it are the metric. The stored preference is seeded
// before load (a script on the new document), so no test hook exists in player code. A CPU-side
// proxy: it cannot see GPU fill or overdraw on a phone. Manual tool, not part of npm run check;
// the pure parts are in frame-metrics.ts.
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Server } from "node:http";
import { ArtBrowser } from "./browser";
import {
  intervalsInWindow,
  judge,
  summarise,
  MEDIAN_LIMIT_MS,
  SHARE_ABOVE_BASE,
  SHARE_LIMIT,
  type RunSummary,
} from "./frame-metrics";
import { buildOf, serve } from "./scene-measure";
import { listOpt, numberOpt, parseCli, parseViewport, type Viewport } from "./scene-metrics";

const USAGE = [
  "npx tsx tools/art/intro-frames.ts [--base <ref>] [--new worktree|<ref>]",
  "  [--base-dist <dir>] [--new-dist <dir>] [--views 360x640@2,640x360@2] [--runs 5]",
  "  [--throttle 4] [--lang en] [--max-wait 90] [--json <file>]",
].join("\n");

const DEFAULTS = {
  base: "origin/develop",
  next: "worktree",
  views: ["360x640@2", "640x360@2"],
  runs: 5,
  throttle: 4,
  lang: "en",
  maxWaitS: 90,
};

type Variant = "base" | "on" | "off";
const VARIANTS: readonly Variant[] = ["base", "on", "off"];

/** Page code (no tsx helper: this string runs as is): seeds the preference, records rAF. */
const pageScript = (effects: boolean): string =>
  "(" +
  `function () {
    var key = "dontgiveup.prefs.1:" + new URL("./", location.href).pathname;
    try { localStorage.setItem(key, JSON.stringify({ effects: ${String(effects)} })); } catch (e) {}
    var raf = [];
    var texts = [];
    var starts = [];
    window.__raf = raf;
    window.__texts = texts;
    window.__starts = starts;
    function frame(t) { raf.push(t); requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
    new MutationObserver(function () {
      var screen = document.querySelector("[data-intro]");
      var line = document.querySelector(".story-screen__line");
      if (!screen || !line) return;
      var text = line.textContent || "";
      if (text && texts[texts.length - 1] !== text) { texts.push(text); starts.push(performance.now()); }
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
  }` +
  ")()";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** One run of one build: the intervals of the frames between line 1 and line 5, or an error. */
async function measure(
  url: string,
  effects: boolean,
  view: Viewport,
  o: { throttle: number; maxWaitS: number },
): Promise<RunSummary> {
  const b = await ArtBrowser.launch({ gpu: true });
  try {
    await b.send("Runtime.enable");
    await b.send("Emulation.setDeviceMetricsOverride", {
      width: view.w,
      height: view.h,
      deviceScaleFactor: view.dpr,
      mobile: true,
    });
    await b.addScriptOnNewDocument(pageScript(effects));
    await b.navigate(url);
    await sleep(1500);
    await b.send("Emulation.setCPUThrottlingRate", { rate: o.throttle });
    const clicked = await b.evaluate<boolean>(
      "(() => { const c = document.querySelector('.mode-card'); if (!c) return false; c.click(); return true; })()",
    );
    if (!clicked) throw new Error("no mode card on the start screen");
    // No tap, no Pause: the intro plays by itself until its fifth line shows.
    let starts: number[] = [];
    for (let waited = 0; waited < o.maxWaitS * 1000; waited += 500) {
      await sleep(500);
      starts = await b.evaluate<number[]>("window.__starts");
      if (starts.length >= 5) break;
    }
    if (starts.length < 5)
      throw new Error("the intro did not reach line 5 (" + starts.length + ")");
    const raf = await b.evaluate<number[]>("window.__raf");
    return summarise(intervalsInWindow(raf, starts[0] ?? 0, starts[4] ?? 0));
  } finally {
    await b.close();
  }
}

const fmt = (r: RunSummary): string =>
  r.frames +
  " frames, median " +
  r.median.toFixed(1) +
  " ms, over 25 ms " +
  (r.over25Share * 100).toFixed(1) +
  " %";

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if (opts["help"]) {
    console.log(USAGE);
    return 0;
  }
  const base = opts["base"] ?? DEFAULTS.base;
  const next = opts["new"] ?? DEFAULTS.next;
  const views = listOpt(opts["views"], DEFAULTS.views).map(parseViewport);
  const runs = numberOpt(opts["runs"], DEFAULTS.runs, "runs");
  const throttle = numberOpt(opts["throttle"], DEFAULTS.throttle, "throttle");
  const lang = opts["lang"] ?? DEFAULTS.lang;
  const maxWaitS = numberOpt(opts["max-wait"], DEFAULTS.maxWaitS, "max-wait");
  const builds: { label: "base" | "new"; dist: string; cleanup: () => Promise<void> }[] = [];
  const servers: Server[] = [];
  const results = new Map<string, RunSummary[]>();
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
      const s = await serve(bd.dist);
      servers.push(s);
      const port = (s.address() as { port: number }).port;
      urls.set(bd.label, "http://127.0.0.1:" + port + "/?lang=" + encodeURIComponent(lang));
    }
    for (const view of views) {
      for (let r = 0; r < runs; r++) {
        // Alternating order, so a drifting machine hits every variant alike.
        const order = r % 2 ? [...VARIANTS].reverse() : VARIANTS;
        for (const v of order) {
          const url = urls.get(v === "base" ? "base" : "new") ?? "";
          const sum = await measure(url, v !== "off", view, { throttle, maxWaitS });
          const key = view.tag + "|" + v;
          results.set(key, [...(results.get(key) ?? []), sum]);
          console.log(view.tag + " run " + (r + 1) + " " + v + ": " + fmt(sum));
        }
      }
    }
  } finally {
    for (const s of servers) s.close();
    for (const bd of builds) await bd.cleanup();
  }
  let worst = 0;
  const report: Record<string, unknown> = {};
  for (const view of views) {
    const get = (v: Variant): RunSummary[] => results.get(view.tag + "|" + v) ?? [];
    const verdict = judge({ base: get("base"), on: get("on"), off: get("off") });
    report[view.tag] = { runs: Object.fromEntries(VARIANTS.map((v) => [v, get(v)])), verdict };
    console.log(
      "\n" +
        view.tag +
        " | throttle " +
        throttle +
        "x | limits: median <= " +
        MEDIAN_LIMIT_MS +
        " ms, over 25 ms <= " +
        SHARE_LIMIT * 100 +
        " % and <= worst base + " +
        SHARE_ABOVE_BASE * 100 +
        " points | " +
        verdict.status.toUpperCase(),
    );
    for (const v of VARIANTS) {
      get(v).forEach((s, i) => {
        const ok = v === "base" ? "" : verdict[v][i]?.ok ? " ok" : " MISS";
        console.log("  " + v.padEnd(4) + " " + (i + 1) + ": " + fmt(s) + ok);
      });
    }
    if (verdict.status === "setup")
      console.log("  a base run missed the budget: setup problem, run again once");
    if (verdict.status !== "pass") worst = 1;
  }
  if (opts["json"])
    await writeFile(opts["json"], JSON.stringify({ base, next, throttle, runs, report }, null, 2));
  return worst;
}

// Runs only when executed directly, so tests can import this file without side effects.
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
