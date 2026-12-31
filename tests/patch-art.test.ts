// #165 AC 1 (the drawing as a file), 13 and 14: patch_wall.svg, its shared numbers, and the layers of
// the view. Contract (src/minigames/patch/art.ts): patchLayers(wall, mira, look, material) gives
// { id, text, box } in paint order (helpers/patch-view.ts).
import { describe, expect, it } from "vitest";
import { LOOKS } from "../src/game/character-look";
import {
  PATCH_BOARD,
  PATCH_FACE,
  PATCH_MIRA,
  PATCH_SAFE,
  PATCH_SPOTS,
} from "../src/minigames/patch/art-values";
import { figureLayer } from "../src/minigames/round/layers";
import { gzipBytes } from "../tools/art/lib";
import { allowedHexes } from "../tools/art/palette";
import { patchWall } from "../tools/art/patch-wall";
import { MATERIALS } from "./helpers/patch-bots";
import {
  artApi,
  boxOf,
  dataBox,
  groupOf,
  MIRA,
  paintOrder,
  svgRoot,
  WALL,
  type Box,
} from "./helpers/patch-view";
import { byId, idsOf, type El } from "./helpers/svg-art";

const BANDS = ["good", "fair", "poor"] as const;
const CLOTH = ["flat", "half", "billow", "final_good", "final_fair", "final_poor"];

/** Every group of the drawing, in paint order: no child, ladder, roof, chest or stove among them. */
const GROUPS = [
  "wall_left",
  "wall_right",
  "wall_top",
  "wall",
  "strips",
  "gust",
  ...MATERIALS.flatMap((m) => ["flat", "half", "billow"].map((s) => m + "_" + s)),
  ...MATERIALS.flatMap((m) => BANDS.map((b) => m + "_final_" + b)),
  "spots",
  "nail_clean",
  "nail_bent",
  "mark_lit",
  "mark_flat",
  "hit_clean",
  "hit_bent",
  "hammer_up",
  "hammer_down",
];

