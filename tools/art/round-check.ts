// A real minigame round in the built game, in our own headless Edge (#21 AC 9 and 12; #165 runs it
// again). Three parts, chosen with flags (without one: layout and play):
//   --layout  the seven windows of HOST_GUARANTEE, EN and HU, the how-to-play text on its own rows
//             and forced onto two: nothing covered or cut except Mira, picture heights, 44 px
//             targets, no scrolling, waiting and at the result
//   --play    one round to each of poor, fair and good with mouse input, with screenshots
//   --frames  frame and load times at 360 x 640, ratio 2 (needs a quiet PC), canvases and
//             leftovers: --rounds 9 --starts 20 --throttle 4
// Also: --id fire (the only id so far), --dist <dir> (else the working tree is built), --shots <dir>.
// Manual tool, not part of npm run check. Exit code 1 on a miss.
//   npx tsx tools/art/round-check.ts --id fire
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FIRE_FACE, FIRE_FLAME_DRAWN_AT, FIRE_SAFE } from "../../src/minigames/fire/art-values";
import { FIRE_VALUES } from "../../src/minigames/fire/values";
import { HOST_GUARANTEE } from "../../src/minigames/host-size";
import { ArtBrowser } from "./browser";
import { buildOf, serve } from "./scene-measure";
import { numberOpt, optionLabel, parseCli } from "./scene-metrics";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** The groups of the fire picture in the order of the DOM (src/minigames/fire/art.ts). */
const LAYERS = [
  "wall_left",
  "wall_right",
  "stove",
  "flame_low",
  "flame_right",
  "flame_high",
  "wood_dry",
  "wood_fair",
  "wood_good",
  "mark_low",
  "mark_high",
  "smoke_1",
  "smoke_2",
  "smoke_3",
  "final_poor",
  "final_fair",
  "final_good",
  "mira",
  "soot_face",
  "draught",
  "breath_blow",
  "breath_catch",
];
/** The data-box of the stove group (tools/art/fire-stove.ts). */
const STOVE_BOX = { x: 480, y: -420, w: 730 };
/** As in src/minigames/fire/view.ts: a flame is laid out this much larger than drawn. */
const LARGEST = { flame_low: 2, flame_right: 1.4, flame_high: 1.2 } as const;

interface View {
  w: number;
  h: number;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Seen {
  host: Rect;
  text: Rect;
  rows: number;
  font: number;
  picture: Rect;
  button: Rect | null;
  stove: Rect;
  result: string;
  faceCovered: boolean;
  scrolls: boolean;
  shown: string[];
  flame: number;
  pressed: string;
}

const misses: string[] = [];
const fail = (where: string, what: string): void => {
  misses.push(where + ": " + what);
};
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Page code; plain strings, so tsx adds no helpers to it. */
const HOOK = `
window.__long = [];
new PerformanceObserver((l) => {
  for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]);
}).observe({ type: "longtask", buffered: true });
`;

const SEEN = `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const round = q(".round");
  if (!round) return null;
  const picture = q(".round__picture");
  const imgs = [...picture.querySelectorAll("img")];
  const ids = ${JSON.stringify(LAYERS)};
  const shown = ids.filter((id, i) => imgs[i] && imgs[i].style.visibility !== "hidden");
  const flame = shown.find((id) => id.startsWith("flame_"));
  const scaleY = flame ? Number(/scale\\([^,]+, ([^)]+)\\)/.exec(imgs[ids.indexOf(flame)].style.transform)[1]) : 0;
  const hint = q(".round__hint");
  const result = q(".round__result");
  const words = result.textContent ? result : hint;
  const button = q(".round__button");
  const stage = q(".minigame-host").parentElement;
  const root = document.scrollingElement;
  return {
    host: rect(q(".minigame-host")),
    text: rect(q(".round__text")),
    rows: Math.round(words.getBoundingClientRect().height / parseFloat(getComputedStyle(words).lineHeight)),
    font: parseFloat(getComputedStyle(words).fontSize),
    picture: rect(picture),
    button: button.hidden ? null : rect(button),
    stove: rect(imgs[ids.indexOf("stove")]),
    result: result.textContent,
    faceCovered: false,
    scrolls: root.scrollHeight > innerHeight + 1 || root.scrollWidth > innerWidth + 1 ||
      stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1,
    shown,
    flame: scaleY,
    pressed: button.getAttribute("aria-pressed"),
  };
})()`;

async function seen(b: ArtBrowser): Promise<Seen> {
  const s = await b.evaluate<Seen | null>(SEEN);
  if (!s) throw new Error("no round on screen");
  return s;
}

async function until(b: ArtBrowser, expression: string, what: string, ms = 60000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await b.evaluate<boolean>(expression))) {
    if (Date.now() > end) throw new Error("timed out: " + what);
    await sleep(100);
  }
}

