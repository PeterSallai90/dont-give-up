import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BANDS, type Band } from "../src/story/bands";
import { fireGroups, FIRE_GROUPS } from "./helpers/fire";
import { HOPE_PREFIX, hopeGroups } from "./helpers/hope-details";
import { mod } from "./helpers/intro-api";
import { HOPE_BAND_NAMES, type HopeBand } from "./helpers/light";
import { patchVariantModule, resultsModule, type SceneResults } from "./helpers/results";
import { all, parseSvg, type El } from "./helpers/svg-art";

// #166 AC 1 and 8, the pure parts: mg_fire chooses the fire group (no canvas).
//
// The names the developer provides:
//   scene-results.ts: SceneResults { patch?, fire? }; sceneResults(read) reads mg_fire beside
//     mg_patch; sameResults(a?, b?): boolean
//   scene-variant.ts: RESULT_DETAIL_FILES (replaces PATCH_DETAIL_FILES); the keys
//     "<band>+fire_<b>", "<band>+patch_<p>" and "<band>+patch_<p>+fire_<b>"

const SCENES = "src/assets/scenes";
const read = (file: string): string => readFileSync(`${SCENES}/${file}`, "utf8");
const cabin = read("cabin.svg");
const OTHERS = readdirSync(SCENES).filter((f) => f.endsWith(".svg") && f !== "cabin.svg");
const idOf = (e: El): string => e.attrs["id"] ?? "";

const UNKNOWN: unknown[] = ["", "Good", "excellent", " fair", 2, true, null, undefined];
const VALUES = ["", ...BANDS] as const;

const reader =
  (vars: Record<string, unknown>) =>
  (name: string): unknown =>
    vars[name] ?? "";

const shownOf = (svg: string, prefix: string): string[] =>
  all(parseSvg(svg))
    .filter((e) => idOf(e).startsWith(prefix) && e.attrs["display"] !== "none")
    .map(idOf);

/** The file with display="none" cut from the hope groups of the band and from the named groups. */
function expected(svg: string, band: HopeBand, ids: readonly string[]): string {
  const hope = hopeGroups(svg).filter((g) =>
    band === "low"
      ? false
      : band === "bright"
        ? HOPE_PREFIX.test(idOf(g))
        : /_steady_/u.test(idOf(g)),
  );
  const named = all(parseSvg(svg)).filter((e) => ids.includes(idOf(e)));
  expect(named, ids.join(" ")).toHaveLength(ids.length);
  return [...hope, ...named]
    .sort((a, b) => b.start - a.start)
    .reduce((s, g) => {
      const tag = s.slice(g.start, g.openEnd).replace(/\s+display="none"/u, "");
      return s.slice(0, g.start) + tag + s.slice(g.openEnd);
    }, svg);
}

async function made(band: HopeBand, results: SceneResults | undefined): Promise<string> {
  const { variantOf, sceneVariant } = await patchVariantModule();
  const v = variantOf("cabin.svg", band, results);
  return v === undefined ? cabin : sceneVariant(cabin, v);
}

describe("AC 1: sceneResults reads mg_fire", () => {
  it.each(BANDS)("%s is the fire result, alone and beside a patch", async (band) => {
    const { sceneResults } = await resultsModule();
    expect(sceneResults(reader({ mg_fire: band }))).toEqual({ fire: band });
    for (const patch of BANDS)
      expect(sceneResults(reader({ mg_fire: band, mg_patch: patch }))).toEqual({
        fire: band,
        patch,
      });
  });

  it.each(UNKNOWN)("mg_fire %j is a cold stove", async (value) => {
    const { sceneResults } = await resultsModule();
    expect(sceneResults(reader({ mg_fire: value }))).toBeUndefined();
    expect(sceneResults(reader({ mg_fire: value, mg_patch: "good" }))).toEqual({ patch: "good" });
  });
});

describe("AC 1: the cold stove at every hope band while mg_fire is empty or unknown", () => {
  it.each(UNKNOWN)("%j: no fire group shows", async (value) => {
    const { sceneResults } = await resultsModule();
    const results = sceneResults(reader({ mg_fire: value }));
    for (const band of HOPE_BAND_NAMES) {
      const out = await made(band, results);
      expect(out, band).toBe(expected(cabin, band, []));
      expect(shownOf(out, "detail_fire_"), band).toEqual([]);
      expect(fireGroups(out), band).toHaveLength(3);
    }
    expect(await made("low", results), "low is the file as authored").toBe(cabin);
  });
});

