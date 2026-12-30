// The gate of the see-through story box (#150 AC 3 and 6): the real story screen over the real
// picture (glass-page.ts, built with Vite into a temp folder) in our own headless Edge, for every
// screen of the story walk, EN and HU, in the sideways windows. Manual tool, not part of npm run
// check: the tester runs it by hand on the pull request HEAD.
//   npx tsx tools/art/glass-contrast.ts
//     check: measures every box again and compares it with tools/art/glass-snapshot.json, checks
//     that data-glass on the real screen equals the rule (src/game/box-glass.ts), measures the
//     letter contrast of every see-through screen (letter-contrast.ts), checks the 2 frames after
//     a resize and that no patch detail group lies behind the box. Exit code 1 on a miss.
//   --write        writes the snapshot (boxes and the contrast numbers of this run)
//   --boxes-only   no contrast (fast)
//   --windows a,b  only these windows: a diagnostic, not the gate (--write keeps the other rows
//                  and counts them in head.kept)
//   --shots <dir>  the AC 15 pictures (Patch night lines with and without him)
//   --cabin a,b    drafts of cabin.svg (#166): each file takes the place of the cabin picture,
//                  first with the cold stove, then with its poor, fair and good fire, and only the
//                  see-through cabin menus are measured, each prompt once per box; a diagnostic,
//                  refused with --write
//   --fault edge   removes the letter edge; the run must then exit with 1 (refused with --write)
// The run prints whether it is the full gate or a diagnostic, with the commit.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { GLASS_OVERRIDES, wantsGlass } from "../../src/game/box-glass";
import { HOPE_BANDS, type HopeBand } from "../../src/game/hope-band";
import { isSideways } from "../../src/game/box-layout";
import { isCastId, type CastId } from "../../src/game/cast-tag";
import { faceCover } from "../../src/game/face-cover";
import { figurePlan } from "../../src/game/figure-plan";
import { coverFit } from "../../src/game/scene-fit";
import { WALK_LANGS, type Lang } from "../../tests/helpers/story-walk";
import { ArtBrowser } from "./browser";
import { cabinAsset, FIRES, showGroups } from "./cabin-draft";
import type { ButtonColours, GlassScreen, GlassShown } from "./glass-page";
import {
  compareRows,
  flagConflict,
  GATE_RATIOS,
  GATE_WINDOWS,
  heldGlass,
  isDog,
  notMeasured,
  resizeScreenMiss,
  rowKey,
  runLabel,
  snapshotJson,
  withoutDog,
  type Contrast,
  type Dog,
  type Kind,
  type Row,
  type Snapshot,
} from "./glass-rows";
import {
  buttonTextContrast,
  GLASS_GATE,
  passesGate,
  ringEdgeContrast,
  type LetterResult,
} from "./letter-contrast";
import { parseCli } from "./scene-metrics";
import { serve } from "./scene-measure";
import { walkScreens, type BoxScreen } from "./story-box";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SNAPSHOT = ROOT + "tools/art/glass-snapshot.json";

/** The world lights behind the box: every hope band of the game (#76 AC 12). */
const LIGHTS = Object.keys(HOPE_BANDS) as HopeBand[];
const LOOKS = ["gaunt", "worn", "mended"] as const;
/** Windows measured at the same time, each in its own browser. */
const PARALLEL = 3;
const DETAILS = ["detail_patch_poor", "detail_patch_fair", "detail_patch_good"];

const FILES: ReadonlySet<CastId> = new Set(
  readdirSync(ROOT + "src/assets/characters")
    .map((f) => basename(f, ".svg"))
    .filter(isCastId),
);

const viewOf = (name: string): { w: number; h: number } => {
  const [w, h] = name.split("x").map(Number);
  return { w: w as number, h: h as number };
};

const planOf = (scene: string, cast: string): ReturnType<typeof figurePlan> =>
  figurePlan(scene, { cast: cast.split(" ").filter(isCastId), look: "worn" }, FILES);

// ---- the screens ----

/** One walk screen with one of its casts (dog none or ours). */
interface Item {
  /** The index of the screen in the walk. */
  at: number;
  screen: BoxScreen;
  cast: string;
  dog: Dog;
}