const ROUND = `document.querySelector(".round__layer") !== null && document.querySelector(".round").getBoundingClientRect().height > 0`;

async function resize(b: ArtBrowser, v: View): Promise<void> {
  await b.send("Emulation.setDeviceMetricsOverride", {
    width: v.w,
    height: v.h,
    deviceScaleFactor: v.w < 1000 ? 2 : 1,
    mobile: false,
  });
}

async function shot(b: ArtBrowser, dir: string, name: string): Promise<void> {
  await writeFile(join(dir, name + ".png"), await b.screenshot());
}

/** The saved game at the line before the round and in the round, as localStorage text. */
interface Saves {
  before: string;
  round: string;
}

/** Plays the story of a new game to the fire round: Stay, then the fire. */
async function walk(b: ArtBrowser, url: string, lang: string, mode: number): Promise<Saves> {
  const ink = await readFile(join(ROOT, "story", lang, "main.ink"), "utf8");
  const choose = [optionLabel(ink, "stay"), optionLabel(ink, "fire")];
  await b.navigate(url);
  await b.evaluate("localStorage.clear()");
  await b.navigate(url);
  const step = `(() => {
    const vis = (e) => !e.disabled && e.offsetParent !== null && !e.closest("[hidden]");
    const save = JSON.stringify({ ...localStorage });
    const order = [".tutorial-card__close", ".mode-card", ".intro-controls__skip",
      ".story-screen__continue", ".story-choice"];
    for (const sel of order) {
      const bs = [...document.querySelectorAll(sel)].filter(vis);
      if (!bs.length) continue;
      let at = 0;
      if (sel === ".mode-card") at = ${mode};
      if (sel === ".story-choice") {
        const wanted = bs.findIndex((x) => ${JSON.stringify(choose)}.some((c) => x.textContent.includes(c)));
        at = Math.max(0, wanted);
      }
      bs[at].click();
      return save;
    }
    return null;
  })()`;
  let before = "";
  for (let i = 0; i < 300; i++) {
    if (await b.evaluate<boolean>(ROUND)) {
      return { before, round: await b.evaluate<string>("JSON.stringify({ ...localStorage })") };
    }
    const save = await b.evaluate<string | null>(step);
    if (save !== null) before = save;
    await sleep(700);
  }
  throw new Error("the walk did not reach the fire round");
}

/** Puts a saved game back and loads it. */
async function restore(b: ArtBrowser, url: string, save: string): Promise<void> {
  await b.evaluate(
    `localStorage.clear(); for (const [k, v] of Object.entries(${save})) localStorage.setItem(k, v);`,
  );
  await b.navigate(url);
}

/** From the line before the round with Continue, so the story box shows what it does in play. */
async function enter(b: ArtBrowser, url: string, save: string): Promise<void> {
  await restore(b, url, save);
  const button = `document.querySelector(".story-screen__continue")`;
  await until(b, `${button} !== null && !${button}.disabled`, "the line before the round");
  await sleep(300);
  await b.evaluate(`${button}.click()`);
}

/** Narrows the how-to-play text until it stands on two rows. */
const TWO_ROWS = `(() => {
  const hint = document.querySelector(".round__hint");
  const range = document.createRange();
  range.selectNodeContents(hint);
  if (range.getClientRects().length > 1) return;
  hint.style.maxWidth = Math.ceil(range.getBoundingClientRect().width * 0.65) + "px";
  hint.style.margin = "0 auto";
})()`;

const inside = (a: Rect, b: Rect): boolean =>
  a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

