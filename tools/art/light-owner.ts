// The owner's compact sheets and the recorded numbers of the world light (#76 AC 9, 33), from the
// same stills as light-preview.ts: the game's own code on light-page.ts, the values of
// src/game/world-light-values.ts.
// Usage: npx tsx tools/art/light-owner.ts [--out .claude/state/previews/76/owner] [--lang hu]
//   [--only sheets|numbers|patches]
// Sheets, landscape first (a phone held sideways, 640 x 360 at 2x): 1-outdoors, 2-indoors-gate,
// 3-cabin-patches (the open hole and each patch, cut to the wall), 4-road-default, 5-intro-low,
// 6-portrait. numbers.md: per place and band, with the family and without the story box, on the
// whole board (800 x 600): the share of the 540 x 720 core above luminance 0.35, the dark share
// (under 0.10) and the mean luminance. No pass limit; for the record only.
// --only patches (#89, not part of a run without --only; default folder previews/89): the good,
// fair and poor patch in columns, the bands in rows: patches-640x360, patches-360x640 and
// patches-1280x720 at real size, patches-close-up cut to the patch.
// --only stoves [--cabin <file>] (#166, default folder previews/166): the cold stove and the poor,
// fair and good fire in columns, the bands in rows, with the family: stoves-640x360 and
// stoves-360x640 at real size, stoves-close-up, stoves-night-640x360 and stoves-night-360x640 (the
// huddle with sleeping Patch), and stoves-patches (the good fire beside each patch). --cabin takes
// a draft of cabin.svg with the detail_fire_* groups instead of the picture of the game.
// Manual tool, not part of npm run check; the output folder is git-ignored.
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HOPE_BANDS, type HopeBand } from "../../src/game/hope-band";
import { lightForm, worldLight, type LightForm } from "../../src/game/world-light";
import type { ArtBrowser } from "./browser";
import { FIRES } from "./cabin-draft";
import type { GlassScreen } from "./game-picture";
import { brightShare, darkShare, relativeLuminance } from "./lib";
import {
  BANDS,
  BEATS,
  LOW_ONLY,
  openBrowser,
  openStills,
  PATCHES,
  PLACES,
  screenOf,
  still,
  type Stills,
} from "./light-preview";
import { parseCli, parseViewport } from "./scene-metrics";
import { storyScreens } from "./story-box";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const WIDE = parseViewport("640x360@2");
const TALL = parseViewport("360x640@2");
/** Half of the board of 1600 x 1200, and its 540 x 720 core (as preview.ts --readout). */
const BOARD = parseViewport("800x600");
const CORE = { x: 265, y: 120, w: 270, h: 360 };
/** The wall with the hole, css px of the WIDE still. */
const WALL = { x: 150, y: 40, w: 320, h: 180 };

/** The patch alone, css px of the CLOSE still, which has the layout of WIDE in more pixels. */
const CLOSE = parseViewport("640x360@4");
const PATCH_CUT = { x: 127, y: 28, w: 160, h: 90 };

interface Cell {
  label: string;
  png: Buffer;
  /** The part of the still to show, css px; all of it when missing. */
  cut?: typeof WALL;
}

const showCall = (screen: GlassScreen, band: HopeBand): string =>
  "show(" + JSON.stringify(screen) + "," + HOPE_BANDS[band].min + ',"worn")';

const hopeOf = (band: HopeBand): string =>
  band + ", hope " + HOPE_BANDS[band].min + " to " + HOPE_BANDS[band].max;

const valuesOf = (band: HopeBand, form: LightForm = "outside"): string =>
  band +
  " " +
  form +
  ": " +
  Object.entries(worldLight(band, form))
    .map(([name, value]) => name + " " + value)
    .join(", ");

/** The outside values of the three bands, and the one that differs inside. */
const allValues = (): string[] => [...BANDS.map((b) => valuesOf(b)), valuesOf("low", "inside")];

