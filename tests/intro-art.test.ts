import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  extractHexes,
  gzipBytes,
  hexToRgb,
  relativeLuminance,
  darkerShade,
  findById,
  leafSignature,
  parseSvgTree,
  shapeBox,
  type ArtNode,
} from "../tools/art/lib";
import {
  BEATS,
  apply,
  area,
  beatFile,
  beatSvg,
  contactGap,
  count,
  dataNewSigs,
  drawnShareInside,
  find,
  introDir,
  leafBox,
  lib,
  need,
  notIn,
  outer,
  palette,
  rel,
  rules,
  snowParts,
  sources,
  squash,
  topIds,
  topLevel,
  withAncestors,
  type Box,
  type Matrix,
} from "./helpers/intro";
import { all, parseSvg } from "./helpers/svg-art";

// #66: the five intro stills (foreground layers). Reads the real files; no canvas.
// Failing until the technical-artist adds tools/art/intro-rules.ts, the lib.ts geometry helpers,
// the palette scopes and src/assets/intro/beat_1.svg to beat_5.svg.

const TABLE: Record<number, { required: string[]; optional: string[] }> = {
  1: {
    required: ["harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    optional: ["snow", "cart_front"],
  },
  2: {
    required: ["rock_sliver", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    optional: ["snow", "cart_front"],
  },
  3: {
    required: ["wolves", "harness", "horse", "cart", "carter"],
    optional: ["snow", "cart_front"],
  },
  4: {
    required: ["wolves", "harness", "horse", "cart", "carter"],
    optional: ["snow", "cart_front"],
  },
  5: { required: ["mira", "lili", "dani", "stars"], optional: ["snow"] },
};
const GROUP_SET = [
  "snow",
  "rock_sliver",
  "wolves",
  "harness",
  "horse",
  "cart",
  "cart_front",
  "carter",
  "mira",
  "lili",
  "dani",
  "stars",
];
const CART_GROUPS = new Set(["cart", "cart_front"]);
const FORBIDDEN_HEX = ["#000000", "#D62828", "#F77F00", "#B25B00"];
const FIGURES = ["mira", "lili", "dani"] as const;

describe("AC 1: the files (real directory)", () => {
  it("src/assets/intro holds exactly beat_1.svg to beat_5.svg", () => {
    expect(readdirSync(rel(introDir)).sort()).toEqual(BEATS.map(beatFile));
  });
  it.each(BEATS)("beat_%i.svg has viewBox 0 0 1600 1200 and a root id equal to its name", (n) => {
    const svg = beatSvg(n);
    expect(svg, beatFile(n)).toMatch(/<svg\b[^>]*viewBox="0 0 1600 1200"/);
    expect(parseSvg(svg).attrs["id"], beatFile(n)).toBe(`beat_${n}`);
  });
  it("the rules module names the files, the 12 groups and the group set per beat (contract)", async () => {
    const R = await rules();
    expect([...R.INTRO_FILES]).toEqual(BEATS.map(beatFile));
    expect([...R.INTRO_GROUPS].sort()).toEqual([...GROUP_SET].sort());
    for (const n of BEATS) {
      const g = R.BEAT_GROUPS[beatFile(n)];
      expect(g, beatFile(n)).toBeTruthy();
      expect([...(g?.required ?? [])].sort(), beatFile(n)).toEqual(
        [...(TABLE[n]?.required ?? [])].sort(),
      );
      expect([...(g?.optional ?? [])].sort(), beatFile(n)).toEqual(
        [...(TABLE[n]?.optional ?? [])].sort(),
      );
    }
  });
});

describe.each(BEATS)("AC 2: beat_%i.svg is a transparent layer of named groups", (n) => {
  it("no element covers 95 percent of the board in both width and height", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const big: string[] = [];
    for (const { el, chain } of withAncestors(svg)) {
      if (!["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"].includes(el.name))
        continue;
      const b = leafBox(L, svg, el, chain);
      if (b && (b.x1 - b.x0) / 1600 >= 0.95 && (b.y1 - b.y0) / 1200 >= 0.95)
        big.push(el.attrs["id"] ?? el.name);
    }
    expect(big, "a backdrop-sized element").toEqual([]);
  });
  it("has no filter, mask, blend mode, image, text, display none or visibility", () => {
    const svg = beatSvg(n);
    const names = all(parseSvg(svg)).map((e) => e.name);
    for (const bad of ["filter", "mask", "image", "text", "tspan", "foreignObject", "use", "style"])
      expect(names, bad).not.toContain(bad);
    expect(svg).not.toMatch(/mix-blend-mode|isolation:|<filter|<mask|<image|<text/);
    expect(svg).not.toMatch(/display\s*[:=]\s*"?none/);
    expect(svg).not.toMatch(/visibility/);
  });
  it("its direct children are the table's groups: all required, none outside required and optional", () => {
    const ids = topIds(beatSvg(n));
    expect(topLevel(beatSvg(n)).length, "every direct child has an id").toBe(ids.length);
    const t = TABLE[n];
    expect(t).toBeTruthy();
    for (const r of t?.required ?? []) expect(ids, r).toContain(r);
    const allowed = new Set([...(t?.required ?? []), ...(t?.optional ?? [])]);
    expect(ids.filter((i) => !allowed.has(i))).toEqual([]);
    expect(new Set(ids).size, "a top-level group twice").toBe(ids.length);
  });
  it("has no family group, unique ids, no look_* id and figure-prefixed part ids", () => {
    const svg = beatSvg(n);
    const ids = all(parseSvg(svg)).flatMap((e) => (e.attrs["id"] ? [e.attrs["id"]] : []));
    expect(ids).not.toContain("family");
    expect(
      ids.filter((i, k) => ids.indexOf(i) !== k),
      "duplicate ids",
    ).toEqual([]);
    expect(ids.filter((i) => /^look_/.test(i))).toEqual([]);
    for (const fig of ["mira", "lili", "dani", "carter", "horse"]) {
      const g = find(svg, fig);
      if (!g) continue;
      const inner = all(g)
        .slice(1)
        .flatMap((e) => (e.attrs["id"] ? [e.attrs["id"]] : []));
      expect(
        inner.filter((i) => !i.startsWith(fig + "_")),
        fig,
      ).toEqual([]);
    }
  });
  it("has one pivot on horse_head (when drawn) and on stars", () => {
    const svg = beatSvg(n);
    for (const id of ["horse_head", "stars"]) {
      const e = find(svg, id);
      if (id === "horse_head" && n === 5) continue;
      if (id === "stars" && n !== 5) continue;
      expect(e, id).toBeTruthy();
      expect(e?.attrs["data-pivot"], id).toMatch(/^-?[\d.]+[ ,]+-?[\d.]+$/);
    }
  });
});

describe.each(BEATS)("AC 3: beat_%i.svg colours", (n) => {
  const forGroup = (id: string): "base" | "worn" | "carter_stills" | "stars" =>
    id === "carter"
      ? "carter_stills"
      : ["mira", "lili", "dani"].includes(id)
        ? "worn"
        : id === "stars"
          ? "stars"
          : "base";
  it("each group uses only its palette scope, never #000000, #D62828, #F77F00 or #B25B00", async () => {
    const svg = beatSvg(n);
    const P = await palette();
    const up = (s: Set<string>): Set<string> => new Set([...s].map((h) => h.toUpperCase()));
    expect(extractHexes(svg).filter((h) => FORBIDDEN_HEX.includes(h))).toEqual([]);
    for (const g of topLevel(svg)) {
      const id = g.attrs["id"] ?? "?";
      const hexes = extractHexes(svg.slice(g.start, g.end));
      const scope = forGroup(id);
      const ok =
        scope === "stars"
          ? new Set([...up(P.allowedHexes("base")), ...up(P.allowedHexes("worn"))])
          : up(P.allowedHexes(scope));
      expect(
        hexes.filter((h) => !ok.has(h)),
        `${id} outside ${scope}`,
      ).toEqual([]);
    }
  });
  it("the rust accent appears outside the cart only in harness; horse, wolves and snow use none", () => {
    const svg = beatSvg(n);
    const rustHex = ["#9A4B3C", "#6F362B"];
    // the shade of #9A4B3C is made by darkerShade; accept both spellings
    rustHex.push(darkerShade("#9A4B3C").toUpperCase());
    const withRust = topLevel(svg)
      .filter((g) => !CART_GROUPS.has(g.attrs["id"] ?? ""))
      .filter((g) => extractHexes(svg.slice(g.start, g.end)).some((h) => rustHex.includes(h)))
      .map((g) => g.attrs["id"]);
    expect(
      withRust.filter((i) => i !== "harness"),
      "rust outside harness and cart",
    ).toEqual([]);
    expect(withRust.length).toBeLessThanOrEqual(1);
  });
  it("a muffler in the muted tone and no gaunt, mended or #20 family tone in the family groups", async () => {
    const svg = beatSvg(n);
    const P = await palette();
    const worn = new Set([...P.allowedHexes("worn")].map((h) => h.toUpperCase()));
    for (const bad of ["#D9CCBF", "#CFB4B0", "#F0B98F", "#EE9382", "#E8B98F", "#E8877A", "#D62828"])
      expect(worn.has(bad), `worn scope must not allow ${bad}`).toBe(false);
    expect(worn.has("#E1C2A8")).toBe(true);
    expect(worn.has("#D7A49D")).toBe(true);
    for (const fig of FIGURES) {
      const g = find(svg, fig);
      if (g) expect(extractHexes(svg.slice(g.start, g.end)), fig).not.toContain("#BF7340");
    }
  });
});

describe.each(BEATS)("AC 4: beat_%i.svg size", (n) => {
  it("is under 150 KB gzip (level 9)", () => {
    const bytes = gzipBytes(beatSvg(n));
    console.warn(`${beatFile(n)} gzip ${bytes} B (${(bytes / 1024).toFixed(1)} KB)`);
    expect(bytes).toBeLessThan(150 * 1024);
  });
});

describe.each([3, 4] as const)("AC 6: the wolves of beat_%i.svg", (n) => {
  const minH = 100;
  const maxH = 144;
  const wolves = (svg: string): string[] =>
    (find(svg, "wolves")?.children ?? []).map((c) => c.attrs["id"] ?? "");
  it("is a pack of 2 or 3 wolves named wolf_1 to wolf_3", () => {
    const ids = wolves(beatSvg(n));
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.length).toBeLessThanOrEqual(3);
    for (const id of ids) expect(id).toMatch(/^wolf_[123]$/);
  });
  it("every wolf is 100 to 144 units tall, in the strip, in the far band and 300 units foot to foot from the cart", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const cb = need(L, svg, "cart_body");
    const wh = need(L, svg, "wheels");
    const foot = [(cb.x0 + cb.x1) / 2, wh.y1] as const;
    for (const id of wolves(svg)) {
      const b = need(L, svg, id);
      expect(b.y1 - b.y0, `${id} height`).toBeLessThanOrEqual(maxH);
      expect(b.y1 - b.y0, `${id} height`).toBeGreaterThanOrEqual(minH);
      expect(b.x0, `${id} x0`).toBeGreaterThanOrEqual(1056);
      expect(b.x1, `${id} x1`).toBeLessThanOrEqual(1138);
      expect(b.y0, `${id} top`).toBeGreaterThanOrEqual(240);
      expect(b.y1, `${id} feet`).toBeGreaterThanOrEqual(600);
      expect(b.y1, `${id} feet`).toBeLessThanOrEqual(700);
      const d = Math.hypot((b.x0 + b.x1) / 2 - foot[0], b.y1 - foot[1]);
      expect(d, `${id} foot distance`).toBeGreaterThanOrEqual(300);
    }
  });
  it("no wolf overlaps horse, carter, cart_body, tarp or trunk by more than 25 percent, nor the shaft strokes", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const cb = need(L, svg, "cart_body");
    const widened: Box = { ...cb, x1: Math.max(cb.x1, 1068) };
    for (const id of wolves(svg)) {
      const w = need(L, svg, id);
      for (const other of ["horse", "carter", "cart_body", "tarp", "trunk"])
        expect(L.overlapShare(w, need(L, svg, other)), `${id} over ${other}`).toBeLessThanOrEqual(
          0.25,
        );
      expect(L.overlapShare(w, widened), `${id} over widened cart_body`).toBeLessThanOrEqual(0.25);
      expect(
        L.strokeCoverage(svg, "shafts", w),
        `${id} over the shaft strokes`,
      ).toBeLessThanOrEqual(0.25);
    }
  });
  it("wolves overlap each other by at most 50 percent of the smaller box", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const bs = wolves(svg).map((id) => need(L, svg, id));
    for (const a of bs)
      for (const b of bs) {
        if (a === b || area(a) > area(b)) continue;
        expect(L.overlapShare(a, b)).toBeLessThanOrEqual(0.5);
      }
  });
  it("is a flat silhouette in dark bleak colours: no light shape (no eyes, no teeth)", () => {
    const g = find(beatSvg(n), "wolves");
    expect(g).toBeTruthy();
    const svg = beatSvg(n);
    for (const hex of extractHexes(svg.slice(g?.start ?? 0, g?.end ?? 0))) {
      const [r, gr, b] = hexToRgb(hex);
      expect(relativeLuminance(r, gr, b), `${hex} is too light for a silhouette`).toBeLessThan(
        0.35,
      );
    }
  });
});

