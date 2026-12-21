import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// #150 AC 6, 12, 14: the gate tool in tools/art, one source of the rule, and the docs. Text checks
// only; the browser run is the tester's (the tools are not part of npm run check).

const root = resolve(__dirname, "..");
const read = (f: string): string => readFileSync(resolve(root, f), "utf8");
const list = (dir: string): string[] =>
  readdirSync(resolve(root, dir), { recursive: true, encoding: "utf8" })
    .map((f) => dir + "/" + f.replace(/\\/gu, "/"))
    .filter((f) => f.endsWith(".ts"));

const GATE = [
  "tools/art/glass-contrast.ts",
  "tools/art/glass-page.ts",
  "tools/art/glass-page.html",
  "tools/art/glass-rows.ts",
  "tools/art/letter-contrast.ts",
];

describe("#150 AC 6: the gate tool survives the deletion", () => {
  it("has its files in tools/art, none of which reads src/dev", () => {
    for (const f of GATE) {
      expect(existsSync(resolve(root, f)), f).toBe(true);
      expect(read(f), f).not.toMatch(/src\/dev\/|\.\.\/dev\//u);
    }
  });
  it("has the modes of the plan and exits with 1 on a miss", () => {
    const tool = read("tools/art/glass-contrast.ts");
    for (const flag of ["--write", "--boxes-only", "--windows", "--shots", "--fault"])
      expect(tool, flag).toContain(flag.slice(2));
    expect(tool).toMatch(/process\.exit(Code)?\s*(=|\()[^;]*(1|main|code)/u);
    expect(tool).toMatch(/letter-contrast/u);
    expect(tool).toMatch(/box-glass/u);
    expect(tool).toContain("glass-snapshot.json");
  });
  it("measures the real story screen", () => {
    expect(read("tools/art/glass-page.ts")).toMatch(/mountStoryScreen/u);
  });
  it("the snapshot is not reformatted by prettier", () => {
    expect(read(".prettierignore")).toContain("tools/art/glass-snapshot.json");
  });
});

describe("#150: one rule for game, tools and tests", () => {
  it("GLASS_FROM is defined in src/game/box-glass.ts and nowhere else", () => {
    const defs = [...list("src"), ...list("tools")].filter((f) =>
      /GLASS_FROM\s*(:[^=]*)?=(?!=)/u.test(read(f)),
    );
    expect(defs).toEqual(["src/game/box-glass.ts"]);
  });
  it("the rule module is pure: no ui, render or dev imports, no DOM", () => {
    const src = read("src/game/box-glass.ts");
    expect(src).not.toMatch(/from\s+["'][./]*\/(ui|render|dev)\//u);
    expect(src).not.toMatch(/\b(document|window)\./u);
    expect(src).not.toContain("backdrop-filter");
  });
  it("main.ts hands the figure files to the story screen", () => {
    expect(read("src/main.ts")).toMatch(/mountStoryScreen\([^;]*FIGURE_FILES\s*,?\s*\)/u);
  });
});

describe("#150 AC 14: docs", () => {
  it("art-style states the glass gate, the fallback, the command and who re-runs it", () => {
    const art = read("docs/art-style.md");
    for (const part of ["5.5", "4.5", "solid", "#75", "#76", "#89", "glass-contrast.ts"])
      expect(art, part).toContain(part);
  });
  it("decisions has a row for Patch as a face, amending D56 and D61", () => {
    const row = read("docs/decisions.md")
      .split("\n")
      .find((l) => /^\| D\d+ /u.test(l) && l.includes("7920590453"));
    expect(row).toBeDefined();
    for (const part of ["Patch", "D56", "D61"]) expect(row, part).toContain(part);
  });
});
