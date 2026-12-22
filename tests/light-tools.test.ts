import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// #76 AC 12, 20, 22: the tools draw with the game's own code and no game build can set `hope`.
// Source checks only; no tool is run (the contrast gate and the load measurement never run here).

const read = (p: string): string => {
  if (!existsSync(p)) throw new Error(p + " does not exist yet (#76)");
  return readFileSync(p, "utf8");
};
const art = (f: string): string => read("tools/art/" + f);
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(dir + "/" + e.name) : [dir + "/" + e.name],
  );
const from = (module: string): RegExp => new RegExp(`from\\s+"[^"]*${module}"`, "u");

describe("AC 20: the preview page and the contrast tool use the game's own render code", () => {
  it("game-picture.ts wires the game's scene layer", () => {
    const src = art("game-picture.ts");
    expect(src).toMatch(from("src/render/scene-layer"));
    expect(src).toMatch(/createSceneLayer\(/u);
  });

  it("AC 9: game-picture.ts forwards every argument of show to the layer, the form included", () => {
    expect(art("game-picture.ts")).toMatch(
      /show:\s*\(\s*\.\.\.(\w+)\s*\)\s*=>\s*layer\.show\(\s*\.\.\.\1\s*\)/u,
    );
  });

  it.each(["light-preview.ts", "light-owner.ts"])("AC 9: %s labels the form of the place", (f) => {
    expect(art(f)).toMatch(/lightForm\(/u);
  });

  it.each(["light-page.ts", "glass-page.ts"])("%s imports game-picture", (page) => {
    expect(art(page)).toMatch(from("game-picture"));
  });

  it("the preview imports hopeBand, the world light and sceneVariant", () => {
    const src = ["light-page.ts", "light-preview.ts", "game-picture.ts"].map(art).join("\n");
    for (const m of ["game/hope-band", "game/world-light(-values)?", "game/scene-variant"])
      expect(src, m).toMatch(from(m));
  });

  it("the preview page exists", () => {
    expect(art("light-page.html")).toContain("light-page.ts");
  });

  it("no tool draws a light of its own or a stand-in", () => {
    for (const f of files("tools").filter((f) => f.endsWith(".ts"))) {
      const src = read(f);
      expect(src, f).not.toMatch(/LIGHT_STAND_IN/u);
      expect(src, f).not.toMatch(/\b(fog|darkness|saturation|warmth)\s*:\s*[0-9.]/u);
    }
  });
});

describe("AC 12: the contrast tool measures the three bands", () => {
  it("takes its lights from HOPE_BANDS, not from a stand-in", () => {
    const src = art("glass-contrast.ts");
    expect(src).toMatch(from("game/hope-band"));
    expect(src).toMatch(/LIGHTS\b[^;]*HOPE_BANDS/u);
    expect(src).not.toMatch(/["']today["']/u);
  });

  it("the page puts the light into the game's want and refuses an unknown one", () => {
    const src = art("glass-page.ts");
    expect(src).not.toMatch(/["']today["']/u);
    expect(src).toMatch(/cannot show the light/u);
  });
});

describe("AC 22: tools use sceneVariant", () => {
  it.each(["details.ts", "figure-preview.ts"])("%s", (f) => {
    const src = art(f);
    expect(src).toMatch(from("game/scene-variant"));
    expect(src).not.toMatch(/showHopeDetails/u);
  });
});

describe("AC 20: no game build can set hope, and none holds the preview page", () => {
  const src = files("src").filter((f) => /\.ts$/u.test(f) && !f.startsWith("src/generated"));

  it("no file under src writes the ink variable hope", () => {
    for (const f of src) {
      const text = read(f);
      expect(text, f).not.toMatch(/\.\$\(\s*["'`]hope["'`]\s*,/u);
      expect(text, f).not.toMatch(/variablesState\s*\[\s*["'`]hope["'`]\s*\]\s*=[^=]/u);
      expect(text, f).not.toMatch(/setVariable\(\s*["'`]hope/u);
    }
  });

  it("no file of the game imports from tools, and the build has no preview entry", () => {
    for (const f of src) expect(read(f), f).not.toMatch(/from\s+"[^"]*tools\//u);
    expect(read("vite.config.ts")).not.toMatch(/light-(page|preview)/u);
    expect(read("index.html")).not.toMatch(/light-(page|preview)/u);
  });
});
