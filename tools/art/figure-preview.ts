// Previews of the figure placements (#107 AC 8, 11): every scene of PLACEMENTS in the three looks,
// as the game places and stacks them (figurePlan and coverFit), without and with the story box. The
// box is the real one (story-box.ts) with the longest story line of the cast in that scene (Patch
// left out), the worst case, or the longest line of the scene if that cast has none. Two more
// pictures set the look against the light with a stand-in light.
// Usage: npx tsx tools/art/figure-preview.ts [--out previews/107/figures] [--scenes a,b]
//   [--screens 1280x720,1600x720,640x360,800x360,360x640,360x800] [--looks gaunt,worn,mended]
//   [--cast "mira lili dani"] [--light cabin] [--lang en] [--details steady|bright|all]
// Writes <scene>-<look>-<screen>[-box].png in real size (phones at 2x), <scene>-looks-<screen>.png
// (the looks side by side, above without and below with the box), light-*.png and index.html.
// --details (#75 AC 7): the hope details instead of the light pictures. Every still is made as
// drawn (base) and with the details of the band (all: steady and bright), named <still>-<band>.png;
// <scene>-details-<screen>.png shows them side by side in the first look, above without and below
// with the box; without --cast each scene has its usual cast; <scene>-overview.png is one page for
// the owner: bright large, base and steady next to it, a phone held sideways, each detail close up
// before and after, and two upright phones;
// <scene>-backgrounds.png shows the bands alone on the night and the snow background.
// Manual tool with our own headless Edge, not part of npm run check; previews/ is git-ignored.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isCastId, type CastId } from "../../src/game/cast-tag";
import { LOOKS, type Look } from "../../src/game/character-look";
import { PLACEMENTS } from "../../src/game/figure-placement";
import { figurePlan, type FigureSpec } from "../../src/game/figure-plan";
import { coverFit } from "../../src/game/scene-fit";
import { ArtBrowser } from "./browser";
import { hopeDetails, showHopeDetails, type HopeBand } from "./details";
import { applyLook, isolateGroup, PALETTE, svgDataUri } from "./lib";
import { figureBox, withViewBox } from "./raster";
import { listOpt, parseCli, parseViewport, type Viewport } from "./scene-metrics";
import {
  BOX_CSS,
  BOX_ROOT,
  castScreens,
  highest,
  measureBoxes,
  pageScript,
  scriptTag,
  showBox,
  type BoxScreen,
} from "./story-box";

/**
 * NOT the light of #76 and not in the game: a stand-in so that the owner can judge AC 11 today.
 * Bleak is the picture as drawn (the base files are the bleak look); steady is the same picture
 * under one flat, slightly warm and lighter sheet over place and figures together. The colour is
 * halfway between snow and warm light of the palette; it belongs to no asset.
 */
export const LIGHT_STAND_IN_STEADY = { colour: "#FADE9F", opacity: 0.2 } as const;
const STAND_IN_NOTE = "Stand-in for this preview only: this is not the light of #76.";

const ASSETS = fileURLToPath(new URL("../../src/assets/", import.meta.url));
const { opts } = parseCli(process.argv.slice(2));
const out = opts["out"] ?? "previews/107/figures";
const lang = opts["lang"] === "hu" ? "hu" : "en";
const scenes = listOpt(opts["scenes"], Object.keys(PLACEMENTS));
const looks = listOpt(opts["looks"], LOOKS).map((l) => {
  if (!(LOOKS as readonly string[]).includes(l)) throw new Error("unknown look " + l);
  return l as Look;
});
const views = listOpt(opts["screens"], [
  "1280x720",
  "1600x720",
  "640x360",
  "800x360",
  "360x640",
  "360x800",
]).map((s): Viewport => {
  const v = parseViewport(s);
  return s.includes("@") || v.w >= 1000 ? v : { ...v, dpr: 2 };
});
const nameOf = (v: Viewport): string => v.w + "x" + v.h;
type Band = "base" | HopeBand;
const detailBands: Record<string, Band[]> = {
  steady: ["base", "steady"],
  bright: ["base", "bright"],
  all: ["base", "steady", "bright"],
};
const wanted = opts["details"];
if (wanted !== undefined && !detailBands[wanted])
  throw new Error("--details wants steady, bright or all");
