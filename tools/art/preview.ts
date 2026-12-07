// Preview renderer. Usage:
//   npx tsx tools/art/preview.ts <issue> <step> [--scene scene.svg [--readout]] [--actor c.svg] [--chars a.svg b.svg ...]
//  - actor: a character file drawn in the scene (same 1600x1200 viewBox, same position as the board),
//    for example Mira in the cabin in all four crops and both viewports.
// Writes PNGs to previews/<issue>/<step>/ (git-ignored) using our own headless Edge instance.
//  - scene: 360x640 and 640x360, each at 1x and 2x (cover fit of the 1600x1200 board), plus the
//    four crops 9:16, 16:9, 9:20, 20:9 with the 540x720 core guide.
//    Also the 360x640 view inset on the night and the snow background (framed-<bg>@<s>x.png).
//  - --readout (with --scene): the base as drawn (no tint) at 800x600; prints the core readability
//    (share of the 540x720 core above WCAG luminance 0.35, pass at 15 %, a proposal the owner
//    approves on the proof) and the whole-board dark share (below 0.10, information only), and
//    writes readout-800x600.png with the luminance map (#65 AC 7).
//  - chars: character sheet and viewport previews on the night and snow backgrounds (1x, 2x), and a
//    silhouette sheet. All character files share one viewBox, so equal heights keep their ratios.
//  - --looks (with --chars, #74 AC 5, 15, 16): instead of the sheets above, each character in its
//    gaunt, worn and mended looks side by side (applyLook), cropped to the union of the three, at
//    phone size (Mira's reference 450 units = 240 px on a 360 x 640 screen) on night and snow at 1x
//    and 2x (looks-<id>-<bg>@<s>x.png), and a strip with the figure 360 px high on night and snow
//    (looks-<id>-360-<bg>.png).
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { ArtBrowser, svgDataUri } from "./browser";
import { ART_LOOKS, applyLook, brightShare, darkShare, PALETTE } from "./lib";
import { figureBox, unionBox, withViewBox, type Box } from "./raster";

// #65 AC 7 readout lines: core readability above READ_LINE, pass at READ_PASS (owner approves).
const READ_LINE = 0.35;
const READ_PASS = 0.15;
const DARK_LINE = 0.1;

const args = process.argv.slice(2);
const [issue, step] = args;
if (!issue || !step) {
  console.log(
    "usage: tsx tools/art/preview.ts <issue> <step> [--scene f.svg [--readout]] [--actor c.svg] [--chars f.svg ...]",
  );
  process.exit(1);
}
const sceneAt = args.indexOf("--scene");
const charsAt = args.indexOf("--chars");
const scene = sceneAt >= 0 ? args[sceneAt + 1] : undefined;
const readoutMode = args.includes("--readout");
const looksMode = args.includes("--looks");
// Phone size of a character: Mira's reference height 450 units = 240 px (#20).
const PHONE_PX_PER_UNIT = 240 / 450;
const actorAt = args.indexOf("--actor");
const actor = actorAt >= 0 ? args[actorAt + 1] : undefined;
const chars: string[] = [];
for (let i = charsAt + 1; charsAt >= 0 && i < args.length && !args[i]?.startsWith("--"); i++) {
  chars.push(args[i] as string);
}
const out = join("previews", issue, step);
await mkdir(out, { recursive: true });

const BACKGROUNDS = { night: PALETTE["night"] ?? "#1B1430", snow: PALETTE["snow"] ?? "#F4E9D8" };
const VIEWPORTS: [number, number][] = [
  [360, 640],
  [640, 360],
];
const SCALES = [1, 2];
// Largest rectangle of each aspect inside the 1600x1200 board, centred.
const CROPS: [string, number, number][] = [
  ["9x16", 675, 1200],
  ["16x9", 1600, 900],
  ["9x20", 540, 1200],
  ["20x9", 1600, 720],
];
const page = (body: string, css = ""): string =>
  `<!doctype html><meta charset="utf-8"><style>html,body{margin:0}body{overflow:hidden;font:12px sans-serif}${css}</style>${body}`;

const browser = await ArtBrowser.launch();
const written: string[] = [];
async function shot(
  name: string,
  html: string,
  w: number,
  h: number | "auto",
  scale: number,
): Promise<void> {
  await browser.load(html, w, h === "auto" ? 200 : h, scale);
  if (h === "auto") {
    const height = await browser.evaluate<number>(
      "Math.ceil(document.documentElement.scrollHeight)",
    );
    await browser.load(html, w, height, scale);
  }
  await writeFile(join(out, name), await browser.screenshot());
  written.push(name);
}

