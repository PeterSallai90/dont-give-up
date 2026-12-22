import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sceneVariant } from "../src/game/scene-variant";
import { HOPE_SETS } from "../tools/art/scene-measure";
import {
  bandsOf,
  decodedBand,
  forceHope,
  longestTask,
  optionLabel,
} from "../tools/art/scene-metrics";

// #76 AC 30: the pure parts of scene-measure.ts --hope-sets. The walks themselves need a browser
// and are run by hand, never here.

const read = (p: string): string => readFileSync(p, "utf8");

describe("forceHope changes the start value in a built story", () => {
  const built = 'x=[`ev`,3,{"VAR=":`warmth`},2,{"VAR=":`hope`},5,{"VAR=":`trust`}]';

  it("the number before the declaration, and nothing else", () => {
    expect(forceHope(built, 10)).toEqual({
      text: built.replace('2,{"VAR=":`hope`}', '10,{"VAR=":`hope`}'),
      count: 1,
    });
  });

  it("reads plain JSON too, and counts every place", () => {
    const json = '[2,{"VAR=":"hope"},2,{"VAR=":"hope"}]';
    expect(forceHope(json, 10).count).toBe(2);
    expect(forceHope('[2,{"VAR=":"food"}]', 10)).toEqual({
      text: '[2,{"VAR=":"food"}]',
      count: 0,
    });
  });
});

describe("optionLabel reads the option of a knot from the ink", () => {
  it.each(["en", "hu"])("%s: every knot the sets pick has one label", (lang) => {
    const ink = read("story/" + lang + "/main.ink");
    for (const set of HOPE_SETS.filter((s) => s.lang === lang))
      for (const knot of set.choose) expect(optionLabel(ink, knot), knot).not.toBe("");
  });

  it("throws for a knot without an option", () => {
    expect(() => optionLabel("+ [A] -> here\n", "there")).toThrow(/there/u);
  });
});

describe("decodedBand reads the band of the text that was decoded", () => {
  const cabin = read("src/assets/scenes/cabin.svg");

  it.each(["low", "steady", "bright"] as const)("%s", (band) => {
    expect(decodedBand(sceneVariant(cabin, band))).toBe(band);
  });

  it("a picture without hope details has no band", () => {
    expect(decodedBand(read("src/assets/scenes/wood_road.svg"))).toBeNull();
  });

  it("uses nothing from outside: the page gets it as text", () => {
    const made = new Function("return " + decodedBand.toString())() as typeof decodedBand;
    expect(made(cabin)).toBe("low");
  });

  it("the parts of one load give its highest band, two loads stay two", () => {
    const part = (n: number): string => '<svg data-part="' + n + '/2"><!-- wood_path: -->';
    expect(
      bandsOf([
        [part(1), "low"],
        [part(2), "bright"],
        ["default", null],
        ["cabin", "low"],
        ["cabin", "steady"],
      ]),
    ).toEqual([
      [part(1), "bright"],
      ["cabin", "low"],
      ["cabin", "steady"],
    ]);
  });
});

describe("longestTask and the sets", () => {
  it("takes the longest task that overlaps the window", () => {
    const tasks = [
      [0, 80],
      [100, 55],
      [300, 90],
    ] as const;
    expect(longestTask(tasks, 90, 200)).toBe(55);
    expect(longestTask(tasks, 500, 600)).toBe(0);
  });

  it("runs cart_camp first and forces bright everywhere but in the real band change", () => {
    expect(HOPE_SETS.map((s) => [s.lang, s.bright, s.motion])).toEqual([
      ["hu", true, false],
      ["hu", true, false],
      ["en", true, false],
      ["hu", false, true],
    ]);
    expect(HOPE_SETS[0]?.scenes).toEqual(["cart_camp"]);
  });
});