const bands: Band[] = detailBands[wanted ?? ""] ?? ["base"];
const lines = castScreens().filter((s) => s.lang === lang);
/** With --details: the cast that most lines of the scene have, and Patch where he has a place. */
function usualCast(scene: string): string {
  const count = new Map<string, number>();
  for (const s of lines) if (s.scene === scene) count.set(s.cast, (count.get(s.cast) ?? 0) + 1);
  const most = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "mira lili dani";
  return PLACEMENTS[scene]?.dog ? most + " dog" : most;
}
const castOf = (scene: string): CastId[] =>
  (opts["cast"] ?? (wanted ? usualCast(scene) : "mira lili dani")).split(" ").filter(isCastId);
/** The cast as castScreens names it, without Patch. */
const castName = (scene: string): string =>
  castOf(scene)
    .filter((c) => !c.startsWith("dog"))
    .join(" ");
const files = new Set<CastId>(
  readdirSync(ASSETS + "characters")
    .map((f) => basename(f, ".svg"))
    .filter(isCastId),
);

const cache = new Map<string, string>();
const kept = (key: string, make: () => string): string => {
  const hit = cache.get(key) ?? make();
  cache.set(key, hit);
  return hit;
};
const sceneSvg = (scene: string, band: Band): string => {
  const own = ASSETS + "scenes/" + scene + "." + lang + ".svg";
  const svg = readFileSync(existsSync(own) ? own : ASSETS + "scenes/" + scene + ".svg", "utf8");
  return band === "base" ? svg : showHopeDetails(svg, band);
};
const sceneUri = (scene: string, band: Band): string =>
  kept(scene + " " + band, () => svgDataUri(sceneSvg(scene, band)));
const figureUri = (file: CastId, look: Look): string =>
  kept(file + " " + look, () =>
    svgDataUri(applyLook(readFileSync(ASSETS + "characters/" + file + ".svg", "utf8"), look)),
  );

const img = (src: string, x: number, y: number, w: number, h: number, flip = false): string =>
  `<img src="${src}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px` +
  (flip ? ";transform:scaleX(-1)" : "") +
  '">';

/** The scene with its figures in CSS px: the backdrop, then the figures in paint order. */
function picture(scene: string, look: Look, v: Viewport, band: Band = "base"): string {
  const f = coverFit(v.w, v.h);
  const figure = (s: FigureSpec): string => {
    const k = f.scale * s.place.scale;
    // Sheet point 800, 800 (the middle of the feet) goes to the placement.
    const x = f.x + s.place.x * f.scale - 800 * k;
    const y = f.y + s.place.y * f.scale - 800 * k;
    return img(figureUri(s.file, s.look), x, y, 1600 * k, 1200 * k, s.place.flip);
  };
  return (
    img(sceneUri(scene, band), f.x, f.y, 1600 * f.scale, 1200 * f.scale) +
    figurePlan(scene, { cast: castOf(scene), look }, files)
      .map(figure)
      .join("")
  );
}

const browser = await ArtBrowser.launch();
const pages: { title: string; files: string[] }[] = [];
await mkdir(out, { recursive: true });

async function save(name: string, png: Buffer): Promise<void> {
  await writeFile(join(out, name), png);
}

async function shoot(
  inner: string,
  v: Viewport,
  o: { line?: BoxScreen | undefined; steady?: boolean } = {},
): Promise<Buffer> {
  const sheet = o.steady
    ? `<div style="position:absolute;inset:0;background:${LIGHT_STAND_IN_STEADY.colour};` +
      `opacity:${LIGHT_STAND_IN_STEADY.opacity}"></div>`
    : "";
  await browser.load(
    `<!doctype html><meta charset=utf-8><style>${BOX_CSS}\nhtml,body{margin:0}</style>` +
      `<div style="position:fixed;inset:0;overflow:hidden">${inner}${sheet}</div>` +
      (o.line ? BOX_ROOT + scriptTag(await pageScript()) : ""),
    v.w,
    v.h,
    v.dpr,
  );
  if (o.line) await browser.evaluate(showBox(o.line));
  return browser.screenshot();
}