const groups = (): El[] => svgRoot().children.filter((c) => c.name === "g");
/** The source of a group. */
function slice(el: El): string {
  const open = WALL.slice(el.start);
  let depth = 0;
  for (const m of open.matchAll(/<(\/?)g\b[^>]*?(\/?)>/gu)) {
    if (m[1]) depth--;
    else if (!m[2]) depth++;
    if (depth === 0) return open.slice(0, m.index + m[0].length);
  }
  throw new Error("group not closed");
}
const textOf = (id: string): string => slice(byId(svgRoot(), id) as El);
const hexes = (id: string): string[] =>
  [...textOf(id).matchAll(/#[0-9a-fA-F]{6}\b/gu)].map((m) => m[0].toUpperCase());
const inside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;
const mira: Box = {
  x: PATCH_MIRA.box.x * PATCH_MIRA.scale + PATCH_MIRA.x,
  y: PATCH_MIRA.box.y * PATCH_MIRA.scale + PATCH_MIRA.y,
  w: PATCH_MIRA.box.w * PATCH_MIRA.scale,
  h: PATCH_MIRA.box.h * PATCH_MIRA.scale,
};
/** A board strip of a group: a filled piece in the dark wood of the boards. */
const boards = (id: string): number =>
  [...textOf(id).matchAll(/<(?:path|rect|polygon)\b[^>]*fill="#3E3B38"/giu)].length;

describe("#165 AC 18: patch_wall.svg is the approved drawing", () => {
  it("is what tools/art/patch-wall.ts writes", () => {
    expect(WALL.replace(/\r\n/gu, "\n")).toBe(patchWall());
  });
  it("has these groups and no other, each with a data-box and its own definitions", () => {
    expect(groups().map((g) => g.attrs["id"])).toEqual(GROUPS);
    for (const g of groups()) {
      const box = dataBox(g.attrs["id"] as string);
      expect(box.w > 0 && box.h > 0, g.attrs["id"]).toBe(true);
      for (const m of slice(g).matchAll(/url\(#([^)]+)\)/gu))
        expect(idsOf(g), g.attrs["id"]).toContain(m[1]);
    }
  });
  it("uses the bleak set only, with no fresh green and no lettering", () => {
    const allowed = new Set([...allowedHexes("base")].map((h) => h.toUpperCase()));
    for (const id of GROUPS)
      expect(
        hexes(id).filter((h) => !allowed.has(h)),
        id,
      ).toEqual([]);
    expect(WALL).not.toMatch(/<(?:text|image)\b/u);
  });
  it("stays within 15 KB gzip", () => {
    expect(gzipBytes(WALL)).toBeLessThanOrEqual(15 * 1024);
  });
});

describe("#165 AC 13: the final pictures differ in build", () => {
  it.each(MATERIALS)("%s: frame and brace, four boards, two boards", (m) => {
    expect(BANDS.map((b) => boards(m + "_final_" + b))).toEqual([5, 4, 2]);
  });
  it.each(MATERIALS)("%s: poor hangs deeper than fair", (m) => {
    const foot = (b: string): number => {
      const box = dataBox(m + "_final_" + b);
      return box.y + box.h;
    };
    expect(foot("poor")).toBeGreaterThan(foot("fair"));
  });
  it("only the sack has the pale moss and dull twigs, in every state", () => {
    const moss = "#6C786F";
    for (const s of CLOTH) {
      expect(hexes("sack_" + s), "sack " + s).toContain(moss);
      expect(hexes("tarp_" + s), "tarp " + s).not.toContain(moss);
      expect(hexes("tarp_" + s), "tarp " + s).toContain("#7A8B9C");
      expect(hexes("sack_" + s), "sack " + s).toContain("#7A8B9C");
    }
  });
});

describe("#165 AC 14: what is always visible and what Mira never covers", () => {
  it("the spots, the material in every state and her face lie in the safe box", () => {
    for (const s of PATCH_SPOTS)
      expect(inside({ x: s.x, y: s.y, w: 0, h: 0 }, PATCH_SAFE)).toBe(true);
    expect(inside(PATCH_FACE, PATCH_SAFE)).toBe(true);
    for (const m of MATERIALS)
      for (const s of CLOTH) {
        const box = dataBox(m + "_" + s);
        expect(box.x, m + s).toBeGreaterThanOrEqual(PATCH_SAFE.x);
        expect(box.x + box.w, m + s).toBeLessThanOrEqual(PATCH_SAFE.x + PATCH_SAFE.w);
        expect(box.y, m + s).toBeGreaterThanOrEqual(PATCH_SAFE.y);
      }
  });
  it("Mira stands left of every spot and its marks, and her face is part of her box", () => {
    const mark = dataBox("mark_lit");
    for (const s of PATCH_SPOTS) expect(s.x + mark.x).toBeGreaterThan(mira.x + mira.w);
    expect(inside(PATCH_FACE, mira)).toBe(true);
    expect(mira.y + mira.h).toBeGreaterThanOrEqual(PATCH_BOARD.h);
  });
});

describe("#165 AC 1, 7 and 14: the layers of the view", () => {
  it.each(MATERIALS.flatMap((m) => LOOKS.map((l) => [m, l] as const)))(
    "%s, Mira %s: the groups of this material only, in paint order, and her drawing as it is",
    async (material, look) => {
      const { patchLayers } = await artApi();
      const layers = patchLayers(WALL, MIRA, look, material);
      expect(layers.map((l) => l.id)).toEqual(paintOrder(material));
      for (const l of layers) {
        expect(l.box, l.id).toEqual(boxOf(l.id));
        if (l.id !== "mira") expect(l.text, l.id).toContain('id="' + groupOf(l.id) + '"');
      }
      expect(layers.at(-1)?.text).toBe(figureLayer(MIRA, look, PATCH_MIRA.box));
    },
  );
});
