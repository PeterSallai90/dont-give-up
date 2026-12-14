// UI art measurements for #54 (manual, not part of npm run check; the technical-artist pastes the
// output into the pull request). Three parts, each in a fresh headless Edge of our own
// (tools/art/browser.ts, GPU route as in the game, stopped by its own PID):
//   1. AC 8 (D36): decode plus drawImage of src/assets/ui/start-backdrop.svg on a blank page at the
//      phone view (default 360x640@2) under DevTools CPU throttle (default 4x), one cold browser
//      per run, timed as scene-measure.ts times the scene SVGs (Image.decode, then the drawImage
//      call). The picture is drawn as the CSS background draws it: cover, anchored bottom centre.
//      Budget: decode plus draw under 50 ms in every run, median under 40 ms. For information also
//      the real paint as the game shows it: a cold CSS background on a blank page, the time from
//      appending it to the second frame and the longest task (a 1 px canvas read-back is not used:
//      it moves the canvas off the GPU and costs about 480 ms for any SVG, default.svg as well).
//   2. AC 3 c: the lightest pixel of the picture behind each start-screen plate (title, heading,
//      note) at 360x640, 640x360 and 1280x720, sampled in the built game; the plate composited over
//      it and the text colour against the result (at least 4.5:1).
//   3. Plan R3: the longest main-thread task while the start screen loads, with the picture and
//      with its request blocked, under the same throttle. The picture joins late (showArt() after
//      Pixi has loaded, plan addendum of review round 1), so a run with the picture waits until it
//      is shown (at most 15 s) before it reads the long tasks; "picture shown at" is the time from
//      navigation to the later of .start-screen--art being set and the picture's response end.
// Parts 2 and 3 serve a production build: run `npm run build` first (or pass --dist).
// Run:  npx tsx tools/art/ui-measure.ts [--runs 5] [--throttle 4] [--view 360x640@2] [--dist dist]
//       [--only decode|plates|task]
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ArtBrowser } from "./browser";
import { relativeLuminance } from "./lib";
import { viewBoxOf } from "./raster";
import { serve } from "./scene-measure";
import { ms1, numberOpt, parseCli, parseViewport, spread, type Viewport } from "./scene-metrics";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const BACKDROP = "src/assets/ui/start-backdrop.svg";
export const UI_BUDGET = { decodeDrawMax: 50, decodeDrawMedian: 40, plateContrast: 4.5 };
const PLATES = [".start-screen__title", ".start-screen__heading", ".start-screen__note"];
const PLATE_VIEWS = ["360x640@2", "640x360@2", "1280x720@1"];
const PAGE_SHIM = "var __name = (f) => f; ";
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** "rgb(1, 2, 3)" or "rgba(1, 2, 3, 0.5)" (a computed style) to channels. */
export function cssRgba(v: string): Rgba {
  const m = /rgba?\(([^)]*)\)/u.exec(v);
  if (!m) throw new Error("not an rgb() colour: " + v);
  const p = (m[1] ?? "")
    .split(/[\s,/]+/u)
    .filter(Boolean)
    .map(Number);
  return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
}

/** Source-over of a colour with alpha on an opaque one. */
export function overRgb(top: Rgba, under: Rgb): Rgb {
  const a = top[3];
  return [0, 1, 2].map((i) =>
    Math.round((top[i] as number) * a + (under[i] as number) * (1 - a)),
  ) as Rgb;
}

