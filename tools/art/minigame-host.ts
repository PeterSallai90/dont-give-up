// The minigame host on the real story screen (#121 AC 1 to 6 and 8), in our own headless Edge, EN
// and HU, at the seven windows of HOST_GUARANTEE, with every trigger step of the story walk: every
// line before the trigger screen shown whole with no scrollbar (#165 AC 19, with a table of the
// patch lines), the round waiting, playing, at the result and after Try again (Easy) or at the result (Normal), a
// resumed step, a resize and back while playing, at the result and in a resumed round, and the
// small windows of AC 6, scrolled with real wheel input. Then the real app on a Vite dev server:
// real reloads before, during and after a round. Not checked here: the see-through box of AC 3. No
// trigger step of the story has a face behind its box; tests/story-screen-glass.test.ts covers that
// a trigger keeps the glass of its line. Manual tool, not part of npm run check; #21 and #165 run
// it again. Exit code 1 on a miss.
//   npx tsx tools/art/minigame-host.ts [--no-app]
import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";
import { HOST_FLOOR, HOST_GUARANTEE } from "../../src/minigames/host-size";
import type { GameMode } from "../../src/minigames/types";
import type { StoryStep } from "../../src/story/runner";
import { walkStory, WALK_LANGS, type Lang } from "../../tests/helpers/story-walk";
import { ArtBrowser } from "./browser";
import type { HostMeasure, Reach, Rect } from "./minigame-host-page";
import { BOX_CSS, BOX_ROOT, scriptTag } from "./story-box";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** AC 6: 200 % zoom of 640 x 360, and a window under 320 px high. */
const SMALL = [
  { w: 320, h: 180 },
  { w: 640, h: 280 },
];

interface View {
  w: number;
  h: number;
}
interface Trigger {
  lang: Lang;
  id: string;
  step: StoryStep;
}

const misses: string[] = [];
const fail = (where: string, what: string): void => void misses.push(where + ": " + what);

/** Every different trigger step of the story walk (lead-in lines and trigger line). */
function triggers(): Trigger[] {
  const found = new Map<string, Trigger>();
  for (const node of walkStory().nodes) {
    if (node.at !== "trigger") continue;
    for (const lang of WALK_LANGS) {
      const step = node.arrival[lang];
      const t = { lang, id: step.minigame as string, step };
      found.set(JSON.stringify([lang, t.id, step.lines]), t);
    }
  }
  return [...found.values()];
}

async function pageScript(): Promise<string> {
  const out = await build({
    root: ROOT,
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      target: "es2022",
      lib: { entry: ROOT + "tools/art/minigame-host-page.ts", name: "DguHost", formats: ["iife"] },
    },
  });
  const result = (Array.isArray(out) ? out[0] : out) as {
    output: { type: string; code?: string }[];
  };
  const code = result.output.find((o) => o.type === "chunk")?.code;
  if (!code) throw new Error("the minigame host page did not bundle");
  return code;
}

async function resize(browser: ArtBrowser, v: View): Promise<void> {
  await browser.send("Emulation.setDeviceMetricsOverride", {
    width: v.w,
    height: v.h,
    deviceScaleFactor: v.w < 1000 ? 2 : 1,
    mobile: false,
  });
}

const call = <T = void>(browser: ArtBrowser, fn: string, ...args: unknown[]): Promise<T> =>
  browser.evaluate<T>("hostPage." + fn + "(" + args.map((a) => JSON.stringify(a)).join(",") + ")");

const overlap = (a: Rect | null, b: Rect | null): boolean =>
  !!a &&
  !!b &&
  a.x < b.x + b.w - 0.5 &&
  b.x < a.x + a.w - 0.5 &&
  a.y < b.y + b.h - 0.5 &&
  b.y < a.y + a.h - 0.5;