/** A box of the board in css px, from where the stove picture stands. */
function onScreen(s: Seen, box: Rect): Rect {
  const k = s.stove.w / STOVE_BOX.w;
  return {
    x: s.stove.x + (box.x - STOVE_BOX.x) * k,
    y: s.stove.y + (box.y - STOVE_BOX.y) * k,
    w: box.w * k,
    h: box.h * k,
  };
}

async function judge(b: ArtBrowser, s: Seen, v: View, at: string): Promise<void> {
  const screen = { x: 0, y: 0, w: v.w, h: v.h };
  const parts = [s.text, s.picture, ...(s.button ? [s.button] : [])];
  for (const p of parts) {
    if (!inside(p, s.host)) fail(at, "a part leaves the host " + JSON.stringify([p, s.host]));
    if (!inside(p, screen)) fail(at, "a part leaves the window");
  }
  parts.forEach((p, i) => {
    if (parts.slice(i + 1).some((other) => overlap(p, other))) fail(at, "two parts overlap");
  });
  if (s.scrolls) fail(at, "the page or the stage scrolls");
  if (s.font < 16) fail(at, "text of " + s.font + " px");
  if (s.button && (s.button.w < 44 || s.button.h < 44)) fail(at, "button under 44 px");
  // A sideways phone: a low host, the button beside the picture.
  if (s.button && s.host.h <= 260 && s.button.x < s.picture.x + s.picture.w - 1)
    fail(at, "the button is not beside the picture");
  const least = v.w === 640 && v.h === 360 ? 110 : v.w === 568 ? 70 : 0;
  if (s.picture.h < least) fail(at, "picture " + s.picture.h + " px high, under " + least);
  const safe = onScreen(s, FIRE_SAFE);
  if (!inside(safe, s.picture)) fail(at, "the close view is cut " + JSON.stringify(safe));
  const face = onScreen(s, FIRE_FACE);
  if (!inside(face, s.picture)) fail(at, "Mira's face is cut");
  const covered = await b.evaluate<boolean>(
    `[[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]].some(([x, y]) => {
      const e = document.elementFromPoint(${safe.x} + x * ${safe.w}, ${safe.y} + y * ${safe.h});
      return !e || !e.closest(".round__picture");
    })`,
  );
  if (covered) fail(at, "something lies over the close view");
}

async function layout(b: ArtBrowser, origin: string, shots: string): Promise<void> {
  for (const lang of ["en", "hu"]) {
    const url = origin + "?lang=" + lang;
    await resize(b, { w: 640, h: 360 });
    // EN is walked in Easy, HU in Normal, so both sets of marks are seen.
    const saves = await walk(b, url, lang, lang === "en" ? 0 : 1);
    for (const { window: v } of HOST_GUARANTEE) {
      // "story": reached by Continue; "resumed": a reload during the round.
      for (const [how, two] of [
        ["story", false],
        ["story", true],
        ["resumed", false],
        ["resumed", true],
      ] as const) {
        const tag = `${lang}-${v.w}x${v.h}-${how}${two ? "-2rows" : ""}`;
        const at = tag.replaceAll("-", " ");
        await resize(b, v);
        if (how === "story") await enter(b, url, saves.before);
        else await restore(b, url, saves.round);
        await until(b, ROUND, at);
        if (two) await b.evaluate(TWO_ROWS);
        await sleep(300);
        const s = await seen(b);
        await judge(b, s, v, at);
        if (two && s.rows !== 2) fail(at, "the text is on " + s.rows + " rows, not 2");
        console.log(
          `${at}: host ${s.host.w} x ${s.host.h}, picture ${s.picture.w} x ${Math.round(s.picture.h)}, rows ${s.rows}`,
        );
        await shot(b, shots, `layout-${tag}`);
        // Nobody presses: it starts by itself and ends. The result buttons take their row, so the
        // host is lowest then; the two lowest windows wait for it.
        if ((v.w === 640 || v.w === 568) && lang === "hu" && how === "story") {
          await until(b, `document.querySelector(".round__result").textContent !== ""`, at);
          await sleep(1200);
          await judge(b, await seen(b), v, at + " result");
          await shot(b, shots, `layout-${tag}-result`);
        }
      }
    }
  }
}

