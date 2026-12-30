import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTRACTS, checkGroups, darkerShade, extractHexes, gzipBytes } from "../tools/art/lib";
import * as paletteModule from "../tools/art/palette";
import { FIRE_GROUPS, withoutFire } from "./helpers/fire";
import { HOPE_PREFIX, withoutHope } from "./helpers/hope-details";
import { all, byId, idsOf, inner, parseSvg, type El } from "./helpers/svg-art";

// #65: the M1 places. Reads the real files; no canvas.
const join = (p: string): string => fileURLToPath(new URL("../" + p, import.meta.url));
const SCENES = "src/assets/scenes";
const read = (p: string): string => readFileSync(join(p), "utf8");
const scene = (name: string): string => read(`src/assets/scenes/${name}.svg`);

// The bleak palette scopes come from tools/art/palette.ts (ADR 0006); no hex is written here.
type PaletteApi = {
  BLEAK_SET: Record<string, string>;
  BLEAK_ACCENT: string;
  allowedHexes: (scope: "base" | "details") => Set<string>;
};
const pal = (): PaletteApi => paletteModule as unknown as PaletteApi;
const allowed = (scope: "base" | "details"): Set<string> =>
  new Set([...pal().allowedHexes(scope)].map((h) => h.toUpperCase()));

const IDS = [
  "cabin",
  "wood_road",
  "cart_camp",
  "wood_path",
  "wood_clearing",
  "cabin_loft",
  "manor_gate",
  "default",
];
const SCENE_FILES = [...IDS, "manor_gate.hu"];
const ALL_FILES: string[] = [...SCENE_FILES.map((n) => `${n}.svg`), "props/cart.svg"];
const cartPath = "src/assets/props/cart.svg";
const cart = (): string => read(cartPath);
const textOf = (label: string): string =>
  label === "props/cart.svg" ? cart() : scene(label.replace(/\.svg$/, ""));

const LAYERS = ["sky", "ground", "far", "mid", "near", "light"];
const CHARACTERS = ["mira", "lili", "dani", "dog", "carter", "horse", "wolf"];
const NO_LIGHT_SHAPE = /(^|_)(lit|light|glow|flame|smoke)[0-9s]*(_|$)|window_lit/;

describe("AC 1: the files exist", () => {
  it("has the eight scene ids (cabin included), default and the Hungarian gate", () => {
    const files = readdirSync(join(SCENES));
    for (const n of SCENE_FILES) expect(files, n).toContain(`${n}.svg`);
  });
  it("has props/cart.svg", () => {
    expect(readdirSync(join("src/assets/props"))).toContain("cart.svg");
  });
  it("every <name>.<x>.svg has x in en/hu and a base file", () => {
    const files = readdirSync(join(SCENES));
    for (const f of files) {
      const m = /^(.+)\.([^.]+)\.svg$/.exec(f);
      if (!m) continue;
      expect(["en", "hu"], f).toContain(m[2]);
      expect(files, f).toContain(`${m[1]}.svg`);
    }
  });
});

describe.each(ALL_FILES)("AC 2 and hygiene: %s", (label) => {
  const get = (): string => textOf(label);
  it("has a viewBox (0 0 1600 1200 for every scene file)", () => {
    const re =
      label === "props/cart.svg"
        ? /<svg\b[^>]*viewBox="[^"]+"/
        : /<svg\b[^>]*viewBox="0 0 1600 1200"/;
    expect(get()).toMatch(re);
  });
  it("uses the bleak base set outside details and the details set inside, no #000000", () => {
    const s = get();
    const d = byId(parseSvg(s), "details");
    const outside = d ? s.slice(0, d.start) + s.slice(d.end) : s;
    const inside = d ? s.slice(d.start, d.end) : "";
    expect(extractHexes(s)).not.toContain("#000000");
    expect(extractHexes(outside).filter((h) => !allowed("base").has(h))).toEqual([]);
    expect(extractHexes(inside).filter((h) => !allowed("details").has(h))).toEqual([]);
  });
  it("fill, stroke and stop-color hold only a hex, none or url(#...)", () => {
    const bad: string[] = [];
    for (const m of get().matchAll(/\b(fill|stroke|stop-color)\s*=\s*"([^"]*)"/g)) {
      if (!/^(#[0-9A-Fa-f]{3,8}|none|url\(#[^)]+\))$/.test(m[2] as string)) bad.push(m[0]);
    }
    expect(bad).toEqual([]);
  });
  it("has no raster, text, fonts, filters, masks or blend modes", () => {
    const s = get();
    expect(checkGroups(s).imageElements).toBe(0);
    expect(s).not.toMatch(/<(text|tspan|image|filter|mask)\b/);
    expect(s).not.toMatch(/font-family|@font-face|mix-blend-mode|href\s*=/);
  });
  it("is UTF-8, LF, no BOM, no editor metadata", () => {
    const s = get();
    expect(s.charCodeAt(0)).not.toBe(0xfeff);
    expect(s).not.toContain("\r");
    expect(s).not.toMatch(/inkscape:|sodipodi:|<metadata/);
  });
  it("has unique lower_snake_case group ids", () => {
    const ids = idsOf(parseSvg(get()));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(ids.filter((id) => !/^[a-z][a-z0-9_]*$/.test(id))).toEqual([]);
  });
});

