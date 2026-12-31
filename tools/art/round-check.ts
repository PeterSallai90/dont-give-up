// A real minigame round in the built game, in our own headless Edge (#21 AC 9 and 12; #165 AC 1,
// 13, 14 and 18). Three parts, chosen with flags (without one: layout and play):
//   --layout  the seven windows of HOST_GUARANTEE, EN and HU, the how-to-play text on its own rows
//             and forced onto two: nothing covered or cut except Mira, picture heights, 44 px
//             targets, no scrolling, waiting and at the result
//   --play    one round to each of poor, fair and good with mouse input, with screenshots; the
//             patch round for both materials, frozen by a lost window focus for the pictures of
//             each state
//   --frames  frame and load times at 360 x 640, ratio 2 (needs a quiet PC), canvases and
//             leftovers: --rounds 9 --starts 20 --throttle 4
// Also: --id fire (default) or patch, --material tarp or sack (patch only; without it play takes
// both, frames the tarp; layout always shows the tarp in EN and the sack in HU), --dist <dir> (else
// the working tree is built), --shots <dir>.
// Manual tool, not part of npm run check. Exit code 1 on a miss.
//   npx tsx tools/art/round-check.ts --id patch
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FIRE_FACE, FIRE_FLAME_DRAWN_AT, FIRE_SAFE } from "../../src/minigames/fire/art-values";
import { FIRE_VALUES } from "../../src/minigames/fire/values";
import { HOST_GUARANTEE } from "../../src/minigames/host-size";
import { PATCH_FACE, PATCH_SAFE } from "../../src/minigames/patch/art-values";
import type { Material } from "../../src/minigames/patch/values";
import { ArtBrowser } from "./browser";
import { buildOf, serve } from "./scene-measure";
import { numberOpt, optionLabel, parseCli } from "./scene-metrics";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** The data-box of the stove group (tools/art/fire-stove.ts). */
const STOVE_BOX = { x: 480, y: -420, w: 730 };
/** The data-box of the patch round's wall group (tools/art/patch-wall.ts). */
const WALL_BOX = { x: 102, y: -420, w: 996 };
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
  /** The layer by which the board is located on screen. */
  ref: Rect;
  mira: Rect;
  spots: Rect | null;
  progress: string;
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

/** What one round brings: its walk, what must stay in view and the layer that locates the board. */
interface RoundSpec {
  readonly id: "fire" | "patch";
  readonly safe: Rect;
  readonly face: Rect;
  readonly ref: {
    readonly layer: string;
    readonly x: number;
    readonly y: number;
    readonly w: number;
  };
  readonly shots: string;
}
const SPECS: Readonly<Record<RoundSpec["id"], RoundSpec>> = {
  fire: {
    id: "fire",
    safe: FIRE_SAFE,
    face: FIRE_FACE,
    ref: { layer: "stove", ...STOVE_BOX },
    shots: ".claude/state/previews/21",
  },
  patch: {
    id: "patch",
    safe: PATCH_SAFE,
    face: PATCH_FACE,
    ref: { layer: "wall", ...WALL_BOX },
    shots: ".claude/state/previews/165/round",
  },
};
let spec: RoundSpec = SPECS.fire;

