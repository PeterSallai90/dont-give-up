// The stills of the world light (#76 AC 9, 20, 33), for the technical-artist and the owner: every
// place at the three hope bands side by side, drawn by the game's own code (light-page.ts) in our
// own headless Edge, with the details, the family and the real story box with a long line.
// Usage: npx tsx tools/art/light-preview.ts [--out .claude/state/previews/76] [--lang hu]
//   [--scenes cabin,wood_path] [--sizes 1280x720,640x360@2,360x640@2] [--look worn]
//   [--no-intro] [--no-patches]
// Writes <place>-<size>.png (low, steady, bright; wood_road low only), cabin-<patch>-<size>.png
// (each patch of the cabin alone, from a changed copy in the temp build), intro-<size>.png (the
// five intro pictures at the low band over their lit backdrops) and index.html.
// The values are those of src/game/world-light-values.ts: change them there and run again.
// Manual tool, not part of npm run check; the output folder is git-ignored.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isCastId, type CastId } from "../../src/game/cast-tag";
import { LOOKS, type Look } from "../../src/game/character-look";
import { PLACEMENTS } from "../../src/game/figure-placement";
import { HOPE_BANDS, type HopeBand } from "../../src/game/hope-band";
import { sceneVariant } from "../../src/game/scene-variant";
import { lightForm, worldLight } from "../../src/game/world-light";
import { ArtBrowser } from "./browser";
import { buildPage } from "./glass-contrast";
import type { GlassScreen } from "./game-picture";
import { serve } from "./scene-measure";
import { listOpt, parseCli, parseViewport, type Viewport } from "./scene-metrics";
import { storyScreens, type BoxScreen } from "./story-box";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const BANDS = Object.keys(HOPE_BANDS) as HopeBand[];
export const PLACES = [
  "wood_path",
  "cabin",
  "manor_gate",
  "cart_camp",
  "wood_clearing",
  "cabin_loft",
  "wood_road",
  "default",
];
/** The story shows this place only at the start, at the low band (#76 AC 9). */
export const LOW_ONLY = ["wood_road"];
export const PATCHES = ["detail_patch_poor", "detail_patch_fair", "detail_patch_good"];
export const BEATS = [1, 2, 3, 4, 5] as const;

const FILES: ReadonlySet<CastId> = new Set(
  readdirSync(ROOT + "src/assets/characters")
    .map((f) => basename(f, ".svg"))
    .filter(isCastId),
);

/** The longest story line of the place with its usual cast, and Patch where he has a place. */
export function screenOf(scene: string, lang: "en" | "hu", all: readonly BoxScreen[]): GlassScreen {
  const lines = all.filter((s) => s.lang === lang && !s.options && s.text !== "");
  const own = lines.filter((s) => s.scene === scene);
  const count = new Map<string, number>();
  for (const s of own) {
    const cast = s.cast
      .split(" ")
      .filter((c) => isCastId(c) && !c.startsWith("dog"))
      .join(" ");
    count.set(cast, (count.get(cast) ?? 0) + 1);
  }
  const cast = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const dog = cast !== "" && PLACEMENTS[scene]?.dog && FILES.has("dog") ? " dog" : "";
  // A place the story view has no line on (the road of the intro, the default) borrows one.
  const from = own.length ? own : lines.filter((s) => s.scene === "cabin");
  const text = from.reduce((a, s) => (s.text.length > a.length ? s.text : a), "");
  return { lang, scene, cast: cast + dog, text };
}

/** The hope detail groups that the game shows in this picture at this band. */
function detailsAt(scene: string, lang: string, band: HopeBand): string[] {
  const names = readdirSync(ROOT + "src/assets/scenes");
  const file = [scene + "." + lang + ".svg", scene + ".svg"].find((f) => names.includes(f));
  if (!file) return [];
  const svg = sceneVariant(readFileSync(ROOT + "src/assets/scenes/" + file, "utf8"), band);
  return [...svg.matchAll(/<g\b[^>]*\bid="(detail_(?:steady|bright)_[^"]*)"[^>]*>/g)]
    .filter((m) => !m[0].includes('display="none"'))
    .map((m) => m[1] as string);
}

const labelOf = (band: HopeBand, scene: string): string => {
  const form = lightForm(scene);
  const values = Object.entries(worldLight(band, form))
    .map(([name, value]) => name + " " + value)
    .join(", ");
  return band + " " + form + " (" + values + ")";
};

/** One still: a fresh page at this size, then the call of the page. */
export async function still(
  browser: ArtBrowser,
  url: string,
  view: Viewport,
  call: string,
): Promise<Buffer> {
  await browser.send("Emulation.setDeviceMetricsOverride", {
    width: view.w,
    height: view.h,
    deviceScaleFactor: view.dpr,
    mobile: false,
  });
  await browser.navigate(url);
  for (let i = 0; !(await browser.evaluate<boolean>("'lightPage' in window")); i++) {
    if (i > 200) throw new Error("the preview page did not start");
    await new Promise((r) => setTimeout(r, 50));
  }
  await browser.evaluate("window.lightPage." + call);
  return browser.screenshot();
}

/** Our own Edge with reduced motion, so every change of the page is a cut. */
export async function openBrowser(): Promise<ArtBrowser> {
  const browser = await ArtBrowser.launch();
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  return browser;
}

export interface Stills {
  url: string;
  /** Runs with this patch shown in the cabin of the temporary build, then puts the file back. */
  withPatch(id: string, run: () => Promise<void>): Promise<void>;
  close(): void;
}