/** Pictures in a grid with a label over each, at most about 1920 px wide. */
async function grid(
  name: string,
  cells: { label: string; png: Buffer }[],
  columns: number,
  v: Viewport,
  note = "",
): Promise<void> {
  const zoom = Math.min(1, 640 / v.w);
  const w = Math.round(v.w * zoom);
  const h = Math.round(v.h * zoom);
  const rows = Math.ceil(cells.length / columns);
  const body = cells
    .map(
      (c) =>
        `<figure><figcaption>${c.label}</figcaption>` +
        `<img width=${w} height=${h} ` +
        `src="data:image/png;base64,${c.png.toString("base64")}"></figure>`,
    )
    .join("");
  await browser.load(
    `<!doctype html><meta charset=utf-8><style>body{margin:0;background:${PALETTE["night"]};` +
      `color:${PALETTE["snow"]};font:15px sans-serif;display:grid;gap:8px;padding:8px;` +
      `grid-template-columns:repeat(${columns},${w}px)}figure{margin:0}img{display:block}` +
      `figcaption{height:22px}p{grid-column:1/-1;margin:0;height:20px}</style>` +
      (note ? "<p>" + note + "</p>" : "") +
      body,
    columns * (w + 8) + 8,
    rows * (h + 30) + 8 + (note ? 28 : 0),
    1,
  );
  await save(name, await browser.screenshot());
}

/** Every band inset on the night and the snow background, sideways and upright (AC 7). */
async function backgrounds(scene: string): Promise<void> {
  const html = (["night", "snow"] as const)
    .map((bg) => {
      const cells = bands.map(
        (band) =>
          `<figure>${band} on ${bg}<br><img width=440 height=248 src="${sceneUri(scene, band)}">` +
          `<img width=140 height=248 src="${sceneUri(scene, band)}"></figure>`,
      );
      const ink = PALETTE[bg === "night" ? "snow" : "night"];
      return `<div style="background:${PALETTE[bg]};color:${ink}">${cells.join("")}</div>`;
    })
    .join("");
  await browser.load(
    "<!doctype html><meta charset=utf-8><style>body{margin:0;font:16px sans-serif}" +
      "div{display:flex}figure{margin:16px;width:612px}" +
      "img{object-fit:cover;margin:8px 12px 0 0}</style>" +
      html,
    bands.length * 644,
    620,
    1,
  );
  await save(scene + "-backgrounds.png", await browser.screenshot());
}

