import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// #139 AC 15: the tool measures the real story screen, has the three modes and exits with 1 on
// a miss; the code it needs has one source in src/game. Text checks only; the browser run is the
// tester's (tools are not part of npm run check).
const root = resolve(__dirname, "..");
const read = (f: string): string => readFileSync(resolve(root, f), "utf8");
const tool = read("tools/art/story-box.ts");

describe("#139 AC 15: tools/art/story-box.ts", () => {
  it("has the modes --check, --baseline and --write-baseline", () => {
    for (const flag of ["--check", "--baseline", "--write-baseline"])
      expect(tool, flag).toContain(flag);
  });
  it("exits with 1 when an aim or a comparison misses", () => {
    expect(tool).toMatch(/process\.exit(Code)?\s*(=|\()\s*1/u);
  });
  it("loads the real story screen (story-box-page) and not a hand-made copy of its markup", () => {
    expect(existsSync(resolve(root, "tools/art/story-box-page.ts"))).toBe(true);
    expect(read("tools/art/story-box-page.ts")).toMatch(/mountStoryScreen/u);
    expect(tool).not.toMatch(/BOX_HTML|FILL_BOX/u);
  });
  it("uses the pure comparison module and the aims of src/game", () => {
    expect(tool).toMatch(/story-box-compare/u);
    expect(tool).toMatch(/src\/game\/box-aims/u);
  });
  it("takes no face or aim code from src/dev (which #150 deletes)", () => {
    for (const f of [
      "story-box.ts",
      "story-box-page.ts",
      "story-box-compare.ts",
      "figure-preview.ts",
    ]) {
      const p = "tools/art/" + f;
      if (existsSync(resolve(root, p))) expect(read(p), f).not.toMatch(/src\/dev\//u);
    }
  });
  it("lists every shown line, also those without a cast (storyScreens)", () => {
    expect(tool).toMatch(/export function storyScreens/u);
    expect(tool).toMatch(/export function castScreens/u);
  });
  it("game code does not import the tools or src/dev for the new modules", () => {
    for (const f of readdirSync(resolve(root, "src/game")).filter((x) =>
      /^box-|^face-cover/u.test(x),
    ))
      expect(read("src/game/" + f), f).not.toMatch(/from\s+["'][./]*\/(dev|ui)\//u);
  });
});

describe("#139 AC 15: the tests that read face rows use the new place", () => {
  it("figure-placement-dog and -dog-sitting import FACE_BOXES from src/game/face-cover", () => {
    for (const f of [
      "tests/figure-placement-dog.test.ts",
      "tests/figure-placement-dog-sitting.test.ts",
    ]) {
      expect(read(f), f).toMatch(/from\s+["']\.\.\/src\/game\/face-cover["']/u);
      expect(read(f), f).not.toMatch(/src\/dev\/variants-model/u);
    }
  });
});

describe("#139 review: the browser checks can fail and the table does not invent numbers", () => {
  it("has --browser-checks and --fault a, b and c, each with a way to break the code", () => {
    expect(tool).toContain("--browser-checks");
    expect(tool).toContain("--fault");
    for (const key of ["a", "b", "c"])
      expect(tool, key).toMatch(new RegExp("\\n\\s+" + key + ": \\["));
  });
  it("a --fault that finds nothing to break is an error, not a silent pass", () => {
    expect(tool).toMatch(/no such fault in the bundle/u);
  });
  it("a miss of (a), (b) or (c) is in the misses, and any miss gives exit code 1", () => {
    expect(tool).toMatch(/misses\.push\(name \+ ": decided/u);
    expect(tool).toMatch(/misses\.push\("\(b\)/u);
    expect(tool).toMatch(/misses\.push\("\(c\)/u);
    expect(tool).toMatch(/return r\.misses\.length \? 1 : 0/u);
    expect(tool).toMatch(/\.\.\.browserReport\.misses/u);
    expect(tool).toMatch(/if \(misses\.length\) code = 1/u);
    expect(tool).toMatch(/if \(code !== 0\) process\.exit\(1\)/u);
  });
  it("a sideways window without an arrival screen is a miss, a window that is not is not", () => {
    expect(tool).toMatch(/\["arrival faces", !side, "no arrival screen"/u);
  });
  it("the columns that only mean something sideways print - on other windows", () => {
    expect(tool).toMatch(/side \? stacked \+ " of " \+ menus\.length : "-"/u);
    expect(tool).toMatch(/!side \|\| gap === 999 \? "-"/u);
    expect(tool).toContain('" (not sideways)"');
  });
});