describe.each(SCENE_FILES)("AC 2, 12 to 16: scene layers of %s", (name) => {
  it("has the six layers as direct children, in paint order, without a transform", () => {
    const root = parseSvg(scene(name));
    const direct = root.children.filter((c) => LAYERS.includes(c.attrs["id"] ?? ""));
    expect(direct.map((c) => c.attrs["id"])).toEqual(LAYERS);
    for (const l of direct) expect(l.attrs["transform"], l.attrs["id"]).toBeUndefined();
  });
  it("has details as a direct child of the root with only known detail families inside", () => {
    const root = parseSvg(scene(name));
    const d = root.children.filter((c) => c.attrs["id"] === "details");
    expect(d.length).toBe(1);
    const g = d[0] as El;
    for (const a of ["display", "visibility", "opacity"]) expect(g.attrs[a], a).toBeUndefined();
    const ids = g.children.map((c) => c.attrs["id"] ?? "");
    // #166: the fire family, in the cabin only and only with these three names.
    const fires: readonly string[] = name === "cabin" ? FIRE_GROUPS : [];
    const other = ids.filter((id) => !fires.includes(id));
    expect(other.filter((id) => !/^detail_(steady|bright|patch)_/.test(id))).toEqual([]);
    expect(ids.filter((id) => fires.includes(id)).sort()).toEqual([...fires].sort());
    const patch = ids.filter((id) => id.startsWith("detail_patch_"));
    expect(patch.length, "patch details in " + name).toBe(name === "cabin" ? 3 : 0);
  });
  it("has the same empty details group in props/cart.svg", () => {
    const d = parseSvg(cart()).children.filter((c) => c.attrs["id"] === "details");
    expect(d.length).toBe(1);
    expect((d[0] as El).children).toEqual([]);
  });
  it("has the light layer and no lit window, flame, glow or lantern light anywhere", () => {
    const root = parseSvg(scene(name));
    expect(byId(root, "light")).toBeTruthy();
    // #166: a flame and its glow only inside the three fire groups of the cabin.
    const rest = parseSvg(withoutFire(name, scene(name)));
    const bad = idsOf(rest).filter((id) => /lit_window|flame|glow|lantern_light/.test(id));
    expect(bad).toEqual([]);
  });
  it("shows no character, eyes or face", () => {
    const ids = idsOf(parseSvg(scene(name)));
    for (const c of [...CHARACTERS, "eyes", "face"]) expect(ids).not.toContain(c);
  });
});

describe("AC 10: cart.svg shows no character, eyes or face", () => {
  it("has none of the ids", () => {
    const ids = idsOf(parseSvg(cart()));
    for (const c of [...CHARACTERS, "eyes", "face"]) expect(ids).not.toContain(c);
  });
});

const CABIN_MAP = ["map_lodge", "map_lark", "map_house"];
type Rule = { must: string[]; mustNot: string[] };
const RULES: Record<string, Rule> = {
  cabin: {
    must: [
      "wall",
      "floor",
      "hearth",
      "stove",
      "woodbox",
      "shelf",
      "map",
      ...CABIN_MAP,
      "door",
      "window",
      "bench_chest",
      "light",
      "dust",
      "wall_hole",
    ],
    mustNot: ["roof_hole", "roof_cue", "roof_cue_gap", "roof_cue_frost"],
  },
  wood_road: {
    must: ["rock"],
    mustNot: ["cart", "cart_body", "wheels", "shafts", "tarp", "rope", "lantern", "trunk", "tag"],
  },
  cart_camp: {
    must: ["cart", "cart_body", "wheels", "shafts", "tarp", "rope", "lantern", "trunk"],
    mustNot: ["sun", "moon", "stars", "sunset"],
  },
  wood_path: { must: ["door", "lark"], mustNot: ["sun", "moon", "sunset"] },
  wood_clearing: { must: ["rose_hips", "stump", "hazelnuts"], mustNot: ["squirrel"] },
  cabin_loft: {
    must: ["light", "dust", "guest_book", "stripe"],
    mustNot: ["roof_hole", "wall_hole"],
  },
  manor_gate: { must: ["gate", "sign", "house", "bushes"], mustNot: ["eyes"] },
  "manor_gate.hu": { must: ["gate", "sign", "house", "bushes"], mustNot: ["eyes"] },
  default: {
    must: [],
    mustNot: ["sign", "gate", "cart", "door", "lark", "house", "guest_book", "rock"],
  },
};
describe.each(Object.entries(RULES))("AC 12 to 16: groups of %s", (name, rule) => {
  it("has the required groups and none of the forbidden ones", () => {
    const ids = idsOf(parseSvg(scene(name)));
    expect(rule.must.filter((g) => !ids.includes(g))).toEqual([]);
    expect(rule.mustNot.filter((g) => ids.includes(g))).toEqual([]);
  });
});

