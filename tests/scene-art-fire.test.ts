import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FIGURE_BOXES,
  PLACEMENTS,
  type Box as Sheet,
  type Placement,
} from "../src/game/figure-placement";
import { coverFit } from "../src/game/scene-fit";
import { BANDS, type Band } from "../src/story/bands";
import { showGroups } from "../tools/art/cabin-draft";
import { drawnOverlapShare, groupBox, type Box } from "../tools/art/lib";
import { FIRE_GROUPS } from "./helpers/fire";
import { HOPE_BAND_NAMES, type HopeBand } from "./helpers/light";
import { patchVariantModule } from "./helpers/results";
import { all, byId, inner, parseSvg, type El } from "./helpers/svg-art";

// #166 AC 9, 10, 12 and 14 on the approved art (technical plan section 2, amendment 1 sections 2
// to 4). The shapes are read from cabin.svg; the pictures of AC 14 are made by the game.

const svg = readFileSync("src/assets/scenes/cabin.svg", "utf8");
const root = parseSvg(svg);
/** Every fire group shown, to measure it. */
const shown = showGroups(svg, FIRE_GROUPS);
const idOf = (e: El): string => e.attrs["id"] ?? "";
const boxOf = (id: string, from = shown): Box => {
  const b = groupBox(from, id);
  if (!b) throw new Error("nothing drawn for " + id);
  return b;
};

/** The fire box of AC 9, board px. */
const FIRE_BOX: Box = { x0: 576, y0: 540, x1: 660, y1: 700 };
/** Where a whole fire group may lie (plan section 2). */
const GROUP_LIMIT: Box = { x0: 546, y0: 420, x1: 714, y1: 735 };
const within = (a: Box, limit: Box): void => {
  expect(a.x0, "x0").toBeGreaterThanOrEqual(limit.x0);
  expect(a.y0, "y0").toBeGreaterThanOrEqual(limit.y0);
  expect(a.x1, "x1").toBeLessThanOrEqual(limit.x1);
  expect(a.y1, "y1").toBeLessThanOrEqual(limit.y1);
};

const group = (band: Band): El => byId(root, "detail_fire_" + band) as El;
/** The named flame and ember shapes of a band. */
const fireIds = (band: Band): string[] =>
  all(group(band))
    .map(idOf)
    .filter((i) => new RegExp("^fire_" + band + "_(flame|embers)").test(i));
const unionOf = (boxes: Box[]): Box => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});
const fireOfBand = (band: Band): Box => unionOf(fireIds(band).map((i) => boxOf(i)));

function figureBoxes(): (Box & { id: string })[] {
  return Object.entries(PLACEMENTS["cabin"] as Record<string, Placement>).map(([id, at]) => {
    const b = FIGURE_BOXES[id as keyof typeof FIGURE_BOXES] as Sheet;
    const s = at.flip ? -at.scale : at.scale;
    const x = [at.x + (b.x - 800) * s, at.x + (b.x + b.w - 800) * s];
    const y = [at.y + (b.y - 800) * at.scale, at.y + (b.y + b.h - 800) * at.scale];
    return { id, x0: Math.min(...x), x1: Math.max(...x), y0: y[0] as number, y1: y[1] as number };
  });
}

describe("AC 9: flame and embers are named and lie in the fire box", () => {
  it("poor has embers and no flame; fair and good have a flame", () => {
    expect(fireIds("poor")).toContain("fire_poor_embers");
    expect(fireIds("poor").filter((i) => i.includes("_flame"))).toEqual([]);
    for (const band of ["fair", "good"] as const)
      expect(fireIds(band), band).toContain("fire_" + band + "_flame");
  });

  it.each(BANDS)("%s: inside board x 576 to 660, y 540 to 700, strokes included", (band) => {
    for (const id of fireIds(band)) within(boxOf(id), FIRE_BOX);
  });

  it.each(BANDS)("%s: no warm fire colour outside the named shapes", (band) => {
    const named = new Set(fireIds(band).flatMap((i) => all(byId(root, i) as El)));
    const stray = all(group(band)).filter(
      (e) => !named.has(e) && /^#(F77F00|FFD166|D62828)$/iu.test(e.attrs["fill"] ?? ""),
    );
    expect(stray.map((e) => idOf(e) || e.name)).toEqual([]);
  });

  it.each([
    [640, 360],
    [1280, 720],
    [360, 640],
    [390, 844],
  ])("the fire box is inside the crop at %d x %d", (w, h) => {
    const v = coverFit(w, h).visible;
    within(FIRE_BOX, { x0: v.x, y0: v.y, x1: v.x + v.w, y1: v.y + v.h });
  });

  it("no figure placement box of the cabin overlaps the fire box", () => {
    const figures = figureBoxes();
    for (const id of ["mira", "lili", "dani", "family_huddle", "dog", "dog_sleep"])
      expect(
        figures.map((f) => f.id),
        id,
      ).toContain(id);
    for (const f of figures)
      expect(
        FIRE_BOX.x1 <= f.x0 || FIRE_BOX.x0 >= f.x1 || FIRE_BOX.y1 <= f.y0 || FIRE_BOX.y0 >= f.y1,
        f.id,
      ).toBe(true);
  });
});

