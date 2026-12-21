/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it } from "vitest";
import { CAST_FIGURES, type CastId } from "../src/game/cast-tag";
import { micro, shown } from "./helpers/figure-api";
import { mod } from "./helpers/intro-api";
import { figureRig, type RigOptions } from "./helpers/figure-rig";

// #108 AC 8 and 10: the label comes only from what FigureDisplay reports it draws (onShown), never
// from the tag. The chain is figures -> onShown -> castAltKey; each test changes the cast or fails
// a file and reads the sentence of the figures that are really on screen.

const ALL = new Set<CastId>(Object.keys(CAST_FIGURES) as CastId[]);
const key = (name: string): string => "scene.cast." + name;

async function label(opts: RigOptions = {}) {
  const { castAltKey } = await mod<{ castAltKey(files: readonly string[]): string | undefined }>(
    "src/game/cast-alt.ts",
    ["castAltKey"],
  );
  const r = await figureRig({ files: ALL, ...opts });
  return {
    r,
    /** Shows a cast and returns the sentence key that is read once it is on screen. */
    async show(scene: string, cast: CastId[], look: "worn" | "mended" = "worn") {
      r.d.want(scene, shown(cast, look), r.own(true));
      await r.land();
      r.clock.run(r.FADE * 2);
      return castAltKey(r.shownLog[r.shownLog.length - 1] ?? []);
    },
    now: () => castAltKey(r.shownLog[r.shownLog.length - 1] ?? []),
    castAltKey,
  };
}

describe("AC 8: the label is true for the cast on screen", () => {
  it.each([
    ["cabin", ["mira", "lili", "dani"], "trio"],
    ["cart_camp", ["mira", "lili_tag", "dani"], "trio"],
    ["cabin", ["family_huddle"], "huddle"],
    ["wood_path", ["family_walk"], "walk"],
    ["manor_gate", ["family_walk"], "walk"],
    ["cabin_loft", ["lili_reading"], "lili"],
    ["wood_clearing", ["mira_basket"], "mira"],
  ] as [string, CastId[], string][])("%s %j reads %s", async (scene, cast, name) => {
    const w = await label();
    expect(await w.show(scene, cast)).toBe(key(name));
  });

  it("changing the cast inside the scene changes the sentence", async () => {
    const w = await label();
    expect(await w.show("cabin", ["mira", "lili", "dani"])).toBe(key("trio"));
    expect(await w.show("cabin", ["family_huddle"])).toBe(key("huddle"));
    expect(await w.show("cabin", ["mira", "lili", "dani"], "mended")).toBe(key("trio"));
  });

  it("a pose file that fails reads the sentence of the standing figures drawn", async () => {
    for (const [scene, cast, fail, name] of [
      ["cabin", ["family_huddle"], "family_huddle", "trio"],
      ["wood_path", ["family_walk"], "family_walk", "trio"],
      ["cart_camp", ["mira", "lili_tag", "dani"], "lili_tag", "trio"],
      ["cabin_loft", ["lili_reading"], "lili_reading", "lili"],
    ] as [string, CastId[], CastId, string][]) {
      const w = await label({ fail: [fail] });
      expect(await w.show(scene, cast), fail).toBe(key(name));
    }
  });

  it("the basket file failing leaves Mira alone: only the place is read", async () => {
    const w = await label({ fail: ["mira_basket"] });
    expect(await w.show("wood_clearing", ["mira_basket"])).toBeUndefined();
  });

  it("the interim previews (a pose with no file) read the trio sentence", async () => {
    const files = new Set(ALL);
    files.delete("family_huddle");
    files.delete("family_walk");
    const w = await label({ files });
    expect(await w.show("cabin", ["family_huddle"])).toBe(key("trio"));
    expect(await w.show("manor_gate", ["family_walk"])).toBe(key("trio"));
  });

  it("all figures failing reads only the place", async () => {
    const w = await label({ fail: ["mira", "lili", "dani", "family_huddle", "family_walk"] });
    expect(await w.show("cabin", ["mira", "lili", "dani"])).toBeUndefined();
  });

  it("a round hides figures and sentence, its end brings both back", async () => {
    const w = await label();
    expect(await w.show("cabin", ["mira", "lili", "dani"])).toBe(key("trio"));
    w.r.d.cover(true);
    expect(w.now()).toBeUndefined();
    w.r.d.cover(false);
    w.r.clock.run(w.r.FADE * 2);
    expect(w.now()).toBe(key("trio"));
  });

  it("a scene without figures reads only the place", async () => {
    const w = await label();
    expect(await w.show("cabin", ["mira", "lili", "dani"])).toBe(key("trio"));
    w.r.d.want("wood_path", undefined, w.r.own(true));
    await micro();
    await w.r.land();
    w.r.clock.run(w.r.FADE * 2);
    expect(w.now()).toBeUndefined();
  });
});

describe("AC 10: Patch", () => {
  it("at the gate the label changes from walk to walk_patch when his line arrives", async () => {
    const w = await label();
    expect(await w.show("manor_gate", ["family_walk"])).toBe(key("walk"));
    expect(await w.show("manor_gate", ["family_walk", "dog"])).toBe(key("walk_patch"));
  });

  it.each([
    ["the standing trio", "cart_camp", ["mira", "lili", "dani", "dog"], "trio_patch"],
    ["the trio with the tag", "cart_camp", ["mira", "lili_tag", "dani", "dog"], "trio_patch"],
    ["the huddle in the night", "cabin", ["family_huddle", "dog_sleep"], "huddle_patch"],
    ["the walk at the gate", "manor_gate", ["family_walk", "dog"], "walk_patch"],
  ] as [string, string, CastId[], string][])("%s reads %s", async (_n, scene, cast, name) => {
    const w = await label();
    expect(await w.show(scene, cast)).toBe(key(name));
  });

  it("only dog.svg fails: the sentence of the family without him", async () => {
    const trio = await label({ fail: ["dog"] });
    expect(await trio.show("cart_camp", ["mira", "lili", "dani", "dog"])).toBe(key("trio"));
    const walk = await label({ fail: ["dog"] });
    expect(await walk.show("manor_gate", ["family_walk", "dog"])).toBe(key("walk"));
  });

  it("only dog_sleep.svg fails: the huddle sentence", async () => {
    const w = await label({ fail: ["dog_sleep"] });
    expect(await w.show("cabin", ["family_huddle", "dog_sleep"])).toBe(key("huddle"));
  });

  it("the huddle file fails while dog_sleep loads: the trio sentence", async () => {
    const w = await label({ fail: ["family_huddle"] });
    expect(await w.show("cabin", ["family_huddle", "dog_sleep"])).toBe(key("trio"));
  });

  it("the walk file fails at the gate with Patch: the trio_patch sentence", async () => {
    const w = await label({ fail: ["family_walk"] });
    expect(await w.show("manor_gate", ["family_walk", "dog"])).toBe(key("trio_patch"));
  });

  it("no Patch sentence is read when he is not in the cast", async () => {
    const w = await label();
    for (const [scene, cast] of [
      ["cabin", ["mira", "lili", "dani"]],
      ["manor_gate", ["family_walk"]],
      ["cabin", ["family_huddle"]],
    ] as [string, CastId[]][]) {
      expect(await w.show(scene, cast)).not.toMatch(/_patch$/u);
    }
  });
});