/** Builds the page into a temp folder and serves it. */
export async function openStills(): Promise<Stills> {
  const dist = await buildPage("light-page");
  const server = await serve(dist);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server port");
  return {
    url: "http://127.0.0.1:" + address.port + "/tools/art/light-page.html",
    async withPatch(id, run) {
      const cabin = readdirSync(join(dist, "assets")).find((f) => /^cabin-[\w-]+\.svg$/.test(f));
      if (!cabin) throw new Error("no cabin picture in the build");
      const path = join(dist, "assets", cabin);
      const authored = readFileSync(path, "utf8");
      const tag = new RegExp('<g\\b[^>]*\\bid="' + id + '"[^>]*>').exec(authored)?.[0];
      if (!tag) throw new Error("no " + id + " in the cabin");
      writeFileSync(path, authored.replace(tag, tag.replace(/\s+display="none"/, "")));
      try {
        await run();
      } finally {
        writeFileSync(path, authored);
      }
    },
    close() {
      server.close();
      rmSync(dist, { recursive: true, force: true });
    },
  };
}

interface Cell {
  label: string;
  png: Buffer;
}

/** The pictures side by side with a label over each, at most about 640 css px wide each. */
async function sheet(
  browser: ArtBrowser,
  path: string,
  cells: readonly Cell[],
  view: Viewport,
): Promise<void> {
  const zoom = Math.min(1, 640 / view.w);
  const w = Math.round(view.w * zoom);
  const h = Math.round(view.h * zoom);
  const body = cells
    .map(
      (c) =>
        `<figure><figcaption>${c.label}</figcaption><img width=${w} height=${h} ` +
        `src="data:image/png;base64,${c.png.toString("base64")}"></figure>`,
    )
    .join("");
  await browser.load(
    `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:8px;background:#1d222b;` +
      `color:#fff;font:14px sans-serif;display:flex;gap:8px}figure{margin:0;width:${w}px}` +
      `figcaption{height:40px}img{display:block}</style>${body}`,
    cells.length * (w + 8) + 8,
    h + 56,
    1,
  );
  await writeFile(path, await browser.screenshot());
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const out = resolve(opts["out"] ?? ROOT + ".claude/state/previews/76");
  const lang = opts["lang"] === "en" ? "en" : "hu";
  const look = (opts["look"] ?? "worn") as Look;
  if (!(LOOKS as readonly string[]).includes(look)) throw new Error("unknown look " + look);
  const places = listOpt(opts["scenes"], PLACES);
  for (const p of places) if (!PLACES.includes(p)) throw new Error("unknown place " + p);
  const views = listOpt(opts["sizes"], ["1280x720", "640x360@2", "360x640@2"]).map(parseViewport);
  const all = storyScreens();
  await mkdir(out, { recursive: true });
  const stills = await openStills();
  const { url } = stills;
  const pages: { title: string; files: string[] }[] = [];

  /** The stills of one screen at its bands, one sheet per size. */
  async function place(
    name: string,
    screen: GlassScreen,
    bands: HopeBand[],
    note: string,
  ): Promise<void> {
    // A new browser each time, so a changed file is never served from its cache.
    const browser = await openBrowser();
    try {
      const files: string[] = [];
      for (const view of views) {
        const cells: Cell[] = [];
        for (const band of bands) {
          const call = ["show(", JSON.stringify(screen), ",", HOPE_BANDS[band].min, ","];
          const png = await still(browser, url, view, call.join("") + JSON.stringify(look) + ")");
          cells.push({ label: labelOf(band, screen.scene), png });
        }
        const file = name + "-" + view.w + "x" + view.h + ".png";
        await sheet(browser, join(out, file), cells, view);
        files.push(file);
        console.log("written: " + join(out, file));
      }
      pages.push({ title: name + note, files });
    } finally {
      await browser.close();
    }
  }

  try {
    for (const scene of places) {
      const bands = LOW_ONLY.includes(scene) ? BANDS.slice(0, 1) : BANDS;
      const details = bands.map(
        (b) => b + ": " + (detailsAt(scene, lang, b).join(" ") || "no details"),
      );
      await place(scene, screenOf(scene, lang, all), bands, " (" + details.join("; ") + ")");
    }
    if (opts["no-patches"] === undefined && places.includes("cabin")) {
      for (const id of PATCHES) {
        const name = "cabin-" + id.replace("detail_", "");
        const screen = screenOf("cabin", lang, all);
        await stills.withPatch(id, () => place(name, screen, BANDS, ""));
      }
    }
    if (opts["no-intro"] === undefined) {
      const browser = await openBrowser();
      try {
        const files: string[] = [];
        for (const view of views) {
          const cells: Cell[] = [];
          for (const beat of BEATS) {
            const call = ["intro(", JSON.stringify(lang), ",", beat, ",", HOPE_BANDS.low.min, ")"];
            const png = await still(browser, url, view, call.join(""));
            cells.push({ label: "intro picture " + beat + ", low", png });
          }
          const file = "intro-" + view.w + "x" + view.h + ".png";
          await sheet(browser, join(out, file), cells, view);
          files.push(file);
          console.log("written: " + join(out, file));
        }
        pages.push({ title: "intro", files });
      } finally {
        await browser.close();
      }
    }
  } finally {
    stills.close();
  }
  const toc = pages
    .map(
      (p) =>
        `<h2>${p.title}</h2>` +
        p.files.map((f) => `<p>${f}</p><a href="${f}"><img src="${f}"></a>`).join(""),
    )
    .join("\n");
  await writeFile(
    join(out, "index.html"),
    `<!doctype html><meta charset=utf-8><title>World light</title>` +
      `<style>body{background:#1d222b;color:#fff;font:16px sans-serif}img{max-width:100%}` +
      `</style>${toc}`,
  );
  console.log("\n" + join(out, "index.html"));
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