/** WCAG contrast of two opaque colours. */
export function contrastRgb(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(...a);
  const lb = relativeLuminance(...b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const hex = (c: Rgb): string =>
  "#" +
  c
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

async function phone(b: ArtBrowser, v: Viewport): Promise<void> {
  await b.send("Emulation.setDeviceMetricsOverride", {
    width: v.w,
    height: v.h,
    deviceScaleFactor: v.dpr,
    mobile: v.w < 1000,
  });
}

// ---------- 1. Decode plus draw ----------

const DECODE_SCRIPT =
  PAGE_SHIM +
  "(" +
  (async (uri: string, w: number, h: number, dpr: number, bw: number, bh: number) => {
    const img = new Image();
    const t0 = performance.now();
    img.src = uri;
    await img.decode();
    const t1 = performance.now();
    const c = document.createElement("canvas");
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    document.body.append(c);
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    const s = Math.max(c.width / bw, c.height / bh);
    ctx.drawImage(img, (c.width - bw * s) / 2, c.height - bh * s, bw * s, bh * s);
    const t2 = performance.now();
    return { decode: t1 - t0, draw: t2 - t1 };
  }).toString() +
  ")";

type DecodeRun = { run: number; decode: number; draw: number; total: number };

async function measureDecode(view: Viewport, runs: number, throttle: number): Promise<DecodeRun[]> {
  const svg = await readFile(resolve(ROOT, BACKDROP), "utf8");
  const board = viewBoxOf(svg);
  const uri = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
  const out: DecodeRun[] = [];
  for (let run = 1; run <= runs; run++) {
    const b = await ArtBrowser.launch({ gpu: true });
    try {
      await b.load("<!doctype html><body style='margin:0'></body>", view.w, view.h, view.dpr);
      await b.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      const args = [uri, view.w, view.h, view.dpr, board.w, board.h].map((a) => JSON.stringify(a));
      const r = await b.evaluate<{ decode: number; draw: number }>(
        DECODE_SCRIPT + "(" + args.join(",") + ")",
      );
      out.push({ run, ...r, total: r.decode + r.draw });
    } finally {
      await b.close();
    }
  }
  return out;
}

const PAINT_SCRIPT =
  PAGE_SHIM +
  "(" +
  (async (uri: string) => {
    const lt: number[] = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) lt.push(e.duration);
    }).observe({ type: "longtask" });
    const t0 = performance.now();
    const d = document.createElement("div");
    d.style.cssText =
      "position:fixed;inset:0;background:#1D222B url(" + uri + ") 50% 100% / cover no-repeat";
    document.body.append(d);
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))),
    );
    const t1 = performance.now();
    await new Promise((r) => setTimeout(r, 500));
    return { paint: t1 - t0, longest: Math.max(0, ...lt) };
  }).toString() +
  ")";

type PaintRun = { run: number; paint: number; longest: number };

async function measurePaint(view: Viewport, runs: number, throttle: number): Promise<PaintRun[]> {
  const svg = await readFile(resolve(ROOT, BACKDROP), "utf8");
  const uri = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
  const out: PaintRun[] = [];
  for (let run = 1; run <= runs; run++) {
    const b = await ArtBrowser.launch({ gpu: true });
    try {
      await b.load("<!doctype html><body style='margin:0'></body>", view.w, view.h, view.dpr);
      await b.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      const r = await b.evaluate<{ paint: number; longest: number }>(
        PAINT_SCRIPT + "(" + JSON.stringify(uri) + ")",
      );
      out.push({ run, ...r });
    } finally {
      await b.close();
    }
  }
  return out;
}

// ---------- 2. The picture behind the plates ----------

const VIS = (sel: string): string =>
  "(()=>{const e=document.querySelector(" +
  JSON.stringify(sel) +
  ");if(!e)return false;" +
  "const r=e.getBoundingClientRect();return r.width>0&&r.height>0})()";