function items(screens: readonly BoxScreen[]): Item[] {
  return screens.flatMap((screen, at) => {
    if (screen.scene === "") return [];
    const none = withoutDog(screen.cast);
    const out: Item[] = none === "" ? [] : [{ at, screen, cast: none, dog: "none" }];
    if (screen.cast.split(" ").some(isDog))
      out.push({ at, screen, cast: screen.cast, dog: "ours" });
    return out;
  });
}

const kindOf = (s: BoxScreen): Kind => (s.options ? "menu" : "line");

const pageScreen = (s: BoxScreen, cast: string): GlassScreen => ({
  lang: s.lang as Lang,
  scene: s.scene,
  cast,
  text: s.text,
  ...(s.options ? { options: s.options } : {}),
});

/** A call of the page, with its arguments as JSON. */
export const call = (name: string, ...args: unknown[]): string =>
  "window.glassPage." + name + "(" + args.map((a) => JSON.stringify(a)).join(",") + ")";

// ---- the page ----

/** A tool page, built into a temp folder; never part of the game build. */
export async function buildPage(page = "glass-page"): Promise<string> {
  if (!existsSync(ROOT + "src/generated")) {
    const script = ROOT + "tools/compile-story.ts";
    const tsx = ROOT + "node_modules/tsx/dist/cli.mjs";
    const s = spawnSync(process.execPath, [tsx, script], { cwd: ROOT, stdio: "inherit" });
    if (s.status !== 0) throw new Error("story compile failed");
  }
  const out = mkdtempSync(join(tmpdir(), "dgu-glass-"));
  await build({
    root: ROOT,
    configFile: false,
    base: "./",
    logLevel: "silent",
    build: {
      outDir: out,
      emptyOutDir: true,
      target: "es2022",
      rolldownOptions: { input: ROOT + "tools/art/" + page + ".html" },
    },
  });
  return out;
}

interface Session {
  browser: ArtBrowser;
  view: { w: number; h: number };
  resize(view: { w: number; h: number }, dpr: number): Promise<void>;
  open(dpr: number): Promise<void>;
}

async function session(url: string, view: { w: number; h: number }): Promise<Session> {
  const browser = await ArtBrowser.launch();
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  const resize = async (v: { w: number; h: number }, dpr: number): Promise<void> => {
    await browser.send("Emulation.setDeviceMetricsOverride", {
      width: v.w,
      height: v.h,
      deviceScaleFactor: dpr,
      mobile: false,
    });
  };
  return {
    browser,
    view,
    resize,
    async open(dpr) {
      await resize(view, dpr);
      await browser.navigate(url);
      for (let i = 0; !(await browser.evaluate<boolean>("'glassPage' in window")); i++) {
        if (i > 200) throw new Error("the gate page did not start");
        await new Promise((r) => setTimeout(r, 50));
      }
    },
  };
}

// ---- boxes ----

interface WindowBoxes {
  window: string;
  rows: Row[];
  /** For each item (same order): its box, and the mark of the real screen. */
  shown: GlassShown[];
  misses: string[];
}

const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The box of every item in one window, the rows of the snapshot and the data-glass check. */
async function measureBoxes(s: Session, name: string, all: Item[]): Promise<WindowBoxes> {
  await s.open(2);
  const shown = await s.browser.evaluate<GlassShown[]>(
    call(
      "boxes",
      all.map((i) => pageScreen(i.screen, i.cast)),
    ),
  );
  const rows = new Map<string, Row>();
  const misses: string[] = [];
  all.forEach((item, i) => {
    const got = shown[i] as GlassShown;
    const [x, y, w, h] = got.box;
    const { scene, lang, options } = item.screen;
    const figures = planOf(scene, item.cast);
    const box = { x, y, w, h };
    const kind = kindOf(item.screen);
    const glass = wantsGlass({ scene, figures, kind, view: s.view, box });
    if (glass !== got.glass)
      misses.push(
        [name, lang, scene, item.cast, kind].join(" ") +
          ": data-glass on the screen is " +
          got.glass +
          ", the rule says " +
          glass,
      );
    const cover: Record<string, number> = {};
    for (const c of faceCover({ figures, view: s.view, box }))
      cover[c.who] = Math.max(cover[c.who] ?? 0, r4(c.share));
    const row: Row = {
      scene,
      cast: item.cast,
      kind,
      options: options?.length ?? 0,
      lang: lang as Lang,
      window: name,
      dog: item.dog,
      box: got.box,
      screens: 1,
      cover,
      bg: glass ? 50 : 90,
    };
    const key = rowKey(row) + "|" + got.box.join(",");
    const old = rows.get(key);
    if (old) old.screens++;
    else rows.set(key, row);
  });
  return { window: name, rows: [...rows.values()], shown, misses };
}

