// The paint time of the letter edge (#150 AC 16): the old edge (20 hard plus 2 soft shadows, set
// by this tool only) against the edge of src/ui/theme.css, on the page of glass-contrast.ts, in our
// own headless Edge with GPU rasterisation as in the game, CPU throttled, motion allowed (the box
// fade runs). The picture stays the same during a run, so only the text, its edge and the fade are
// painted. Manual tool, not part of npm run check; the limits are in paint-verdict.ts.
//   npx tsx tools/art/glass-paint.ts
// Exit code 0 only when both pixel ratios pass.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ArtBrowser } from "./browser";
import { intervalsInWindow, summarise } from "./frame-metrics";
import { buildPage, call } from "./glass-contrast";
import type { GlassScreen, GlassShown, PaintRecord } from "./glass-page";
import {
  judgePaint,
  PAINT_SETUP,
  paintOutcome,
  type PaintRun,
  type PaintVerdict,
} from "./paint-verdict";
import { serve } from "./scene-measure";
import { walkScreens } from "./story-box";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** Between two line changes; longer than the 200 ms fade. */
const GAP_MS = 300;

/** The edge before D66: the 20 whole-pixel offsets of the 2 px disc and the two soft layers. */
function oldEdgeCss(): string {
  const layers: string[] = [];
  for (let x = -2; x <= 2; x++)
    for (let y = -2; y <= 2; y++)
      if ((x !== 0 || y !== 0) && !(Math.abs(x) === 2 && Math.abs(y) === 2))
        layers.push(x + "px " + y + "px var(--ui-ink)");
  layers.push("0 0 4px var(--ui-ink)", "0 0 4px var(--ui-ink)");
  return (
    ".story-screen .story-screen__box .story-screen__line { text-shadow: " +
    layers.join(", ") +
    " !important; }"
  );
}

type Edge = "old" | "new";
const EDGE_CSS: Record<Edge, string> = { old: oldEdgeCss(), new: "" };
/** The shadows each edge must have on the screen, or the comparison measures something else. */
const EDGE_LAYERS: Record<Edge, number> = { old: 22, new: 34 };

/** Puts the edge in place and checks that the screen has it. */
async function useEdge(b: ArtBrowser, edge: Edge): Promise<void> {
  await b.evaluate(call("probeStyle", EDGE_CSS[edge]));
  const got = await b.evaluate<number>(call("edgeLayers"));
  if (got !== EDGE_LAYERS[edge])
    throw new Error(edge + " edge: " + got + " shadows, expected " + EDGE_LAYERS[edge]);
}

interface TraceEvent {
  name: string;
  ph: string;
  dur?: number;
}

/** Paint and raster time of one traced run, ms per line change (information). */
async function traced(b: ArtBrowser, work: () => Promise<unknown>): Promise<string> {
  const events: TraceEvent[] = [];
  let complete = (): void => undefined;
  const done = new Promise<void>((r) => (complete = r));
  b.on("Tracing.dataCollected", (p) => events.push(...(p as { value: TraceEvent[] }).value));
  b.on("Tracing.tracingComplete", () => complete());
  await b.send("Tracing.start", {
    transferMode: "ReportEvents",
    traceConfig: {
      includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline"],
    },
  });
  await work();
  await b.send("Tracing.end");
  await done;
  const per = (name: string): string => {
    const found = events.filter((e) => e.name === name && e.ph === "X");
    if (found.length === 0) return "not recorded";
    const ms = found.reduce((sum, e) => sum + (e.dur ?? 0), 0) / 1000;
    return (ms / PAINT_SETUP.lineChanges).toFixed(2) + " ms";
  };
  return "paint " + per("Paint") + ", raster " + per("RasterTask") + " per line change";
}

