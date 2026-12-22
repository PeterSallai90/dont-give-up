// The story box on the real story screen (#107 AC 8, D56, #139): how high the box gets, how much
// of the picture and of each face it leaves, in every window, for every line and menu of the story
// walk, EN and HU. It bundles tools/art/story-box-page.ts (the real mountStoryScreen) with the
// real theme.css and ui.css into our own headless Edge. Manual tool, not part of npm run check.
//   npx tsx tools/art/story-box.ts [--json <file>]
//     the limits table of BOX_LIMITS / CAST_BOX_LIMITS (src/game/figure-rules.ts): run it again
//     when the story text or the box style changes; a lower number than the row of that cast
//     means the placements need a new look
//   npx tsx tools/art/story-box.ts --check [--insets]
//     aims 1 to 3 (src/game/box-aims.ts) at the five sideways windows (640 x 360 and up; 568 x 320
//     is on the stacked layout and information only) and the 320 x 180 fallback, EN and HU, and
//     the browser checks of AC 4 and 8 at 640 x 360: (a) the longest Hungarian option decides
//     like its measured line count, (b) a made-up long fifth label stacks the menu of 5, (c) after
//     a resize the layout equals a fresh mount; exit code 1 on a miss. --insets: with simulated
//     safe-area insets (44 px left and right, 21 px bottom); then aims 2 and 3 are information
//     and a miss goes to product-ba
//   npx tsx tools/art/story-box.ts --browser-checks [--fault a|b|c]
//     only those three checks; --fault breaks the code under test on purpose (a: no decision,
//     b: never stacks, c: no resize observer), so the exit code 1 of each check can be seen
//   npx tsx tools/art/story-box.ts --baseline <file>
//     every window: not worse than the baseline (sideways windows and the fallback), equal on the
//     upright and large windows (AC 9, 14); exit code 1 on a difference
//   npx tsx tools/art/story-box.ts --write-baseline <file>
//     writes that baseline (run it on a clean tree: it names the commit)
// The story walk is the one the tests use.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { AIM, arrivalScreen, checkAims, stats, type WalkScreen } from "../../src/game/box-aims";
import { choiceGrid, isSideways } from "../../src/game/box-layout";
import { castsForLines, isCastId, type Cast, type CastId } from "../../src/game/cast-tag";
import { faceCover } from "../../src/game/face-cover";
import { figurePlan } from "../../src/game/figure-plan";
import {
  BOX_LIMITS,
  CAST_BOX_LIMITS,
  RULE_SCREENS,
  type RuleScreenId,
} from "../../src/game/figure-rules";
import { coverFit } from "../../src/game/scene-fit";
import { sceneOf } from "../../src/game/scene-tag";
import type { StoryStep } from "../../src/story/runner";
import { walkStory, WALK_LANGS, type Lang } from "../../tests/helpers/story-walk";
import { ArtBrowser } from "./browser";
import { parseCli } from "./scene-metrics";
import type { PageMeasure } from "./story-box-page";
import { compareToBaseline, type Baseline, type BoxRow } from "./story-box-compare";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** Room between the soles and the box, in screen px. */
const GAP = 8;

/** One screen the player can see: a line with Continue, or the last line with its options. */
export type BoxScreen = WalkScreen;

/** The screens of the story walk, and the pairs of screens that can follow each other. */
export interface Walked {
  screens: BoxScreen[];
  /** Each pair once, as indexes into screens. */
  transitions: [number, number][];
}

/**
 * Every different screen of the story walk, with or without a picture: a line with Continue, or
 * the last line of a step with its options. The cast holds every entry, also Patch's.
 */
export function storyScreens(): BoxScreen[] {
  return walkScreens().screens;
}