describe("AC 6: no wolf in beats 1, 2 and 5", () => {
  it.each([1, 2, 5])("beat_%i.svg has no wolves group and no wolf id", (n) => {
    const svg = beatSvg(n);
    expect(topIds(svg)).not.toContain("wolves");
    expect(all(parseSvg(svg)).filter((e) => /^wolf/.test(e.attrs["id"] ?? ""))).toEqual([]);
  });
});

describe("AC 7 (boxes): beat 4 and the family-free beats 3 and 4", () => {
  it.each([3, 4])("beat_%i.svg shows no family member", (n) => {
    const ids = topIds(beatSvg(n));
    for (const f of FIGURES) expect(ids).not.toContain(f);
  });
  it("beat_4.svg: the horse box is at least 70 percent of the beat 3 horse box in width and height", async () => {
    const L = await lib();
    const h3 = need(L, beatSvg(3), "horse");
    const h4 = need(L, beatSvg(4), "horse");
    expect(h4.x1 - h4.x0, "width").toBeGreaterThanOrEqual(0.7 * (h3.x1 - h3.x0));
    expect(h4.y1 - h4.y0, "height").toBeGreaterThanOrEqual(0.7 * (h3.y1 - h3.y0));
  });
  it("beat_4.svg: the horse lies in x 880 to 1138 and y 640 to 860, head tip x 1070 to 1138", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const h = need(L, svg, "horse");
    expect(h.x0).toBeGreaterThanOrEqual(880);
    expect(h.x1).toBeLessThanOrEqual(1138);
    expect(h.y0).toBeGreaterThanOrEqual(640);
    expect(h.y1).toBeLessThanOrEqual(860);
    const head = need(L, svg, "horse_head");
    expect(head.x1).toBeGreaterThanOrEqual(1070);
    expect(head.x1).toBeLessThanOrEqual(1138);
  });
  it("beat_4.svg: the horse covers at most 25 percent of cart_body and does not touch the trunk", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const h = need(L, svg, "horse");
    expect(L.overlapShare(need(L, svg, "cart_body"), h)).toBeLessThanOrEqual(0.25);
    expect(L.overlapShare(need(L, svg, "trunk"), h)).toBe(0);
  });
  it("beat_4.svg: at most 25 percent of the drawn harness straps lie under the horse box", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const share = drawnShareInside(L, svg, "harness", need(L, svg, "horse"));
    expect(share, "share of the straps under the horse").toBeLessThanOrEqual(0.25);
  });
  it("beat_4.svg: John is at least 150 tall, in x 880 to 1070, top at y 560 or more, and overlaps the horse", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const j = need(L, svg, "carter");
    expect(j.y1 - j.y0, "John's height").toBeGreaterThanOrEqual(150);
    expect(j.x0).toBeGreaterThanOrEqual(880);
    expect(j.x1).toBeLessThanOrEqual(1070);
    expect(j.y0).toBeGreaterThanOrEqual(560);
    expect(L.overlapShare(j, need(L, svg, "horse")), "John overlaps the horse box").toBeGreaterThan(
      0,
    );
  });
});