const inside = (a: Rect, b: Rect): boolean =>
  a.x >= b.x - 0.5 &&
  a.y >= b.y - 0.5 &&
  a.x + a.w <= b.x + b.w + 0.5 &&
  a.y + a.h <= b.y + b.h + 0.5;

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** AC 1, 2: no scrollbar, no overlap, the host and the result row wholly visible and big enough. */
function checkRound(where: string, v: View, m: HostMeasure): void {
  const need = HOST_GUARANTEE.find((g) => g.window.w === v.w && g.window.h === v.h)?.host;
  if (m.scrolls.length) fail(where, "scrolls: " + m.scrolls.join(", "));
  const window = { x: 0, y: 0, w: v.w, h: v.h };
  for (const [name, r] of [
    ["host", m.host],
    ["result row", m.actions],
  ] as const) {
    if (!r) continue;
    if (!inside(r, window) || !inside(r, m.stage)) fail(where, name + " is not wholly visible");
    if (overlap(r, m.box)) fail(where, name + " overlaps the box");
    if (overlap(r, m.gear)) fail(where, name + " overlaps the gear");
  }
  if (overlap(m.host, m.actions)) fail(where, "host and result row overlap");
  if (m.phase === "waiting") return;
  if (!m.host) return fail(where, "no host in phase " + m.phase);
  if (need && (m.host.w < need.w - 0.01 || m.host.h < need.h - 0.01))
    fail(where, `host ${m.host.w} x ${m.host.h}, needs ${need.w} x ${need.h}`);
  if (m.host.h < HOST_FLOOR - 0.01) fail(where, "host under the floor: " + m.host.h);
  if (m.actions && m.minButton < 44 - 0.01) fail(where, "result button " + m.minButton + " px");
}

/** AC 3: the box of the trigger screen does not move or resize. */
function checkBox(where: string, from: HostMeasure, m: HostMeasure): void {
  const a = from.box;
  const b = m.box;
  if (!a || !b) return fail(where, "no story box");
  const d = Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.w - b.w),
    Math.abs(a.h - b.h),
  );
  if (d > 1) fail(where, "the box changed by " + d.toFixed(1) + " px");
}

const same = (a: Rect | null, b: Rect | null): boolean => JSON.stringify(a) === JSON.stringify(b);

interface Row {
  window: string;
  lang: Lang;
  id: string;
  host: Rect;
  box: number;
  rows: number;
}

interface LineRow {
  window: string;
  lang: Lang;
  line: string;
  rows: number;
  box: Rect | null;
  triggerBox: Rect | null;
  result: string;
}

/** #165 AC 19: every line before the trigger screen is whole and nothing scrolls. */
async function checkLines(
  browser: ArtBrowser,
  v: View,
  t: Trigger,
  lineRows: LineRow[],
): Promise<void> {
  const lines = await call<HostMeasure[]>(browser, "leadIn", t.lang, "easy", t.step);
  const trigger = await call<HostMeasure>(browser, "measure");
  // Each line, the last one too, first shows with Continue; the trigger screen follows.
  if (lines.length !== t.step.lines.length)
    fail(`${v.w}x${v.h} ${t.lang} ${t.id}`, `${lines.length} lines before the trigger screen`);
  lines.forEach((m, i) => {
    const text = t.step.lines[i]?.text ?? "";
    const where = `${v.w}x${v.h} ${t.lang} ${t.id} line "${text.trim()}"`;
    const wrong = [
      ...(m.line !== text ? ["not the text of the step"] : []),
      ...(!m.whole ? ["cut"] : []),
      ...(m.scrolls.length ? ["scrolls: " + m.scrolls.join(", ")] : []),
    ];
    for (const what of wrong) fail(where, what);
    if (t.id !== "patch") return;
    lineRows.push({
      window: `${v.w}x${v.h}`,
      lang: t.lang,
      line: text.trim(),
      rows: m.rows,
      box: m.box,
      triggerBox: trigger.box,
      result: wrong.length ? wrong.join("; ") : "whole",
    });
  });
}

function printLines(lineRows: readonly LineRow[]): void {
  const size = (r: Rect | null): string => (r ? `${r.w.toFixed(1)} x ${r.h.toFixed(1)}` : "none");
  console.log("| Window | Lang | Patch line (characters) | Rows | Box | Trigger box | Result |");
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  const seen = new Set<string>();
  for (const r of lineRows) {
    const row =
      `| ${r.window} | ${r.lang} | ${r.line.slice(0, 24)}... (${r.line.length}) | ${r.rows} | ` +
      `${size(r.box)} | ${size(r.triggerBox)} | ${r.result} |`;
    if (!seen.has(row)) console.log(row);
    seen.add(row);
  }
}