export function walkScreens(): Walked {
  type At = { scene: string | undefined; cast: Cast };
  type Last = Partial<Record<Lang, number>>;
  const walk = walkStory();
  const found = new Map<string, BoxScreen>();
  const index = new Map<string, number>();
  const pairs = new Map<string, [number, number]>();
  const pair = (a: number, b: number): void => void pairs.set(a + " " + b, [a, b]);
  /** The first and the last screen of the step passed last, per language. */
  let first: Last = {};
  let last: Last = {};
  const pass = (steps: Record<Lang, StoryStep>, from: At): At => {
    let end = from;
    first = {};
    last = {};
    for (const lang of WALK_LANGS) {
      const step = steps[lang];
      const held = castsForLines(step.lines, from.cast);
      let scene = from.scene;
      const shown: { text: string; scene: string | undefined; cast: Cast }[] = [];
      step.lines.forEach((l, i) => {
        scene = sceneOf(l.tags) ?? scene;
        if (l.text !== "") shown.push({ text: l.text, scene, cast: held.casts[i] ?? [] });
      });
      shown.forEach((l, i) => {
        const menu = i === shown.length - 1 && step.choices.length > 0;
        const screen: BoxScreen = {
          scene: l.scene ?? "",
          cast: l.cast.join(" "),
          lang,
          text: l.text,
          ...(menu ? { options: step.choices.map((c) => c.text) } : {}),
        };
        const key = JSON.stringify(screen);
        found.set(key, screen);
        if (!index.has(key)) index.set(key, index.size);
        const at = index.get(key) as number;
        const before = last[lang];
        if (before === undefined) first[lang] = at;
        else pair(before, at);
        last[lang] = at;
      });
      end = { scene, cast: held.end };
    }
    return end;
  };
  // The same story state can be reached under another picture, so a state is (node, picture, cast).
  const start = walk.nodes[0];
  if (!start) throw new Error("the story walk is empty");
  const seen = new Set<string>();
  // Per state: the screens that lead into it and the screens that follow it.
  const into = new Map<string, Record<Lang, Set<number>>>();
  const outOf = new Map<string, Record<Lang, Set<number>>>();
  const note = (map: typeof into, key: string, got: Last): void => {
    const entry = map.get(key) ?? { en: new Set<number>(), hu: new Set<number>() };
    map.set(key, entry);
    for (const lang of WALK_LANGS) {
      const at = got[lang];
      if (at !== undefined) entry[lang].add(at);
    }
  };
  const begin = pass(start.arrival, { scene: undefined, cast: [] });
  note(into, JSON.stringify([0, begin]), last);
  const queue: [number, At][] = [[0, begin]];
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [node, at] = next;
    for (const e of walk.out[node] ?? []) {
      const to = pass(e.steps, at);
      const key = JSON.stringify([e.to, to]);
      note(outOf, JSON.stringify([node, at]), first);
      note(into, key, last);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([e.to, to]);
    }
  }
  for (const [key, ends] of into)
    for (const lang of WALK_LANGS)
      for (const a of ends[lang]) for (const b of outOf.get(key)?.[lang] ?? []) pair(a, b);
  return { screens: [...found.values()], transitions: [...pairs.values()] };
}

/** Every different screen that shows over a family figure (Patch alone does not count). */
export function castScreens(): BoxScreen[] {
  const found = new Map<string, BoxScreen>();
  for (const s of storyScreens()) {
    const cast = s.cast
      .split(" ")
      .filter((c) => c !== "" && !c.startsWith("dog"))
      .join(" ");
    if (s.scene === "" || cast === "") continue;
    const screen: BoxScreen = { ...s, cast };
    found.set(JSON.stringify(screen), screen);
  }
  return [...found.values()];
}

export const BOX_CSS = ["theme.css", "ui.css"]
  .map((f) => readFileSync(ROOT + "src/ui/" + f, "utf8"))
  .join("\n");

/** The root the page script mounts the story screen in. */
export const BOX_ROOT = "<div id=ui-root></div>";

let bundled: Promise<string> | undefined;