interface Row {
  scene: string;
  kind: string;
  window: string;
  box: [number, number, number, number];
}
const snapshot = JSON.parse(readFileSync("tools/art/glass-snapshot.json", "utf8")) as {
  rows: Row[];
};

describe("AC 9 and 12: the stove and the fire stay clear of the story line boxes", () => {
  it.each(["stove", ...FIRE_GROUPS])(
    "%s is above the box of a story line in every window",
    (id) => {
      const rows = snapshot.rows.filter((r) => r.scene === "cabin" && r.kind === "line");
      expect(rows.map((r) => r.window)).toContain("640x360");
      for (const r of rows) {
        const [w, h] = r.window.split("x").map(Number) as [number, number];
        const fit = coverFit(w, h);
        expect(fit.y + boxOf(id).y1 * fit.scale, r.window).toBeLessThanOrEqual(r.box[1]);
      }
    },
  );

  it("the stove ends at board y 735 or higher up", () => {
    expect(boxOf("stove").y1).toBeLessThanOrEqual(735);
  });

  it.each(FIRE_GROUPS)(
    "%s: flame, smoke, glow and soot stay in x 546 to 714, y 420 to 735",
    (id) => {
      within(boxOf(id), GROUP_LIMIT);
    },
  );
});

describe("AC 10: the four states differ by the shape and size of the fire", () => {
  const height = (b: Box): number => b.y1 - b.y0;
  const width = (b: Box): number => b.x1 - b.x0;

  it("poor: low, separate embers, at most 25 board px high", () => {
    expect(height(fireOfBand("poor"))).toBeLessThanOrEqual(25);
    expect(height(fireOfBand("poor"))).toBeGreaterThan(0);
  });

  it("fair: one small flame, 55 to 75 high and narrower than the good one", () => {
    expect(height(fireOfBand("fair"))).toBeGreaterThanOrEqual(55);
    expect(height(fireOfBand("fair"))).toBeLessThanOrEqual(75);
    expect(width(fireOfBand("fair"))).toBeLessThanOrEqual(width(fireOfBand("good")) - 20);
  });

  it("good: at least 130 high and at least 75 wide", () => {
    expect(height(fireOfBand("good"))).toBeGreaterThanOrEqual(130);
    expect(width(fireOfBand("good"))).toBeGreaterThanOrEqual(75);
  });

  it("the cold stove has no flame and no ember", () => {
    const stove = byId(root, "stove") as El;
    expect(
      all(stove)
        .map(idOf)
        .filter((i) => /flame|embers/.test(i)),
    ).toEqual([]);
    expect(inner(svg, stove)).not.toMatch(/#(F77F00|FFD166|D62828)/iu);
  });
});

// ---- AC 14: one door ----

const DOOR = {
  cx: "622",
  cy: "644",
  r: "50",
  fill: "none",
  stroke: "#66717F",
  "stroke-width": "8",
};
const attrsOf = (e: El): Record<string, string> => {
  const rest = { ...e.attrs };
  delete rest["id"];
  return rest;
};

/** The elements that are drawn, with their ancestors: display="none" hides a whole branch. */
function visible(el: El, above: El[] = []): { el: El; above: El[] }[] {
  if (el.attrs["display"] === "none" || el.name === "defs") return [];
  return [{ el, above }, ...el.children.flatMap((c) => visible(c, [...above, el]))];
}

/** The picture the game makes for a fire state at a hope band. */
async function made(fire: Band | undefined, band: HopeBand): Promise<string> {
  const { variantOf, sceneVariant } = await patchVariantModule();
  const v = variantOf("cabin.svg", band, fire ? { fire } : undefined);
  const out = v === undefined ? svg : sceneVariant(svg, v);
  if (fire && byId(parseSvg(out), "detail_fire_" + fire)?.attrs["display"] === "none")
    throw new Error("the game does not show detail_fire_" + fire + " (variant " + String(v) + ")");
  return out;
}

const STATES = [undefined, ...BANDS] as const;

describe("AC 14: cold, poor, fair and good show one and the same round door", () => {
  const cases = STATES.flatMap((f) => HOPE_BAND_NAMES.map((b) => [f ?? "cold", b, f] as const));

  it.each(cases)("%s at %s: the named ring, the same circle, no transform", async (_, band, f) => {
    const out = visible(parseSvg(await made(f, band)));
    const rings = out.filter((x) => idOf(x.el).endsWith("_door_ring"));
    expect(rings.map((x) => idOf(x.el))).toEqual([
      "stove_door_ring",
      ...(f ? ["fire_" + f + "_door_ring"] : []),
    ]);
    for (const { el, above } of rings) {
      expect(el.name, idOf(el)).toBe("circle");
      expect(attrsOf(el), idOf(el)).toEqual(DOOR);
      expect([el, ...above].filter((e) => e.attrs["transform"] !== undefined)).toEqual([]);
    }
  });

  it.each(BANDS)("%s: the opening covers the shut plate and the handle", (band) => {
    const opening = "fire_" + band + "_opening";
    for (const shut of ["stove_door_plate", "stove_door_handle"])
      expect(drawnOverlapShare(shown, shut, shown, opening), shut).toBe(1);
  });

  it("the open door leaf is the same shape in all three fires", () => {
    const [a, b, c] = BANDS.map((band) => byId(root, "fire_" + band + "_door_leaf") as El);
    expect(a?.name).toBe("ellipse");
    expect(attrsOf(b as El)).toEqual(attrsOf(a as El));
    expect(attrsOf(c as El)).toEqual(attrsOf(a as El));
  });

  it.each(BANDS)("%s: opening, ring, leaf, shade, then fire and smoke", (band) => {
    const drawn = all(group(band));
    const at = (id: string): number => {
      const i = drawn.findIndex((e) => idOf(e) === id);
      expect(i, id).toBeGreaterThanOrEqual(0);
      return i;
    };
    const p = "fire_" + band + "_";
    const shade = drawn.findIndex((e) => e.attrs["fill"] === "url(#ceiling_dark_fill)");
    const order = [at(p + "opening"), at(p + "door_ring"), at(p + "door_leaf"), shade];
    order.push(...fireIds(band).map(at).slice(0, 1));
    if (band === "poor") {
      order.push(at(p + "smoke"));
      expect(at(p + "soot"), "soot behind the door").toBeLessThan(at(p + "opening"));
    }
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  // The share of the ring hidden by what lies over it, on the approved stills: poor 23.9 %
  // (smoke and soot), fair none, good 12.6 % (flame). A later change cannot bury the door.
  it.each<[Band, string[], number]>([
    ["poor", ["smoke", "soot_door"], 0.27],
    ["fair", ["flame", "flame_heart"], 0.02],
    ["good", ["flame", "flame_heart"], 0.16],
  ])("%s: the ring stays recognisable", (band, names, limit) => {
    const cover = names
      .map((n) => {
        const e = byId(parseSvg(shown), "fire_" + band + "_" + n) as El;
        return shown.slice(e.start, e.end);
      })
      .join("");
    const over = '<svg><g id="over">' + cover + "</g></svg>";
    const share = drawnOverlapShare(shown, "fire_" + band + "_door_ring", over, "over");
    expect(share).toBeLessThanOrEqual(limit);
  });
});

describe("AC 14 and plan: the structure of the stove and the fire groups", () => {
  it.each(FIRE_GROUPS)("%s is hidden as authored, with no transform anywhere", (id) => {
    const g = byId(root, id) as El;
    expect(g.attrs["display"]).toBe("none");
    expect(all(g).filter((e) => e.attrs["transform"] !== undefined)).toEqual([]);
  });

  it.each(BANDS)("%s: every id inside starts with fire_%s_", (band) => {
    const ids = all(group(band)).slice(1).map(idOf).filter(Boolean);
    expect(ids.filter((i) => !i.startsWith("fire_" + band + "_"))).toEqual([]);
  });

  it("the stove group has the named door and no transform", () => {
    const stove = byId(root, "stove") as El;
    expect(all(stove).map(idOf).filter(Boolean)).toEqual([
      "stove",
      "stove_door",
      "stove_door_plate",
      "stove_door_ring",
      "stove_door_handle",
    ]);
    expect(all(stove).filter((e) => e.attrs["transform"] !== undefined)).toEqual([]);
  });
});