/** The real screen after a resize: two frames, both ways between a solid and a see-through box. */
async function resizeCheck(s: Session, glassy: Item): Promise<string[]> {
  const solidView = viewOf("844x390");
  const misses: string[] = [];
  await s.open(2);
  await s.resize(solidView, 2);
  await s.browser.evaluate(call("boxes", [pageScreen(glassy.screen, glassy.cast)]));
  for (const [view, want] of [
    [s.view, true],
    [solidView, false],
  ] as const) {
    await s.browser.evaluate(call("watchResize"));
    await s.resize(view, 2);
    const got = await s.browser.evaluate<GlassShown>(call("resizedState"));
    if (got.glass !== want)
      misses.push("2 frames after a resize to " + view.w + "x" + view.h + ": data-glass " + !want);
  }
  return misses;
}

/** The boxes of the patch detail groups of the cabin, in board px (none may be behind a box). */
async function detailBoxes(
  browser: ArtBrowser,
): Promise<{ id: string; x: number; y: number; w: number; h: number }[]> {
  const svg = readFileSync(ROOT + "src/assets/scenes/cabin.svg", "utf8").replace(
    "<svg ",
    '<svg width="1600" height="1200" ',
  );
  await browser.load("<!doctype html><body style=margin:0>" + svg + "</body>", 1600, 1200, 1);
  return browser.evaluate(
    "(" +
      JSON.stringify(DETAILS) +
      ").map((id) => { const g = document.getElementById(id);" +
      " if (!g) throw new Error('no ' + id); g.removeAttribute('display');" +
      " g.style.display = 'inline'; const r = g.getBoundingClientRect();" +
      " return { id, x: r.x, y: r.y, w: r.width, h: r.height }; })",
  );
}

function detailsBehind(
  details: Awaited<ReturnType<typeof detailBoxes>>,
  rows: readonly Row[],
): string[] {
  const out = new Set<string>();
  for (const r of rows.filter((x) => x.scene === "cabin")) {
    const view = viewOf(r.window);
    if (!isSideways(view)) continue;
    const f = coverFit(view.w, view.h);
    const [x, y, w, h] = r.box;
    for (const d of details) {
      const dx = f.x + d.x * f.scale;
      const dy = f.y + d.y * f.scale;
      if (dx < x + w && dx + d.w * f.scale > x && dy < y + h && dy + d.h * f.scale > y)
        out.add(d.id + " lies behind the box at " + r.window);
    }
  }
  return [...out];
}

// ---- contrast ----

const BOX = ".story-screen .story-screen__box.story-screen__box.story-screen__box";
const LINE = ".story-screen .story-screen__box .story-screen__line";
/** Only the letters, white on black. */
const MASK =
  BOX +
  " { background: transparent !important; border-color: transparent !important;" +
  " box-shadow: none !important; }" +
  LINE +
  " { text-shadow: none !important; color: #fff !important; will-change: transform; }" +
  "html, body { background: #000 !important; }" +
  "canvas, " +
  BOX +
  " button { visibility: hidden !important; }";
const CLEAR_LETTERS = LINE + " { color: transparent !important; }";
const NO_EDGE = LINE + " { text-shadow: none !important; }";

/** The letters alone and their lines: the same in every look and light of a screen. */
interface Mask {
  png: string;
  rects: unknown[];
}

/** One see-through screen in one look and light at the ratio of the open page. */
async function measureLetters(
  s: Session,
  item: Item,
  look: string,
  light: HopeBand,
  fault: boolean,
  known: Mask | undefined,
): Promise<{ result: LetterResult; mask: Mask }> {
  const b = s.browser;
  await b.evaluate(call("probeStyle", ""));
  const shown = await b.evaluate<GlassShown>(
    call("show", pageScreen(item.screen, item.cast), look, light),
  );
  if (!shown.glass)
    throw new Error(
      "not see-through, though it is measured: " + item.screen.scene + " " + item.cast,
    );
  let mask = known;
  if (!mask) {
    const rects = await b.evaluate<unknown[]>(call("lineRects"));
    await b.evaluate(call("probeStyle", MASK));
    mask = { png: (await b.screenshot()).toString("base64"), rects };
  }
  await b.evaluate(call("probeStyle", CLEAR_LETTERS + (fault ? NO_EDGE : "")));
  const shot = (await b.screenshot()).toString("base64");
  // The letter colour is read with the probe style off.
  await b.evaluate(call("probeStyle", ""));
  const got = await b.evaluate<LetterResult>(call("contrast", mask.png, shot, mask.rects));
  if (got.pixels === 0) throw new Error("no letter measured: " + item.screen.scene);
  return { result: got, mask };
}