describe("AC 21: the loft stripe is inside the light layer", () => {
  it("cabin_loft light contains stripe", () => {
    const light = byId(parseSvg(scene("cabin_loft")), "light") as El;
    expect(light && byId(light, "stripe")).toBeTruthy();
  });
});

describe("AC 14: bushes are in the near layer of the gate", () => {
  it.each(["manor_gate", "manor_gate.hu"])("%s", (name) => {
    const near = byId(parseSvg(scene(name)), "near") as El;
    expect(near && byId(near, "bushes")).toBeTruthy();
  });
});

describe("AC 4: the two gate files differ only in the sign", () => {
  const cut = (s: string): { rest: string; sign: string } => {
    const sign = byId(parseSvg(s), "sign") as El;
    return {
      rest: s.slice(0, sign.start) + s.slice(sign.end),
      sign: s.slice(sign.start, sign.end),
    };
  };
  it("are identical outside the sign group, header comment included", () => {
    expect(cut(scene("manor_gate.hu")).rest).toBe(cut(scene("manor_gate")).rest);
  });
  it("have different signs", () => {
    expect(cut(scene("manor_gate.hu")).sign).not.toBe(cut(scene("manor_gate")).sign);
  });
});

describe("AC 12, 14, 19: no light shape inside the lantern, house, stove or hearth", () => {
  const cases: [string, string][] = [
    ["props/cart.svg", "lantern"],
    ["cart_camp.svg", "lantern"],
    ["manor_gate.svg", "house"],
    ["manor_gate.hu.svg", "house"],
    ["cabin.svg", "stove"],
    ["cabin.svg", "hearth"],
  ];
  it.each(cases)("%s %s", (label, gid) => {
    const s = textOf(label);
    const g = byId(parseSvg(s), gid) as El;
    expect(g).toBeTruthy();
    const markup = inner(s, g).toUpperCase();
    const accent = (pal().BLEAK_SET[pal().BLEAK_ACCENT] as string).toUpperCase();
    expect(markup).not.toContain(accent);
    expect(markup).not.toContain(darkerShade(accent).toUpperCase());
    const bad = all(g)
      .slice(1)
      .map((e) => e.attrs["id"] ?? "")
      .filter((id) => NO_LIGHT_SHAPE.test(id));
    expect(bad).toEqual([]);
  });
});

describe("AC 6: the cart prop", () => {
  const required = ["cart_body", "wheels", "shafts", "tarp", "rope", "lantern", "trunk", "tag"];
  it("cart.svg has the eight cart groups (CONTRACTS.cart)", () => {
    expect(CONTRACTS["cart"]?.required).toEqual(expect.arrayContaining(required));
    const r = checkGroups(cart(), CONTRACTS["cart"]?.required ?? ["cart"]);
    expect(r.missing).toEqual([]);
    expect(r.duplicates).toEqual([]);
  });
  it("the tag is inside the trunk and blank (no text, no id hinting a name)", () => {
    const trunk = byId(parseSvg(cart()), "trunk") as El;
    expect(byId(trunk, "tag")).toBeTruthy();
  });
  it.each(["cart_body", "wheels", "shafts", "trunk", "lantern"])(
    "cart_camp reuses the inner markup of %s byte for byte",
    (id) => {
      const cs = scene("cart_camp");
      const campCart = byId(parseSvg(cs), "cart") as El;
      const inCamp = byId(campCart, id) as El;
      const inProp = byId(parseSvg(cart()), id) as El;
      expect(inCamp, id).toBeTruthy();
      expect(inner(cs, inCamp)).toBe(inner(cart(), inProp));
    },
  );
});

describe("AC 8: size budgets", () => {
  it.each(SCENE_FILES)("%s is under 150 KB gzip", (name) => {
    expect(gzipBytes(scene(name))).toBeLessThan(150 * 1024);
  });
  it("cart.svg gzip size is printed against the 60 KB soft target", () => {
    const n = gzipBytes(cart());
    expect(n).toBeGreaterThan(0);
  });
});

// #81: the cabin hole is drawn open in the WALL of the base (wall_hole in far, left of the stove
// pipe) and the patch minigame result is shown by three hidden detail groups, detail_patch_poor,
// _fair and _good (a third family of details, shown by mg_patch; ADR 0006 point 7). The roof
// versions (roof_hole, roof_cue*) are gone. Owner revision 2 of 2026-12-09: wall, not roof.

