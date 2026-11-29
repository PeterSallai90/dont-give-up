// Preview renderer. Usage:
//   npx tsx tools/art/preview.ts <issue> <step> [--scene scene.svg] [--actor c.svg] [--chars a.svg b.svg ...]
//  - actor: a character file drawn in the scene (same 1600x1200 viewBox, same position as the board),
//    for example Mira in the cabin in all four crops and both viewports.
// Writes PNGs to previews/<issue>/<step>/ (git-ignored) using our own headless Edge instance.
//  - scene: 360x640 and 640x360, each at 1x and 2x (cover fit of the 1600x1200 board), plus the
//    four crops 9:16, 16:9, 9:20, 20:9 with the 540x720 core guide.
//  - --tint (with --scene): steady, low and bright side by side at 640x360 and 360x640, 1x and 2x,
//    and the dark share (WCAG luminance < 0.10) per band on the whole board at 800x600 (#65 AC 7).
//  - chars: character sheet and viewport previews on the night and snow backgrounds (1x, 2x), and a
//    silhouette sheet. All character files share one viewBox, so equal heights keep their ratios.
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { ArtBrowser, svgDataUri } from "./browser";
import { darkShare, multiplyTint, PALETTE, PREVIEW_TINTS } from "./lib";

const args = process.argv.slice(2);
const [issue, step] = args;
if (!issue || !step) {
  console.log(
    "usage: tsx tools/art/preview.ts <issue> <step> [--scene f.svg] [--actor c.svg] [--chars f.svg ...]",
  );
  process.exit(1);
}
const sceneAt = args.indexOf("--scene");
const charsAt = args.indexOf("--chars");
const scene = sceneAt >= 0 ? args[sceneAt + 1] : undefined;
const tintMode = args.includes("--tint");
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
  if (scene && tintMode) {
    const uri = svgDataUri(readFileSync(scene, "utf8"));
    const bands: [string, string][] = [
      ["steady", "#FFFFFF"],
      ["low", PREVIEW_TINTS.low],
      ["bright", PREVIEW_TINTS.bright],
    ];
    for (const [w, h] of VIEWPORTS) {
      const cw = Math.floor(w / 3);
      const cells = bands
        .map(
          ([, tint]) =>
            `<div style="position:relative;isolation:isolate;width:${cw}px;height:${h}px;overflow:hidden"><img src="${uri}" style="width:${cw}px;height:${h}px;object-fit:cover;display:block"><div style="position:absolute;inset:0;background:${tint};mix-blend-mode:multiply"></div></div>`,
        )
        .join("");
      for (const s of SCALES) {
        await shot(
          `tint-${w}x${h}@${s}x.png`,
          page(`<div style="display:flex">${cells}</div>`),
          cw * 3,
          h,
          s,
        );
      }
    }
    await browser.load(page(`<canvas id="c" width="800" height="600"></canvas>`), 800, 600, 1);
    const pixels = await browser.evaluate<number[]>(`new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.getElementById("c");
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, 800, 600);
        res(Array.from(g.getImageData(0, 0, 800, 600).data));
      };
      img.onerror = () => rej(new Error("scene did not load"));
      img.src = ${JSON.stringify(uri)};
    })`);
    const base = Uint8ClampedArray.from(pixels);
    console.log("dark share (luminance < 0.10) on the 800x600 board:");
    for (const [name, tint] of bands) {
      const share = darkShare(multiplyTint(base, tint));
      console.log(`  ${name.padEnd(7)} ${tint}  ${(share * 100).toFixed(1)} %`);
    }
  }
  if (chars.length) {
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