/** The stills in a grid, each w x h css px with its label above, and the values as the title. */
async function grid(
  browser: ArtBrowser,
  path: string,
  title: readonly string[],
  cells: readonly Cell[],
  columns: number,
  size: { w: number; h: number },
  view: { w: number; h: number },
): Promise<void> {
  const { w, h } = size;
  const body = cells
    .map((c) => {
      const cut = c.cut ?? { x: 0, y: 0, w: view.w, h: view.h };
      const zoom = w / cut.w;
      const shift = "margin:" + -cut.y * zoom + "px 0 0 " + -cut.x * zoom + "px";
      return (
        `<figure><figcaption>${c.label}</figcaption><div><img style="${shift}" ` +
        `width=${view.w * zoom} src="data:image/png;base64,${c.png.toString("base64")}"></div>` +
        "</figure>"
      );
    })
    .join("");
  const rows = Math.ceil(cells.length / columns);
  // One line per value set and two per label, so nothing wraps into a label or is cut off.
  const titleHeight = title.length * 18 + 10;
  await browser.load(
    "<!doctype html><meta charset=utf-8><style>body{margin:0;padding:8px;background:#1d222b;" +
      "color:#fff;font:15px sans-serif}h1{font-size:14px;line-height:18px;margin:0;" +
      `height:${titleHeight}px}main{display:grid;` +
      `gap:8px;grid-template-columns:repeat(${columns},${w}px)}figure{margin:0}` +
      `figcaption{height:40px;line-height:20px}div{width:${w}px;height:${h}px;overflow:hidden}` +
      `img{display:block;` +
      `max-width:none}</style><h1>${title.join("<br>")}</h1><main>${body}</main>`,
    columns * (w + 8) + 8,
    rows * (h + 48) + titleHeight + 16,
    1,
  );
  await writeFile(path, await browser.screenshot());
  console.log("written: " + path);
}

async function sheets(stills: Stills, out: string, lang: "en" | "hu"): Promise<void> {
  const all = storyScreens();
  const title = allValues();
  const browser = await openBrowser();
  const cell = async (
    from: ArtBrowser,
    scene: string,
    band: HopeBand,
    view = WIDE,
    name = scene,
  ): Promise<Cell> => ({
    label: name + ": " + hopeOf(band) + ", " + lightForm(scene),
    png: await still(from, stills.url, view, showCall(screenOf(scene, lang, all), band)),
  });
  const rows = async (scenes: readonly string[]): Promise<Cell[]> => {
    const cells: Cell[] = [];
    for (const scene of scenes)
      for (const band of BANDS) cells.push(await cell(browser, scene, band));
    return cells;
  };
  const wide = { w: 640, h: 360 };
  try {
    const outdoors = await rows(["cart_camp", "wood_path", "wood_clearing"]);
    await grid(browser, join(out, "1-outdoors.png"), title, outdoors, 3, wide, WIDE);
    const indoors = await rows(["cabin", "cabin_loft", "manor_gate"]);
    await grid(browser, join(out, "2-indoors-gate.png"), title, indoors, 3, wide, WIDE);

    const walls: Cell[] = [];
    for (const band of BANDS)
      walls.push({ ...(await cell(browser, "cabin", band, WIDE, "open hole")), cut: WALL });
    for (const id of PATCHES)
      await stills.withDetails([id], async () => {
        // A new browser each time, so a changed file is never served from its cache.
        const fresh = await openBrowser();
        try {
          const name = id.replace("detail_", "");
          for (const band of BANDS)
            walls.push({ ...(await cell(fresh, "cabin", band, WIDE, name)), cut: WALL });
        } finally {
          await fresh.close();
        }
      });
    const cut = { w: 640, h: 360 };
    await grid(browser, join(out, "3-cabin-patches.png"), title, walls, 3, cut, WIDE);

    const road = [await cell(browser, "wood_road", "low")];
    for (const band of BANDS) road.push(await cell(browser, "default", band));
    await grid(browser, join(out, "4-road-default.png"), title, road, 2, wide, WIDE);

    const intro: Cell[] = [];
    for (const beat of BEATS) {
      const call = "intro(" + [JSON.stringify(lang), beat, HOPE_BANDS.low.min].join(",") + ")";
      const png = await still(browser, stills.url, WIDE, call);
      intro.push({ label: "intro picture " + beat + " over the low light", png });
    }
    await grid(browser, join(out, "5-intro-low.png"), [valuesOf("low")], intro, 3, wide, WIDE);

    const portrait: Cell[] = [];
    for (const band of BANDS)
      for (const scene of PLACES.slice(0, 6)) portrait.push(await cell(browser, scene, band, TALL));
    const tall = { w: 270, h: 480 };
    await grid(browser, join(out, "6-portrait.png"), title, portrait, 6, tall, TALL);
  } finally {
    await browser.close();
  }
}