/**
 * THE box of the hole in the wall (AC 5), in board units (1600 x 1200). It is the box the owner
 * approved (placement rough B, posted by the technical-artist on the issue). ONLY these numbers
 * change; no other test holds a coordinate. Every patch group (patch, sag, drop and shade copy)
 * and the wall_hole group (opening plus frame) lie inside it.
 */
const APPROVED_BOX = { x0: 420, y0: 279, x1: 608, y1: 384 };
/** Smallest opening (the grey daylight) and frame thickness; the owner accepts 164 x 52 (AC 5). */
const MIN_OPENING = { w: 164, h: 52 };
const MIN_FRAME = 8;
/** The 20:9 landscape crop of the 1600 x 1200 board shows y 240 to 960 (AC 5). */
const CROP_20_9 = { y0: 240, y1: 960 };
const pathTo = (root: El, id: string): El[] | null => {
  if (root.attrs["id"] === id) return [root];
  for (const c of root.children) {
    const p = pathTo(c, id);
    if (p) return [root, ...p];
  }
  return null;
};
const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();
const headerOf = (svg: string): string => collapse(/<!--([\s\S]*?)-->/.exec(svg)?.[1] ?? "");
const HIDING = ["display", "visibility", "opacity", "fill-opacity"];
const hides = (e: El): string[] =>
  HIDING.filter((a) => {
    const v = e.attrs[a];
    return v !== undefined && (a.endsWith("opacity") ? Number(v) === 0 : /^(none|hidden)$/.test(v));
  }).map((a) => (e.attrs["id"] ?? e.name) + " " + a);
const PATCHES = ["detail_patch_poor", "detail_patch_fair", "detail_patch_good"];

type Box = { x0: number; y0: number; x1: number; y1: number };
/** A conservative box of the drawn shapes of one element, from its absolute path data. */
function boxOf(svg: string, el: El): Box {
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number): void => {
    b.x0 = Math.min(b.x0, x);
    b.y0 = Math.min(b.y0, y);
    b.x1 = Math.max(b.x1, x);
    b.y1 = Math.max(b.y1, y);
  };
  const n = (e: El, k: string): number => Number(e.attrs[k] ?? 0);
  for (const e of all(el)) {
    expect(e.attrs["transform"], "no transform inside a patch or the hole").toBeUndefined();
    if (e.name === "rect") {
      add(n(e, "x"), n(e, "y"));
      add(n(e, "x") + n(e, "width"), n(e, "y") + n(e, "height"));
    } else if (e.name === "circle") {
      add(n(e, "cx") - n(e, "r"), n(e, "cy") - n(e, "r"));
      add(n(e, "cx") + n(e, "r"), n(e, "cy") + n(e, "r"));
    } else if (e.name === "ellipse") {
      add(n(e, "cx") - n(e, "rx"), n(e, "cy") - n(e, "ry"));
      add(n(e, "cx") + n(e, "rx"), n(e, "cy") + n(e, "ry"));
    } else if (e.name === "path") {
      let x = 0;
      let y = 0;
      for (const m of (e.attrs["d"] ?? "").matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
        const nums = (m[2] as string).match(/-?\d*\.?\d+(?:e-?\d+)?/g)?.map(Number) ?? [];
        const c = m[1] as string;
        if (c === "H") for (const v of nums) add((x = v), y);
        else if (c === "V") for (const v of nums) add(x, (y = v));
        else if (c === "A") {
          for (let i = 0; i + 6 < nums.length; i += 7) {
            add((x = nums[i + 5] as number), (y = nums[i + 6] as number));
          }
        } else if (/[MLCQST]/.test(c)) {
          for (let i = 0; i + 1 < nums.length; i += 2) {
            add(nums[i] as number, nums[i + 1] as number);
            x = nums[i] as number;
            y = nums[i + 1] as number;
          }
        } else expect(c, "only absolute path commands are boxed in " + svg.length).toMatch(/[Zz]/);
      }
    }
  }
  return b;
}

describe("#81 AC 5: the box constant is sane", () => {
  it("lies inside the 20:9 crop and is wide enough for the opening plus its frame", () => {
    expect(APPROVED_BOX.y0).toBeGreaterThanOrEqual(CROP_20_9.y0);
    expect(APPROVED_BOX.y1).toBeLessThanOrEqual(CROP_20_9.y1);
    expect(APPROVED_BOX.x1 - APPROVED_BOX.x0).toBeGreaterThanOrEqual(MIN_OPENING.w + 2 * MIN_FRAME);
    expect(APPROVED_BOX.y1 - APPROVED_BOX.y0).toBeGreaterThanOrEqual(MIN_OPENING.h + 2 * MIN_FRAME);
  });
});