/** tools/art/story-box-page.ts and what it imports as one script (Vite, in memory, no file). */
export function pageScript(): Promise<string> {
  bundled ??= build({
    root: ROOT,
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      target: "es2022",
      lib: {
        entry: ROOT + "tools/art/story-box-page.ts",
        name: "DguBoxPage",
        formats: ["iife"],
      },
    },
  }).then((out) => {
    const result = (Array.isArray(out) ? out[0] : out) as {
      output: { type: string; code?: string }[];
    };
    const chunk = result.output.find((o) => o.type === "chunk");
    if (!chunk?.code) throw new Error("the story box page did not bundle");
    return chunk.code;
  });
  return bundled;
}

/** The script as a tag; the end of a script inside the code is escaped. */
export const scriptTag = (code: string): string =>
  "<script>" + code.replace(/<\/script/giu, "<\\/script") + "</script>";

/** Page code: shows one screen. */
export const showBox = (s: BoxScreen): string => "boxPage.show(" + JSON.stringify(s) + ")";

/** The simulated safe-area insets of a phone with a notch (AC 7), in css px. */
export const INSETS = { top: 0, right: 44, bottom: 21, left: 44 } as const;

/** The css with env(safe-area-inset-*) replaced by the simulated insets; fails if none is. */
export function withInsets(css: string): string {
  let n = 0;
  const out = css.replace(/env\(safe-area-inset-(top|right|bottom|left)\)/gu, (_, side: string) => {
    n++;
    return INSETS[side as keyof typeof INSETS] + "px";
  });
  if (n === 0) throw new Error("no env(safe-area-inset-*) in the css to replace");
  return out;
}

export interface BoxTop {
  top: number;
  height: number;
}

interface View {
  w: number;
  h: number;
}

/** --fault: breaks the code under test in the bundle, to show that a check can fail. */
let fault: string | undefined;
function withFault(code: string): string {
  const swaps: Record<string, [RegExp, string]> = {
    a: [/typeof document\.createRange === "function"/u, "false"],
    b: [/choiceLayout\(buttons\.map\(linesOf\)\)\.mode === "side"/u, "true"],
    c: [/typeof ResizeObserver === "function"/u, "false"],
  };
  if (fault === undefined) return code;
  const swap = swaps[fault];
  if (!swap || !swap[0].test(code)) throw new Error("no such fault in the bundle: " + fault);
  return code.replace(swap[0], swap[1]);
}

async function openPage(browser: ArtBrowser, view: View, css: string): Promise<void> {
  const page =
    "<!doctype html><meta charset=utf-8><style>" +
    css +
    "</style>" +
    BOX_ROOT +
    scriptTag(withFault(await pageScript()));
  await browser.load(page, view.w, view.h, view.w < 1000 ? 2 : 1);
}

/** The page's numbers for each screen, in the order of the list. */
async function measureAll(
  browser: ArtBrowser,
  screens: readonly BoxScreen[],
  view: View,
  css: string = BOX_CSS,
): Promise<PageMeasure[]> {
  await openPage(browser, view, css);
  return browser.evaluate<PageMeasure[]>("boxPage.run(" + JSON.stringify(screens) + ")");
}

/** The box of each screen at one viewport, in the order of the list. */
export async function measureBoxes(
  browser: ArtBrowser,
  screens: readonly BoxScreen[],
  view: View,
): Promise<BoxTop[]> {
  const all = await measureAll(browser, screens, view);
  return all.map((m) => ({ top: m.top, height: m.height }));
}

/** The lowest board y a sole may have to stay GAP px above a box with this top. */
export function boardLimit(top: number, view: View): number {
  const f = coverFit(view.w, view.h);
  return Math.floor((top - GAP - f.y) / f.scale);
}

/** The screen with the highest box per scene, or per group of your own; menus only if asked. */
export function highest(
  screens: readonly BoxScreen[],
  boxes: readonly BoxTop[],
  menus = false,
  group: (s: BoxScreen) => string = (s) => s.scene,
): Map<string, { screen: BoxScreen; box: BoxTop }> {
  const best = new Map<string, { screen: BoxScreen; box: BoxTop }>();
  screens.forEach((screen, i) => {
    const box = boxes[i];
    if (!box || (screen.options !== undefined) !== menus) return;
    const key = group(screen);
    if (box.height > (best.get(key)?.box.height ?? 0)) best.set(key, { screen, box });
  });
  return best;
}

