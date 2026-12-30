import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractHexes } from "../tools/art/lib";
import { allowedHexes } from "../tools/art/palette";
import fixture from "./fixtures/detail-ids.json";
import { withoutFire } from "./helpers/fire";
import { HOPE_PREFIX, hopeGroups, withoutHope } from "./helpers/hope-details";
import { all, byId, idsOf, inner, parseSvg, type El } from "./helpers/svg-art";

// #75: the hope detail groups. Reads the real files; no canvas. The id table of the issue body is
// tests/fixtures/detail-ids.json; game code has no such table (the id prefix is the contract).
// The sceneVariant tests (#76, which replaced showHopeDetails) are in scene-variant.test.ts.
// AC 6 (placement) is in hope-details-placement.test.ts. The painted pixels of AC 5 and the renders
// of AC 9 are tool checks, not Vitest.

const SCENES = "src/assets/scenes";
const read = (name: string): string => readFileSync(`${SCENES}/${name}.svg`, "utf8");
const TABLE: Record<string, string[]> = fixture.hopeDetails;
const BASE_IDS: Record<string, string[]> = fixture.baseIds;
const FILES = Object.keys(TABLE);
const NO_DETAILS = ["wood_road", "default", "cart"];
const readAny = (name: string): string =>
  name === "cart" ? readFileSync("src/assets/props/cart.svg", "utf8") : read(name);

const idOf = (e: El): string => e.attrs["id"] ?? "";
const hopeIds = (svg: string): string[] => idsOf(parseSvg(svg)).filter((i) => HOPE_PREFIX.test(i));
const detailsOf = (svg: string): El => byId(parseSvg(svg), "details") as El;
const group = (svg: string, id: string): El => {
  const g = hopeGroups(svg).find((e) => idOf(e) === id);
  expect(g, id + " is a direct child of details").toBeTruthy();
  return g as El;
};

const CASES = FILES.flatMap((file) => (TABLE[file] as string[]).map((id) => [file, id] as const));

describe("AC 1: the id table, checked both ways", () => {
  it("has fourteen groups in six places, sixteen in seven files", () => {
    expect(FILES).toHaveLength(7);
    expect(CASES).toHaveLength(16);
    expect(TABLE["manor_gate.hu"]).toEqual(TABLE["manor_gate"]);
  });

  it.each(FILES)("%s has 2 to 4 hope groups with exactly the ids of the table", (file) => {
    const ids = hopeIds(read(file));
    expect([...ids].sort()).toEqual([...(TABLE[file] as string[])].sort());
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.length).toBeLessThanOrEqual(4);
  });

  it.each(FILES)("%s has every hope group as a direct child of details", (file) => {
    const direct = hopeGroups(read(file)).map(idOf);
    expect([...direct].sort()).toEqual([...(TABLE[file] as string[])].sort());
    expect(hopeIds(read(file))).toEqual(direct);
  });

  it.each(FILES)("%s: details carries no display, visibility or opacity", (file) => {
    const d = detailsOf(read(file));
    for (const a of ["display", "visibility", "opacity", "style", "transform"]) {
      expect(d.attrs[a], a).toBeUndefined();
    }
  });

  it("no scene file outside the table has a hope detail", () => {
    const others = readdirSync(SCENES)
      .filter((f) => f.endsWith(".svg"))
      .map((f) => f.slice(0, -4))
      .filter((n) => !FILES.includes(n));
    for (const n of others) expect(hopeIds(read(n)), n).toEqual([]);
  });

  it("the two gate files have the same details, byte for byte", () => {
    const a = read("manor_gate");
    const b = read("manor_gate.hu");
    const markup = (s: string): string => inner(s, detailsOf(s));
    expect(hopeGroups(a).length).toBeGreaterThan(0);
    expect(markup(b)).toBe(markup(a));
  });
});