describe("AC 18: beat_5.svg ground contact (box check)", () => {
  // Contract: snow-group leaves of at most 14 units height are flat contact shapes, taller ones are
  // heaps; mira, lili, dani and every heap need a contact shape (>= 70 percent of the width, centre
  // within 20 percent, bottom edge inside it) or must sit >= 8 units into a bigger heap (tests/helpers).
  it("Mira, Lili and Dani each stand on a contact shape or a bigger heap", async () => {
    const L = await lib();
    const svg = beatSvg(5);
    const parts = snowParts(L, svg);
    for (const id of FIGURES) {
      const b = need(L, svg, id);
      expect(contactGap(b, parts), `${id} (box ${JSON.stringify(b)}) floats`).toBe("");
    }
  });
  it("every snow heap in beat 5 has a contact shape under it or is sunk into a bigger heap", async () => {
    const L = await lib();
    const parts = snowParts(L, beatSvg(5));
    const heaps = parts.filter((p) => p.box.y1 - p.box.y0 > 14);
    for (const p of heaps)
      expect(
        contactGap(p.box, parts, p),
        `heap ${p.id} (box ${JSON.stringify(p.box)}) floats`,
      ).toBe("");
  });
});

describe.each(BEATS)("AC 9 (a, a2, a3): beat_%i.svg boxes", (n) => {
  it("the story carriers lie in x 530 to 1070 and start above y 800", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    for (const id of ["carter", "mira", "lili", "dani", "trunk"]) {
      // beat 4: John is measured at x 880 to 1070 and the trunk is not required (AC 9 a)
      if (n === 4 && id === "trunk") continue;
      const b = L.groupBox(svg, id);
      if (!b) continue;
      expect(b.x0, `${id} x0`).toBeGreaterThanOrEqual(n === 4 && id === "carter" ? 880 : 530);
      expect(b.x1, `${id} x1`).toBeLessThanOrEqual(1070);
      expect(b.y0, `${id} top`).toBeLessThan(800);
    }
  });
  it("cart_body and tarp lie inside x 462 to 1138", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    // Beats 3 and 4 copy cart_camp's whole tarp (AC 11), whose extra hanging sheet reaches x 356:
    // there the tarp is measured on the leaves cart.svg's tarp also has (decision on #66).
    const narrow = n === 3 || n === 4;
    const tarpBox = (): Box | null => {
      const cartSrc = sources().cart;
      const tarp = findById(parseSvgTree(svg), "tarp");
      const srcTarp = findById(parseSvgTree(cartSrc), "tarp");
      if (!tarp || !srcTarp) return null;
      const leaves = (e: ArtNode): ArtNode[] =>
        e.name !== "g" && e.children.length === 0 ? [e] : e.children.flatMap(leaves);
      const want = new Set(
        leaves(srcTarp).map((l) => leafSignature(cartSrc.slice(l.start, l.end))),
      );
      const found = leaves(tarp).filter((l) => want.has(leafSignature(svg.slice(l.start, l.end))));
      expect(found.length, "all of cart.svg's tarp leaves are found").toBe(want.size);
      expect(want.size).toBeGreaterThan(0);
      let box: Box | null = null;
      for (const l of found) {
        const b = shapeBox(l);
        if (!b) continue;
        box = box
          ? {
              x0: Math.min(box.x0, b.x0),
              y0: Math.min(box.y0, b.y0),
              x1: Math.max(box.x1, b.x1),
              y1: Math.max(box.y1, b.y1),
            }
          : b;
      }
      return box;
    };
    for (const id of ["cart_body", "tarp"]) {
      const b = id === "tarp" && narrow ? tarpBox() : L.groupBox(svg, id);
      if (!b) continue;
      expect(b.x0, id).toBeGreaterThanOrEqual(462);
      expect(b.x1, id).toBeLessThanOrEqual(1138);
    }
  });
  it("beats 1 to 3: the horse box starts at x 1060 or less; beat 3: its top is at y 600 or more", async () => {
    if (n > 3) return;
    const L = await lib();
    const h = need(L, beatSvg(n), "horse");
    expect(h.x0).toBeLessThanOrEqual(1060);
    if (n === 3) expect(h.y0).toBeGreaterThanOrEqual(600);
  });
});