/** In the page: draws the start screen's own background as CSS does and reads each plate's box. */
const PLATE_SCRIPT =
  PAGE_SHIM +
  "(" +
  (async (sels: string[], bw: number, bh: number) => {
    const scr = document.querySelector<HTMLElement>(".start-screen");
    if (!scr) throw new Error("no start screen");
    const url = /url\("?([^")]+)"?\)/u.exec(getComputedStyle(scr).backgroundImage)?.[1];
    if (!url) throw new Error("no background image on .start-screen");
    const img = new Image();
    img.src = url;
    await img.decode();
    const dpr = devicePixelRatio;
    const box = scr.getBoundingClientRect();
    const c = document.createElement("canvas");
    c.width = Math.round(box.width * dpr);
    c.height = Math.round(box.height * dpr);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2d context");
    const s = Math.max(c.width / bw, c.height / bh);
    ctx.drawImage(img, (c.width - bw * s) / 2, c.height - bh * s, bw * s, bh * s);
    const lum = (v: number): number => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return sels.map((sel) => {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) return { sel, missing: true };
      const r = el.getBoundingClientRect();
      const x0 = Math.max(0, Math.floor((r.left - box.left) * dpr));
      const y0 = Math.max(0, Math.floor((r.top - box.top) * dpr));
      const w = Math.min(c.width - x0, Math.ceil(r.width * dpr));
      const h = Math.min(c.height - y0, Math.ceil(r.height * dpr));
      const d = ctx.getImageData(x0, y0, w, h).data;
      let best = [0, 0, 0];
      let bestY = -1;
      for (let i = 0; i < d.length; i += 4) {
        const y =
          0.2126 * lum(d[i] ?? 0) + 0.7152 * lum(d[i + 1] ?? 0) + 0.0722 * lum(d[i + 2] ?? 0);
        if (y > bestY) {
          bestY = y;
          best = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
        }
      }
      const cs = getComputedStyle(el);
      return {
        sel,
        missing: false,
        lightest: best,
        plate: cs.backgroundColor,
        text: cs.color,
        box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      };
    });
  }).toString() +
  ")";

type PlateRow = {
  view: string;
  sel: string;
  lightest: string;
  lum: number;
  behind: string;
  contrast: number;
  box: number[];
};

async function measurePlates(url: string, board: { w: number; h: number }): Promise<PlateRow[]> {
  const rows: PlateRow[] = [];
  for (const tag of PLATE_VIEWS) {
    const view = parseViewport(tag);
    const b = await ArtBrowser.launch({ gpu: true });
    try {
      await phone(b, view);
      await b.navigate(url);
      for (let t = 0; t < 15000 && !(await b.evaluate<boolean>(VIS(".mode-card"))); t += 100)
        await sleep(100);
      await sleep(800);
      const res = await b.evaluate<
        {
          sel: string;
          missing: boolean;
          lightest?: Rgb;
          plate?: string;
          text?: string;
          box?: number[];
        }[]
      >(PLATE_SCRIPT + "(" + JSON.stringify(PLATES) + "," + board.w + "," + board.h + ")");
      for (const r of res) {
        if (r.missing || !r.lightest || !r.plate || !r.text) throw new Error(tag + ": no " + r.sel);
        const behind = overRgb(cssRgba(r.plate), r.lightest);
        const text = cssRgba(r.text).slice(0, 3) as Rgb;
        rows.push({
          view: tag,
          sel: r.sel,
          lightest: hex(r.lightest),
          lum: relativeLuminance(...r.lightest),
          behind: hex(behind),
          contrast: contrastRgb(text, behind),
          box: r.box ?? [],
        });
      }
    } finally {
      await b.close();
    }
  }
  return rows;
}

// ---------- 3. Longest task on the start screen, with and without the picture ----------

const LONGTASKS =
  "(() => { const t = []; window.__longtasks = t; new PerformanceObserver((l) => {" +
  " for (const e of l.getEntries()) t.push([e.startTime, e.duration]); })" +
  ".observe({ type: 'longtask', buffered: true }); })()";

/** Records when .start-screen--art is first set (ms from navigation) in window.__artAt. */
const ART_AT =
  "(() => { window.__artAt = -1; const seen = () => { if (window.__artAt < 0 &&" +
  " document.querySelector('.start-screen--art')) window.__artAt = performance.now(); };" +
  " new MutationObserver(seen).observe(document, { subtree: true, childList: true," +
  " attributes: true, attributeFilter: ['class'] }); })()";