describe.each(CASES)("AC 1 and 9: %s %s is hidden as authored", (file, id) => {
  it('carries display="none" itself and no other hiding or transform', () => {
    const g = group(read(file), id);
    expect(g.name).toBe("g");
    expect(g.attrs["display"]).toBe("none");
    for (const a of ["visibility", "opacity", "style", "transform"]) {
      expect(g.attrs[a], a).toBeUndefined();
    }
  });

  it("has nothing inside that would keep it hidden or move it once display is removed", () => {
    const g = group(read(file), id);
    const bad = all(g)
      .slice(1)
      .filter(
        (e) =>
          ["display", "visibility", "style", "transform"].some((a) => e.attrs[a] !== undefined) ||
          ["opacity", "fill-opacity"].some((a) => Number(e.attrs[a] ?? 1) === 0),
      );
    expect(bad.map((e) => idOf(e) || e.name)).toEqual([]);
  });

  it("draws a shape, with absolute path commands only", () => {
    const g = group(read(file), id);
    const shapes = all(g).filter((e) => /^(path|rect|circle|ellipse)$/.test(e.name));
    expect(shapes.length).toBeGreaterThan(0);
    for (const e of shapes) expect(e.attrs["d"] ?? "").not.toMatch(/[mlhvcsqta]/);
  });

  it("uses details-scope colours only, never #000000 (AC 11)", () => {
    const s = read(file);
    const hexes = extractHexes(inner(s, group(s, id)));
    const allowed = new Set([...allowedHexes("details")].map((h) => h.toUpperCase()));
    expect(hexes.length).toBeGreaterThan(0);
    expect(hexes).not.toContain("#000000");
    expect(hexes.filter((h) => !allowed.has(h.toUpperCase()))).toEqual([]);
  });

  it("finds every url(#...) inside itself or in the top defs, with no detail_ def id", () => {
    const s = read(file);
    const g = group(s, id);
    const top = parseSvg(s).children.filter((c) => c.name === "defs");
    const own = all(g).filter((e) => e.name === "defs");
    const defined = new Set([...top, ...own].flatMap((d) => idsOf(d)));
    const refs = [...inner(s, g).matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1] as string);
    expect(refs.filter((r) => !defined.has(r))).toEqual([]);
    expect(own.flatMap((d) => idsOf(d)).filter((i) => i.startsWith("detail_"))).toEqual([]);
  });
});

// Technical plan, data contract: the details are painted above the light layer, so in the cabin
// each one ends with its own shade copy, like the patches of #81.
describe.each(TABLE["cabin"] as string[])("Plan: cabin %s is shaded", (id) => {
  it("ends with a shade copy filled with ceiling_dark_fill", () => {
    const drawn = group(read("cabin"), id).children.filter((c) => c.name !== "defs");
    expect(drawn.at(-1)?.attrs["fill"]).toBe("url(#ceiling_dark_fill)");
  });
});

describe.each(NO_DETAILS)("AC 2: %s has no detail group", (name) => {
  it("has no id that starts with detail_", () => {
    expect(idsOf(parseSvg(readAny(name))).filter((i) => i.startsWith("detail_"))).toEqual([]);
  });
});

describe.each(FILES)("AC 3: %s outside the hope details", (file) => {
  it("keeps the ids of the base picture of develop, in order", () => {
    const bare = withoutHope(read(file));
    const root = parseSvg(bare);
    const details = new Set(all(byId(root, "details") as El));
    const ids = all(root)
      .filter((e) => !details.has(e))
      .map(idOf)
      .filter(Boolean);
    expect(ids).toEqual(BASE_IDS[file]);
    expect(root.attrs["viewBox"]).toBe("0 0 1600 1200");
  });
});

// AC 4 is the id table above (AC 1). AC 5 and 8 by id; the look is the owner's.
const FORBIDDEN = new RegExp(
  "lit|window|smoke|chimney|fire|flame|glow|lamp|lantern|candle|squirrel|eye|face|person|" +
    "figure|dog|wolf|horse|roof|gate_open",
);

describe("AC 5 and 8: nothing lit, open, living with eyes or person-like inside details", () => {
  it.each(FILES)("%s has no forbidden id inside details, at any depth", (file) => {
    // #166: the lit stove. Only the three fire groups of the cabin are left out of this rule.
    const inside = all(detailsOf(withoutFire(file, read(file))))
      .slice(1)
      .map(idOf)
      .filter(Boolean);
    expect(inside.filter((i) => FORBIDDEN.test(i))).toEqual([]);
  });
});