describe("AC 11: the cart", () => {
  const cartIds = (): string[] => {
    const cart = find(sources().cart, "cart");
    return (cart?.children ?? []).flatMap((c) => (c.attrs["id"] ? [c.attrs["id"]] : []));
  };
  const wheelHub = (): { x: number; y: number; r: number } => ({ x: 962, y: 790, r: 71.8 });
  const matrixOf = async (n: number, id = "cart"): Promise<Matrix> => {
    const L = await lib();
    return L.parseTransform(find(beatSvg(n), id)?.attrs["transform"]);
  };

  it.each([1, 2])(
    "beat_%i.svg: every cart.svg child is in the file once, its paths unchanged",
    async (n) => {
      const L = await lib();
      const svg = beatSvg(n);
      const src = sources().cart;
      expect(cartIds().length).toBeGreaterThan(5);
      for (const id of cartIds()) {
        expect(count(svg, id), `${id} appears once`).toBe(1);
        expect(L.leafSignatures(svg, id), id).toEqual(L.leafSignatures(src, id));
      }
    },
  );
  it("beat_1.svg: the cart group is a translate only, x -60 to -30; the tarp stays at x 496 or more", async () => {
    const L = await lib();
    const m = await matrixOf(1);
    expect(m.slice(0, 4)).toEqual([1, 0, 0, 1]);
    expect(m[4]).toBeGreaterThanOrEqual(-60);
    expect(m[4]).toBeLessThanOrEqual(-30);
    expect(need(L, beatSvg(1), "tarp").x0).toBeGreaterThanOrEqual(496);
  });
  it("beat_2.svg: the cart group rotates 20 to 25 degrees counter-clockwise, records its pivot, the hub is on the rock", async () => {
    const m = await matrixOf(2);
    const deg = (-Math.atan2(m[1], m[0]) * 180) / Math.PI;
    expect(deg).toBeGreaterThanOrEqual(20);
    expect(deg).toBeLessThanOrEqual(25);
    expect(Math.hypot(m[0], m[1]), "no scale").toBeCloseTo(1, 3);
    expect(find(beatSvg(2), "cart")?.attrs["data-pivot"]).toMatch(/^-?[\d.]+[ ,]+-?[\d.]+$/);
    const h = wheelHub();
    const [x, y] = apply(m, h.x, h.y);
    expect(x, "front hub x").toBeGreaterThanOrEqual(905);
    expect(x, "front hub x").toBeLessThanOrEqual(1075);
    expect(
      Math.abs(y + h.r - 788),
      "lowest point of the front wheel against the rock top",
    ).toBeLessThanOrEqual(20);
  });
  it.each([1, 2])(
    "beat_%i.svg: cart_front, when drawn, carries the cart's transform",
    async (n) => {
      const L = await lib();
      const svg = beatSvg(n);
      const f = find(svg, "cart_front");
      if (!f) return;
      const a = L.parseTransform(f.attrs["transform"]);
      const b = await matrixOf(n);
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i] ?? 0, 6));
    },
  );
  it.each([1, 2])(
    "beat_%i.svg: only shafts and lantern (beat 2 also tarp, trunk, tag, rope) carry their own transform",
    (n) => {
      const svg = beatSvg(n);
      const own = new Set(
        n === 1 ? ["shafts", "lantern"] : ["shafts", "lantern", "tarp", "trunk", "tag", "rope"],
      );
      const ids = new Set(cartIds());
      const bad: string[] = [];
      for (const { el, chain } of withAncestors(svg)) {
        if (!el.attrs["transform"]) continue;
        const inCart = chain.some((c) => CART_GROUPS.has(c.attrs["id"] ?? ""));
        if (!inCart || CART_GROUPS.has(el.attrs["id"] ?? "")) continue;
        const nearest = [...chain].reverse().find((c) => ids.has(c.attrs["id"] ?? ""));
        const id = nearest?.attrs["id"] ?? "";
        if (!own.has(id)) bad.push(id || el.name);
      }
      expect(bad).toEqual([]);
    },
  );
  it.each([3, 4])(
    "beat_%i.svg: the cart is the cart group of cart_camp.svg, transform included",
    (n) => {
      const svg = beatSvg(n);
      const camp = outer(sources().cartCamp, "cart");
      expect(squash(outer(svg, "cart"))).toBe(squash(camp));
      expect(camp).toMatch(/transform="[^"]+"/);
      expect(topIds(svg)).not.toContain("cart_front");
    },
  );
});