/** The screens of one run: see-through and 90 % lines of the cabin in turn, the real walk text. */
async function pickScreens(b: ArtBrowser): Promise<GlassScreen[]> {
  const lines: GlassScreen[] = walkScreens()
    .screens.filter(
      (s) =>
        s.lang === PAINT_SETUP.lang &&
        s.scene === "cabin" &&
        !s.options &&
        s.cast.startsWith("family_huddle"),
    )
    .map((s) => ({ lang: PAINT_SETUP.lang, scene: s.scene, cast: s.cast, text: s.text }));
  const shown = await b.evaluate<GlassShown[]>(call("boxes", lines));
  const glass = lines.filter((_, i) => shown[i]?.glass);
  const solid = lines.filter((_, i) => !shown[i]?.glass);
  const half = PAINT_SETUP.lineChanges / 2;
  if (glass.length < half || solid.length < half)
    throw new Error("too few lines: " + glass.length + " see-through, " + solid.length + " solid");
  // A 90 % screen first (the state before the first change), then see-through, 90 %, and so on.
  const out = [solid[half % solid.length] as GlassScreen];
  for (let i = 0; i < half; i++) out.push(glass[i] as GlassScreen, solid[i] as GlassScreen);
  return out;
}

async function record(b: ArtBrowser, screens: GlassScreen[]): Promise<PaintRun> {
  const got = await b.evaluate<PaintRecord>(call("paint", screens, GAP_MS));
  if (got.glass.some((g, i) => g !== (i % 2 === 0)))
    throw new Error("the line changes do not alternate between see-through and 90 %");
  const gaps = intervalsInWindow(got.stamps, got.start, got.end);
  return { ...summarise(gaps), longestTaskMs: got.longestTaskMs };
}

const show = (edge: Edge, i: number, r: PaintRun): string =>
  [
    "  " + edge + " edge, run " + (i + 1) + ": " + r.frames + " frames",
    "median " + r.median.toFixed(2) + " ms",
    "over 25 ms " + (r.over25Share * 100).toFixed(2) + " %",
    "longest task " + (r.longestTaskMs ? r.longestTaskMs.toFixed(0) + " ms" : "under 50 ms"),
  ].join(", ");

/** One set of one ratio: the edges in turn, then one traced run of each for information. */
async function measureSet(url: string, ratio: number): Promise<PaintVerdict> {
  const b = await ArtBrowser.launch({ gpu: true });
  try {
    await b.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
    const [width, height] = PAINT_SETUP.window.split("x").map(Number);
    await b.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: ratio,
      mobile: false,
    });
    await b.navigate(url);
    for (let i = 0; !(await b.evaluate<boolean>("'glassPage' in window")); i++) {
      if (i > 200) throw new Error("the gate page did not start");
      await new Promise((r) => setTimeout(r, 50));
    }
    const screens = await pickScreens(b);
    await b.evaluate(call("show", screens[1], "worn"));
    await b.send("Emulation.setCPUThrottlingRate", { rate: PAINT_SETUP.throttle });
    const runs: Record<Edge, PaintRun[]> = { old: [], new: [] };
    for (let i = 0; i < PAINT_SETUP.runs; i++)
      for (const edge of ["old", "new"] as const) {
        await b.evaluate(call("show", screens[1], "worn"));
        await useEdge(b, edge);
        const got = await record(b, screens);
        runs[edge].push(got);
        console.log(show(edge, i, got));
      }
    for (const edge of ["old", "new"] as const) {
      await b.evaluate(call("show", screens[1], "worn"));
      await useEdge(b, edge);
      console.log("  " + edge + " edge: " + (await traced(b, () => record(b, screens))));
    }
    return judgePaint(runs);
  } finally {
    await b.close();
  }
}

async function main(): Promise<number> {
  const git = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" });
  console.log("commit " + git.stdout.trim() + ", " + JSON.stringify(PAINT_SETUP));
  const dist = await buildPage();
  const server = await serve(dist);
  const outcomes: string[] = [];
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no server port");
    const url = "http://127.0.0.1:" + address.port + "/tools/art/glass-page.html";
    for (const ratio of PAINT_SETUP.ratios) {
      console.log("\nratio " + ratio);
      const first = await measureSet(url, ratio);
      let outcome = paintOutcome(first.status);
      if (outcome === "rerun") {
        console.log("ratio " + ratio + ": invalid set (old edge over a limit), run again once");
        outcome = paintOutcome(first.status, (await measureSet(url, ratio)).status);
      }
      console.log("ratio " + ratio + ": " + outcome);
      outcomes.push(outcome);
    }
  } finally {
    server.close();
    rmSync(dist, { recursive: true, force: true });
  }
  const passed = outcomes.every((o) => o === "pass");
  console.log("\npaint verdict: " + (passed ? "pass" : "NOT PASS (" + outcomes.join(", ") + ")"));
  return passed ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e);
    process.exit(2);
  },
);
