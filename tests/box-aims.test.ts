import { describe, expect, it } from "vitest";
import * as model from "../src/dev/variants-model";
import { AIM, arrivalScreen, checkAims, hasTrio, stats, type AimInput } from "../src/game/box-aims";

// #139 AC 1, 2, 3, 15: aims 1 to 3 as pass or fail with the number, in src/game/box-aims.ts (the
// tool prints them and exits with 1 on a miss). The blocks of tests/variants-model.test.ts that
// exercise this code are repeated here on the new import path, without weaker numbers.

describe("#139 AC 15: one source, not a copy", () => {
  it("the variants page reads the same aims and statistics", () => {
    expect(model.AIM).toBe(AIM);
    expect(model.checkAims).toBe(checkAims);
    expect(model.stats).toBe(stats);
  });
});

describe("#139 AC 1: median and longest line", () => {
  it("an odd count has the middle value as median, an even count the mean of the two", () => {
    expect(stats([5, 1, 3]).median).toBe(3);
    expect(stats([4, 1, 2, 3]).median).toBe(2.5);
  });
  it("p90 is the nearest rank and max is the largest", () => {
    const ten = Array.from({ length: 10 }, (_, i) => i + 1);
    expect(stats(ten)).toEqual({ median: 5.5, p90: 9, max: 10 });
    expect(stats([...ten, 11]).p90).toBe(10);
  });
  it("one value is its own median, p90 and max; the input is not changed", () => {
    expect(stats([7])).toEqual({ median: 7, p90: 7, max: 7 });
    const v = [3, 1, 2];
    stats(v);
    expect(v).toEqual([3, 1, 2]);
  });
  it("an empty list is refused, not answered with NaN", () => {
    expect(() => stats([])).toThrow();
  });
});

describe("#139 AC 2: the arrival lines", () => {
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const s = (scene: string, cast: string, extra: object = {}) => ({
    scene,
    cast,
    lang: "en" as const,
    text: "x",
    ...extra,
  });
  it("the trio is Mira, Lili (standing or with the tag) and Dani together", () => {
    expect(hasTrio(s("cabin", "mira lili dani"))).toBe(true);
    expect(hasTrio(s("cabin", "mira lili_tag dani"))).toBe(true);
    expect(hasTrio(s("cabin", "mira dani"))).toBe(false);
    expect(hasTrio(s("cabin", "family_huddle"))).toBe(false);
    expect(hasTrio(s("cabin", "lili dani"))).toBe(false);
  });
  it("the arrival is the first cabin line with the trio and no menu, in the asked language", () => {
    const list = [
      s("cart_camp", "mira lili dani", { text: "cart" }),
      s("cabin", "mira lili dani", { text: "menu", options: ["a", "b"] }),
      s("cabin", "mira lili dani", { text: "hu", lang: "hu" }),
      s("cabin", "mira lili dani", { text: "first" }),
      s("cabin", "mira lili dani", { text: "second" }),
    ];
    expect(arrivalScreen(list, "en")?.text).toBe("first");
    expect(arrivalScreen(list, "hu")?.text).toBe("hu");
  });
  it("without such a line there is no arrival", () => {
    expect(arrivalScreen([s("cabin", "mira dani")], "en")).toBeUndefined();
  });
});

describe("#139 AC 1 to 3: aims, pass or fail with the number", () => {
  const base: AimInput = {
    screen: { w: 640, h: 360 },
    boxWidth: 624,
    medianBox: 68,
    longestBox: 68,
    huLongestBox: 90,
    menu2Box: 115,
    menu5Box: 194,
    faces: { mira: 0, lili: 0, dani: 0 },
    minTextPx: 16,
    minTargetPx: { w: 44, h: 44 },
    focal: { wall_hole: 0.4 },
  };
  it("the constants are the D61 numbers", () => {
    expect(AIM).toMatchObject({
      medianAreaShare: 0.25,
      longestAreaShare: 0.33,
      menu2MaxPx: 159,
      menu5MaxShare: 0.6,
      minTextPx: 16,
      minTargetPx: 44,
      huMaxShare: 0.4,
    });
  });
  it("the low box passes every aim and carries the numbers", () => {
    const r = checkAims(base);
    for (const v of [r.medianArea, r.longestArea, r.faces, r.menu2, r.menu5, r.text, r.targets])
      expect(v?.pass).toBe(true);
    expect(r.medianArea.value).toBeCloseTo((68 * 624) / (640 * 360), 6);
    expect(r.menu5.value).toBeCloseTo(194 / 360, 6);
  });
  it("the median passes at 25 % of the area and fails above", () => {
    expect(checkAims({ ...base, medianBox: 92 }).medianArea.pass).toBe(true);
    expect(checkAims({ ...base, medianBox: 93 }).medianArea.pass).toBe(false);
  });
  it("the longest passes at 33 % of the area and fails above", () => {
    expect(checkAims({ ...base, longestBox: 121 }).longestArea.pass).toBe(true);
    expect(checkAims({ ...base, longestBox: 122 }).longestArea.pass).toBe(false);
  });
  it("today's box (134 and 158 px) fails on 640 x 360", () => {
    const r = checkAims({ ...base, medianBox: 134, longestBox: 158 });
    expect(r.medianArea.pass).toBe(false);
    expect(r.longestArea.pass).toBe(false);
  });
  it("the box width counts: on 800 x 360 the same height is a smaller share", () => {
    const wide = { ...base, screen: { w: 800, h: 360 }, boxWidth: 720 };
    expect(checkAims({ ...wide, longestBox: 132 }).longestArea.pass).toBe(true);
    expect(checkAims({ ...wide, longestBox: 133 }).longestArea.pass).toBe(false);
  });
  it("any covered part of one face fails, whatever the other two", () => {
    expect(checkAims({ ...base, faces: { mira: 0, lili: 0, dani: 0.01 } }).faces?.pass).toBe(false);
    expect(checkAims({ ...base, faces: { mira: 0.5, lili: 0, dani: 0 } }).faces?.pass).toBe(false);
  });
  it("the menu of 2 is at most 159 px, the menu of 5 at most 60 % of the height", () => {
    expect(checkAims({ ...base, menu2Box: 159 }).menu2.pass).toBe(true);
    expect(checkAims({ ...base, menu2Box: 160 }).menu2.pass).toBe(false);
    expect(checkAims({ ...base, menu5Box: 216 }).menu5.pass).toBe(true);
    expect(checkAims({ ...base, menu5Box: 217 }).menu5.pass).toBe(false);
  });
  it("the menus of today's stacked box (197 and 296 px) both fail D61", () => {
    const r = checkAims({ ...base, menu2Box: 197, menu5Box: 296 });
    expect(r.menu2.pass).toBe(false);
    expect(r.menu5.pass).toBe(false);
  });
  it("text under 16 px or a target under 44 px in either direction fails", () => {
    expect(checkAims({ ...base, minTextPx: 15.9 }).text.pass).toBe(false);
    expect(checkAims({ ...base, minTargetPx: { w: 43, h: 44 } }).targets.pass).toBe(false);
    expect(checkAims({ ...base, minTargetPx: { w: 44, h: 43 } }).targets.pass).toBe(false);
  });
  it("a Hungarian maximum over 40 % of the height is marked, 40 % is not (AC 6)", () => {
    expect(checkAims({ ...base, huLongestBox: 144 }).huMarked).toBe(false);
    expect(checkAims({ ...base, huLongestBox: 145 }).huMarked).toBe(true);
  });
});