describe("AC 8: every mg_fire x mg_patch x hope band", () => {
  const cases = VALUES.flatMap((fire) =>
    VALUES.flatMap((patch) => HOPE_BAND_NAMES.map((hope) => [fire, patch, hope] as const)),
  );

  it("is 48 pictures", () => expect(cases).toHaveLength(48));

  it.each(cases)("fire '%s', patch '%s', %s", async (fire, patch, band) => {
    const { sceneResults } = await resultsModule();
    const results = sceneResults(reader({ mg_fire: fire, mg_patch: patch }));
    const out = await made(band, results);
    const ids = [
      ...(fire ? ["detail_fire_" + fire] : []),
      ...(patch ? ["detail_patch_" + patch] : []),
    ];
    expect(shownOf(out, "detail_fire_")).toEqual(fire ? ["detail_fire_" + fire] : []);
    expect(shownOf(out, "detail_patch_")).toEqual(patch ? ["detail_patch_" + patch] : []);
    // Nothing else changes: the fire, the patch and the hope details leave each other alone.
    expect(out).toBe(expected(cabin, band, ids));
  });

  it("no two of the 48 share a key; only low without results has none", async () => {
    const { sceneResults } = await resultsModule();
    const { variantOf } = await patchVariantModule();
    const keys = cases.map(([fire, patch, band]) =>
      variantOf("cabin.svg", band, sceneResults(reader({ mg_fire: fire, mg_patch: patch }))),
    );
    expect(new Set(keys).size).toBe(48);
    expect(keys.filter((k) => k === undefined)).toHaveLength(1);
  });

  it.each<[HopeBand | undefined, SceneResults, string]>([
    ["low", { fire: "good" }, "low+fire_good"],
    [undefined, { fire: "poor" }, "low+fire_poor"],
    ["steady", { patch: "fair" }, "steady+patch_fair"],
    ["steady", { patch: "fair", fire: "good" }, "steady+patch_fair+fire_good"],
    ["bright", { fire: "fair" }, "bright+fire_fair"],
  ])("the key of %s %j is %s", async (band, results, key) => {
    const { variantOf } = await patchVariantModule();
    expect(variantOf("cabin.svg", band, results)).toBe(key);
  });

  it.each(OTHERS)("only the cabin is affected: %s keeps its variant with a fire", async (file) => {
    const { variantOf } = await patchVariantModule();
    expect(variantOf("cabin.svg", "low", { fire: "good" })).toBe("low+fire_good");
    for (const band of HOPE_BAND_NAMES)
      for (const fire of BANDS)
        expect(variantOf(file, band, { fire }), band + fire).toBe(variantOf(file, band));
  });

  it("RESULT_DETAIL_FILES is the cabin", async () => {
    const m = await mod<{ RESULT_DETAIL_FILES: ReadonlySet<string> }>("src/game/scene-variant.ts", [
      "RESULT_DETAIL_FILES",
    ]);
    expect([...m.RESULT_DETAIL_FILES]).toEqual(["cabin.svg"]);
  });

  it("only the cabin has fire groups, exactly poor, fair and good", () => {
    for (const file of ["cabin.svg", ...OTHERS]) {
      const ids = all(parseSvg(read(file)))
        .map(idOf)
        .filter((i) => i.startsWith("detail_fire_"));
      expect(ids, file).toEqual(file === "cabin.svg" ? [...FIRE_GROUPS] : []);
    }
  });
});

describe("AC 2 and 11: sameResults tells a changed fire from the same results", () => {
  const same = async (a?: SceneResults, b?: SceneResults): Promise<boolean> => {
    const m = await mod<{ sameResults(x?: SceneResults, y?: SceneResults): boolean }>(
      "src/game/scene-results.ts",
      ["sameResults"],
    );
    return m.sameResults(a, b);
  };
  const BOTH: { patch: Band; fire: Band } = { patch: "fair", fire: "good" };

  it.each<[string, SceneResults | undefined, SceneResults | undefined, boolean]>([
    ["nothing and nothing", undefined, undefined, true],
    ["the same fire", { fire: "good" }, { fire: "good" }, true],
    ["the same both", BOTH, { ...BOTH }, true],
    ["a first fire", undefined, { fire: "poor" }, false],
    ["a fire gone", { fire: "poor" }, undefined, false],
    ["another fire", { fire: "good" }, { fire: "fair" }, false],
    ["a fire beside the same patch", { patch: "fair" }, BOTH, false],
    ["another patch beside the same fire", BOTH, { ...BOTH, patch: "poor" }, false],
    ["a patch is not a fire", { patch: "good" }, { fire: "good" }, false],
  ])("%s", async (_, a, b, want) => {
    expect(await same(a, b)).toBe(want);
  });
});