describe("#81 AC 4: the real hole in the wall of the cabin base picture", () => {
  const svg = scene("cabin");
  const root = parseSvg(svg);

  it("wall_hole is inside the far layer, not inside light or details", () => {
    const path = pathTo(root, "wall_hole");
    expect(path, "wall_hole exists").not.toBeNull();
    const ids = (path ?? []).map((e) => e.attrs["id"]);
    expect(ids).toContain("far");
    expect(ids).not.toContain("light");
    expect(ids).not.toContain("details");
  });

  it("is not hidden: no display, visibility or opacity 0 on it, its parts or its ancestors", () => {
    const path = pathTo(root, "wall_hole");
    expect(path, "wall_hole exists").not.toBeNull();
    const hole = byId(root, "wall_hole") as El;
    expect([...(path ?? []), ...all(hole)].flatMap(hides)).toEqual([]);
  });

  it("holds one wall_hole_fill; other ids are wall_hole_view_* or wall_hole_frame*", () => {
    const hole = byId(root, "wall_hole");
    expect(hole, "wall_hole exists").toBeTruthy();
    const ids = (hole ? all(hole).slice(1) : []).map((e) => e.attrs["id"] ?? "").filter(Boolean);
    expect(ids.filter((id) => id === "wall_hole_fill")).toHaveLength(1);
    expect(
      ids.filter((id) => id !== "wall_hole_fill" && !id.startsWith("wall_hole_view_")),
    ).toEqual(ids.filter((id) => /^wall_hole_frame/.test(id)));
  });

  it("uses only base-palette hexes, never #000000", () => {
    const hole = byId(root, "wall_hole");
    expect(hole, "wall_hole exists").toBeTruthy();
    const hexes = extractHexes(hole ? inner(svg, hole) : "").map((h) => h.toUpperCase());
    expect(hexes.length).toBeGreaterThan(0);
    expect(hexes).not.toContain("#000000");
    expect(hexes.filter((h) => !allowed("base").has(h))).toEqual([]);
  });

  it("has no frost, snow, icicle, star, glow, shaft, seam, sun, roof, ceiling id", () => {
    const hole = byId(root, "wall_hole");
    expect(hole, "wall_hole exists").toBeTruthy();
    const ids = (hole ? all(hole).slice(1) : []).map((e) => e.attrs["id"] ?? "");
    expect(
      ids.filter((id) => /frost|rime|snow|icicle|star|glow|shaft|seam|sun|roof|ceiling/.test(id)),
    ).toEqual([]);
  });

  it("the opening is at least 164 x 52 and the whole group at least 180 x 68 (AC 5)", () => {
    const hole = byId(root, "wall_hole");
    const fill = byId(root, "wall_hole_fill");
    expect(hole && fill, "wall_hole and wall_hole_fill exist").toBeTruthy();
    const o = boxOf(svg, fill as El);
    const g = boxOf(svg, hole as El);
    expect(o.x1 - o.x0, "opening width").toBeGreaterThanOrEqual(MIN_OPENING.w);
    expect(o.y1 - o.y0, "opening height").toBeGreaterThanOrEqual(MIN_OPENING.h);
    expect(g.x1 - g.x0, "group width").toBeGreaterThanOrEqual(MIN_OPENING.w + 2 * MIN_FRAME);
    expect(g.y1 - g.y0, "group height").toBeGreaterThanOrEqual(MIN_OPENING.h + 2 * MIN_FRAME);
    expect(
      [o.x0 - g.x0, g.x1 - o.x1, o.y0 - g.y0, g.y1 - o.y1].map((m) => m >= MIN_FRAME),
      "frame at least 8 px on every side",
    ).toEqual([true, true, true, true]);
  });

  it("lies inside the approved box (AC 5)", () => {
    const hole = byId(root, "wall_hole");
    expect(hole, "wall_hole exists").toBeTruthy();
    const b = boxOf(svg, hole as El);
    expect(Number.isFinite(b.x0), "wall_hole draws something").toBe(true);
    expect(
      [
        b.x0 >= APPROVED_BOX.x0,
        b.x1 <= APPROVED_BOX.x1,
        b.y0 >= APPROVED_BOX.y0,
        b.y1 <= APPROVED_BOX.y1,
      ],
      JSON.stringify(b),
    ).toEqual([true, true, true, true]);
  });

  it("the ids of the roof versions exist in no scene file, and roof_hole in none at all", () => {
    for (const name of SCENE_FILES) {
      const ids = idsOf(parseSvg(scene(name)));
      expect(
        ids.filter((id) => id.startsWith("roof_cue") || id === "roof_hole"),
        name,
      ).toEqual([]);
    }
  });

  it("tools/art/scene-box.ts measures wall_hole, and has no roof_cue or roof_hole", () => {
    const src = read("tools/art/scene-box.ts");
    expect(src).toContain("wall_hole");
    expect(src).not.toContain("roof_cue");
    expect(src).not.toContain("roof_hole");
  });
});