const seenCode = (ref: string): string => `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  };
  const round = q(".round");
  if (!round) return null;
  const picture = q(".round__picture");
  const layer = (id) => picture.querySelector('img[data-layer="' + id + '"]');
  const shown = [...picture.querySelectorAll("img[data-layer]")]
    .filter((img) => img.style.visibility !== "hidden")
    .map((img) => img.getAttribute("data-layer"));
  const flame = shown.find((id) => id.startsWith("flame_"));
  const transform = flame ? layer(flame).style.transform : "";
  const scaleY = flame ? Number(/scale\\([^,]+, ([^)]+)\\)/.exec(transform)[1]) : 0;
  const hint = q(".round__hint");
  const result = q(".round__result");
  const words = result.textContent ? result : hint;
  const button = q(".round__button");
  const stage = q(".minigame-host").parentElement;
  const root = document.scrollingElement;
  return {
    host: rect(q(".minigame-host")),
    text: rect(q(".round__text")),
    rows: Math.round(
      words.getBoundingClientRect().height / parseFloat(getComputedStyle(words).lineHeight),
    ),
    font: parseFloat(getComputedStyle(words).fontSize),
    picture: rect(picture),
    button: button.hidden ? null : rect(button),
    ref: rect(layer("${ref}")),
    mira: rect(layer("mira")),
    spots: shown.includes("spots") ? rect(layer("spots")) : null,
    progress: q(".round__progress")?.textContent ?? "",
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
  const s = await b.evaluate<Seen | null>(seenCode(spec.ref.layer));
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

const ROUND = `document.querySelector(".round__layer") !== null &&
  document.querySelector(".round").getBoundingClientRect().height > 0`;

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

/**
 * Plays the story of a new game to the round: Stay (the tarp) or Explore (the sack), then the slot
 * of the round.
 */
async function walk(
  b: ArtBrowser,
  url: string,
  lang: string,
  mode: number,
  material: Material = "tarp",
): Promise<Saves> {
  const ink = await readFile(join(ROOT, "story", lang, "main.ink"), "utf8");
  const camp = material === "tarp" ? "stay" : "explore";
  const choose = [optionLabel(ink, camp), optionLabel(ink, spec.id)];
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
        const choose = ${JSON.stringify(choose)};
        const wanted = bs.findIndex((x) => choose.some((c) => x.textContent.includes(c)));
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
  throw new Error("the walk did not reach the " + spec.id + " round");
}

/** Puts a saved game back and loads it. */
async function restore(b: ArtBrowser, url: string, save: string): Promise<void> {
  await b.evaluate(
    `localStorage.clear();
     for (const [k, v] of Object.entries(${save})) localStorage.setItem(k, v);`,
  );
  await b.navigate(url);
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

/** A box of the board in css px, from where the reference layer stands. */
function onScreen(s: Seen, box: Rect): Rect {
  const k = s.ref.w / spec.ref.w;
  return {
    x: s.ref.x + (box.x - spec.ref.x) * k,
    y: s.ref.y + (box.y - spec.ref.y) * k,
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
  const safe = onScreen(s, spec.safe);
  if (!inside(safe, s.picture)) fail(at, "the close view is cut " + JSON.stringify(safe));
  const face = onScreen(s, spec.face);
  if (!inside(face, s.picture)) fail(at, "Mira's face is cut");
  if (spec.id === "patch") {
    if (s.spots && overlap(s.mira, s.spots)) fail(at, "Mira covers a nail spot");
    if (!/ \d \/ 6$/u.test(s.progress)) fail(at, "the progress reads " + s.progress);
  }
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
    for (const { window: v } of HOST_GUARANTEE) {
      await resize(b, v);
      // "story": walked into, so the line of the story is in its box and the host is at its lowest;
      // "resumed": a reload during the round, with a blank box. EN is Easy, HU Normal, so both sets
      // of marks are seen.
      // The patch round: EN with the tarp, HU with the sack.
      const saves = await walk(
        b,
        url,
        lang,
        lang === "en" ? 0 : 1,
        lang === "en" ? "tarp" : "sack",
      );
      for (const how of ["story", "resumed"] as const) {
        if (how === "resumed") await restore(b, url, saves.round);
        await until(b, ROUND, how);
        for (const two of [false, true]) {
          const tag = `${lang}-${v.w}x${v.h}-${how}${two ? "-2rows" : ""}`;
          const at = tag.replaceAll("-", " ");
          if (two) await b.evaluate(TWO_ROWS);
          await sleep(300);
          const s = await seen(b);
          await judge(b, s, v, at);
          if (two && s.rows !== 2) fail(at, "the text is on " + s.rows + " rows, not 2");
          console.log(
            `${at}: host ${s.host.w} x ${s.host.h}, ` +
              `picture ${s.picture.w} x ${Math.round(s.picture.h)}, rows ${s.rows}`,
          );
          await shot(b, shots, `layout-${tag}`);
        }
        // Nobody presses: it starts by itself and ends. Only the two lowest windows wait for that.
        if ((v.w === 640 || v.w === 568) && how === "story") {
          const at = `${lang} ${v.w}x${v.h} result`;
          await until(b, `document.querySelector(".round__result").textContent !== ""`, at);
          await sleep(1200);
          await judge(b, await seen(b), v, at);
          await shot(b, shots, `layout-${lang}-${v.w}x${v.h}-result`);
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

/** Waits in the page, frame by frame, until the expression holds, so a moment is not missed. */
async function when(b: ArtBrowser, expression: string, what: string): Promise<void> {
  const seenIt = await b.evaluate<boolean>(`new Promise((done) => {
    const end = performance.now() + 30000;
    const look = () => {
      if (${expression}) return done(true);
      if (performance.now() > end) return done(false);
      requestAnimationFrame(look);
    };
    look();
  })`);
  if (!seenIt) throw new Error("timed out: " + what);
}

const visible = (id: string): string =>
  `document.querySelector('img[data-layer="${id}"]').style.visibility !== "hidden"`;
const hidden = (id: string): string => `!(${visible(id)})`;

/**
 * A picture of a round that stands still: the window loses the focus, which pauses it. A paused
 * round goes on with a press that strikes nothing, so `goOn` presses.
 */
async function frozen(
  b: ArtBrowser,
  shots: string,
  name: string,
  goOn: () => Promise<void>,
  expression = "true",
): Promise<void> {
  // Lost in the same frame in which the expression holds.
  await when(b, `(${expression}) && (window.dispatchEvent(new Event("blur")), true)`, name);
  await sleep(150);
  await shot(b, shots, name);
  await b.evaluate(`window.dispatchEvent(new Event("focus"))`);
  await goOn();
}

/**
 * One patch round with real mouse input on the button: the first `clean` nails while the material
 * lies flat, the rest while it billows.
 */
async function playPatch(
  b: ArtBrowser,
  clean: number,
  material: Material,
  shots: string,
  tag: string,
): Promise<string> {
  const button = (await seen(b)).button as Rect;
  const x = button.x + button.w / 2;
  const y = button.y + button.h / 2;
  const tap = async (): Promise<void> => {
    await mouse(b, "mousePressed", x, y);
    await mouse(b, "mouseReleased", x, y);
  };
  const billow = `${visible(material + "_billow")} && ${visible("mark_lit")}`;
  const still = (name: string, expression?: string): Promise<void> =>
    frozen(b, shots, `${tag}-${name}`, tap, expression);
  // The press that goes on from here is the starting one, which strikes nothing.
  await still("waiting");
  await still("half", visible(material + "_half"));
  await still("billow", billow);
  await still("flat", visible("mark_flat"));
  for (let nail = 0; nail < 6; nail++) {
    const kind = nail < clean ? "clean" : "bent";
    // The last strike is over and the next spot is lit.
    const ready = `${hidden("hammer_down")} && `;
    await when(b, ready + (kind === "clean" ? visible("mark_flat") : billow), `nail ${nail}`);
    await tap();
    await when(b, visible("hammer_down"), `strike ${nail}`);
    if (!(await b.evaluate<boolean>(visible("struck_" + kind)))) {
      fail(tag, `nail ${nail} is not ${kind}`);
    }
    if (nail === 1 || nail === 4) {
      // Six frames on, the hit sign has its size.
      await b.evaluate(`new Promise((done) => {
        let n = 6;
        const next = () => (n-- ? requestAnimationFrame(next) : done(true));
        next();
      })`);
      await still(`strike-${kind}-${nail}`);
    }
    if (nail === 3) {
      await when(b, hidden("hammer_down"), "the strike is over");
      await still("nails");
    }
  }
  await until(b, `document.querySelector(".round__result").textContent !== ""`, "the result");
  await sleep(1200);
  await shot(b, shots, `${tag}-result`);
  return (await seen(b)).result;
}

async function playPatchAll(
  b: ArtBrowser,
  origin: string,
  shots: string,
  materials: readonly Material[],
): Promise<void> {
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
    for (const material of materials) {
      // Walked into, then Try again for the next band (Easy).
      await walk(b, url, "en", 0, material);
      for (const [band, clean] of [
        ["poor", 2],
        ["fair", 4],
        ["good", 6],
      ] as const) {
        if (band !== "poor") {
          await b.evaluate(`document.querySelector(".minigame-actions button").click()`);
        }
        await until(
          b,
          `${ROUND} && !document.querySelector(".round__button").hidden`,
          "round " + band,
        );
        await sleep(300);
        const tag = `play-${v.w}x${v.h}-${material}-${band}`;
        const got = await playPatch(b, clean, material, shots, tag);
        console.log(`play ${v.w}x${v.h} ${material} ${band}: "${got}"`);
        if (got !== en["minigame.patch.result." + band]) fail(tag, "got " + got);
        await judge(b, await seen(b), v, tag + " result");
      }
    }
  }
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
    // Walked into, then Try again for the next band (Easy).
    await walk(b, url, "en", 0);
    for (const band of ["poor", "fair", "good"] as const) {
      if (band !== "poor") {
        await b.evaluate(`document.querySelector(".minigame-actions button").click()`);
      }
      await until(
        b,
        `${ROUND} && !document.querySelector(".round__button").hidden`,
        "round " + band,
      );
      await sleep(300);
      const got = await playRound(b, band, shots, `play-${v.w}x${v.h}`);
      console.log(`play ${v.w}x${v.h} ${band}: "${got}"`);
      if (got !== en["minigame.fire.result." + band]) fail("play " + band, "got " + got);
      await judge(b, await seen(b), v, `play ${band} result`);
    }
  }
}

const percentile = (sorted: readonly number[], p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

async function frames(
  b: ArtBrowser,
  origin: string,
  o: { rounds: number; starts: number; throttle: number; material: Material },
): Promise<void> {
  const url = origin + "?lang=hu";
  const v = { w: 360, h: 640 };
  await resize(b, v);
  const saves = await walk(b, url, "hu", 0, o.material);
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
      `(() => {
        const t = performance.now();
        document.querySelector(".story-screen__continue").click();
        return t;
      })()`,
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
    `frames: ${all.length}, median ${median.toFixed(1)} ms, 95 percent ${p95.toFixed(1)} ms; ` +
      `longest load task ${task} ms`,
  );
  // Frame times are whole screen refreshes give or take; 0.05 ms of slack.
  if (median > 16.85) fail("frames", "median over 16.8 ms");
  if (p95 > 33.4) fail("frames", "95 percent over 33 ms");
  if (task > 50) fail("frames", "a load task over 50 ms");
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const id = opts["id"] ?? "fire";
  if (id !== "fire" && id !== "patch") throw new Error("--id is fire or patch");
  spec = SPECS[id];
  const material = opts["material"];
  if (material !== undefined && material !== "tarp" && material !== "sack") {
    throw new Error("--material is tarp or sack");
  }
  const shots = resolve(opts["shots"] ?? join(ROOT, spec.shots));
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
    if (wants("play")) {
      if (id === "fire") await play(browser, origin, shots);
      else await playPatchAll(browser, origin, shots, material ? [material] : ["tarp", "sack"]);
    }
    if (wants("frames")) {
      await frames(browser, origin, {
        rounds: numberOpt(opts["rounds"], 9, "rounds"),
        starts: numberOpt(opts["starts"], 20, "starts"),
        throttle: numberOpt(opts["throttle"], 4, "throttle"),
        material: material ?? "tarp",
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
