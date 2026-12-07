// Pixi 8 load check (#20 AC 4): every contract group alone, through both load routes.
// Usage: npx tsx tools/art/pixi-check.ts [--look gaunt|worn|mended|all] <svg...>
// --look (#74 AC 18, default all): a file with look variants is first set to the look with applyLook
// and then checked whole and group by group, once per chosen look; files without looks run once.
// Texture route (Assets.load, the browser rasterises): the whole file and every group through
// isolateGroup. GraphicsContext route (new Graphics().svg, Pixi's own parser): the whole file and
// every group. Each is drawn once and must give pixels. Exit 1 only when a texture-route load or
// draw fails; GraphicsContext results are findings for the #21 plan. Uses its own headless Edge.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { ArtBrowser, svgDataUri } from "./browser";
import { ART_LOOKS, applyLook, checkGroups, isolateGroup, type ArtLook } from "./lib";

type Item = { label: string; texture: boolean; graphics: boolean; error: string; warn: string };

const argv = process.argv.slice(2);
const lookAt = argv.indexOf("--look");
const lookArg = lookAt >= 0 ? (argv[lookAt + 1] ?? "") : "all";
const files = argv.filter((_, i) => lookAt < 0 || (i !== lookAt && i !== lookAt + 1));
if (files.length === 0 || ![...ART_LOOKS, "all"].includes(lookArg)) {
  console.log("usage: tsx tools/art/pixi-check.ts [--look gaunt|worn|mended|all] <svg...>");
  process.exit(1);
}
const chosenLooks: ArtLook[] = lookArg === "all" ? [...ART_LOOKS] : [lookArg as ArtLook];
const pixiUrl = pathToFileURL(resolve("node_modules/pixi.js/dist/pixi.min.js")).href;
const html = `<!doctype html><body><script src="${pixiUrl}"></script></body>`;

const PAGE = `(async () => {
  const warns = [];
  for (const k of ["warn", "error"]) { const o = console[k].bind(console); console[k] = (...a) => { warns.push(a.map(String).join(" ").slice(0, 160)); o(...a); }; }
  if (!window.__app) {
    const app = new PIXI.Application();
    await app.init({ width: 800, height: 800, backgroundAlpha: 0, preference: "webgl" });
    document.body.appendChild(app.canvas);
    window.__app = app;
  }
  const app = window.__app;
  const draw = async (obj) => {
    app.stage.removeChildren();
    app.stage.addChild(obj);
    app.render();
    const b = obj.getLocalBounds();
    if (!(b.width > 0 && b.height > 0)) return { ok: false, why: "empty bounds", count: 0 };
    const { pixels } = app.renderer.extract.pixels(obj);
    let count = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) count++;
    return { ok: count > 0, why: count > 0 ? "" : "transparent", count };
  };
  const out = { texture: null, graphics: null, error: "", warn: "" };
  const t = INPUT;
  try {
    if (t.texture) {
      const tex = await PIXI.Assets.load({ src: t.uri, parser: "loadSvg" });
      const r = await draw(new PIXI.Sprite(tex));
      out.texture = r.ok; if (!r.ok) out.error += "texture: " + r.why + "; ";
    }
  } catch (e) { out.texture = false; out.error += "texture: " + String(e && e.message || e).slice(0, 160) + "; "; }
  try {
    const g = new PIXI.Graphics().svg(t.text);
    const r = await draw(g);
    out.graphics = r.ok; out.count = r.count; if (!r.ok) out.error += "graphics: " + r.why + "; ";
    if (t.alt) { const r2 = await draw(new PIXI.Graphics().svg(t.alt)); out.honoursNone = r.count < r2.count; }
  } catch (e) { out.graphics = false; out.error += "graphics: " + String(e && e.message || e).slice(0, 160) + "; "; }
  out.warn = [...new Set(warns)].join(" | ");
  return out;
})()`;

const browser = await ArtBrowser.launch();
let textureFailures = 0;
try {
  await browser.load(html, 800, 800, 1);
  const runs = files.flatMap((f) => {
    const text = readFileSync(f, "utf8");
    return /id="look_worn_/.test(text)
      ? chosenLooks.map((look) => ({ f, look: look as string, svg: applyLook(text, look) }))
      : [{ f, look: "", svg: text }];
  });
  for (const { f, look, svg } of runs) {
    const isScene = /[\\/]scenes[\\/]/.test(f);
    const ids = isScene ? [] : checkGroups(svg).groups.map((g) => g.id);
    const hidden = checkGroups(svg).groups.some((g) => g.hidden);
    const alt = hidden ? svg.replace(/\sdisplay\s*=\s*"none"/g, "") : null;
    const items: Item[] = [];
    let honours = "n/a (no hidden groups)";
    for (const id of [null, ...ids]) {
      let text = svg;
      try {
        text = id ? isolateGroup(svg, id) : svg;
      } catch (e) {
        items.push({
          label: id ?? "",
          texture: false,
          graphics: false,
          error: String(e),
          warn: "",
        });
        textureFailures++;
        continue;
      }
      const input = { text, uri: svgDataUri(text), texture: true, alt: id === null ? alt : null };
      const r = await browser.evaluate<{
        texture: boolean | null;
        graphics: boolean | null;
        error: string;
        warn: string;
        honoursNone?: boolean;
      }>(PAGE.replace("INPUT", JSON.stringify(input)));
      if (id === null && alt) honours = r.honoursNone ? "yes" : "NO (hidden groups drawn)";
      if (r.texture !== true) textureFailures++;
      items.push({
        label: id ?? "(whole file)",
        texture: r.texture === true,
        graphics: r.graphics === true,
        error: r.error,
        warn: r.warn,
      });
    }
    console.log(`\n${f}${look ? ` (look: ${look})` : ""}`);
    console.log(`  GraphicsContext honours display="none" on the whole file: ${honours}`);
    for (const i of items) {
      console.log(
        `  ${i.label.padEnd(22)} texture ${i.texture ? "ok  " : "FAIL"}  graphics ${i.graphics ? "ok  " : "FAIL"}${i.error ? "  " + i.error : ""}${i.warn ? "  warn: " + i.warn : ""}`,
      );
    }
  }
} finally {
  await browser.close();
}
if (textureFailures > 0) {
  console.log(`\n${textureFailures} texture-route failure(s)`);
  process.exit(1);
}
console.log("\ntexture route: all ok (GraphicsContext results are findings, not failures)");