/** One round at one window: waiting, playing, result and, on Easy, Try again. */
async function playRound(
  browser: ArtBrowser,
  v: View,
  t: Trigger,
  mode: GameMode,
  resumed: boolean,
  rows: Row[],
): Promise<void> {
  const at = `${v.w}x${v.h} ${t.lang} ${t.id} ${mode}${resumed ? " resumed" : ""}`;
  const step = async (name: string): Promise<HostMeasure> => {
    const m = await call<HostMeasure>(browser, "measure");
    checkRound(at + " " + name, v, m);
    return m;
  };
  await call(browser, resumed ? "resume" : "start", t.lang, mode, t.step);
  const waiting = await step("waiting");
  const lineText = t.step.lines.at(-1)?.text ?? "";
  if (resumed) {
    if (!waiting.blank || waiting.line !== "") fail(at, "an empty box or a replayed line shows");
  } else if (waiting.line !== lineText || waiting.scrolls.includes("box")) {
    fail(at, "the trigger line is not wholly shown");
  }
  const check = async (name: string): Promise<HostMeasure> => {
    const m = await step(name);
    if (!resumed) checkBox(at + " " + name, waiting, m);
    else if (!m.blank) fail(at + " " + name, "the empty box came back");
    return m;
  };
  await call(browser, "ready");
  const playing = await check("playing");
  await call(browser, "finish");
  const result = await check("result");
  if (result.phase !== "result" || !result.actions) fail(at, "no result row");
  if (!same(playing.host, result.host)) fail(at, "the host changed size at the result");
  if (mode === "easy") {
    await call(browser, "act", "retry");
    await check("retry waiting");
    await call(browser, "ready");
    const again = await check("retry playing");
    if (!same(playing.host, again.host)) fail(at, "the host changed size after Try again");
    await call(browser, "finish");
    await check("retry result");
  }
  if (playing.host && !resumed)
    rows.push({
      window: `${v.w}x${v.h}`,
      lang: t.lang,
      id: t.id,
      host: playing.host,
      box: playing.box?.h ?? 0,
      rows: waiting.rows,
    });
  await call(browser, "act", "continue");
  const done = await call<HostMeasure>(browser, "measure");
  if (done.phase !== "idle" || done.blank || done.line === "" || done.host)
    fail(at, "the line after the round does not show");
}

/**
 * AC 5: a resize and back while playing, at the result and in a resumed round. The box is the one
 * of the trigger screen of the new window, the module stays and no new round starts.
 */
async function checkResize(browser: ArtBrowser, t: Trigger): Promise<void> {
  const from = { w: 640, h: 360 };
  const to = { w: 360, h: 640 };
  const trigger = new Map<View, HostMeasure>();
  for (const v of [to, from]) {
    await resize(browser, v);
    await call(browser, "start", t.lang, "easy", t.step);
    trigger.set(v, await call<HostMeasure>(browser, "measure"));
  }
  for (const resumed of [false, true]) {
    await resize(browser, from);
    await call(browser, resumed ? "resume" : "start", t.lang, "easy", t.step);
    await call(browser, "ready");
    for (const phase of ["playing", "result"]) {
      const first = await call<HostMeasure>(browser, "measure");
      for (const v of [to, from]) {
        await resize(browser, v);
        const m = await call<HostMeasure>(browser, "measure");
        const at = `resize to ${v.w}x${v.h} ${phase} ${t.lang} ${t.id}${resumed ? " resumed" : ""}`;
        checkRound(at, v, m);
        if (m.phase !== phase) fail(at, "the round is in phase " + m.phase);
        if (!resumed) checkBox(at, trigger.get(v) as HostMeasure, m);
        else if (!m.blank) fail(at, "the empty box came back");
        const r = await call<{ rounds: number; same: boolean }>(browser, "round");
        if (r.rounds !== 1 || !r.same) fail(at, "the round was restarted");
        if (v === from && !same(first.host, m.host)) fail(at, "the host did not come back");
      }
      await call(browser, "finish");
    }
  }
}

/** Turns the wheel and waits until the scroll position of the stage is still. */
async function wheel(browser: ArtBrowser, i: number, r: Reach, deltaY: number): Promise<Reach> {
  await browser.send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    x: r.x,
    y: r.y,
    deltaX: 0,
    deltaY,
  });
  let last = r.top;
  for (let n = 0; n < 40; n++) {
    await pause(50);
    const now = await call<Reach>(browser, "reach", i);
    if (n > 1 && now.top === last) return now;
    last = now.top;
  }
  return call<Reach>(browser, "reach", i);
}

/**
 * AC 6: the buttons of the round that the player cannot bring into view with the wheel, and the
 * end of the stage when it cannot be reached.
 */