async function mouse(b: ArtBrowser, type: string, x: number, y: number): Promise<void> {
  await b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}

/** One round with real mouse input on the button. */
async function playRound(
  b: ArtBrowser,
  band: "poor" | "fair" | "good",
  shots: string,
  tag: string,
): Promise<string> {
  const first = await seen(b);
  const button = first.button as Rect;
  const x = button.x + button.w / 2;
  const y = button.y + button.h / 2;
  const { lo, hi } = FIRE_VALUES.easy;
  const mid = (lo + hi) / 2;
  const taken = new Set<string>();
  const once = async (name: string): Promise<void> => {
    if (taken.has(name)) return;
    taken.add(name);
    await shot(b, shots, `${tag}-${band}-${name}`);
  };
  let down = false;
  let started = 0;
  if (band === "poor") {
    // Held from the start to the end: a glow, a fire, then too much of it.
    await mouse(b, "mousePressed", x, y);
    down = true;
    await once("draw");
  }
  const tap = async (): Promise<void> => {
    await mouse(b, "mousePressed", x, y);
    await mouse(b, "mouseReleased", x, y);
    down = !down;
  };
  let pressedAt = 0;
  for (;;) {
    const s = await seen(b);
    if (s.result) break;
    started ||= Date.now();
    const id = s.shown.find((n) => n.startsWith("flame_")) as keyof typeof LARGEST;
    const strength = s.flame * LARGEST[id] * FIRE_FLAME_DRAWN_AT[id];
    if (s.shown.includes("draught")) await once("draught");
    if (s.shown.includes("breath_catch")) await once("catch");
    if (s.shown.includes("smoke_1")) await once("smoke");
    if (s.shown.includes("wood_good")) await once("wood-good");
    else if (s.shown.includes("wood_fair")) await once("wood-fair");
    if (strength < lo - 3 && Date.now() - started > 1500) await once("low");
    if (id === "flame_right" && s.shown.includes("breath_blow")) await once("blowing");
    // Fair: play for about 13 s, then leave the fire alone.
    const playing = band === "good" || (band === "fair" && Date.now() - started < 13000);
    const want: boolean = playing && strength < (down ? mid + 3 : mid - 3);
    if (band === "good") {
      // The tap way: one press starts, the next stops.
      if (want !== down && (!want || Date.now() - pressedAt > 1250)) {
        if (!want) pressedAt = Date.now();
        await tap();
        if (want) await once("draw");
      }
    } else if (band === "fair") {
      if (want !== down) {
        // The first press is held over 0.5 s, so the round is in the hold way.
        if (want) {
          await mouse(b, "mousePressed", x, y);
          pressedAt = Date.now();
          down = true;
        } else if (Date.now() - pressedAt > 600) {
          await mouse(b, "mouseReleased", x, y);
          down = false;
        }
      }
    }
    await sleep(30);
  }
  if (band === "poor" || (band === "fair" && down)) await mouse(b, "mouseReleased", x, y);
  await sleep(1200);
  await shot(b, shots, `${tag}-${band}-result`);
  return (await seen(b)).result;
}

async function play(b: ArtBrowser, origin: string, shots: string): Promise<void> {
  const en = JSON.parse(await readFile(join(ROOT, "src/i18n/en.json"), "utf8")) as Record<
    string,
    string
  >;
  const url = origin + "?lang=en";
  for (const v of [
    { w: 640, h: 360 },
    { w: 360, h: 640 },
  ]) {
    await resize(b, v);
    const saves = await walk(b, url, "en", 0);
    for (const band of ["poor", "fair", "good"] as const) {
      await restore(b, url, saves.round);
      await until(b, ROUND, "round " + band);
      const got = await playRound(b, band, shots, `play-${v.w}x${v.h}`);
      const ok = got === en["minigame.fire.result." + band];
      console.log(`play ${v.w}x${v.h} ${band}: "${got}"`);
      if (!ok) fail("play " + band, "got " + got);
      await judge(b, await seen(b), v, `play ${band} result`);
    }
  }
}