/** Floored to 4 places: 5.49996 must not turn into 5.5. */
const down = (n: number): number => Math.floor(n * 1e4) / 1e4;

/**
 * The see-through items of one window; the same text over the same picture is measured once. With
 * `byBox` the same prompt in the same box counts once too, whatever its options are: the buttons
 * are opaque.
 */
function glassItems(got: WindowBoxes, all: readonly Item[], byBox = false): Item[] {
  const todo = new Map<string, Item>();
  all.forEach((item, i) => {
    const shown = got.shown[i];
    if (!shown?.glass) return;
    const { scene, lang, text, options } = item.screen;
    const rest = byBox ? shown.box : (options ?? null);
    todo.set(JSON.stringify([scene, item.cast, lang, text, rest, item.dog]), item);
  });
  return [...todo.values()];
}

/** The worst values of these see-through items of one window. */
async function measureContrast(
  s: Session,
  window: string,
  todo: readonly Item[],
  fault: boolean,
): Promise<Contrast[]> {
  const worst = new Map<string, Contrast>();
  for (const ratio of GATE_RATIOS) {
    if (todo.length === 0) break;
    await s.open(ratio);
    for (const item of todo) {
      let mask: Mask | undefined;
      for (const look of LOOKS)
        for (const light of LIGHTS) {
          const measured = await measureLetters(s, item, look, light, fault, mask);
          mask = measured.mask;
          const value = measured.result;
          if (!passesGate(value.lowest)) {
            // The line that fails, on the console only: the file holds no story text.
            const at = [window, item.screen.lang, look, light, "ratio " + ratio].join(" ");
            console.log("under the gate: " + at + " " + value.lowest.toFixed(4));
            console.log("  " + item.cast + ": " + item.screen.text);
          }
          const head = {
            scene: item.screen.scene,
            kind: kindOf(item.screen),
            window,
            lang: item.screen.lang as Lang,
            dog: item.dog,
            look,
            light,
            ratio,
          };
          const key = Object.values(head).join("|");
          const old = worst.get(key);
          worst.set(key, {
            ...head,
            lowest: Math.min(old?.lowest ?? Infinity, down(value.lowest)),
            single: Math.min(old?.single ?? Infinity, down(value.single)),
          });
        }
    }
    console.log(window + " ratio " + ratio + ": " + todo.length + " screens measured");
  }
  return [...worst.values()];
}

// ---- the pictures of AC 15 ----

async function takeShots(
  url: string,
  dir: string,
  all: Item[],
  boxes: readonly WindowBoxes[],
): Promise<void> {
  mkdirSync(dir, { recursive: true });
  for (const name of ["800x300", "844x340", "640x360"]) {
    const got = boxes.find((b) => b.window === name);
    if (!got) continue;
    // 640 x 360 is the pair that shows no change; the others show a difference.
    const change = name !== "640x360";
    const pairs = new Map<string, [Item, Item]>();
    all.forEach((ours, i) => {
      if (ours.dog !== "ours" || ours.screen.lang !== "en" || ours.screen.options) return;
      const j = all.findIndex((n) => n.at === ours.at && n.dog === "none");
      const a = got.shown[i];
      const b = got.shown[j];
      if (!a || !b || (a.glass && !b.glass) !== change) return;
      if (!change && !ours.cast.includes("dog_sleep")) return;
      const key = change ? ours.screen.scene + "-" + Math.round(a.box[3]) : "same";
      if (!pairs.has(key)) pairs.set(key, [ours, all[j] as Item]);
    });
    const s = await session(url, viewOf(name));
    try {
      await s.open(2);
      for (const [key, pair] of pairs)
        for (const item of pair) {
          await s.browser.evaluate(call("show", pageScreen(item.screen, item.cast), "worn"));
          const file = join(dir, name + "-" + key + "-patch-" + item.dog + ".png");
          writeFileSync(file, await s.browser.screenshot());
          console.log("picture: " + file);
        }
    } finally {
      await s.browser.close();
    }
  }
}