async function unreachable(browser: ArtBrowser): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; ; i++) {
    let r = await call<Reach | null>(browser, "reach", i);
    if (!r) break;
    for (let n = 0; n < 40 && !r.seen; n++) {
      const before: number = r.top;
      r = await wheel(browser, i, r, r.dir * 20);
      if (r.top === before) break;
    }
    if (!r.seen) out.push(r.label);
  }
  let end = await call<Reach | null>(browser, "reach", 0);
  if (end) {
    end = await wheel(browser, 0, end, 2000);
    if (end.top < end.max - 1) out.push(`the last ${end.max - end.top} px of the stage`);
  }
  await call(browser, "rewind");
  return out;
}

/** AC 6: below the floor everything can be scrolled to. */
async function checkSmall(browser: ArtBrowser, t: Trigger): Promise<void> {
  for (const v of SMALL) {
    await resize(browser, v);
    for (const resumed of [false, true]) {
      const at = `${v.w}x${v.h} ${t.lang} ${t.id}${resumed ? " resumed" : ""}`;
      await call(browser, resumed ? "resume" : "start", t.lang, "easy", t.step);
      await call(browser, "ready");
      for (const phase of ["playing", "result"]) {
        const m = await call<HostMeasure>(browser, "measure");
        if (!m.host || m.host.h < HOST_FLOOR - 0.01) fail(at, "host under the floor " + phase);
        const cut = await unreachable(browser);
        if (cut.length) fail(at + " " + phase, "cannot be scrolled to: " + cut.join(", "));
        await call(browser, "finish");
      }
    }
  }
}

// ---- the real app: real reloads ----------------------------------------------------------------

/** Page code: presses the next button of the game; says where the game is. */
const PRESS = `(() => {
  const shown = (e) => e && !e.disabled && e.getClientRects().length > 0 && !e.closest("[inert]");
  const texts = ["Skip", "Kihagyás"];
  const all = [...document.querySelectorAll("button")].filter(shown);
  const next = all.find((b) => texts.includes(b.textContent))
    ?? [".tutorial-card__close", ".mode-card", ".story-screen__continue", ".story-choice",
        ".start-screen button"].map((s) => all.find((b) => b.matches(s))).find(Boolean);
  next?.click();
  return next?.textContent ?? "";
})()`;

const APP = `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => {
    if (!e || e.getClientRects().length === 0) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  };
  const box = q(".story-screen__box");
  const stage = q(".story-screen__stage");
  const host = q(".minigame-host");
  const line = q(".story-screen__line");
  const over = (e) => e && e.getClientRects().length > 0 && e.scrollHeight > e.clientHeight + 1;
  const actions = rect(q(".minigame-actions"));
  return {
    phase: !rect(host) ? "none" : actions ? "result" : "playing",
    host: rect(host), actions, stage: rect(stage), gear: rect(q(".settings-button")),
    box: box && !box.hasAttribute("data-blank") ? rect(box) : null,
    blank: box?.hasAttribute("data-blank") ?? false,
    line: line && !line.hidden ? line.textContent : "",
    rows: 0,
    scrolls: [
      over(stage) ? "stage" : "",
      box && !box.hasAttribute("data-blank") && over(box) ? "box" : "",
      over(host) ? "host" : "",
      document.documentElement.scrollHeight > innerHeight ? "page" : "",
    ].filter(Boolean),
    minButton: Math.min(
      999,
      ...[...document.querySelectorAll(".minigame-actions button")]
        .map(rect)
        .filter(Boolean)
        .flatMap((r) => [r.w, r.h]),
    ),
  };
})()`;

/** Presses on until the check holds; fails after 200 presses. */
async function playUntil(
  browser: ArtBrowser,
  done: (m: HostMeasure) => boolean,
): Promise<HostMeasure> {
  for (let i = 0; i < 200; i++) {
    await pause(350);
    const m = await browser.evaluate<HostMeasure>(APP);
    if (done(m)) return m;
    await browser.evaluate(PRESS);
  }
  throw new Error("the game did not get there");
}

