import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mod, rel } from "./helpers/intro-api";

// #108 AC 8 and 10, technical plan section 4: castAltKey(files) in src/game/cast-alt.ts maps the
// exact set of figure files on screen to the sentence that is true for that picture, or to nothing
// (then only the place is read). Pure logic; the order of the files does not matter.

type Key = string | undefined;
interface Api {
  castAltKey(files: readonly string[]): Key;
}
const api = (): Promise<Api> => mod<Api>("src/game/cast-alt.ts", ["castAltKey"]);
const K = (name: string): string => "scene.cast." + name;

const TABLE: [string, string[], string][] = [
  ["the standing trio", ["mira", "lili", "dani"], "trio"],
  ["the trio, any order", ["dani", "mira", "lili"], "trio"],
  ["the trio with Lili at the luggage tag", ["mira", "lili_tag", "dani"], "trio"],
  ["the trio and the sitting Patch", ["mira", "lili", "dani", "dog"], "trio_patch"],
  ["the trio with the tag and Patch", ["mira", "lili_tag", "dani", "dog"], "trio_patch"],
  ["the walk", ["family_walk"], "walk"],
  ["the walk and Patch at the gate", ["family_walk", "dog"], "walk_patch"],
  ["the huddle", ["family_huddle"], "huddle"],
  ["the huddle and the sleeping Patch", ["family_huddle", "dog_sleep"], "huddle_patch"],
  ["Lili standing", ["lili"], "lili"],
  ["Lili kneeling with the book", ["lili_reading"], "lili"],
  ["Mira with the basket", ["mira_basket"], "mira"],
  // AC 10, the BA decision of 2026-12-21: no Patch sentence unless it is true for the picture.
  [
    "the huddle file failed, the sleeping Patch loads",
    ["mira", "lili", "dani", "dog_sleep"],
    "trio",
  ],
  [
    "the walk file failed at the gate, the sitting Patch loads",
    ["mira", "lili", "dani", "dog"],
    "trio_patch",
  ],
  ["only dog_sleep failed", ["family_huddle"], "huddle"],
  ["the walk with the sleeping Patch (no sentence is true)", ["family_walk", "dog_sleep"], "walk"],
  ["the huddle with the sitting Patch (no sentence is true)", ["family_huddle", "dog"], "huddle"],
];

describe("AC 8 and 10: the sentence of the figures actually drawn", () => {
  it.each(TABLE)("%s", async (_name, files, name) => {
    const { castAltKey } = await api();
    expect(castAltKey(files)).toBe(K(name));
  });

  it.each([
    ["nobody", []],
    ["Mira alone (the basket file failed in the clearing)", ["mira"]],
    ["two of the trio", ["mira", "lili"]],
    ["two of the trio and Patch", ["mira", "dani", "dog"]],
    ["Patch alone, sitting", ["dog"]],
    ["Patch alone, sleeping", ["dog_sleep"]],
    ["Dani alone", ["dani"]],
  ])("%s: no sentence, only the place is read", async (_name, files) => {
    const { castAltKey } = await api();
    expect(castAltKey(files)).toBeUndefined();
  });

  it("does not change its input and gives the same answer twice", async () => {
    const { castAltKey } = await api();
    const files = ["dog", "dani", "lili", "mira"];
    const copy = [...files];
    expect(castAltKey(files)).toBe(K("trio_patch"));
    expect(castAltKey(files)).toBe(K("trio_patch"));
    expect(files).toEqual(copy);
  });
});

describe("AC 10: family_walk with dog is only at the gate (walk_patch says so)", () => {
  for (const lang of ["en", "hu"]) {
    it(lang + ": every cast tag with family_walk and dog follows the scene tag manor_gate", () => {
      const text = readFileSync(rel("story/" + lang + "/main.ink"), "utf8").split("\n");
      const rows = text.flatMap((l, i) =>
        /cast:\s*family_walk[^#\n]*\bdog\b/u.test(l) ? [i] : [],
      );
      expect(rows.length).toBeGreaterThan(0);
      for (const i of rows) {
        let scene: string | undefined;
        for (let j = i; j >= 0 && scene === undefined; j--) {
          scene = /#\s*scene:\s*([a-z_]+)/u.exec(text[j] as string)?.[1];
        }
        expect(scene, "line " + (i + 1)).toBe("manor_gate");
      }
    });
  }
});