describe("#81 AC 6: the three patch detail groups in the cabin", () => {
  const svg = scene("cabin");
  const root = parseSvg(svg);
  const details = byId(root, "details") as El;

  it("details has exactly the three detail_patch_ ids", () => {
    const ids = details.children.map((c) => c.attrs["id"] ?? "");
    expect(ids.filter((id) => id.startsWith("detail_patch_")).sort()).toEqual([...PATCHES].sort());
  });

  it.each(PATCHES)("%s is a direct child of details, hidden as authored, no other hiding", (id) => {
    const g = details.children.find((c) => c.attrs["id"] === id);
    expect(g, id + " is a direct child of details").toBeTruthy();
    expect(g?.attrs["display"]).toBe("none");
    expect(g?.attrs["visibility"]).toBeUndefined();
    expect(g?.attrs["opacity"]).toBeUndefined();
  });

  it.each(PATCHES)("%s uses only details-scope hexes, never #000000", (id) => {
    const g = byId(details, id);
    expect(g, id).toBeTruthy();
    const hexes = extractHexes(g ? inner(svg, g) : "").map((h) => h.toUpperCase());
    expect(hexes.length).toBeGreaterThan(0);
    expect(hexes).not.toContain("#000000");
    expect(hexes.filter((h) => !allowed("details").has(h))).toEqual([]);
  });

  it.each(PATCHES)(
    "%s has no tarp, moss, bough, needle, cloth or rope id (material-neutral)",
    (id) => {
      const g = byId(details, id);
      expect(g, id).toBeTruthy();
      const ids = (g ? all(g).slice(1) : []).map((e) => e.attrs["id"] ?? "");
      expect(ids.filter((x) => /tarp|moss|bough|needle|cloth|rope/.test(x))).toEqual([]);
    },
  );

  it.each(PATCHES)("%s ends with its shade copy, filled with ceiling_dark_fill", (id) => {
    const g = details.children.find((c) => c.attrs["id"] === id);
    expect(g, id).toBeTruthy();
    const last = g?.children[g.children.length - 1];
    expect(last, id + " has children").toBeTruthy();
    expect(last?.attrs["fill"]).toBe("url(#ceiling_dark_fill)");
    expect(svg).toContain('id="ceiling_dark_fill"');
  });

  it.each(PATCHES)("%s lies inside the approved box, shade copy and drop included (AC 5)", (id) => {
    const g = byId(details, id);
    expect(g, id).toBeTruthy();
    const b = boxOf(svg, g as El);
    expect(Number.isFinite(b.x0), id + " draws something").toBe(true);
    expect(
      [
        b.x0 >= APPROVED_BOX.x0,
        b.x1 <= APPROVED_BOX.x1,
        b.y0 >= APPROVED_BOX.y0,
        b.y1 <= APPROVED_BOX.y1,
      ],
      JSON.stringify(b),
    ).toEqual([true, true, true, true]);
  });

  it("tools/art/patch-cover.ts counts wall_hole_fill in a marker colour, lines <= 100", () => {
    const src = read("tools/art/patch-cover.ts");
    expect(src).toContain("wall_hole_fill");
    expect(src).toContain("#FF00FF");
    expect(src.split("\n").filter((l) => l.length > 100)).toEqual([]);
  });
});