try {
  if (scene) {
    const uri = svgDataUri(readFileSync(scene, "utf8"));
    const actorUri = actor ? svgDataUri(readFileSync(actor, "utf8")) : null;
    for (const [w, h] of VIEWPORTS) {
      for (const s of SCALES) {
        await shot(
          `scene-${w}x${h}@${s}x.png`,
          page(
            `<div style="position:relative;width:${w}px;height:${h}px"><img src="${uri}" style="width:${w}px;height:${h}px;object-fit:cover;display:block">${
              actorUri
                ? `<img src="${actorUri}" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px;object-fit:cover">`
                : ""
            }</div>`,
          ),
          w,
          h,
          s,
        );
      }
    }
    for (const [name, bw, bh] of CROPS) {
      // Crop of the board drawn at half size: board 800x600, core guide 270x360 in the centre.
      const w = Math.round(bw / 2);
      const h = Math.round(bh / 2);
      const body = `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden">
        <img src="${uri}" style="position:absolute;width:800px;height:600px;left:${w / 2 - 400}px;top:${h / 2 - 300}px">${
          actorUri
            ? `<img src="${actorUri}" style="position:absolute;width:800px;height:600px;left:${w / 2 - 400}px;top:${h / 2 - 300}px">`
            : ""
        }
        <div style="position:absolute;width:270px;height:360px;left:${w / 2 - 135}px;top:${h / 2 - 180}px;box-sizing:border-box;border:2px dashed #FF00FF"></div></div>`;
      await shot(`crop-${name}.png`, page(body), w, h, 1);
    }
  }
  if (scene) {
    // The scene inset on the night and the snow background (#65 AC 9), phone portrait, 1x and 2x.
    const uri = svgDataUri(readFileSync(scene, "utf8"));
    for (const [bgName, bg] of Object.entries(BACKGROUNDS)) {
      for (const s of SCALES) {
        await shot(
          `framed-${bgName}@${s}x.png`,
          page(
            `<div style="padding:16px"><img src="${uri}" style="width:328px;height:608px;object-fit:cover;display:block"></div>`,
            `body{background:${bg}}`,
          ),
          360,
          640,
          s,
        );
      }
    }
  }
  if (scene && readoutMode) {
    // #65 AC 7: base as drawn, no tint. Board at 800x600; the 540x720 core is x 265-535, y 120-480.
    const uri = svgDataUri(readFileSync(scene, "utf8"));
    const core = { x: 265, y: 120, w: 270, h: 360 };
    await browser.load(
      page(
        `<div style="display:flex;gap:8px"><canvas id="c" width="800" height="600"></canvas><canvas id="m" width="800" height="600"></canvas></div>`,
      ),
      1608,
      600,
      1,
    );
    const pixels = await browser.evaluate<number[]>(`new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.getElementById("c");
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, 800, 600);
        const data = g.getImageData(0, 0, 800, 600);
        const m = document.getElementById("m").getContext("2d");
        const map = m.createImageData(800, 600);
        const lin = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
        for (let i = 0; i < data.data.length; i += 4) {
          const y = 0.2126 * lin(data.data[i]) + 0.7152 * lin(data.data[i + 1]) + 0.0722 * lin(data.data[i + 2]);
          const v = y > ${READ_LINE} ? 255 : y < ${DARK_LINE} ? 0 : 110;
          map.data[i] = v; map.data[i + 1] = v; map.data[i + 2] = v === 0 ? 90 : v; map.data[i + 3] = 255;
        }
        m.putImageData(map, 0, 0);
        for (const k of [g, m]) {
          k.setLineDash([8, 6]); k.lineWidth = 2; k.strokeStyle = "#FF00FF";
          k.strokeRect(${core.x}, ${core.y}, ${core.w}, ${core.h});
        }
        res(Array.from(data.data));
      };
      img.onerror = () => rej(new Error("scene did not load"));
      img.src = ${JSON.stringify(uri)};
    })`);
    await writeFile(join(out, "readout-800x600.png"), await browser.screenshot());
    written.push("readout-800x600.png");
    const board = Uint8ClampedArray.from(pixels);
    const coreRgba = new Uint8ClampedArray(core.w * core.h * 4);
    for (let y = 0; y < core.h; y++) {
      const from = ((core.y + y) * 800 + core.x) * 4;
      coreRgba.set(board.subarray(from, from + core.w * 4), y * core.w * 4);
    }
    const readable = brightShare(coreRgba, READ_LINE);
    const dark = darkShare(board, DARK_LINE);
    const pct = (v: number): string => (v * 100).toFixed(1) + " %";
    console.log(
      `readout ${basename(scene)} (base as drawn, board 800x600, core x 265-535, y 120-480):`,
    );
    console.log(
      `  core readability (luminance > ${READ_LINE}): ${pct(readable)}  ${readable >= READ_PASS ? "PASS" : "FAIL"} (line ${READ_PASS * 100} %, proposal, owner approves on the proof)`,
    );
    console.log(
      `  dark share, whole board (luminance < ${DARK_LINE}): ${pct(dark)}  (information only)`,
    );
    console.log(
      "  readout-800x600.png: left the board, right the map (white above the line, dark below 0.10, grey between)",
    );
  }
  if (chars.length && looksMode) {
    await browser.load(page(""), 800, 800, 1);
    const sets: { id: string; box: Box; looks: { look: string; svg: string }[] }[] = [];
    for (const f of chars) {
      const svg = readFileSync(f, "utf8");
      const looks = ART_LOOKS.map((look) => ({ look, svg: applyLook(svg, look) }));
      const boxes: Box[] = [];
      for (const l of looks) {
        const b = await figureBox(browser, l.svg, 1, 0);
        if (!b) throw new Error(`${f} ${l.look}: empty picture`);
        boxes.push(b);
      }
      sets.push({ id: basename(f, ".svg"), box: unionBox(boxes, 12), looks });
    }
    for (const set of sets) {
      const row = (k: number, label: string): string =>
        set.looks
          .map(
            (l) =>
              `<figure style="margin:0;text-align:center;color:${label}"><img src="${svgDataUri(withViewBox(l.svg, set.box))}" style="width:${Math.round(set.box.w * k)}px;height:${Math.round(set.box.h * k)}px;display:block">${set.id} ${l.look}</figure>`,
          )
          .join("");
      for (const [bgName, bg] of Object.entries(BACKGROUNDS)) {
        const label = bgName === "night" ? "#F4E9D8" : "#1B1430";
        const css = `body{background:${bg}}`;
        const flex = "display:inline-flex;gap:12px;padding:8px;align-items:flex-end";
        for (const s of SCALES) {
          await shot(
            `looks-${set.id}-${bgName}@${s}x.png`,
            page(`<div style="${flex}">${row(PHONE_PX_PER_UNIT, label)}</div>`, css),
            Math.ceil(set.box.w * PHONE_PX_PER_UNIT * 3 + 24 + 16),
            "auto",
            s,
          );
        }
        const k = 360 / set.box.h;
        await shot(
          `looks-${set.id}-360-${bgName}.png`,
          page(`<div style="${flex}">${row(k, label)}</div>`, css),
          Math.ceil(set.box.w * k * 3 + 24 + 16),
          "auto",
          1,
        );
      }
    }
    // Two or more files (for example a gate's earlier drawing next to the new one): one picture with
    // a row per file, all at the same scale (the tallest figure 360 px high), so each look can be
    // compared before and after (looks-compare-<bg>.png).
    if (sets.length > 1) {
      const all = unionBox(
        sets.map((s) => s.box),
        0,
      );
      const k = 360 / all.h;
      for (const [bgName, bg] of Object.entries(BACKGROUNDS)) {
        const label = bgName === "night" ? "#F4E9D8" : "#1B1430";
        const css = `body{background:${bg}}`;
        const rows = sets
          .map(
            (set) =>
              `<div style="display:flex;gap:12px;padding:8px;align-items:flex-end">${set.looks
                .map(
                  (l) =>
                    `<figure style="margin:0;text-align:center;color:${label}"><img src="${svgDataUri(withViewBox(l.svg, all))}" style="width:${Math.round(all.w * k)}px;height:${Math.round(all.h * k)}px;display:block">${set.id} ${l.look}</figure>`,
                )
                .join("")}</div>`,
          )
          .join("");
        await shot(
          `looks-compare-${bgName}.png`,
          page(rows, css),
          Math.ceil(all.w * k * 3 + 24 + 16),
          "auto",
          1,
        );
      }
    }
  }
  if (chars.length && !looksMode) {
    const uris = chars.map((f) => ({
      id: basename(f, ".svg"),
      uri: svgDataUri(readFileSync(f, "utf8")),
    }));
    for (const [bgName, bg] of Object.entries(BACKGROUNDS)) {
      const label = bgName === "night" ? "#F4E9D8" : "#1B1430";
      const cells = uris
        .map(
          (c) =>
            `<figure style="margin:0;color:${label}"><img src="${c.uri}" style="height:240px;display:block">${c.id}</figure>`,
        )
        .join("");
      for (const s of SCALES) {
        await shot(
          `sheet-${bgName}@${s}x.png`,
          page(
            `<div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;align-items:flex-end">${cells}</div>`,
            `body{background:${bg};overflow:visible}`,
          ),
          360,
          "auto",
          s,
        );
        for (const [w, h] of VIEWPORTS) {
          const row = uris
            .map((c) => `<img src="${c.uri}" style="height:70%;min-width:0">`)
            .join("");
          await shot(
            `chars-${bgName}-${w}x${h}@${s}x.png`,
            page(
              `<div style="display:flex;align-items:flex-end;justify-content:center;width:${w}px;height:${h}px;padding-bottom:8px;box-sizing:border-box">${row}</div>`,
              `body{background:${bg}}`,
            ),
            w,
            h,
            s,
          );
        }
      }
    }
    const sil = uris
      .map((c) => `<img src="${c.uri}" style="height:240px;display:block;filter:brightness(0)">`)
      .join("");
    for (const s of SCALES) {
      await shot(
        `silhouettes@${s}x.png`,
        page(
          `<div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;align-items:flex-end">${sil}</div>`,
          `body{background:${BACKGROUNDS.snow};overflow:visible}`,
        ),
        360,
        "auto",
        s,
      );
    }
  }
} finally {
  await browser.close();
}
console.log(`${written.length} PNG(s) in ${out}`);
for (const w of written) console.log(`  ${w}`);
