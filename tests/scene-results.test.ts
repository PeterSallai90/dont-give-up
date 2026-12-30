import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BANDS } from "../src/story/bands";
import { HOPE_PREFIX, hopeGroups } from "./helpers/hope-details";
import { HOPE_BAND_NAMES, type HopeBand } from "./helpers/light";
import { patched, patchVariantModule, resultsModule } from "./helpers/results";
import { all, parseSvg, type El } from "./helpers/svg-art";

// #89 AC 1 and 13, the pure parts: mg_patch chooses the patch group (no canvas).

const SCENES = "src/assets/scenes";
const read = (file: string): string => readFileSync(`${SCENES}/${file}`, "utf8");
const cabin = read("cabin.svg");
const OTHERS = readdirSync(SCENES).filter((f) => f.endsWith(".svg") && f !== "cabin.svg");
const idOf = (e: El): string => e.attrs["id"] ?? "";

const OPEN_VALUES: unknown[] = ["", "Good", "excellent", " fair", 2, true, null, undefined];

/** The file with display="none" cut from the hope groups of the band and from one patch group. */
function expected(svg: string, band: HopeBand, patch: string | undefined): string {
  const hope = hopeGroups(svg).filter((g) =>
    band === "low"
      ? false
      : band === "bright"
        ? HOPE_PREFIX.test(idOf(g))
        : /_steady_/u.test(idOf(g)),
  );
  const patches = all(parseSvg(svg)).filter((e) => idOf(e) === "detail_patch_" + String(patch));
  return [...hope, ...patches]
    .sort((a, b) => b.start - a.start)
    .reduce((s, g) => {
      const tag = s.slice(g.start, g.openEnd).replace(/\s+display="none"/u, "");
      return s.slice(0, g.start) + tag + s.slice(g.openEnd);
    }, svg);
}

const shownPatches = (svg: string): string[] =>
  all(parseSvg(svg))
    .filter((e) => idOf(e).startsWith("detail_patch_") && e.attrs["display"] !== "none")
    .map(idOf);

describe("AC 1: sceneResults reads mg_patch and nothing else counts as a patch", () => {
  const readVar =
    (value: unknown) =>
    (name: string): unknown =>
      name === "mg_patch" ? value : name === "mg_fire" ? "" : "good";

  it.each(BANDS)("%s is the patch result", async (band) => {
    const { sceneResults } = await resultsModule();
    expect(sceneResults(readVar(band))).toEqual({ patch: band });
  });

  it.each(OPEN_VALUES)("%j gives no result", async (value) => {
    const { sceneResults } = await resultsModule();
    expect(sceneResults(readVar(value))).toBeUndefined();
  });
});

describe("AC 1: an open hole at every hope band while mg_patch is empty or unknown", () => {
  it.each(OPEN_VALUES)("%j: no patch group shows at low, steady and bright", async (value) => {
    const { sceneResults } = await resultsModule();
    const { variantOf, sceneVariant } = await patchVariantModule();
    const results = sceneResults(() => value);
    for (const band of HOPE_BAND_NAMES) {
      const v = variantOf("cabin.svg", band, results);
      const out = v === undefined ? cabin : sceneVariant(cabin, v);
      expect(out, band).toBe(expected(cabin, band, undefined));
      expect(shownPatches(out), band).toEqual([]);
      expect(out, band).toContain('id="wall_hole"');
    }
    expect(variantOf("cabin.svg", "low", results), "low is the file as authored").toBeUndefined();
  });
});

describe("AC 13: exactly the matching patch group shows, at every hope band", () => {
  const cases = BANDS.flatMap((patch) => HOPE_BAND_NAMES.map((hope) => [patch, hope] as const));

  it.each(cases)("%s patch at %s: one patch group, the hope groups of the band", async (p, b) => {
    const { sceneVariant } = await patchVariantModule();
    const out = sceneVariant(cabin, await patched("cabin.svg", b, p));
    expect(shownPatches(out)).toEqual(["detail_patch_" + p]);
    expect(out).toBe(expected(cabin, b, p));
  });

  it("the nine pictures are nine different variants (no cache key is shared)", async () => {
    const keys = await Promise.all(cases.map(([p, b]) => patched("cabin.svg", b, p)));
    expect(new Set(keys).size).toBe(9);
  });

  it.each(OTHERS)("only the cabin is affected: %s keeps its variant with a patch", async (file) => {
    const { variantOf } = await patchVariantModule();
    await patched("cabin.svg", "low", "good");
    for (const band of HOPE_BAND_NAMES)
      for (const patch of BANDS)
        expect(variantOf(file, band, { patch }), band + patch).toBe(variantOf(file, band));
  });
});
