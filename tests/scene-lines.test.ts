import { describe, expect, it } from "vitest";
import { lastScene, sceneOf, scenesForShownLines } from "../src/game/scene-tag";
import type { StoryLine } from "../src/story/advance";

// #18 AC 1, 17, 18: the scene of each shown line (pure). Fails until scenesForShownLines exists.

const L = (text: string, ...tags: string[]): StoryLine => ({ text, tags });
const scenes = (lines: StoryLine[], carry?: string): (string | undefined)[] =>
  scenesForShownLines(lines, carry).shown.map((s) => s.scene);

describe("sceneOf", () => {
  it("is the id of the last scene tag on one line, or undefined", () => {
    expect(sceneOf(["scene: cabin"])).toBe("cabin");
    expect(sceneOf(["pov: mira", "scene: a", "scene: b"])).toBe("b");
    expect(sceneOf(["pov: mira"])).toBeUndefined();
    expect(sceneOf([])).toBeUndefined();
  });
});

describe("AC 1 and 17: the scene follows the line being shown", () => {
  it("one tag on the first line covers the following lines", () => {
    expect(scenes([L("A", "scene: wood_path"), L("B"), L("C")])).toEqual([
      "wood_path",
      "wood_path",
      "wood_path",
    ]);
  });

  it("two tags in a step: the first scene shows first, the second never earlier than its line", () => {
    const r = scenes([L("A", "scene: wood_path"), L("B"), L("C", "scene: manor_gate"), L("D")]);
    expect(r).toEqual(["wood_path", "wood_path", "manor_gate", "manor_gate"]);
  });

  it("the shown lines keep their text and tags", () => {
    const { shown } = scenesForShownLines([L("A", "scene: x", "pov: mira")], undefined);
    expect(shown).toHaveLength(1);
    expect(shown[0]?.text).toBe("A");
    expect(shown[0]?.tags).toEqual(["scene: x", "pov: mira"]);
  });

  it("no tag carries the scene of the previous step (the carry)", () => {
    expect(scenes([L("A"), L("B")], "cabin")).toEqual(["cabin", "cabin"]);
  });

  it("no tag and no carry is undefined", () => {
    expect(scenes([L("A")], undefined)).toEqual([undefined]);
  });

  it("an own tag beats the carry", () => {
    expect(scenes([L("A", "scene: loft"), L("B")], "cabin")).toEqual(["loft", "loft"]);
  });
});

describe("AC 18: a tag on an empty-text line", () => {
  it("applies from the next shown line, and empty lines are not shown", () => {
    const r = scenesForShownLines([L("A", "scene: a"), L("", "scene: b"), L("B")], undefined);
    expect(r.shown.map((s) => s.text)).toEqual(["A", "B"]);
    expect(r.shown.map((s) => s.scene)).toEqual(["a", "b"]);
  });

  it("a tag on the last empty line applies to the end, not to a shown line", () => {
    const r = scenesForShownLines([L("A", "scene: a"), L("", "scene: b")], undefined);
    expect(r.shown.map((s) => s.scene)).toEqual(["a"]);
    expect(r.end).toBe("b");
  });
});

describe("the end scene (choice, trigger, end screen)", () => {
  it("is the last tag of the whole step", () => {
    const r = scenesForShownLines([L("A", "scene: a"), L("B", "scene: b"), L("C")], "z");
    expect(r.end).toBe("b");
  });

  it("is the carry when the step has no tag", () => {
    expect(scenesForShownLines([L("A")], "cabin").end).toBe("cabin");
    expect(scenesForShownLines([L("A")], undefined).end).toBeUndefined();
  });

  it("AC 19: equals lastScene(lines) when the step has a tag (what the save header gets)", () => {
    const lines = [L("A", "scene: a"), L("", "scene: b"), L("C")];
    expect(scenesForShownLines(lines, "z").end).toBe(lastScene(lines));
  });
});