describe("AC 12: the family is the worn look", () => {
  const WORN = [
    "leg_right",
    "leg_left",
    "look_worn_arm_right",
    "look_worn_arm_left",
    "look_worn_body",
    "look_worn_head",
    "look_worn_accent",
    "accent_arm_right",
    "accent_arm_left",
    "eyes_open",
    "eyes_closed",
    "face_neutral",
    "face_happy",
    "face_worried",
  ];
  const OTHER = [
    "look_gaunt_arm_right",
    "look_gaunt_arm_left",
    "look_gaunt_body",
    "look_gaunt_head",
    "look_gaunt_accent",
    "look_mended_arm_right",
    "look_mended_arm_left",
    "look_mended_body",
    "look_mended_head",
    "look_mended_accent",
    "look_mended_smile",
  ];
  it.each([1, 2, 5])(
    "beat_%i.svg: head and body paths are the worn paths of mira, lili and dani",
    async (n) => {
      const L = await lib();
      const svg = beatSvg(n);
      const src = sources();
      for (const fig of FIGURES) {
        const file = src[fig];
        const sigs = (ids: string[]): string[] => ids.flatMap((id) => L.leafSignatures(file, id));
        const smile = L.leafSignatures(file, "look_mended_smile");
        // Shared accent leaves outside any look_* subgroup (Dani's hat) are worn-look paths too.
        const accent = findById(parseSvgTree(file), "accent");
        const sharedAccent: string[] = [];
        const walk = (e: ArtNode): void => {
          if (e.name !== "g" && e.children.length === 0)
            sharedAccent.push(leafSignature(file.slice(e.start, e.end)));
          else if (!/^look_/.test(e.attrs["id"] ?? "")) e.children.forEach(walk);
        };
        accent?.children.forEach(walk);
        const wornPool = [...sigs(WORN), ...sharedAccent].filter((s) => !smile.includes(s));
        const newSet = dataNewSigs(L, svg, fig);
        const own = notIn(L.leafSignatures(svg, fig), newSet.sigs);
        expect(own.length, `${fig} has drawn paths`).toBeGreaterThan(0);
        expect(
          notIn(own, wornPool),
          `${fig}: paths that are not the worn paths (new shapes go in data-new)`,
        ).toEqual([]);
        const wornOnly = new Set(wornPool);
        const forbidden = sigs(OTHER).filter((s) => !wornOnly.has(s));
        expect(
          own.filter((s) => forbidden.includes(s)),
          `${fig}: gaunt or mended path`,
        ).toEqual([]);
      }
    },
  );
  it.each([1, 2, 5])(
    "beat_%i.svg: every data-new wrapper in a figure is named and stays in worn tones",
    async (n) => {
      const L = await lib();
      const P = await palette();
      const svg = beatSvg(n);
      const worn = new Set([...P.allowedHexes("worn")].map((h) => h.toUpperCase()));
      for (const fig of FIGURES) {
        const { kinds } = dataNewSigs(L, svg, fig);
        for (const k of kinds) expect(k.length, `${fig} data-new`).toBeGreaterThan(0);
        const g = find(svg, fig);
        for (const e of all(g ?? parseSvg("<svg/>")).filter(
          (x) => x.attrs["data-new"] !== undefined,
        ))
          expect(
            extractHexes(svg.slice(e.start, e.end)).filter((h) => !worn.has(h)),
            `${fig} ${e.attrs["data-new"]}`,
          ).toEqual([]);
      }
    },
  );
});