/** Good, fair and poor side by side, one row per band (#89 AC 13). */
async function patches(stills: Stills, out: string, lang: "en" | "hu"): Promise<void> {
  const screen = screenOf("cabin", lang, storyScreens());
  const order = [...PATCHES].reverse();
  const sizes = [
    { file: "patches-640x360.png", view: WIDE, size: { w: 640, h: 360 } },
    { file: "patches-360x640.png", view: TALL, size: { w: 360, h: 640 } },
    { file: "patches-1280x720.png", view: parseViewport("1280x720"), size: { w: 1280, h: 720 } },
    { file: "patches-close-up.png", view: CLOSE, size: { w: 640, h: 360 }, cut: PATCH_CUT },
  ];
  const shots = new Map<string, Buffer>();
  const keyOf = (id: string, band: HopeBand, file: string): string => [id, band, file].join(" ");
  for (const id of order)
    await stills.withDetails([id], async () => {
      // A new browser each time, so a changed file is never served from its cache.
      const fresh = await openBrowser();
      try {
        for (const { file, view } of sizes)
          for (const band of BANDS)
            shots.set(
              keyOf(id, band, file),
              await still(fresh, stills.url, view, showCall(screen, band)),
            );
      } finally {
        await fresh.close();
      }
    });
  const browser = await openBrowser();
  try {
    for (const { file, view, size, cut } of sizes) {
      const cells = BANDS.flatMap((band) =>
        order.map((id): Cell => {
          const png = shots.get(keyOf(id, band, file));
          if (!png) throw new Error("no still for " + keyOf(id, band, file));
          const label = id.replace("detail_patch_", "").toUpperCase() + " patch, " + hopeOf(band);
          return cut ? { label, png, cut } : { label, png };
        }),
      );
      await grid(browser, join(out, file), ["Cabin patches"], cells, order.length, size, view);
    }
  } finally {
    await browser.close();
  }
}

/** The stove alone, css px of the CLOSE still. */
const STOVE_CUT = { x: 190, y: 106, w: 160, h: 130 };

/** The longest night line of the huddle with sleeping Patch in the cabin. */
function nightScreen(lang: "en" | "hu"): GlassScreen {
  const cast = "family_huddle dog_sleep";
  const lines = storyScreens().filter(
    (s) => s.lang === lang && s.scene === "cabin" && !s.options && s.cast === cast,
  );
  const text = lines.reduce((a, s) => (s.text.length > a.length ? s.text : a), "");
  if (text === "") throw new Error("no night line in the cabin");
  return { lang, scene: "cabin", cast, text };
}

/** The cold stove and the three fires side by side, one row per band (#166 AC 10 and 13). */
async function stoves(
  stills: Stills,
  out: string,
  lang: "en" | "hu",
  cabin: string | undefined,
): Promise<void> {
  const day = screenOf("cabin", lang, storyScreens());
  const night = nightScreen(lang);
  const [low, high] = [
    { w: 640, h: 360 },
    { w: 360, h: 640 },
  ];
  const sizes = [
    { file: "stoves-640x360.png", screen: day, view: WIDE, size: low },
    { file: "stoves-360x640.png", screen: day, view: TALL, size: high },
    { file: "stoves-night-640x360.png", screen: night, view: WIDE, size: low },
    { file: "stoves-night-360x640.png", screen: night, view: TALL, size: high },
    {
      file: "stoves-close-up.png",
      screen: day,
      view: CLOSE,
      size: { w: 480, h: 390 },
      cut: STOVE_CUT,
    },
  ];
  /** The stills of one set of details, in the order of `sizes` and then of the bands. */
  const shoot = async (ids: readonly string[], of: typeof sizes): Promise<Buffer[]> => {
    const shots: Buffer[] = [];
    await stills.withDetails(
      ids,
      async () => {
        // A new browser each time, so a changed file is never served from its cache.
        const fresh = await openBrowser();
        try {
          for (const { screen, view } of of)
            for (const band of BANDS)
              shots.push(await still(fresh, stills.url, view, showCall(screen, band)));
        } finally {
          await fresh.close();
        }
      },
      cabin,
    );
    return shots;
  };
  const states = [undefined, ...FIRES];
  const nameOf = (id?: string): string =>
    id ? id.replace("detail_fire_", "").toUpperCase() + " fire" : "COLD stove";
  const byState: Buffer[][] = [];
  for (const id of states) byState.push(await shoot(id ? [id] : [], sizes));
  const beside: Buffer[][] = [];
  const good = "detail_fire_good";
  for (const id of PATCHES) beside.push(await shoot([id, good], sizes.slice(0, 1)));

  const browser = await openBrowser();
  try {
    for (const [i, { file, view, size, cut }] of sizes.entries()) {
      const cells = BANDS.flatMap((band, row) =>
        states.map((id, column): Cell => {
          const png = byState[column]?.[i * BANDS.length + row] as Buffer;
          const label = nameOf(id) + ", " + hopeOf(band);
          return cut ? { label, png, cut } : { label, png };
        }),
      );
      await grid(browser, join(out, file), ["Cabin stove"], cells, states.length, size, view);
    }
    const cells = BANDS.flatMap((band, row) =>
      PATCHES.map((id, column): Cell => {
        const patch = id.replace("detail_patch_", "") + " patch, ";
        return {
          label: "GOOD fire, " + patch + hopeOf(band),
          png: beside[column]?.[row] as Buffer,
        };
      }),
    );
    const file = join(out, "stoves-patches.png");
    await grid(browser, file, ["Cabin stove"], cells, PATCHES.length, low, WIDE);
  } finally {
    await browser.close();
  }
}