// ---- the numbers of every screen, rows, the baseline -------------------------------------------

/** The windows of #139 AC 1 (sideways, or the width limit decides), the fallback and the rest. */
export const SIDE_WINDOWS = ["568x320", "640x360", "667x375", "800x300", "800x360", "844x390"];
export const FALLBACK_WINDOW = "320x180";
export const OTHER_WINDOWS = ["360x640", "360x800", "1280x720", "1600x720"];

const viewOf = (name: string): View => {
  const [w, h] = name.split("x").map(Number);
  return { w: w as number, h: h as number };
};

const files: ReadonlySet<CastId> = new Set(
  readdirSync(ROOT + "src/assets/characters")
    .map((f) => basename(f, ".svg"))
    .filter(isCastId),
);

/** A short hash of what makes a screen (two 32-bit FNV-1a runs, 16 hex digits). */
export function screenHash(s: BoxScreen): string {
  const text = JSON.stringify([s.scene, s.cast, s.lang, s.text, s.options ?? null]);
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** One row per line: the baseline is a record of about 6000 rows, not a file to read by hand. */
function compactJson(b: Baseline): string {
  const rows = b.rows.map((r) => "  " + JSON.stringify(r)).join(",\n");
  return '{\n "head": ' + JSON.stringify(b.head) + ',\n "rows": [\n' + rows + "\n ]\n}\n";
}

const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The covered share of each face of the picture of this screen, by person. */
function coverOf(s: BoxScreen, view: View, m: PageMeasure): Record<string, number> {
  const figures = figurePlan(
    s.scene === "" ? undefined : s.scene,
    { cast: s.cast.split(" ").filter(isCastId), look: "worn" },
    files,
  );
  const out: Record<string, number> = {};
  const box = { x: m.left, y: m.top, w: m.width, h: m.height };
  for (const c of faceCover({ figures, view, box }))
    out[c.who] = Math.max(out[c.who] ?? 0, r4(c.share));
  return out;
}

interface Measured {
  screen: BoxScreen;
  m: PageMeasure;
  row: BoxRow;
}

/** One window, one language: every screen of the walk measured. */
async function measureWindow(
  browser: ArtBrowser,
  name: string,
  lang: Lang,
  screens: readonly BoxScreen[],
  css: string,
): Promise<Measured[]> {
  const view = viewOf(name);
  const mine = screens.filter((s) => s.lang === lang);
  const all = await measureAll(browser, mine, view, css);
  return mine.map((screen, i) => {
    const m = all[i] as PageMeasure;
    const row: BoxRow = {
      hash: screenHash(screen),
      lang,
      window: name,
      boxTop: m.top,
      boxHeight: m.height,
      stageHeight: m.stageHeight,
      cover: coverOf(screen, view, m),
      ...(screen.options ? { menuHeight: m.height } : {}),
    };
    return { screen, m, row };
  });
}

const pct = (n: number): string => (n * 100).toFixed(1) + " %";

interface Report {
  lines: string;
  misses: string[];
  infos: string[];
}

/** Aims 1 to 3 and the fit of one window and language (the table row, and what failed). */
function checkWindow(name: string, lang: Lang, got: Measured[], insets: boolean): Report {
  const view = viewOf(name);
  const side = isSideways(view);
  const lines = got.filter((g) => g.screen.options === undefined);
  const menus = got.filter((g) => g.screen.options !== undefined);
  const high = (n: number): number =>
    Math.max(0, ...menus.filter((g) => g.screen.options?.length === n).map((g) => g.m.height));
  const arrival = arrivalScreen(
    got.map((g) => g.screen),
    lang,
  );
  const arrivalRow = got.find((g) => g.screen === arrival);
  const cover = arrivalRow?.row.cover ?? {};
  const heights = lines.map((g) => g.m.height);
  const s = stats(heights);
  const first = got[0]?.m;
  const res = checkAims({
    screen: view,
    boxWidth: first?.width ?? 0,
    medianBox: s.median,
    longestBox: s.max,
    huLongestBox: s.max,
    menu2Box: high(2),
    menu5Box: high(5),
    ...(arrival
      ? { faces: { mira: cover["mira"] ?? 0, lili: cover["lili"] ?? 0, dani: cover["dani"] ?? 0 } }
      : {}),
    minTextPx: Math.min(...got.map((g) => g.m.minText || 99)),
    minTargetPx: {
      w: Math.min(...got.map((g) => g.m.minW || 999)),
      h: Math.min(...got.map((g) => g.m.minH || 999)),
    },
    focal: {},
  });
  const sideMenus = menus.filter((g) => g.m.cols > 0);
  const gap = Math.min(999, ...sideMenus.map((g) => g.m.gap).filter((g) => g >= 0));
  const checks: [string, boolean, string, boolean][] = [
    // [name, pass, value, hard in the insets run]
    ["median area", res.medianArea.pass, pct(res.medianArea.value), true],
    ["longest area", res.longestArea.pass, pct(res.longestArea.value), true],
    arrival
      ? ["arrival faces", res.faces?.pass ?? true, pct(res.faces?.value ?? 0), false]
      : ["arrival faces", !side, "no arrival screen", false],
    ["menu of 2", res.menu2.pass, Math.round(res.menu2.value) + " px", false],
    ["menu of 5", res.menu5.pass, pct(res.menu5.value), false],
    ["text", res.text.pass, res.text.value + " px", false],
    ["target", res.targets.pass, res.targets.value + " px", false],
    ["gap", !side || gap >= 12, !side || gap === 999 ? "-" : gap + " px", false],
  ];
  const outside = got.filter(
    (g) =>
      g.m.bottom > view.h + 0.5 ||
      g.m.top < 0 ||
      g.m.right > view.w + 0.5 ||
      g.m.left < -0.5 ||
      (insets &&
        (g.m.left < INSETS.left - 0.5 ||
          g.m.right > view.w - INSETS.right + 0.5 ||
          g.m.bottom > view.h - INSETS.bottom + 0.5)),
  ).length;
  checks.push(["inside the window", outside === 0, outside + " outside", true]);
  const misses: string[] = [];
  const infos: string[] = [];
  const cells: string[] = [];
  const say = (what: string, value: string): string =>
    name + " " + lang + ": " + what + " " + value;
  for (const [what, pass, value, hardInInsets] of checks) {
    const fit = what === "inside the window";
    cells.push(pass || !(side || fit) ? value : "**" + value + " FAIL**");
    if (pass || !(side || fit)) continue;
    // With simulated insets aims 2 and 3 are information, and a miss goes to product-ba.
    (insets && !hardInInsets ? infos : misses).push(say(what, value));
  }
  if (name === FALLBACK_WINDOW) {
    // AC 7: at 320 x 180 the menu of 5 scrolls inside its box, its first option is reachable and
    // the box stays under the gear corner (8 px from the top, 44 px high).
    const five = menus.filter((g) => g.screen.options?.length === 5);
    const lost = five.filter(
      (g) => !g.m.scrolls || g.m.firstOptionTop < g.m.top || g.m.firstOptionTop >= g.m.bottom,
    ).length;
    const high = got.filter((g) => g.m.top < 52 - 0.5 && g.m.right > view.w - 52).length;
    if (lost > 0)
      misses.push(say("menu of 5 scrolls with the first option reachable", lost + " not"));
    if (high > 0) misses.push(say("box under the gear corner", high + " cover it"));
  }
  const stacked = menus.filter((g) => g.m.cols === 0).length;
  const hu = lines.length ? s.max / view.h : 0;
  return {
    lines:
      "| " +
      [
        name + (side ? "" : " (not sideways)"),
        lang,
        lines.length + " + " + menus.length,
        ...cells,
        side ? stacked + " of " + menus.length : "-",
        pct(hu) + (hu > AIM.huMaxShare ? " (over 40 %)" : ""),
      ].join(" | ") +
      " |",
    misses,
    infos,
  };
}

// ---- the stack decision in the browser (AC 4 and 8) ---------------------------------------------

interface Stack {
  cols: number;
  lines: number[];
}
interface Shown {
  cols: number;
  top: number;
  height: number;
}

const WIDE: View = { w: 800, h: 360 };
const NARROW: View = { w: 640, h: 360 };

/** What the decision must be for the lines the labels need in their cells. */
const expectedCols = (lines: readonly number[]): number =>
  lines.length >= 1 && lines.length <= 5 && lines.every((l) => l <= 2)
    ? choiceGrid(lines.length).columns
    : 0;

/**
 * (a) the longest Hungarian option at 640 x 360, alone in a menu of 3 (three narrow columns), of
 * 5 (3 + 2) and in its own menu; (b) a made-up long fifth label; (c) after a resize the layout is
 * the one of a fresh mount at that size. Each failure is a miss.
 */
async function browserChecks(browser: ArtBrowser, css: string): Promise<Report> {
  const misses: string[] = [];
  const lines: string[] = [];
  const hu = storyScreens().filter((s) => s.lang === "hu" && s.options);
  const owner = hu.reduce<BoxScreen | undefined>((best, s) => {
    const len = Math.max(...(s.options ?? []).map((o) => o.length));
    const was = best ? Math.max(...(best.options ?? []).map((o) => o.length)) : 0;
    return len > was ? s : best;
  }, undefined);
  if (!owner?.options) throw new Error("no Hungarian menu in the story walk");
  const longest = owner.options.reduce((a, b) => (b.length > a.length ? b : a));
  const menu = (options: string[], text = "Q"): BoxScreen => ({
    lang: "hu",
    scene: "cabin",
    cast: "",
    text,
    options,
  });
  const stack = async (s: BoxScreen): Promise<Stack> =>
    browser.evaluate<Stack>("boxPage.stack(" + JSON.stringify(s) + ")");
  const note = (name: string, got: Stack, want: number): void => {
    const ok = got.cols === want;
    lines.push(
      "| " +
        name +
        " | lines per label " +
        got.lines.join(",") +
        " | columns " +
        got.cols +
        " | expected " +
        want +
        " | " +
        (ok ? "pass" : "**FAIL**") +
        " |",
    );
    if (!ok) misses.push(name + ": decided " + got.cols + " columns, the lines say " + want);
  };
  await openPage(browser, NARROW, css);
  const cases: [string, BoxScreen][] = [
    ["(a) its own menu", owner],
    ["(a) menu of 3 with the longest option", menu([longest, "Igen", "Nem"])],
    ["(a) menu of 5 with the longest option last", menu(["A", "B", "C", "D", longest])],
  ];
  for (const [name, s] of cases) {
    const got = await stack(s);
    note(name, got, expectedCols(got.lines));
  }
  const made = "Elmegyek a falu szélére, megkérdezem az öreg asszonyt a kútnál, ".repeat(3);
  const five = await stack(menu(["A", "B", "C", "D", made]));
  note("(b) made-up long fifth label", five, 0);
  if (Math.max(...five.lines) <= 2)
    misses.push("(b) the made-up label needs only 2 lines: no test");
  // (c) a label that fits in 3 columns at 800 px and not at 640 px.
  const fresh = async (view: View, s: BoxScreen): Promise<Shown> => {
    await openPage(browser, view, css);
    await browser.evaluate("boxPage.show(" + JSON.stringify(s) + ")");
    return browser.evaluate<Shown>("boxPage.state()");
  };
  let borderline: BoxScreen | undefined;
  for (let n = 20; n <= 70 && !borderline; n += 2) {
    const s = menu([made.slice(0, n), "Igen", "Nem"]);
    if ((await fresh(WIDE, s)).cols !== (await fresh(NARROW, s)).cols) borderline = s;
  }
  if (!borderline) misses.push("(c) no label that decides differently at 800 and 640 px");
  else
    for (const [from, to] of [
      [WIDE, NARROW],
      [NARROW, WIDE],
    ] as const) {
      await fresh(from, borderline);
      await browser.send("Emulation.setDeviceMetricsOverride", {
        width: to.w,
        height: to.h,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await browser.evaluate("boxPage.frames()");
      const after = await browser.evaluate<Shown>("boxPage.state()");
      const want = await fresh(to, borderline);
      const ok = JSON.stringify(after) === JSON.stringify(want);
      const name = "(c) resize " + from.w + " to " + to.w;
      lines.push(
        "| " +
          name +
          " | after " +
          JSON.stringify(after) +
          " | fresh " +
          JSON.stringify(want) +
          " | " +
          (ok ? "pass" : "**FAIL**") +
          " |",
      );
      if (!ok) misses.push(name + ": the layout differs from a fresh mount");
    }
  return { lines: lines.join("\n"), misses, infos: [] };
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const check = opts["check"] !== undefined;
  const insets = opts["insets"] !== undefined;
  const baselineFile = opts["baseline"];
  const writeFile = opts["write-baseline"];
  const css = insets ? withInsets(BOX_CSS) : BOX_CSS;
  fault = opts["fault"];
  const browser = await ArtBrowser.launch();
  try {
    if (opts["browser-checks"] !== undefined) {
      const r = await browserChecks(browser, css);
      console.log(r.lines + (r.misses.length ? "\nMISSES:\n" + r.misses.join("\n") : "\nno miss"));
      return r.misses.length ? 1 : 0;
    }
    if (check || baselineFile !== undefined || writeFile !== undefined) {
      const screens = storyScreens();
      const windows = [
        ...(check ? [...SIDE_WINDOWS, FALLBACK_WINDOW] : []),
        ...(baselineFile !== undefined || writeFile !== undefined
          ? [...SIDE_WINDOWS, FALLBACK_WINDOW, ...OTHER_WINDOWS]
          : []),
      ].filter((w, i, a) => a.indexOf(w) === i);
      const count = (lang: Lang): number => screens.filter((s) => s.lang === lang).length;
      console.log(
        screens.length +
          " screens of the story walk (EN " +
          count("en") +
          ", HU " +
          count("hu") +
          ")",
      );
      const rows: BoxRow[] = [];
      const reports: Report[] = [];
      let probe = 0;
      for (const name of windows) {
        for (const lang of WALK_LANGS) {
          const got = await measureWindow(browser, name, lang, screens, css);
          if (probe === 0) probe = await browser.evaluate<number>("boxPage.probe()");
          rows.push(...got.map((g) => g.row));
          if (check && (SIDE_WINDOWS.includes(name) || name === FALLBACK_WINDOW))
            reports.push(checkWindow(name, lang, got, insets));
        }
      }
      let code = 0;
      if (check) {
        console.log(
          "| window | lang | lines + menus | median area | longest area | arrival faces | " +
            "menu of 2 | menu of 5 | text | target | gap | inside | stacked menus | " +
            "longest line of the height |\n" +
            "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        );
        for (const r of reports) console.log(r.lines);
        console.log("\nBrowser checks at 640 x 360 (AC 4 and 8):");
        const browserReport = await browserChecks(browser, css);
        console.log(browserReport.lines);
        const misses = [...reports.flatMap((r) => r.misses), ...browserReport.misses];
        console.log(misses.length ? "\nMISSES:\n" + misses.join("\n") : "\nno miss");
        const infos = reports.flatMap((r) => r.infos);
        if (infos.length)
          console.log(
            "\nINFORMATION (a miss here goes to product-ba, not into the code):\n" +
              infos.join("\n"),
          );
        if (misses.length) code = 1;
      }
      const version = (
        JSON.parse(readFileSync(ROOT + "package.json", "utf8")) as { version: string }
      ).version;
      const git = spawnSync("git", ["rev-parse", "--short", "HEAD"], {
        cwd: ROOT,
        encoding: "utf8",
      });
      const product = ((await browser.send("Browser.getVersion")) as { product: string }).product;
      const head = { version, commit: git.stdout.trim(), browser: product, probe };
      if (writeFile !== undefined) {
        writeFileSync(resolve(writeFile), compactJson({ head, rows }));
        console.log("baseline written: " + rows.length + " rows, " + product + ", probe " + probe);
      }
      if (baselineFile !== undefined) {
        const baseline = JSON.parse(readFileSync(resolve(baselineFile), "utf8")) as Baseline;
        const r = compareToBaseline({
          now: rows,
          baseline,
          probe,
          mode: (w) => (OTHER_WINDOWS.includes(w) ? "equal" : "not-worse"),
        });
        console.log(
          "baseline " +
            baseline.head.version +
            " (" +
            baseline.head.commit +
            ", " +
            baseline.head.browser +
            "): " +
            (r.ok ? "no row is worse" : r.problems.length + " problems"),
        );
        if (!r.ok) {
          console.log(r.problems.slice(0, 60).join("\n"));
          code = 1;
        }
      }
      return code;
    }
    return await limitsTable(browser, opts["json"]);
  } finally {
    await browser.close();
  }
}

/** The table of BOX_LIMITS and CAST_BOX_LIMITS against the real box (the first use of the tool). */
async function limitsTable(browser: ArtBrowser, json: string | undefined): Promise<number> {
  const screens = castScreens();
  console.log(screens.length + " screens over a family cast, EN and HU");
  const rows: object[] = [];
  const behind: string[] = [];
  const group = (s: BoxScreen): string => s.scene + " | " + s.cast;
  console.log(
    "| screen | scene | cast | highest box on a line (px) | sole limit (board y) | " +
      "limit in the rules | highest option menu (px) |\n" +
      "| --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const id of Object.keys(RULE_SCREENS) as RuleScreenId[]) {
    const view = RULE_SCREENS[id];
    const boxes = await measureBoxes(browser, screens, view);
    const menus = highest(screens, boxes, true, group);
    for (const [key, { box, screen }] of highest(screens, boxes, false, group)) {
      const scene = screen.scene;
      const limit = boardLimit(box.top, view);
      const rule = (CAST_BOX_LIMITS[scene]?.[screen.cast] ?? BOX_LIMITS[scene])?.[id];
      // Wider than the box on purpose: the ground comes before the box there (D57).
      const note =
        rule === undefined
          ? "no limits"
          : limit === rule
            ? "same"
            : limit > rule
              ? "free"
              : "behind";
      if (note === "behind") behind.push(id + " " + key.replace(" | ", ": "));
      const menu = menus.get(key);
      const cells = [id, key, Math.round(box.height), limit, `${rule ?? "-"} (${note})`];
      console.log("| " + [...cells, menu ? Math.round(menu.box.height) : "-"].join(" | ") + " |");
      rows.push({ id, scene, box, limit, rule, line: screen, menu: menu?.box });
    }
  }
  console.log(
    "\nThe rule lets the soles go behind the highest box here (D57 wants it for cart_camp and " +
      "wood_clearing only):\n" +
      (behind.join("\n") || "nowhere"),
  );
  if (json) writeFileSync(json, JSON.stringify(rows, null, 2));
  return 0;
}

// Runs only when executed directly, so other tools can import this file without side effects.
const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => {
      if (code !== 0) process.exit(1);
      process.exit(0);
    },
    (e: unknown) => {
      console.error(e);
      process.exit(2);
    },
  );
}