/** The time the picture is shown (ms from navigation), or -1 while it is not yet. */
const SHOWN_AT =
  "(() => { const r = performance.getEntriesByType('resource').find((e) =>" +
  " e.name.includes('start-backdrop') && e.responseEnd > 0 &&" +
  " (e.transferSize > 0 || e.decodedBodySize > 0));" +
  " return r && window.__artAt >= 0 ? Math.max(r.responseEnd, window.__artAt) : -1; })()";

/**
 * After the tasks are read: the picture's own URL must decode (img.decode()) and draw visible
 * pixels on a canvas, and the start screen's layer must carry it at full opacity, so a file the
 * browser cannot decode never counts as "loaded".
 */
const DRAWN =
  "(async () => { const r = performance.getEntriesByType('resource').find((e) =>" +
  " e.name.includes('start-backdrop')); if (!r) return 'no request';" +
  " const img = new Image(); img.src = r.name;" +
  " try { await img.decode(); } catch (e) { return 'decode failed: ' + e; }" +
  " const c = document.createElement('canvas'); c.width = 64; c.height = 36;" +
  " const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 36);" +
  " const d = x.getImageData(0, 0, 64, 36).data; let n = 0;" +
  " for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;" +
  " if (n === 0) return 'drew no pixels';" +
  " const el = document.querySelector('.start-screen--art'); if (!el) return 'no art class';" +
  " const s = getComputedStyle(el, '::before');" +
  " if (!s.backgroundImage.includes('start-backdrop')) return 'layer has no picture';" +
  " return s.opacity === '1' ? 'ok' : 'layer opacity ' + s.opacity; })()";

/** ms from setting .start-screen--art until the picture's response ended, or -1. */
const ARRIVE_AFTER_CLASS =
  "(() => { const r = performance.getEntriesByType('resource').find((e) =>" +
  " e.name.includes('start-backdrop') && e.responseEnd > 0);" +
  " return r && window.__artAt >= 0 ? r.responseEnd - window.__artAt : -1; })()";

/** Layer fade (ui-quick token in theme.css); the picture fades in only if it is there by then. */
const FADE_MS = 160;

/** A run with the picture waits this long for it to be shown, then reads the tasks anyway. */
const PICTURE_TIMEOUT = 15000;

type TaskRun = {
  run: number;
  picture: boolean;
  longest: number;
  total: number;
  loaded: boolean;
  /** ms from navigation, -1 when not shown (blocked, or the 15 s timeout passed) */
  shownAt: number;
  /** "ok" when the picture decoded and drew in the page (DRAWN), else the reason; "-" blocked */
  drawn: string;
  /** ms from the class being set until the picture arrived; -1 when it did not */
  arrive: number;
};