// ---- the report ----

function report(
  screens: readonly BoxScreen[],
  transitions: readonly [number, number][],
  all: Item[],
  boxes: readonly WindowBoxes[],
): void {
  const count = (lang: Lang): number => screens.filter((s) => s.lang === lang).length;
  console.log(
    "screens of the story walk: " +
      screens.length +
      " (EN " +
      count("en") +
      ", HU " +
      count("hu") +
      ")",
  );
  const rows = boxes.flatMap((b) => b.rows);
  console.log("\n50 % screens per window, language and dog (scene cast kind options box height):");
  for (const r of rows.filter((x) => x.bg === 50))
    console.log(
      "  " +
        [r.window, r.lang, r.dog, r.scene, r.cast, r.kind, r.options, r.box[3]].join(" ") +
        " x" +
        r.screens,
    );
  const differ: string[] = [];
  for (const r of rows.filter((x) => x.dog === "none")) {
    const held = heldGlass(r);
    if (held !== undefined && held !== (r.bg === 50))
      differ.push([r.window, r.lang, r.scene, r.cast, r.options, r.box[3], r.bg].join(" "));
  }
  console.log("\ndifferences to AC 3 (a): " + (differ.length ? "" : "none"));
  for (const d of differ) console.log("  " + d);
  console.log("\n50 % only because of Patch (dog ours against dog none), screens:");
  for (const b of boxes) {
    for (const lang of WALK_LANGS) {
      let n = 0;
      let changed = 0;
      const state = new Map<number, boolean>();
      const shares: number[] = [];
      all.forEach((item, i) => {
        if (item.screen.lang !== lang) return;
        const got = b.shown[i] as GlassShown;
        // The walk itself has Patch where he is: the "ours" item wins.
        if (item.dog === "ours" || !state.has(item.at)) state.set(item.at, got.glass);
        if (item.dog !== "ours") return;
        const [x, y, w, h] = got.box;
        const figures = planOf(item.screen.scene, item.cast);
        const cover = faceCover({ figures, view: viewOf(b.window), box: { x, y, w, h } });
        shares.push(Math.max(0, ...cover.filter((c) => c.who === "dog").map((c) => c.share)));
        const j = all.findIndex((other) => other.at === item.at && other.dog === "none");
        if (got.glass && !b.shown[j]?.glass) n++;
      });
      const pairs = transitions.filter(([a]) => screens[a]?.lang === lang);
      for (const [a, c] of pairs)
        if ((state.get(a) ?? false) !== (state.get(c) ?? false)) changed++;
      const pct = (v: number): string => Math.round(v * 100) + " %";
      console.log(
        "  " +
          b.window +
          " " +
          lang +
          ": " +
          n +
          " | Patch covered: " +
          pct(Math.min(...shares)) +
          " to " +
          pct(Math.max(...shares)) +
          ", at least 20 % on " +
          shares.filter((v) => v >= 0.2).length +
          " of " +
          shares.length +
          " | 90/50 changes on the walk: " +
          changed +
          " of " +
          pairs.length +
          " steps",
      );
    }
  }
}

/** The lowest rows, and every value under the gate. */
function contrastReport(values: readonly Contrast[]): string[] {
  const line = (c: Contrast): string =>
    [c.scene, c.kind, c.window, c.lang, "dog " + c.dog, c.look, c.light, "ratio " + c.ratio]
      .filter((v) => v !== undefined)
      .join(" ") +
    ": " +
    c.lowest +
    " (single pixel " +
    c.single +
    ")";
  const sorted = [...values].sort((a, b) => a.lowest - b.lowest);
  console.log("\nlowest gated values (light: " + LIGHTS.join(", ") + "):");
  for (const c of sorted.slice(0, 10)) console.log("  " + line(c));
  console.log("\nlowest per ratio and per window:");
  for (const ratio of GATE_RATIOS) {
    const c = sorted.find((v) => v.ratio === ratio);
    if (c) console.log("  " + line(c));
  }
  for (const name of GATE_WINDOWS) {
    const c = sorted.find((v) => v.window === name);
    if (c) console.log("  " + line(c));
  }
  return sorted
    .filter((c) => !passesGate(c.lowest))
    .map((c) => (c.lowest < GLASS_GATE.limit ? "UNDER THE LIMIT: " : "under the gate: ") + line(c));
}