const OVERVIEW = ["1280x720", "640x360", "360x640", "360x800"];
/** One page per place for the owner (#75 AC 7): every still has the family and the story box. */
async function overview(
  scene: string,
  look: Look,
  line: (v: Viewport) => BoxScreen | undefined,
): Promise<void> {
  const at = async (size: string, band: Band, width: number): Promise<string> => {
    const v = { ...parseViewport(size), dpr: 2 };
    const png = await shoot(picture(scene, look, v, band), v, { line: line(v) });
    const height = Math.round((v.h * width) / v.w);
    return (
      `<figure><figcaption>${band}, ${size}</figcaption><img width=${width} height=${height} ` +
      `src="data:image/png;base64,${png.toString("base64")}"></figure>`
    );
  };
  const inOrder = async (size: string, width: number): Promise<string> => {
    let out = "";
    for (const band of bands) out += await at(size, band, width);
    return out;
  };
  const last = bands[bands.length - 1] as Band;
  let html = "<div>" + (await at("1280x720", last, 1240)) + "<section>";
  for (const band of bands.slice(0, -1)) html += await at("1280x720", band, 612);
  html += "</section></div><div>" + (await inOrder("640x360", 612)) + "</div>";
  html += await closeUps(scene, last);
  html += "<div>" + (await inOrder("360x640", 300)) + (await inOrder("360x800", 300)) + "</div>";
  await browser.load(
    `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:8px;width:1900px;` +
      `background:${PALETTE["night"]};color:${PALETTE["snow"]};font:16px sans-serif}` +
      `div{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:12px}section{display:grid;gap:8px}` +
      `figure{margin:0}figcaption{height:24px}img{display:block}</style>${html}`,
    1916,
    800,
    1,
  );
  const height = await browser.evaluate<number>("document.documentElement.scrollHeight");
  await browser.send("Emulation.setDeviceMetricsOverride", {
    width: 1916,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await save(scene + "-overview.png", await browser.screenshot());
}

/** Each detail close up, the picture without it and with it. */
async function closeUps(scene: string, band: Band): Promise<string> {
  const shown = sceneSvg(scene, band);
  const base = sceneSvg(scene, "base");
  let html = "";
  for (const { id } of hopeDetails(shown)) {
    // a second part above the roof (upright phones) stays out of the close-up
    const part = withViewBox(isolateGroup(shown, id), { x: 0, y: 200, w: 1600, h: 560 });
    const b = await figureBox(browser, part);
    if (!b) continue;
    const [cx, w] = [b.x + b.w / 2, Math.max(150, b.w * 1.3)];
    const [cy, h] = [b.y + b.h / 2, Math.max(110, b.h * 1.4)];
    const k = Math.min(300 / w, 260 / h);
    const box = { x: cx - 150 / k, y: cy - 130 / k, w: 300 / k, h: 260 / k };
    const cell = (svg: string): string =>
      `<img width=300 height=260 src="${svgDataUri(withViewBox(svg, box))}">`;
    html +=
      `<figure><figcaption>${id} (close up)</figcaption>` +
      `<span style="display:flex;gap:4px">${cell(base)}${cell(shown)}</span></figure>`;
  }
  return "<div>" + html + "</div>";
}

try {
  const longest = new Map<string, Map<string, BoxScreen>>();
  for (const v of wanted ? [...views, ...OVERVIEW.map(parseViewport)] : views) {
    const boxes = await measureBoxes(browser, lines, v);
    const ofScene = highest(lines, boxes);
    const ofCast = highest(lines, boxes, false, (s) => s.scene + " | " + s.cast);
    longest.set(
      nameOf(v),
      new Map(
        [...ofScene].map(([scene, b]) => [
          scene,
          (ofCast.get(scene + " | " + castName(scene)) ?? b).screen,
        ]),
      ),
    );
  }
  for (const scene of scenes) {
    const names: string[] = [];
    for (const v of views) {
      const line = longest.get(nameOf(v))?.get(scene);
      const clean: { label: string; png: Buffer }[] = [];
      const boxed: { label: string; png: Buffer }[] = [];
      const kinds = wanted
        ? bands.map((band) => ({ look: looks[0] as Look, band }))
        : looks.map((look) => ({ look, band: "base" as Band }));
      for (const { look, band } of kinds) {
        const inner = picture(scene, look, v, band);
        const label = [scene, look, nameOf(v), ...(wanted ? [band] : [])].join(", ");
        const a = await shoot(inner, v);
        const b = await shoot(inner, v, { line });
        const file = scene + "-" + look + "-" + nameOf(v) + (wanted ? "-" + band : "");
        await save(file + ".png", a);
        await save(file + "-box.png", b);
        clean.push({ label, png: a });
        boxed.push({ label: label + ", longest line", png: b });
      }
      const sheet = scene + (wanted ? "-details-" : "-looks-") + nameOf(v) + ".png";
      await grid(sheet, [...clean, ...boxed], kinds.length, v);
      names.push(sheet);
    }
    if (wanted) {
      await overview(scene, looks[0] as Look, (v) => longest.get(nameOf(v))?.get(scene));
      await backgrounds(scene);
      names.unshift(scene + "-overview.png");
      names.push(scene + "-backgrounds.png");
    }
    pages.push({ title: scene, files: names });
  }

  const at = opts["light"] ?? "cabin";
  const lightFiles: string[] = [];
  for (const v of wanted ? [] : views.filter((x) => x.w > x.h)) {
    const line = longest.get(nameOf(v))?.get(at);
    const pair: { label: string; png: Buffer }[] = [];
    for (const box of [false, true]) {
      for (const [look, light] of [
        ["mended", "bleak"],
        ["gaunt", "steady"],
      ] as const) {
        const png = await shoot(picture(at, look, v), v, {
          steady: light === "steady",
          line: box ? line : undefined,
        });
        const name = `light-${look}-${light}-${nameOf(v)}${box ? "-box" : ""}.png`;
        await save(name, png);
        pair.push({ label: `${look} family, ${light} light`, png });
      }
    }
    const sheet = "light-compare-" + nameOf(v) + ".png";
    await grid(sheet, pair, 2, v, STAND_IN_NOTE);
    lightFiles.push(sheet);
  }
  if (!wanted) pages.push({ title: "Look against light. " + STAND_IN_NOTE, files: lightFiles });

  const toc = pages
    .map(
      (p) =>
        `<h2>${p.title}</h2>` +
        p.files.map((f) => `<p>${f}</p><a href="${f}"><img src="${f}"></a>`).join(""),
    )
    .join("\n");
  await writeFile(
    join(out, "index.html"),
    `<!doctype html><meta charset=utf-8><title>Figures on their places</title>` +
      `<style>body{background:${PALETTE["night"]};color:${PALETTE["snow"]};font:16px sans-serif}` +
      `img{max-width:100%}</style>${toc}`,
  );
} finally {
  await browser.close();
}
console.log("wrote " + readdirSync(out).length + " files to " + out);
