// #21 AC 23 (the approved drawing as a file), AC 11 (Mira's layer) and the order of the layers.
import { describe, expect, it } from "vitest";
import { LOOKS, lookGroupVisibility } from "../src/game/character-look";
import { FIRE_FLAME_DRAWN_AT, FIRE_MIRA } from "../src/minigames/fire/art-values";
import { fireStove } from "../tools/art/fire-stove";
import { gzipBytes } from "../tools/art/lib";
import { allowedHexes } from "../tools/art/palette";
import { artApi, MIRA, PAINT_ORDER, STOVE } from "./helpers/fire-view";
import { byId, idsOf, parseSvg, type El } from "./helpers/svg-art";

const GROUPS = PAINT_ORDER.filter((id) => id !== "mira");
const WARM = [
  "flame_low",
  "flame_right",
  "flame_high",
  "wood_fair",
  "wood_good",
  "final_poor",
  "final_fair",
  "final_good",
];

const root = (): El => {
  const doc = parseSvg(STOVE);
  return doc.name === "svg" ? doc : (doc.children.find((c) => c.name === "svg") as El);
};
const groups = (): El[] => root().children.filter((c) => c.name === "g");
const textOf = (el: El): string => {
  const open = STOVE.slice(el.start);
  let depth = 0;
  for (const m of open.matchAll(/<(\/?)g\b[^>]*?(\/?)>/gu)) {
    if (m[1]) depth--;
    else if (!m[2]) depth++;
    if (depth === 0) return open.slice(0, m.index + m[0].length);
  }
  throw new Error("group not closed");
};

describe("#21 AC 23: fire_stove.svg is the approved drawing", () => {
  it("is what tools/art/fire-stove.ts writes", () => {
    expect(STOVE.replace(/\r\n/gu, "\n")).toBe(fireStove());
  });
  it("has every group as a direct child of the root, in paint order, each with a data-box", () => {
    expect(groups().map((g) => g.attrs["id"])).toEqual(GROUPS);
    for (const g of groups()) {
      const box = (g.attrs["data-box"] ?? "").split(" ").map(Number);
      expect(box.length, g.attrs["id"]).toBe(4);
      expect(box.every(Number.isFinite), g.attrs["id"]).toBe(true);
      expect((box[2] as number) > 0 && (box[3] as number) > 0, g.attrs["id"]).toBe(true);
    }
  });
  it("no group uses a definition of another group", () => {
    for (const g of groups()) {
      const own = idsOf(g);
      for (const m of textOf(g).matchAll(/url\(#([^)]+)\)/gu))
        expect(own, g.attrs["id"]).toContain(m[1]);
    }
  });
  it.each(GROUPS)("%s: warm colours only in the fire groups", (id) => {
    const g = byId(root(), id) as El;
    const allowed = new Set(
      [...allowedHexes(WARM.includes(id) ? "details" : "base")].map((h) => h.toUpperCase()),
    );
    // The rust paint of the door in wall_right is the accent of the bleak set, so it is in "base".
    const used = [...textOf(g).matchAll(/#[0-9a-fA-F]{6}\b/gu)].map((m) => m[0].toUpperCase());
    expect(used.filter((h) => !allowed.has(h))).toEqual([]);
  });
  it("stays within 15 KB gzip", () => {
    expect(gzipBytes(STOVE)).toBeLessThanOrEqual(15 * 1024);
  });
});

/** The ids of the groups of a drawing that are not switched off. */
function shownIds(svg: string): string[] {
  return [...svg.matchAll(/<g\b[^>]*>/gu)]
    .filter((m) => !/display="none"/u.test(m[0]))
    .map((m) => /\sid="([^"]+)"/u.exec(m[0])?.[1] ?? "");
}
const idList = (svg: string): string[] =>
  [...svg.matchAll(/\sid="([^"]+)"/gu)].map((m) => m[1] ?? "");

describe("#21 AC 11: the layers of the view, with Mira in the look of the story", () => {
  it.each(LOOKS)("%s: paint order, one box per layer, one look and one face", async (look) => {
    const { fireLayers } = await artApi();
    const layers = fireLayers(STOVE, MIRA, look);
    expect(layers.map((l) => l.id)).toEqual(PAINT_ORDER);
    for (const l of layers.filter((x) => x.id !== "mira")) {
      const box = (byId(root(), l.id) as El).attrs["data-box"];
      expect([l.box.x, l.box.y, l.box.w, l.box.h].join(" "), l.id).toBe(box);
      expect(l.text, l.id).toContain('id="' + l.id + '"');
    }
    const mira = layers.find((l) => l.id === "mira") as (typeof layers)[number];
    expect(mira.box).toEqual(FIRE_MIRA.box);
    const shown = shownIds(mira.text);
    const { show, hide } = lookGroupVisibility(idList(MIRA), look);
    for (const id of show.filter((x) => x !== "look_mended_smile")) expect(shown).toContain(id);
    for (const id of hide) expect(shown).not.toContain(id);
    expect(shown.filter((x) => x.startsWith("face_"))).toEqual(["face_neutral"]);
    expect(shown.filter((x) => x.startsWith("eyes_"))).toEqual(["eyes_open"]);
  });
  it("the flames are drawn at three rising strengths", () => {
    const { flame_low, flame_right, flame_high } = FIRE_FLAME_DRAWN_AT;
    expect(flame_low).toBeLessThan(flame_right);
    expect(flame_right).toBeLessThan(flame_high);
  });
});