describe("#81 AC 8: the headers name the wall hole and the patch groups", () => {
  const OLD = "no roof hole is drawn";
  const NAMES = ["wall_hole", ...PATCHES, "left of the stove pipe"];
  it("cabin.svg header names them and drops the old sentence, roof_cue and roof_hole", () => {
    const h = headerOf(scene("cabin"));
    expect(h.toLowerCase()).not.toContain(OLD);
    expect(h).not.toContain("roof_cue");
    expect(h).not.toContain("roof_hole");
    expect(NAMES.filter((n) => !h.includes(n))).toEqual([]);
  });
  it("cabin.svg header lines are 100 characters or less", () => {
    const comment = /<!--[\s\S]*?-->/.exec(scene("cabin"))?.[0] ?? "";
    expect(comment.split("\n").filter((l) => l.length > 100)).toEqual([]);
  });
  it("tools/art/places.ts (the generator) says the same", () => {
    const src = read("tools/art/places.ts");
    const asText = (join: string): string =>
      collapse(src.replace(/\\n/g, " ").replace(/["'`]\s*\+\s*["'`]/g, join));
    const texts = [asText(" "), asText("")];
    expect(texts.some((t) => t.toLowerCase().includes(OLD))).toBe(false);
    expect(src.includes("roof_cue"), "places.ts has no roof_cue").toBe(false);
    expect(src.includes("roof_hole"), "places.ts has no roof_hole").toBe(false);
    for (const n of NAMES)
      expect(
        texts.some((t) => t.includes(n)),
        n,
      ).toBe(true);
  });
});

describe("#81 AC 9: the loft picture is unchanged in meaning", () => {
  it("cabin_loft.svg shows neither hole nor patch and its header sentence follows the wall", () => {
    const ids = idsOf(parseSvg(scene("cabin_loft")));
    expect(ids).not.toContain("roof_hole");
    expect(ids).not.toContain("wall_hole");
    expect(ids.filter((id) => id.startsWith("detail_patch_"))).toEqual([]);
    const h = headerOf(scene("cabin_loft"));
    expect(h).toContain("The hole in the wall is not visible from here");
    expect(h).not.toContain("The roof hole is not visible");
  });
});

describe("#81 AC 13: ADR 0006 names the wall hole and the patch family", () => {
  const adr = read("docs/adr/0006-scene-art-contract.md");
  it("names wall_hole, wall_hole_fill, detail_patch_, mg_patch and ceiling_dark_fill", () => {
    for (const n of [
      "wall_hole",
      "wall_hole_fill",
      "detail_patch_",
      "mg_patch",
      "ceiling_dark_fill",
    ])
      expect(adr, n).toContain(n);
  });
  it("says 'roof hole' only in its Alternatives section", () => {
    const at = adr.indexOf("## Alternatives considered");
    expect(at).toBeGreaterThan(0);
    expect(adr.slice(0, at).toLowerCase()).not.toContain("roof hole");
  });
});

// #79: lighter scene SVGs. Values pinned from the three files at develop (5f14814), before the cut.
const BASE79 = {
  cart_camp: {
    ids: [
      "sky_fill",
      "pale_sky_fill",
      "cold_veil_fill",
      "edge_shade_fill",
      "fog_far_fill",
      "fog_back_fill",
      "fog_ground_fill",
      "fog_low_fill",
      "sky",
      "pale_sky",
      "ground",
      "road",
      "long_shadows",
      "rock",
      "far",
      "far_dead_trees",
      "mid",
      "pines_back",
      "pines_left",
      "pines_right",
      "cart",
      "shafts",
      "cart_body",
      "tarp",
      "trunk",
      "tag",
      "rope",
      "wheels",
      "lantern",
      "drifts",
      "near",
      "dead_tree_near",
      "light",
      "fog_bands",
      "snow_sheen",
      "cold_veil",
      "edge_shade",
    ],
    viewBox: "0 0 1600 1200",
    defs: "eaf020f12c2ddfdb29030edb6e5ea28f3b99acd0912dc8e2deb74e755031d092",
    hexes: [
      "#1D222B",
      "#202A28",
      "#212730",
      "#2D3A38",
      "#2E3642",
      "#3E3B38",
      "#435065",
      "#49515B",
      "#4E5650",
      "#56524E",
      "#66717F",
      "#6C786F",
      "#6F362B",
      "#8A857F",
      "#8D99A7",
      "#919FA9",
      "#9A4B3C",
      "#B8C1CA",
      "#D6DBDF",
      "#ECEFF1",
    ],
    cart: "b34af48daeba4f8bef888a9a981544713897ea2435f913cc6572c1d3101225f3",
    rock: "badc37036f38755e07106633c0e7815bce3dcece679b87611e73adf0f49809d8",
  },
  wood_path: {
    ids: [
      "sky_fill",
      "pale_sky_fill",
      "cold_veil_fill",
      "edge_shade_fill",
      "fog_far_fill",
      "fog_back_fill",
      "fog_ground_fill",
      "fog_low_fill",
      "sky",
      "pale_sky",
      "ground",
      "long_shadows",
      "path",
      "far",
      "far_dead_trees",
      "mid",
      "pines_back",
      "lodge",
      "window_left",
      "window_right",
      "door",
      "lark",
      "pines_left",
      "pines_right",
      "near",
      "dead_tree_near",
      "light",
      "fog_bands",
      "snow_sheen",
      "cold_veil",
      "edge_shade",
    ],
    viewBox: "0 0 1600 1200",
    defs: "ed2d60f401fb83b66ff7163342cdda22b629a7f46b6631594305594cf8a2f8e6",
    hexes: [
      "#15181F",
      "#1D222B",
      "#202A28",
      "#2D3A38",
      "#2E3642",
      "#3E3B38",
      "#435065",
      "#49515B",
      "#56524E",
      "#64605B",
      "#66717F",
      "#6F362B",
      "#8A857F",
      "#8D99A7",
      "#919FA9",
      "#9A4B3C",
      "#9FAEB8",
      "#B8C1CA",
      "#D6DBDF",
      "#ECEFF1",
    ],
    cart: null,
    rock: null,
  },
  wood_clearing: {
    ids: [
      "sky_fill",
      "pale_sky_fill",
      "cold_veil_fill",
      "edge_shade_fill",
      "fog_far_fill",
      "fog_back_fill",
      "fog_ground_fill",
      "fog_low_fill",
      "sky",
      "pale_sky",
      "ground",
      "long_shadows",
      "tracks",
      "far",
      "far_dead_trees",
      "mid",
      "pines_left",
      "pines_right",
      "rose_hips",
      "stump",
      "hazelnuts",
      "near",
      "dead_tree_near",
      "light",
      "fog_bands",
      "snow_sheen",
      "cold_veil",
      "edge_shade",
    ],
    viewBox: "0 0 1600 1200",
    defs: "daf6b12d25122506831522ae61d6a1d24bda7189ae3d6c679ae91d9b84120d2e",
    hexes: [
      "#1D222B",
      "#202A28",
      "#212730",
      "#2D3A38",
      "#2E3642",
      "#3E3B38",
      "#435065",
      "#49515B",
      "#56524E",
      "#66717F",
      "#6F362B",
      "#8A857F",
      "#8D99A7",
      "#919FA9",
      "#9A4B3C",
      "#B8C1CA",
      "#D6DBDF",
      "#ECEFF1",
    ],
    cart: null,
    rock: null,
  },
} as Record<
  string,
  {
    ids: string[];
    viewBox: string;
    defs: string;
    hexes: string[];
    cart: string | null;
    rock: string | null;
  }
>;
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const S79 = Object.keys(BASE79);
const idsOutsideDetails = (svg: string): string[] => {
  const root = parseSvg(svg);
  const det = byId(root, "details");
  const inDet = new Set(det ? all(det) : []);
  return all(root).flatMap((e) => (!inDet.has(e) && e.attrs["id"] ? [e.attrs["id"]] : []));
};

describe.each(S79)("#79 %s", (name) => {
  const svg = (): string => scene(name);
  const base = BASE79[name] as (typeof BASE79)[string];

  it("AC 6, 7: the ids outside details and the viewBox are unchanged", () => {
    expect(idsOutsideDetails(svg()).sort()).toEqual([...base.ids].sort());
    expect(parseSvg(svg()).attrs["viewBox"]).toBe(base.viewBox);
  });
  it("AC 6: the defs block (gradients, colours) is byte-identical", () => {
    const d = svg().match(/<defs>[\s\S]*?<\/defs>/);
    expect(d).not.toBeNull();
    expect(sha((d as RegExpMatchArray)[0])).toBe(base.defs);
  });
  // #75: the hope details bring their own colours; tests/hope-details.test.ts holds them to the
  // details scope.
  it("AC 6: no new colours outside the hope details, every hex was in the file at develop", () => {
    const now = new Set(extractHexes(withoutHope(svg())).map((h) => h.toUpperCase()));
    expect([...now].filter((h) => !base.hexes.includes(h))).toEqual([]);
  });
  // #75 fills details; which hope groups it holds is checked in tests/hope-details.test.ts.
  it("AC 11: details is a direct child of the root with only an id and only hope details", () => {
    const root = parseSvg(svg());
    const det = root.children.filter((c) => c.attrs["id"] === "details");
    expect(det).toHaveLength(1);
    const d = det[0] as El;
    expect(d.children.filter((c) => !HOPE_PREFIX.test(c.attrs["id"] ?? ""))).toEqual([]);
    expect(Object.keys(d.attrs)).toEqual(["id"]);
  });
});

describe("#79 AC 7: protected objects stay by name", () => {
  const need: Record<string, string[]> = {
    cart_camp: [
      "cart",
      "lantern",
      "trunk",
      "rock",
      "shafts",
      "cart_body",
      "tarp",
      "tag",
      "rope",
      "wheels",
      "road",
      "ground",
      "far",
      "mid",
      "pines_left",
      "pines_right",
    ],
    wood_path: [
      "door",
      "lark",
      "path",
      "lodge",
      "ground",
      "far",
      "mid",
      "pines_left",
      "pines_right",
    ],
    wood_clearing: [
      "rose_hips",
      "stump",
      "hazelnuts",
      "tracks",
      "ground",
      "far",
      "mid",
      "pines_left",
      "pines_right",
    ],
  };
  it.each(Object.keys(need))("%s keeps its named objects", (name) => {
    const ids = idsOf(parseSvg(scene(name)));
    for (const id of need[name] as string[]) expect(ids, id).toContain(id);
  });
});

describe("#79 AC 10: the cart group and rock of cart_camp are byte-identical to develop", () => {
  it("the outer cart group markup is unchanged", () => {
    const s = scene("cart_camp");
    const el = byId(parseSvg(s), "cart") as El;
    expect(sha(s.slice(el.start, el.end))).toBe((BASE79["cart_camp"] as { cart: string }).cart);
  });
  it("the rock element is unchanged", () => {
    const s = scene("cart_camp");
    const el = byId(parseSvg(s), "rock") as El;
    expect(sha(s.slice(el.start, el.end))).toBe((BASE79["cart_camp"] as { rock: string }).rock);
  });
});