// ---- the buttons ----

/** The focus ring and the text of every button of a line and of a menu: 3 : 1 or better. */
async function buttonCheck(s: Session, all: readonly Item[]): Promise<string[]> {
  const screens = [false, true].map((menu) => {
    const item = all.find((i) => (i.screen.options !== undefined) === menu);
    if (!item) throw new Error("no screen with buttons to check");
    return pageScreen(item.screen, item.cast);
  });
  await s.open(2);
  // Without it our headless window has no focus, and no button matches :focus-visible.
  await s.browser.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const colours = await s.browser.evaluate<ButtonColours[]>(call("buttonColours", screens));
  const low = colours.some(
    (c) => ringEdgeContrast(c.ring, c.edge) < 3 || buttonTextContrast(c.text, c.fill) < 3,
  );
  return low ? ["a button ring or text is under 3 : 1"] : [];
}

// ---- main ----

const git = (...args: string[]): string => {
  const got = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (got.status !== 0) throw new Error("git " + args.join(" ") + " failed");
  return got.stdout.trim();
};

async function inPool<T, R>(list: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < list.length) {
      const i = next++;
      out[i] = await work(list[i] as T);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return out;
}

/** The address of the gate page on this server. */
function gateUrl(server: Awaited<ReturnType<typeof serve>>): string {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server port");
  return "http://127.0.0.1:" + address.port + "/tools/art/glass-page.html";
}