async function measureTasks(
  url: string,
  view: Viewport,
  runs: number,
  throttle: number,
): Promise<TaskRun[]> {
  const out: TaskRun[] = [];
  for (let run = 1; run <= runs; run++) {
    for (const picture of run % 2 ? [true, false] : [false, true]) {
      const b = await ArtBrowser.launch({ gpu: true });
      try {
        await phone(b, view);
        await b.send("Network.enable");
        if (!picture) await b.send("Network.setBlockedURLs", { urls: ["*start-backdrop*"] });
        await b.send("Page.addScriptToEvaluateOnNewDocument", { source: LONGTASKS });
        await b.send("Page.addScriptToEvaluateOnNewDocument", { source: ART_AT });
        await b.send("Emulation.setCPUThrottlingRate", { rate: throttle });
        await b.navigate(url, 30000);
        for (let t = 0; t < 30000 && !(await b.evaluate<boolean>(VIS(".mode-card"))); t += 100)
          await sleep(100);
        // Both sides settle 4 s after the cards; a run with the picture also waits for it to be
        // shown (at most PICTURE_TIMEOUT), then 1 s more for the tasks that follow it.
        const cardsAt = Date.now();
        let shownAt = -1;
        if (picture) {
          for (let t = 0; t < PICTURE_TIMEOUT; t += 100) {
            shownAt = await b.evaluate<number>(SHOWN_AT);
            if (shownAt >= 0) break;
            await sleep(100);
          }
          if (shownAt >= 0) await sleep(1000);
        }
        await sleep(Math.max(0, 4000 - (Date.now() - cardsAt)));
        const lt = await b.evaluate<[number, number][]>("window.__longtasks");
        if (shownAt < 0) shownAt = await b.evaluate<number>(SHOWN_AT);
        const drawn = picture ? await b.evaluate<string>(DRAWN) : "-";
        const arrive = picture ? await b.evaluate<number>(ARRIVE_AFTER_CLASS) : -1;
        out.push({
          run,
          picture,
          longest: Math.max(0, ...lt.map((x) => x[1])),
          total: lt.reduce((s, x) => s + x[1], 0),
          loaded: shownAt >= 0 && drawn === "ok",
          shownAt,
          drawn,
          arrive,
        });
      } finally {
        await b.close();
      }
    }
  }
  return out;
}

/** Part 3 pass line (plan addendum): with picture median <= blocked median + 50 ms, all drawn. */
function taskVerdict(t: readonly TaskRun[]): string {
  const withPic = t.filter((r) => r.picture);
  const med = (p: boolean): number =>
    spread(t.filter((r) => r.picture === p).map((r) => r.longest)).median;
  const within = med(true) <= med(false) + 50;
  const allLoaded = withPic.every((r) => r.loaded);
  const fades = withPic.filter((r) => r.arrive >= 0 && r.arrive < FADE_MS).length;
  return (
    "with picture median " +
    ms1(med(true)) +
    " ms <= blocked median " +
    ms1(med(false)) +
    " + 50 ms: " +
    (within ? "yes" : "no") +
    "; picture loaded, decoded and drawn in every run: " +
    (allLoaded ? "yes" : "no") +
    " -> " +
    (within && allLoaded ? "PASS" : "FAIL") +
    "\n\n" +
    "fade (" +
    FADE_MS +
    " ms): the picture arrived inside the fade in " +
    fades +
    " of " +
    withPic.length +
    " runs" +
    (fades === withPic.length
      ? " (it fades in)"
      : fades === 0
        ? " (it pops in after the fade has ended)"
        : " (mixed)")
  );
}

