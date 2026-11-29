// Bounding-box height ratio and silhouette difference.
// Usage: npx tsx tools/art/measure.ts <mira.svg> <lili.svg> <dani.svg> <dog.svg> <carter.svg>
// The first file is the reference (Mira = 100 %). Files are rasterised in our own headless Edge at
// the same scale, so all files must share one viewBox. Ratio ranges (#20 BA decision) are checked
// by file name. Pairwise silhouette difference must be at least 25 % of the union.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { ArtBrowser, svgDataUri } from "./browser";
import {
  heightFromFeetToTop,
  heightRatioPercent,
  maskHeight,
  silhouetteDifference,
  type Mask,
} from "./lib";

const RANGES: Record<string, [string, number, number]> = {
  lili: ["mira", 78, 88],
  dani: ["mira", 55, 68],
  carter: ["mira", 88, 97],
  dog: ["dani", 45, 60], // Patch's back: feet line of the whole figure to the top of the body group alone
};
const MIN_DIFF = 0.25;
const H = 600;

const files = process.argv.slice(2);
if (files.length < 2) {
  console.log("usage: tsx tools/art/measure.ts <reference.svg> <other.svg...>");
  process.exit(1);
}
const browser = await ArtBrowser.launch();
const masks = new Map<string, Mask>();
const bodyMasks = new Map<string, Mask>();
try {
  await browser.load("<!doctype html><body></body>", 800, 800, 1);
  for (const f of files) {
    const svg = readFileSync(f, "utf8");
    const uri = svgDataUri(svg);
    for (const only of [null, ...(basename(f, ".svg") === "dog" ? ["body"] : [])]) {
      const r = await browser.evaluate<{ w: number; h: number; bits: string }>(`(async () => {
        let src = ${JSON.stringify(uri)};
        const svgText = ${JSON.stringify(svg)};
        const only = ${JSON.stringify(only)};
        if (only) {
          const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
          const keep = doc.getElementById(only);
          for (const el of [...doc.querySelectorAll("path,rect,circle,ellipse,polygon,polyline,line,g")]) {
            if (el.closest("defs") || !keep) continue;
            if (el === keep || keep.contains(el) || el.contains(keep)) continue;
            el.setAttribute("display", "none");
          }
          keep?.removeAttribute("display");
          src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(doc));
        }
        const img = new Image(); img.src = src; await img.decode();
        const w = Math.round(img.naturalWidth / img.naturalHeight * ${H}), h = ${H};
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data; let bits = "";
        for (let i = 3; i < d.length; i += 4) bits += d[i] > 127 ? "1" : "0";
        return { w, h, bits };
      })()`);
      (only ? bodyMasks : masks).set(basename(f, ".svg"), {
        w: r.w,
        h: r.h,
        data: Uint8Array.from(r.bits, (c) => (c === "1" ? 1 : 0)),
      });
    }
  }
} finally {
  await browser.close();
}

let fail = 0;
const heights = new Map(
  [...masks].map(([id, m]) => {
    const body = bodyMasks.get(id);
    return [id, body ? heightFromFeetToTop(m, body) : maskHeight(m)] as [string, number];
  }),
);
console.log("Bounding-box height");
for (const [id, h] of heights) {
  const range = RANGES[id];
  const refH = heights.get(range?.[0] ?? basename(files[0] ?? "", ".svg")) ?? h;
  const pct = heightRatioPercent(h, refH);
  let note = "";
  if (range) {
    const ok = pct >= range[1] && pct <= range[2];
    if (!ok) fail++;
    note = `  target ${range[1]}-${range[2]} % of ${range[0]}  ${ok ? "ok" : "OUT OF RANGE"}`;
  }
  console.log(`  ${id.padEnd(8)} ${h} px  ${pct.toFixed(1)} %${note}`);
}
console.log(`Silhouette difference (|xor| / |union|, minimum ${MIN_DIFF * 100} %)`);
const ids = [...masks.keys()];
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    const d = silhouetteDifference(
      masks.get(ids[i] ?? "") as Mask,
      masks.get(ids[j] ?? "") as Mask,
    );
    const ok = d >= MIN_DIFF;
    if (!ok) fail++;
    console.log(`  ${ids[i]} / ${ids[j]}: ${(d * 100).toFixed(1)} %  ${ok ? "ok" : "TOO SIMILAR"}`);
  }
}
process.exitCode = fail ? 1 : 0;
