import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { allowedHexes } from "../tools/art/palette";

// #54 AC 8: the UI SVG budgets and colours (the gear at most 2 KB gzip, other UI SVG at most 8 KB,
// the start backdrop at most 20 KB; bleak set only, no #000000, no embedded bitmap).
const DIR = "src/assets/ui";
const gz = (f: string): number => gzipSync(readFileSync(DIR + "/" + f)).length;
const files = readdirSync(DIR).filter((f) => f.endsWith(".svg"));
const allowed = new Set([...allowedHexes("base")].map((h) => h.toLowerCase()));
const hexes = (text: string): string[] =>
  [...text.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/gu)].map((m) => {
    const h = m[0].toLowerCase();
    return h.length === 4 ? "#" + [...h.slice(1)].map((c) => c + c).join("") : h;
  });

describe("#54 AC 8: UI SVG files", () => {
  it("settings.svg is at most 2 KB gzip", () => {
    expect(gz("settings.svg")).toBeLessThanOrEqual(2048);
  });
  it("settings.svg takes its colour from currentColor, so forced colours and tokens apply", () => {
    const svg = readFileSync(DIR + "/settings.svg", "utf8");
    expect(svg).toContain("currentColor");
    expect(hexes(svg).filter((h) => !allowed.has(h))).toEqual([]);
  });
  it("any other UI svg is at most 8 KB gzip; the start backdrop at most 20 KB", () => {
    for (const f of files.filter((x) => x !== "settings.svg"))
      expect(gz(f), f).toBeLessThanOrEqual(f === "start-backdrop.svg" ? 20480 : 8192);
  });
  it.each(files)("%s uses bleak colours only, no #000000, no embedded bitmap", (f) => {
    const svg = readFileSync(DIR + "/" + f, "utf8");
    expect(hexes(svg).filter((h) => !allowed.has(h))).toEqual([]);
    expect(svg).not.toMatch(/#000(000)?\b|\bblack\b/iu);
    expect(svg).not.toMatch(/<image\b|data:image/iu);
  });
  it("the start backdrop is decorative: used from CSS only, never from the TypeScript views", () => {
    if (!existsSync(DIR + "/start-backdrop.svg")) return;
    for (const f of ["src/ui/start-screen.ts", "src/ui/settings-panel.ts"])
      expect(readFileSync(f, "utf8")).not.toContain("start-backdrop");
  });
});