/** The see-through cabin menus over each draft, with the cold stove and each fire (#166 AC 13). */
async function measureDrafts(
  drafts: readonly string[],
  windows: readonly string[],
  boxesOnly: boolean,
): Promise<string[]> {
  const menus = walkScreens().screens.filter((s) => s.scene === "cabin" && s.options);
  const all = items(menus);
  const misses: string[] = [];
  const pictures = drafts.map((file) => ({ file, svg: readFileSync(resolve(file), "utf8") }));
  const dist = await buildPage();
  const server = await serve(dist);
  try {
    const url = gateUrl(server);
    for (const { file, svg } of pictures)
      for (const fire of [undefined, ...FIRES]) {
        const state = file + ", " + (fire ?? "cold stove");
        writeFileSync(cabinAsset(dist), showGroups(svg, fire ? [fire] : []));
        console.log("\n" + state);
        const got = await inPool(windows, async (name) => {
          // A new browser each time, so a changed file is never served from its cache.
          const s = await session(url, viewOf(name));
          try {
            const boxes = await measureBoxes(s, name, all);
            const todo = glassItems(boxes, all, true);
            console.log(name + ": " + todo.length + " see-through menus");
            const values = boxesOnly ? [] : await measureContrast(s, name, todo, false);
            return { misses: boxes.misses, values };
          } finally {
            await s.browser.close();
          }
        });
        const values = got.flatMap((r) => r.values);
        const found = [
          ...got.flatMap((r) => r.misses),
          ...(boxesOnly ? [] : contrastReport(values)),
        ];
        misses.push(...found.map((m) => state + ": " + m));
      }
  } finally {
    server.close();
    rmSync(dist, { recursive: true, force: true });
  }
  return misses;
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const write = opts["write"] !== undefined;
  const boxesOnly = opts["boxes-only"] !== undefined;
  const fault = opts["fault"] === "edge";
  if (opts["fault"] !== undefined && !fault) throw new Error("no such fault: " + opts["fault"]);
  const drafts = opts["cabin"]?.split(",");
  const conflict = flagConflict({ write, fault, cabin: drafts !== undefined });
  if (conflict) throw new Error(conflict);
  const head = git("rev-parse", "--short", "HEAD");
  const dirty = git("status", "--porcelain") !== "";
  const label = runLabel({
    windows: opts["windows"]?.split(","),
    boxesOnly: boxesOnly || drafts !== undefined,
    commit: head + (dirty ? " (with uncommitted changes)" : ""),
  });
  console.log(label);
  const windows = opts["windows"]?.split(",") ?? [...GATE_WINDOWS];
  for (const w of windows) if (!GATE_WINDOWS.includes(w)) throw new Error("unknown window " + w);
  if (drafts) {
    const found = await measureDrafts(drafts, windows, boxesOnly);
    console.log("\n" + label);
    console.log(found.length ? "\nMISSES:\n" + found.join("\n") : "\nno miss");
    return found.length ? 1 : 0;
  }
  const file = existsSync(SNAPSHOT)
    ? (JSON.parse(readFileSync(SNAPSHOT, "utf8")) as Snapshot)
    : undefined;
  if (!file && !write) throw new Error("no glass-snapshot.json: run with --write");

  const { screens, transitions } = walkScreens();
  const all = items(screens);
  const misses: string[] = [];
  const dist = await buildPage();
  const server = await serve(dist);
  const url = gateUrl(server);
  let browserName = "";
  let probe = 0;
  let boxes: WindowBoxes[];
  let contrast: Contrast[];
  try {
    const results = await inPool(windows, async (name) => {
      const s = await session(url, viewOf(name));
      try {
        const got = await measureBoxes(s, name, all);
        probe = await s.browser.evaluate<number>(call("probe"));
        browserName = ((await s.browser.send("Browser.getVersion")) as { product: string }).product;
        const values = boxesOnly ? [] : await measureContrast(s, name, glassItems(got, all), fault);
        return { got, values };
      } finally {
        await s.browser.close();
      }
    });
    boxes = results.map((r) => r.got);
    contrast = results.flatMap((r) => r.values);
    for (const b of boxes) misses.push(...b.misses);

    const s = await session(url, viewOf("800x300"));
    try {
      const glassy = all.find((i) => {
        if (i.screen.scene !== "cabin" || i.screen.options?.length !== 4) return false;
        return i.screen.lang === "hu" && GLASS_OVERRIDES["cabin"]?.menu !== "solid";
      });
      const noScreen = resizeScreenMiss(glassy !== undefined, GLASS_OVERRIDES["cabin"]?.menu);
      if (noScreen) misses.push(noScreen);
      if (glassy) misses.push(...(await resizeCheck(s, glassy)));
      misses.push(...(await buttonCheck(s, all)));
      const rows = boxes.flatMap((b) => b.rows);
      misses.push(...detailsBehind(await detailBoxes(s.browser), rows));
    } finally {
      await s.browser.close();
    }
    if (opts["shots"] !== undefined) await takeShots(url, resolve(opts["shots"]), all, boxes);
  } finally {
    server.close();
    rmSync(dist, { recursive: true, force: true });
  }

  report(screens, transitions, all, boxes);
  const rows = boxes.flatMap((b) => b.rows);
  if (!boxesOnly) misses.push(...contrastReport(contrast));

  if (!write && file) {
    if (Math.abs(file.head.probe - probe) > 0.01)
      misses.push("another font: probe " + probe + ", the file says " + file.head.probe);
    const mine = file.rows.filter((r) => windows.includes(r.window));
    misses.push(...compareRows(rows, mine));
  }

  if (!boxesOnly) misses.push(...notMeasured(rows, contrast, GATE_RATIOS, LOOKS, LIGHTS));

  if (write) {
    const version = (JSON.parse(readFileSync(ROOT + "package.json", "utf8")) as { version: string })
      .version;
    const keep = <T extends { window: string }>(list: readonly T[] | undefined): T[] =>
      (list ?? []).filter((x) => !windows.includes(x.window));
    const inOrder = <T extends { window: string }>(list: T[]): T[] =>
      list.sort((a, b) => GATE_WINDOWS.indexOf(a.window) - GATE_WINDOWS.indexOf(b.window));
    const oldRows = keep(file?.rows);
    // --boxes-only takes every contrast number over from the earlier file.
    const oldContrast = boxesOnly ? (file?.contrast ?? []) : keep(file?.contrast);
    const snapshot: Snapshot = {
      head: {
        version,
        commit: head,
        browser: browserName,
        probe,
        windows,
        ratios: boxesOnly ? [] : [...GATE_RATIOS],
        lights: boxesOnly ? [] : [...LIGHTS],
        kept: oldRows.length + oldContrast.length,
      },
      rows: inOrder([...oldRows, ...rows]),
      contrast: inOrder([...oldContrast, ...(boxesOnly ? [] : contrast)]),
    };
    writeFileSync(SNAPSHOT, snapshotJson(snapshot));
    console.log("\nwritten: " + snapshot.rows.length + " rows, " + browserName);
  }

  console.log("\n" + label);
  console.log(misses.length ? "\nMISSES:\n" + misses.join("\n") : "\nno miss");
  return misses.length ? 1 : 0;
}

const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e);
      process.exit(2);
    },
  );
}