async function checkApp(browser: ArtBrowser, all: readonly Trigger[]): Promise<void> {
  const server = await createServer({ root: ROOT, logLevel: "silent", server: { port: 5199 } });
  await server.listen();
  try {
    const base = server.resolvedUrls?.local[0];
    if (!base) throw new Error("the dev server has no address");
    for (const [v, lang] of [
      [{ w: 640, h: 360 }, "en"],
      [{ w: 360, h: 640 }, "hu"],
    ] as const) {
      const url = base + "?devband=1&lang=" + lang;
      const at = `app ${v.w}x${v.h} ${lang}`;
      await resize(browser, v);
      await browser.navigate(url);
      await browser.evaluate("localStorage.clear()");
      await browser.navigate(url);
      const lead = new Set(
        all.filter((t) => t.lang === lang).map((t) => t.step.lines.at(-2)?.text ?? ""),
      );
      const reload = async (): Promise<HostMeasure> => {
        await browser.navigate(url);
        await playUntil(browser, (s) => s.phase !== "none");
        await pause(500);
        return browser.evaluate<HostMeasure>(APP);
      };
      const resumed = (name: string, m: HostMeasure): void => {
        checkRound(`${at} ${name}`, v, m);
        if (!m.blank || m.line !== "") fail(`${at} ${name}`, "an empty box or a line shows");
        const h = m.host;
        console.log(`${at} ${name}: host ${h?.w} x ${h?.h}, box hidden ${m.blank}`);
      };
      // A reload while the lead-in line shows, then in the round and at its result.
      await playUntil(browser, (s) => lead.has(s.line) && s.line !== "");
      resumed("reload at the lead-in line", await reload());
      resumed("reload during the round", await reload());
      await browser.evaluate("document.querySelectorAll('.dev-band button')[1].click()");
      await pause(500);
      resumed("result", await browser.evaluate<HostMeasure>(APP));
      resumed("reload at the result", await reload());
      await browser.evaluate("document.querySelectorAll('.dev-band button')[1].click()");
      // The result buttons are armed 0.8 s after the result (#21).
      await pause(1000);
      await browser.evaluate(
        "[...document.querySelectorAll('.minigame-actions button')].at(-1).click()",
      );
      await pause(1000);
      const after = await browser.evaluate<HostMeasure>(APP);
      if (after.phase !== "none" || after.blank || after.line === "")
        fail(at, "the line after the round does not show");
    }
  } finally {
    await server.close();
  }
}

async function main(): Promise<void> {
  const app = !process.argv.includes("--no-app");
  const all = triggers();
  if (all.length === 0) throw new Error("the story walk has no trigger");
  const page = "<!doctype html><meta charset=utf-8><style>" + BOX_CSS + "</style>" + BOX_ROOT;
  const html = page + scriptTag(await pageScript());
  const rows: Row[] = [];
  const lineRows: LineRow[] = [];
  const browser = await ArtBrowser.launch();
  try {
    for (const g of HOST_GUARANTEE) {
      const v = g.window;
      await browser.load(html, v.w, v.h, v.w < 1000 ? 2 : 1);
      for (const t of all) {
        await checkLines(browser, v, t, lineRows);
        for (const mode of ["easy", "normal"] as const)
          for (const resumed of [false, true]) await playRound(browser, v, t, mode, resumed, rows);
      }
    }
    for (const t of all) {
      await checkResize(browser, t);
      await checkSmall(browser, t);
    }
    if (app) await checkApp(browser, all);
  } finally {
    await browser.close();
  }

  printLines(lineRows);
  console.log("| Window | Host measured (min) | Needs | Spare w / h | Box | Trigger line rows |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  for (const g of HOST_GUARANTEE) {
    const name = `${g.window.w}x${g.window.h}`;
    const mine = rows.filter((r) => r.window === name);
    const range = (n: number[]): string => {
      const lo = Math.round(Math.min(...n) * 10) / 10;
      const hi = Math.round(Math.max(...n) * 10) / 10;
      return lo === hi ? String(lo) : lo + " to " + hi;
    };
    const w = Math.min(...mine.map((r) => r.host.w));
    const h = Math.min(...mine.map((r) => r.host.h));
    console.log(
      `| ${name} | ${range(mine.map((r) => r.host.w))} x ${range(mine.map((r) => r.host.h))} | ` +
        `${g.host.w} x ${g.host.h} | ` +
        `${(w - g.host.w).toFixed(1)} / ${(h - g.host.h).toFixed(1)} | ` +
        `${range(mine.map((r) => r.box))} | ${range(mine.map((r) => r.rows))} |`,
    );
  }
  console.log(`${all.length} trigger steps, ${rows.length} played rounds measured`);
  if (misses.length) {
    console.log(`${misses.length} misses:\n` + misses.slice(0, 60).join("\n"));
    process.exitCode = 1;
  } else console.log("no miss");
}

await main();