describe("AC 13: old John", () => {
  const MUFFLER = "#BF7340";
  const recolour = (s: string): string =>
    s.replace(/#F77F00/gi, MUFFLER).replace(/#B25B00/gi, darkerShade(MUFFLER).toUpperCase());
  const IDS = [
    "leg_right",
    "leg_left",
    "arm_right",
    "arm_left",
    "body",
    "head",
    "accent",
    "eyes_open",
    "eyes_closed",
    "face_neutral",
    "face_happy",
    "face_worried",
  ];
  it("the muffler tone is the table's #BF7340 and its shade", async () => {
    const P = await palette();
    const s = new Set([...P.allowedHexes("carter_stills")].map((h) => h.toUpperCase()));
    expect(s.has(MUFFLER)).toBe(true);
    expect(s.has(darkerShade(MUFFLER).toUpperCase())).toBe(true);
    expect(s.has("#F77F00")).toBe(false);
    expect(s.has("#B25B00")).toBe(false);
    expect(s.has("#C68B5E")).toBe(true);
  });
  it.each([1, 2, 3, 4])(
    "beat_%i.svg: John's paths are carter.svg's with a transform only, the muffler recoloured",
    async (n) => {
      const L = await lib();
      const svg = beatSvg(n);
      const src = sources().carter;
      const pool = IDS.flatMap((id) => L.leafSignatures(src, id)).map(recolour);
      const newSet = dataNewSigs(L, svg, "carter");
      const own = notIn(L.leafSignatures(svg, "carter"), newSet.sigs);
      expect(own.length).toBeGreaterThan(0);
      expect(
        notIn(own, pool),
        "paths that are not carter.svg's (new faces and hands go in data-new)",
      ).toEqual([]);
      for (const k of newSet.kinds)
        expect(k, "data-new on John is for faces and hands only").toMatch(/face|eye|mouth|hand/);
    },
  );
  it.each([1, 2, 3, 4])(
    "beat_%i.svg: John's hexes stay in carter.svg's tones plus the muted muffler",
    async (n) => {
      const P = await palette();
      const s = new Set([...P.allowedHexes("carter_stills")].map((h) => h.toUpperCase()));
      const g = find(beatSvg(n), "carter");
      expect(
        extractHexes(beatSvg(n).slice(g?.start ?? 0, g?.end ?? 0)).filter((h) => !s.has(h)),
      ).toEqual([]);
    },
  );
});