// ---------- CLI ----------

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const runs = numberOpt(opts["runs"], 5, "runs");
  const throttle = numberOpt(opts["throttle"], 4, "throttle");
  const view = parseViewport(opts["view"] ?? "360x640@2");
  const only = opts["only"];
  let ok = true;
  const lines: string[] = [];
  if (!only || only === "decode") {
    const d = await measureDecode(view, runs, throttle);
    const tot = spread(d.map((r) => r.total));
    const pass = tot.max < UI_BUDGET.decodeDrawMax && tot.median < UI_BUDGET.decodeDrawMedian;
    ok &&= pass;
    lines.push(
      "## start-backdrop.svg decode + draw, " +
        view.tag +
        ", CPU " +
        throttle +
        "x, " +
        runs +
        " runs",
      "",
      "| run | decode ms | draw ms | decode + draw ms |",
      "| --- | --- | --- | --- |",
      ...d.map(
        (r) =>
          "| " + r.run + " | " + ms1(r.decode) + " | " + ms1(r.draw) + " | " + ms1(r.total) + " |",
      ),
      "",
      "decode + draw min / median / max: " +
        ms1(tot.min) +
        " / " +
        ms1(tot.median) +
        " / " +
        ms1(tot.max) +
        " ms (budget: every run < " +
        UI_BUDGET.decodeDrawMax +
        ", median < " +
        UI_BUDGET.decodeDrawMedian +
        "): " +
        (pass ? "PASS" : "FAIL"),
      "",
    );
    const p = await measurePaint(view, runs, throttle);
    const ps = spread(p.map((r) => r.paint));
    lines.push(
      "Information: the cold CSS background on a blank page " +
        "(append to the second frame, longest task):",
      "",
      "| run | to second frame ms | longest task ms |",
      "| --- | --- | --- |",
      ...p.map((r) => "| " + r.run + " | " + ms1(r.paint) + " | " + ms1(r.longest) + " |"),
      "",
      "to second frame min / median / max: " +
        ms1(ps.min) +
        " / " +
        ms1(ps.median) +
        " / " +
        ms1(ps.max) +
        " ms",
      "",
    );
  }
  if (!only || only === "plates" || only === "task") {
    const dist = resolve(ROOT, opts["dist"] ?? "dist");
    const server = await serve(dist);
    try {
      const port = (server.address() as { port: number }).port;
      const url = "http://127.0.0.1:" + port + "/?lang=" + (opts["lang"] ?? "en");
      if (!only || only === "plates") {
        const svg = await readFile(resolve(ROOT, BACKDROP), "utf8");
        const rows = await measurePlates(url, viewBoxOf(svg));
        const pass = rows.every((r) => r.contrast >= UI_BUDGET.plateContrast);
        ok &&= pass;
        lines.push(
          "## Lightest picture colour behind each plate (text over plate over that colour)",
          "",
          "| view | plate | box x y w h | lightest | luminance | plate over it | text contrast |",
          "| --- | --- | --- | --- | --- | --- | --- |",
          ...rows.map(
            (r) =>
              "| " +
              r.view +
              " | " +
              r.sel +
              " | " +
              r.box.join(" ") +
              " | " +
              r.lightest +
              " | " +
              r.lum.toFixed(3) +
              " | " +
              r.behind +
              " | " +
              r.contrast.toFixed(2) +
              ":1 |",
          ),
          "",
          "min contrast " +
            Math.min(...rows.map((r) => r.contrast)).toFixed(2) +
            ":1 (at least " +
            UI_BUDGET.plateContrast +
            ":1): " +
            (pass ? "PASS" : "FAIL"),
          "",
        );
      }
      if (!only || only === "task") {
        const t = await measureTasks(url, view, runs, throttle);
        const side = (p: boolean): string => {
          const s = spread(t.filter((r) => r.picture === p).map((r) => r.longest));
          return ms1(s.min) + " / " + ms1(s.median) + " / " + ms1(s.max);
        };
        lines.push(
          "## Longest main-thread task on the start screen, " +
            view.tag +
            ", CPU " +
            throttle +
            "x (information)",
          "",
          "| run | picture | longest task ms | all long tasks ms | picture loaded |" +
            " picture shown at ms | decoded + drawn | arrived after class ms |",
          "| --- | --- | --- | --- | --- | --- | --- | --- |",
          ...t.map(
            (r) =>
              "| " +
              r.run +
              " | " +
              (r.picture ? "yes" : "blocked") +
              " | " +
              ms1(r.longest) +
              " | " +
              ms1(r.total) +
              " | " +
              (r.loaded ? "yes" : "no") +
              " | " +
              (r.shownAt >= 0 ? ms1(r.shownAt) : "-") +
              " | " +
              r.drawn +
              " | " +
              (r.arrive >= 0 ? ms1(r.arrive) : "-") +
              " |",
          ),
          "",
          "longest task min / median / max: with picture " +
            side(true) +
            " ms, blocked " +
            side(false) +
            " ms",
          "",
          taskVerdict(t),
          "",
        );
        if (!t.filter((r) => r.picture).every((r) => r.loaded)) ok = false;
      }
    } finally {
      server.close();
    }
  }
  console.log(lines.join("\n"));
  return ok ? 0 : 1;
}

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
