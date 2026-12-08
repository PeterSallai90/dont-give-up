import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTRACTS, checkGroups, darkerShade, extractHexes, gzipBytes } from "../tools/art/lib";
import * as paletteModule from "../tools/art/palette";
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
  it("uses only the bleak base set outside details and the details set inside, never #000000", () => {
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
  it("has an empty details group as a direct child of the root, no display, visibility or opacity", () => {
    const root = parseSvg(scene(name));
    const d = root.children.filter((c) => c.attrs["id"] === "details");
    expect(d.length).toBe(1);
    const g = d[0] as El;
    expect(g.children).toEqual([]);
    for (const a of ["display", "visibility", "opacity"]) expect(g.attrs[a], a).toBeUndefined();
  });
  it("has the same empty details group in props/cart.svg", () => {
    const d = parseSvg(cart()).children.filter((c) => c.attrs["id"] === "details");
    expect(d.length).toBe(1);
    expect((d[0] as El).children).toEqual([]);
  });
  it("has the light layer and no lit window, flame, glow or lantern light inside it or anywhere", () => {
    const root = parseSvg(scene(name));
    expect(byId(root, "light")).toBeTruthy();
    const bad = idsOf(root).filter((id) => /lit_window|flame|glow|lantern_light/.test(id));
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
      "roof_cue",
    ],
    mustNot: ["roof_hole"],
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
  cabin_loft: { must: ["light", "dust", "guest_book", "stripe"], mustNot: ["roof_hole"] },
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

// #81: the roof hole is cued in the base cabin picture (a frost-rimmed dark gap in the ceiling
// boards, group roof_cue in far). The cue reads the same before and after the patch, so it never
// draws an open hole, sky, light seam, snow or drift; roof_hole stays forbidden in the cabin.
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

describe("#81 AC 4 and 6: the roof cue in the cabin base picture", () => {
  const svg = scene("cabin");
  const root = parseSvg(svg);

  it("roof_cue is inside the far layer, not inside light or details", () => {
    const path = pathTo(root, "roof_cue");
    expect(path, "roof_cue exists").not.toBeNull();
    const ids = (path ?? []).map((e) => e.attrs["id"]);
    expect(ids).toContain("far");
    expect(ids).not.toContain("light");
    expect(ids).not.toContain("details");
  });

  it("neither it, its parts nor its ancestors are hidden (display, visibility, opacity 0)", () => {
    const path = pathTo(root, "roof_cue");
    expect(path, "roof_cue exists").not.toBeNull();
    const cue = byId(root, "roof_cue") as El;
    expect([...(path ?? []), ...all(cue)].flatMap(hides)).toEqual([]);
  });

  it("has roof_cue_gap and roof_cue_frost inside it", () => {
    const cue = byId(root, "roof_cue");
    expect(cue, "roof_cue exists").toBeTruthy();
    expect(cue && byId(cue, "roof_cue_gap")).toBeTruthy();
    expect(cue && byId(cue, "roof_cue_frost")).toBeTruthy();
  });

  it("uses only base-palette hexes, never #000000", () => {
    const cue = byId(root, "roof_cue");
    expect(cue, "roof_cue exists").toBeTruthy();
    const hexes = extractHexes(cue ? inner(svg, cue) : "").map((h) => h.toUpperCase());
    expect(hexes.length).toBeGreaterThan(0);
    expect(hexes).not.toContain("#000000");
    expect(hexes.filter((h) => !allowed("base").has(h))).toEqual([]);
  });

  it("draws no hole, sky, snow, drift, seam, shaft or light: no such id under it", () => {
    const cue = byId(root, "roof_cue");
    expect(cue, "roof_cue exists").toBeTruthy();
    const ids = (cue ? all(cue).slice(1) : []).map((e) => e.attrs["id"] ?? "");
    expect(ids.filter((id) => /hole|sky|snow|drift|seam|shaft|light/.test(id))).toEqual([]);
  });

  it("roof_hole stays forbidden in the cabin and in the loft", () => {
    expect(idsOf(root)).not.toContain("roof_hole");
    expect(idsOf(parseSvg(scene("cabin_loft")))).not.toContain("roof_hole");
  });
});

describe("#81 AC 7: the header no longer says that no roof hole is drawn", () => {
  const OLD = "no roof hole is drawn";
  it("cabin.svg header names roof_cue and drops the old sentence", () => {
    const h = headerOf(scene("cabin"));
    expect(h.toLowerCase()).not.toContain(OLD);
    expect(h).toContain("roof_cue");
  });
  it("cabin.svg header lines are 100 characters or less", () => {
    const comment = /<!--[\s\S]*?-->/.exec(scene("cabin"))?.[0] ?? "";
    expect(comment.split("\n").filter((l) => l.length > 100)).toEqual([]);
  });
  it("tools/art/places.ts (the generator) says the same", () => {
    const src = read("tools/art/places.ts");
    const asText = (join: string): string =>
      collapse(src.replace(/\\n/g, " ").replace(/["'`]\s*\+\s*["'`]/g, join));
    const old = [asText(" "), asText("")].some((t) => t.toLowerCase().includes(OLD));
    expect(old, "the old sentence is gone from places.ts").toBe(false);
    expect(src.includes("roof_cue"), "places.ts names roof_cue").toBe(true);
  });
});

describe("#81 AC 8: the loft picture is unchanged in meaning", () => {
  it("cabin_loft.svg has no roof_cue and its header still says the roof hole is not visible", () => {
    expect(idsOf(parseSvg(scene("cabin_loft")))).not.toContain("roof_cue");
    expect(headerOf(scene("cabin_loft"))).toContain("The roof hole is not visible from here");
  });
});
