import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chainAt, splitSvg, TWO_PART_FILES } from "../src/game/svg-parts";
import fixture from "./fixtures/detail-ids.json";
import { HOPE_PREFIX, hopeGroups } from "./helpers/hope-details";
import { variantModule, type HopeBand } from "./helpers/light";
import { all, byId, idsOf, parseSvg, type El } from "./helpers/svg-art";

// #76 AC 22, 23 and 28: sceneVariant on the file text (no canvas). The showHopeDetails tests of
// #75 moved here: the game function replaces the tool function.

const SCENES = "src/assets/scenes";
const read = (name: string): string => readFileSync(`${SCENES}/${name}.svg`, "utf8");
const TABLE: Record<string, string[]> = fixture.hopeDetails;
const FILES = Object.keys(TABLE);
const NO_DETAILS = ["wood_road", "default"];
const BANDS: HopeBand[] = ["low", "steady", "bright"];
const idOf = (e: El): string => e.attrs["id"] ?? "";
const shownIn: Record<HopeBand, RegExp> = {
  low: /(?!)/u,
  steady: /^detail_steady_/u,
  bright: HOPE_PREFIX,
};
/** The file with display="none" cut from exactly the groups of the band. */
const expected = (svg: string, band: HopeBand): string =>
  hopeGroups(svg)
    .filter((g) => shownIn[band].test(idOf(g)))
    .sort((a, b) => b.start - a.start)
    .reduce((s, g) => {
      const tag = s.slice(g.start, g.openEnd).replace(/\s+display="none"/u, "");
      return s.slice(0, g.start) + tag + s.slice(g.openEnd);
    }, svg);

const sample =
  '<svg viewBox="0 0 1 1"><g id="details">' +
  '<g id="detail_steady_a" display="none"><rect/></g>' +
  '<g id="detail_bright_b" display="none"><rect/></g>' +
  '<g id="detail_patch_poor" display="none"><rect/></g>' +
  '<g id="other_steady_x" display="none"><rect/></g>' +
  '<g id="detailsteady" display="none"><rect/></g>' +
  '</g><g id="mg" display="none"><rect/></g></svg>';
const open = (id: string): string => `<g id="${id}" display="none">`;
const shown = (id: string): string => `<g id="${id}">`;

describe("AC 22: sceneVariant removes display none from the groups of the band only", () => {
  it("low is the file as authored", async () => {
    const { sceneVariant } = await variantModule();
    expect(sceneVariant(sample, "low")).toBe(sample);
  });

  it("steady shows only the steady groups", async () => {
    const { sceneVariant } = await variantModule();
    expect(sceneVariant(sample, "steady")).toBe(
      sample.replace(open("detail_steady_a"), shown("detail_steady_a")),
    );
  });

  it("bright shows steady and bright, never patch or other groups (also AC 23, 33)", async () => {
    const { sceneVariant } = await variantModule();
    expect(sceneVariant(sample, "bright")).toBe(
      sample
        .replace(open("detail_steady_a"), shown("detail_steady_a"))
        .replace(open("detail_bright_b"), shown("detail_bright_b")),
    );
  });

  it.each(FILES)("%s: only display is removed, from exactly the ids of the band", async (file) => {
    const s = read(file);
    const { sceneVariant } = await variantModule();
    for (const band of BANDS) expect(sceneVariant(s, band), band).toBe(expected(s, band));
    const count = (band: HopeBand): number =>
      hopeGroups(sceneVariant(s, band)).filter((g) => g.attrs["display"] === undefined).length;
    expect(count("low")).toBe(0);
    expect(count("steady")).toBeGreaterThan(0);
    expect(count("bright")).toBeGreaterThan(count("steady"));
    expect(count("bright")).toBe((TABLE[file] as string[]).length);
  });

  it.each(NO_DETAILS)("%s has no groups, so it comes back unchanged", async (name) => {
    const s = read(name);
    const { sceneVariant } = await variantModule();
    for (const band of BANDS) expect(sceneVariant(s, band), band).toBe(s);
  });

  it("AC 23: an old file without one group comes out without it and with no error", async () => {
    const s = read("cabin_loft");
    const g = hopeGroups(s)[0] as El;
    const old = s.slice(0, g.start) + s.slice(g.end);
    const { sceneVariant } = await variantModule();
    for (const band of BANDS) expect(sceneVariant(old, band)).toBe(expected(old, band));
    expect(sceneVariant("", "bright")).toBe("");
  });
});

