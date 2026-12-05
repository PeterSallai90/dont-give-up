import { describe, expect, it } from "vitest";
import * as mod from "../src/game/character-look";
import {
  LOOKS,
  LOOK_START,
  LOOK_THRESHOLDS,
  characterLook,
  lookGroupVisibility,
  lookScore,
} from "../src/game/character-look";
import { compileLanguage, storyLanguages } from "../tools/ink";
import { StoryRunner } from "../src/story/runner";

// #74 AC 7 to 11: the pure look function and the group helper.

describe("AC 7: warmth + hope + trust gives gaunt, worn or mended", () => {
  it("names the three looks in order and the thresholds", () => {
    expect([...LOOKS]).toEqual(["gaunt", "worn", "mended"]);
    expect(LOOK_THRESHOLDS).toEqual({ gauntMax: 7, mendedMin: 14 });
  });

  const rows: [number, number, number, number, string][] = [
    [1, 1, 5, 7, "gaunt"],
    [2, 1, 5, 8, "worn"],
    [3, 2, 5, 10, "worn"],
    [6, 2, 5, 13, "worn"],
    [7, 2, 5, 14, "mended"],
    [0, 0, 5, 5, "gaunt"],
    [7, 8, 9, 24, "mended"],
    [0, 0, 0, 0, "gaunt"],
    [10, 10, 10, 30, "mended"],
    [7, 0, 0, 7, "gaunt"],
    [0, 0, 7, 7, "gaunt"],
  ];
  it.each(rows)("(%i, %i, %i) scores %i and is %s", (w, h, t, score, look) => {
    expect(lookScore(w, h, t)).toBe(score);
    expect(characterLook(w, h, t)).toBe(look);
  });

  it("only the sum matters", () => {
    expect(characterLook(7, 0, 0)).toBe(characterLook(0, 0, 7));
    expect(characterLook(7, 0, 0)).toBe(characterLook(0, 7, 0));
    expect(characterLook(5, 5, 4)).toBe(characterLook(4, 5, 5));
  });
});

describe("AC 8: invalid values never throw", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [6.5, 2, 5, "mended"], // 6.5 rounds to 7
    [6.4, 2, 5, "worn"], // rounds to 6
    [NaN, undefined, null, "worn"], // all start values: 3 + 2 + 5 = 10
    ["7", 2, 5, "worn"], // a string is not a number: start value 3
    [Infinity, 2, 5, "mended"], // clamped to 10
    [-Infinity, 0, 0, "gaunt"], // clamped to 0
    [-3, 0, 5, "gaunt"],
    [99, 99, 99, "mended"],
    [undefined, undefined, undefined, "worn"],
    [{}, [], true, "worn"],
  ];
  it.each(cases)("(%s, %s, %s) is %s", (w, h, t, look) => {
    expect(() => characterLook(w, h, t)).not.toThrow();
    expect(characterLook(w, h, t)).toBe(look);
  });

  it("clamps per value before summing", () => {
    expect(lookScore(Infinity, -Infinity, 0)).toBe(10);
    expect(lookScore(100, 100, 100)).toBe(30);
    expect(lookScore(-5, -5, -5)).toBe(0);
    expect(lookScore(6.5, 0, 0)).toBe(7);
    expect(lookScore(NaN, NaN, NaN)).toBe(10);
  });
});

describe("AC 9: no second copy of story state", () => {
  it("exports only functions and frozen values", () => {
    for (const [name, value] of Object.entries(mod)) {
      if (typeof value === "function") continue;
      expect(Object.isFrozen(value), name).toBe(true);
    }
    expect(Object.isFrozen(LOOKS)).toBe(true);
    expect(Object.isFrozen(LOOK_THRESHOLDS)).toBe(true);
    expect(Object.isFrozen(LOOK_START)).toBe(true);
  });

  it("is deterministic: the same input twice gives the same result", () => {
    expect(characterLook(4, 4, 4)).toBe(characterLook(4, 4, 4));
    const ids = ["look_worn_body", "look_gaunt_body", "head"];
    expect(lookGroupVisibility(ids, "worn")).toEqual(lookGroupVisibility(ids, "worn"));
  });

  it("LOOK_START equals the ink VAR initial values in every language", () => {
    for (const lang of storyLanguages()) {
      const { story } = compileLanguage(lang);
      const runner = new StoryRunner(story?.ToJson() ?? "");
      expect(
        {
          warmth: runner.getVariable("warmth"),
          hope: runner.getVariable("hope"),
          trust: runner.getVariable("trust"),
        },
        lang,
      ).toEqual({ ...LOOK_START });
    }
    expect({ ...LOOK_START }).toEqual({ warmth: 3, hope: 2, trust: 5 });
  });
});

describe("AC 10: lookGroupVisibility", () => {
  const ids = [
    "body",
    "look_gaunt_body",
    "look_worn_body",
    "look_mended_body",
    "head",
    "look_worn_head",
    "look_gaunt_head",
    "look_mended_head",
    "eyes_open",
    "look_mended_accent",
  ];
  it.each(["gaunt", "worn", "mended"] as const)(
    "%s: shows its ids, hides the other two",
    (look) => {
      const { show, hide } = lookGroupVisibility(ids, look);
      expect(show).toEqual(ids.filter((i) => i.startsWith(`look_${look}_`)));
      expect(hide).toEqual(
        ids.filter((i) => i.startsWith("look_") && !i.startsWith(`look_${look}_`)),
      );
      expect(show.filter((i) => hide.includes(i))).toEqual([]);
      for (const i of ["body", "head", "eyes_open"]) {
        expect(show).not.toContain(i);
        expect(hide).not.toContain(i);
      }
    },
  );
  it("returns fresh arrays and handles an empty list", () => {
    const a = lookGroupVisibility(ids, "worn");
    const b = lookGroupVisibility(ids, "worn");
    expect(a).toEqual(b);
    expect(a.show).not.toBe(b.show);
    expect(a.hide).not.toBe(b.hide);
    expect(lookGroupVisibility([], "worn")).toEqual({ show: [], hide: [] });
  });
  it("does not match ids that merely contain look_", () => {
    const r = lookGroupVisibility(["xlook_worn_body", "look_wornbody", "look_worn_body"], "gaunt");
    expect(r.show).toEqual([]);
    expect(r.hide).toEqual(["look_worn_body"]);
  });
});

describe("AC 11: nothing is stored, the look is re-derived from restored variables", () => {
  it("a restored trigger state gives the same look", () => {
    const { story } = compileLanguage("en");
    const json = story?.ToJson() ?? "";
    const runner = new StoryRunner(json);
    let step = runner.next();
    for (let i = 0; i < 400 && !step.minigame; i++) {
      if (step.ended) break;
      if (step.choices.length > 0) runner.choose(0);
      step = runner.next();
    }
    expect(step.minigame, "a minigame trigger is reached").toBeTruthy();
    const read = (r: StoryRunner): Look3 => [
      r.getVariable("warmth"),
      r.getVariable("hope"),
      r.getVariable("trust"),
    ];
    const before = characterLook(...read(runner));
    const fresh = new StoryRunner(json);
    fresh.restore(runner.snapshot(), step.minigame as string);
    expect(characterLook(...read(fresh))).toBe(before);
    expect(read(fresh)).toEqual(read(runner));
  });
});

type Look3 = [unknown, unknown, unknown];