/** The RGBA pixels of a PNG of the board size. */
async function pixelsOf(browser: ArtBrowser, png: Buffer): Promise<Uint8ClampedArray> {
  const uri = "data:image/png;base64," + png.toString("base64");
  const text = await browser.evaluate<string>(`(async () => {
    const img = new Image(); img.src = "${uri}"; await img.decode();
    const c = document.createElement("canvas"); c.width = ${BOARD.w}; c.height = ${BOARD.h};
    const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let s = "";
    for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
    return btoa(s);
  })()`);
  return new Uint8ClampedArray(Buffer.from(text, "base64"));
}

function meanLuminance(rgba: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 0; i < rgba.length; i += 4)
    sum += relativeLuminance(rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0);
  return sum / (rgba.length / 4);
}

async function numbers(stills: Stills, out: string, lang: "en" | "hu"): Promise<void> {
  const all = storyScreens();
  const pct = (v: number): string => (v * 100).toFixed(1) + " %";
  const lines = [
    allValues()
      .map((v) => "- " + v)
      .join("\n"),
    "",
    "| Place | Band | Core above 0.35 | Dark share (under 0.10) | Mean luminance |",
    "| --- | --- | --- | --- | --- |",
  ];
  const browser = await openBrowser();
  try {
    for (const scene of PLACES)
      for (const band of LOW_ONLY.includes(scene) ? BANDS.slice(0, 1) : BANDS) {
        await still(browser, stills.url, BOARD, showCall(screenOf(scene, lang, all), band));
        await browser.evaluate('document.getElementById("ui-root").style.visibility = "hidden"');
        const board = await pixelsOf(browser, await browser.screenshot());
        const core = new Uint8ClampedArray(CORE.w * CORE.h * 4);
        for (let y = 0; y < CORE.h; y++) {
          const from = ((CORE.y + y) * BOARD.w + CORE.x) * 4;
          core.set(board.subarray(from, from + CORE.w * 4), y * CORE.w * 4);
        }
        const values = [pct(brightShare(core)), pct(darkShare(board))];
        lines.push(
          "| " + [scene, band, ...values, meanLuminance(board).toFixed(3)].join(" | ") + " |",
        );
      }
  } finally {
    await browser.close();
  }
  await writeFile(join(out, "numbers.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const only = opts["only"];
  if (only !== undefined && !["sheets", "numbers", "patches", "stoves"].includes(only))
    throw new Error("unknown part " + only);
  const cabin = opts["cabin"] === undefined ? undefined : resolve(opts["cabin"]);
  if (cabin !== undefined && only !== "stoves") throw new Error("--cabin needs --only stoves");
  const folder = only === "patches" ? "89" : only === "stoves" ? "166" : "76/owner";
  const out = resolve(opts["out"] ?? ROOT + ".claude/state/previews/" + folder);
  const lang = opts["lang"] === "en" ? "en" : "hu";
  await mkdir(out, { recursive: true });
  const stills = await openStills();
  try {
    if (only === "patches") await patches(stills, out, lang);
    if (only === "stoves") await stoves(stills, out, lang, cabin);
    if (only === undefined || only === "sheets") await sheets(stills, out, lang);
    if (only === undefined || only === "numbers") await numbers(stills, out, lang);
  } finally {
    stills.close();
  }
  return 0;
}

// Runs only when executed directly.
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