describe("AC 22: the files with details and the variant of each band", () => {
  it("HOPE_DETAIL_FILES is exactly the files that have hope groups", async () => {
    const { HOPE_DETAIL_FILES } = await variantModule();
    const list =
      HOPE_DETAIL_FILES instanceof Map
        ? [...HOPE_DETAIL_FILES.keys()]
        : [...(HOPE_DETAIL_FILES as Iterable<string>)];
    expect([...list].sort()).toEqual(FILES.map((f) => f + ".svg").sort());
  });

  it.each(FILES)("%s: variantOf gives steady and bright, nothing for low", async (file) => {
    const { variantOf } = await variantModule();
    expect(variantOf(file + ".svg", "low")).toBeUndefined();
    expect(variantOf(file + ".svg", undefined)).toBeUndefined();
    expect(variantOf(file + ".svg", "steady")).toBe("steady");
    expect(variantOf(file + ".svg", "bright")).toBe("bright");
  });

  it.each(NO_DETAILS)("%s has one picture for every band", async (name) => {
    const { variantOf } = await variantModule();
    for (const band of BANDS) expect(variantOf(name + ".svg", band)).toBeUndefined();
  });
});

describe("AC 22: every wood_path variant still loads in two parts", () => {
  it.each(BANDS)("%s: two parts, every shown detail in exactly one", async (band) => {
    const { sceneVariant } = await variantModule();
    const cut = TWO_PART_FILES.get("wood_path.svg");
    if (!cut) throw new Error("wood_path is not on the two part list");
    const svg = sceneVariant(read("wood_path"), band);
    expect(chainAt(svg, cut.before)).not.toBeNull();
    const parts = splitSvg(svg, cut);
    expect(parts).toHaveLength(2);
    for (const id of TABLE["wood_path"] as string[]) {
      const inParts = parts.filter((p) => idsOf(parseSvg(p)).includes(id));
      expect(inParts, id).toHaveLength(1);
    }
  });
});

describe("AC 28: the contract between the files and the code", () => {
  const children = (file: string): El[] => (byId(parseSvg(read(file)), "details") as El).children;

  it.each(FILES)("%s: every child of details is a hidden steady, bright or patch group", (file) => {
    expect((byId(parseSvg(read(file)), "details") as El).attrs["display"]).toBeUndefined();
    for (const c of children(file).filter((e) => e.name !== "defs")) {
      // #166: the three fire groups, in the cabin only.
      const fire = file === "cabin" && /^detail_fire_(poor|fair|good)$/u.test(idOf(c));
      if (!fire) expect(idOf(c)).toMatch(/^detail_(steady|bright|patch)_[a-z0-9_]+$/u);
      expect(c.attrs["display"], idOf(c)).toBe("none");
    }
  });

  it("only the cabin has patch groups, exactly poor, fair and good", () => {
    for (const file of FILES) {
      const patches = all(parseSvg(read(file)))
        .map(idOf)
        .filter((i) => i.startsWith("detail_patch_"));
      expect(patches.sort(), file).toEqual(
        file === "cabin" ? ["detail_patch_fair", "detail_patch_good", "detail_patch_poor"] : [],
      );
    }
  });

  it("no band touches a patch group of the cabin", async () => {
    const { sceneVariant } = await variantModule();
    for (const band of BANDS) {
      const out = sceneVariant(read("cabin"), band);
      const hidden = all(parseSvg(out)).filter(
        (e) => idOf(e).startsWith("detail_patch_") && e.attrs["display"] === "none",
      );
      expect(hidden, band).toHaveLength(3);
    }
  });
});