const percentile = (sorted: readonly number[], p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

async function frames(
  b: ArtBrowser,
  origin: string,
  o: { rounds: number; starts: number; throttle: number },
): Promise<void> {
  const url = origin + "?lang=hu";
  const v = { w: 360, h: 640 };
  await resize(b, v);
  const saves = await walk(b, url, "hu", 0);
  await b.send("Emulation.setCPUThrottlingRate", { rate: o.throttle });
  const canvases = (): Promise<number> =>
    b.evaluate<number>(`document.querySelectorAll("canvas").length`);
  const tasks: number[] = [];
  const all: number[] = [];
  const count = Math.max(o.rounds, o.starts);
  for (let i = 0; i < count; i++) {
    await restore(b, url, saves.before);
    await until(b, `document.querySelector(".story-screen__continue") !== null`, "the line");
    await sleep(3000);
    const before = await canvases();
    const from = await b.evaluate<number>(
      `(() => { const t = performance.now(); document.querySelector(".story-screen__continue").click(); return t; })()`,
    );
    await until(b, ROUND, "the round");
    await sleep(500);
    const long = await b.evaluate<[number, number][]>("window.__long");
    const load = long.filter(([t]) => t >= from).map(([, d]) => d);
    tasks.push(...load);
    const during = await canvases();
    if (during > before)
      fail("start " + i, "a canvas more in the round: " + before + " to " + during);
    console.log(`start ${i}: long tasks ${JSON.stringify(load)}, canvases ${before} to ${during}`);
    if (i >= o.rounds) continue;
    const got = await b.evaluate<number[]>(`new Promise((done) => {
      const out = [];
      const button = document.querySelector(".round__button");
      let last, clicked = 0;
      const frame = (t) => {
        if (document.querySelector(".round__result").textContent !== "") return done(out);
        if (last !== undefined) out.push(t - last);
        last = t;
        // A screen reader click every 2 s: she blows, rests, blows.
        if (t - clicked > 2000) { clicked = t; button.click(); }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    })`);
    all.push(...got);
    await sleep(1200);
    await b.evaluate(`document.querySelector(".minigame-actions button:last-child").click()`);
    await until(b, `document.querySelector(".round") === null`, "the round is gone");
    const left = await b.evaluate<number>(`document.querySelectorAll(".round__layer").length`);
    if (left) fail("round " + i, left + " pictures left after the round");
  }
  all.sort((a, b) => a - b);
  const median = percentile(all, 0.5);
  const p95 = percentile(all, 0.95);
  const task = Math.max(0, ...tasks);
  console.log(
    `frames: ${all.length}, median ${median.toFixed(1)} ms, 95 percent ${p95.toFixed(1)} ms; longest load task ${task} ms`,
  );
  // Frame times are whole screen refreshes give or take; 0.05 ms of slack.
  if (median > 16.85) fail("frames", "median over 16.8 ms");
  if (p95 > 33.4) fail("frames", "95 percent over 33 ms");
  if (task > 50) fail("frames", "a load task over 50 ms");
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  if ((opts["id"] ?? "fire") !== "fire") throw new Error("only --id fire so far");
  const shots = resolve(opts["shots"] ?? join(ROOT, ".claude/state/previews/21"));
  await mkdir(shots, { recursive: true });
  const some = ["layout", "play", "frames"].some((part) => opts[part] !== undefined);
  const wants = (part: string): boolean => (some ? opts[part] !== undefined : part !== "frames");
  const built = opts["dist"] === undefined ? await buildOf("worktree") : undefined;
  const server = await serve(opts["dist"] ?? (built as { dist: string }).dist);
  const origin = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/";
  const browser = await ArtBrowser.launch({ gpu: wants("frames") });
  try {
    await browser.addScriptOnNewDocument(HOOK);
    if (wants("layout")) await layout(browser, origin, shots);
    if (wants("play")) await play(browser, origin, shots);
    if (wants("frames")) {
      await frames(browser, origin, {
        rounds: numberOpt(opts["rounds"], 9, "rounds"),
        starts: numberOpt(opts["starts"], 20, "starts"),
        throttle: numberOpt(opts["throttle"], 4, "throttle"),
      });
    }
  } finally {
    await browser.close();
    server.close();
    await built?.cleanup();
  }
  console.log(misses.length ? "MISSES\n" + misses.join("\n") : "no misses");
  return misses.length ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
