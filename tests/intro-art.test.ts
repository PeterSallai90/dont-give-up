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
  EPS,
  FIG_NAMES,
  GROUND_TOL,
  beatSvg,
  cartBodyOutline,
  chainMatrix,
  contactGap,
  count,
  dataNewSigs,
  drawnShareInside,
  distBoxPt,
  drawnShare,
  find,
  footOf,
  groundGap,
  groundY,
  handBoxes,
  introDir,
  leafBox,
  lib,
  need,
  notIn,
  outer,
  palette,
  reinStrokes,
  rel,
  rightEdgeR,
  rules,
  snowParts,
  sources,
  squash,
  SHAPES,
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
    required: ["reins", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    optional: ["snow", "cart_front"],
  },
  2: {
    required: [
      "reins",
      "rock_sliver",
      "harness",
      "horse",
      "cart",
      "carter",
      "mira",
      "lili",
      "dani",
    ],
    optional: ["snow", "cart_front"],
  },
  3: {
    required: ["wolves", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    optional: ["snow", "cart_front"],
  },
  4: {
    required: ["wolves", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    optional: ["snow", "cart_front"],
  },
  5: { required: ["mira", "lili", "dani", "stars"], optional: ["snow"] },
};
const GROUP_SET = [
  "snow",
  "reins",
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
  it("the rules module names the files, the 13 groups (reins is new) and the group set per beat (contract)", async () => {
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
  it("every wolf is 100 to 144 units tall, in the far band and 300 units foot to foot from the cart", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const cb = need(L, svg, "cart_body");
    const wh = need(L, svg, "wheels");
    const foot = [(cb.x0 + cb.x1) / 2, wh.y1] as const;
    for (const id of wolves(svg)) {
      const b = need(L, svg, id);
      expect(b.y1 - b.y0, `${id} height`).toBeLessThanOrEqual(maxH);
      expect(b.y1 - b.y0, `${id} height`).toBeGreaterThanOrEqual(minH);
      expect(b.y0, `${id} top`).toBeGreaterThanOrEqual(240);
      expect(b.y1, `${id} feet`).toBeGreaterThanOrEqual(600);
      expect(b.y1, `${id} feet`).toBeLessThanOrEqual(700);
      const d = Math.hypot((b.x0 + b.x1) / 2 - foot[0], b.y1 - foot[1]);
      expect(d, `${id} foot distance`).toBeGreaterThanOrEqual(300);
    }
  });
  it(
    n === 3
      ? "beat 3: every wolf lies in the strip x 1056 to 1138"
      : "beat 4 (round 5): every wolf lies in x 904 to 1138 and ends at least 40 units left of John's box",
    async () => {
      const L = await lib();
      const svg = beatSvg(n);
      for (const id of wolves(svg)) {
        const b = need(L, svg, id);
        expect(b.x0, `${id} x0`).toBeGreaterThanOrEqual(n === 3 ? 1056 : 904);
        expect(b.x1, `${id} x1`).toBeLessThanOrEqual(1138);
        if (n === 4)
          expect(b.x1, `${id} gap to John`).toBeLessThanOrEqual(need(L, svg, "carter").x0 - 40);
      }
    },
  );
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
  it("(iii) no wolf box overlaps a family figure (0 percent) and every wolf foot is 300 from every family foot", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    for (const id of wolves(svg)) {
      const w = need(L, svg, id);
      const wf = footOf(w);
      for (const f of FIG_NAMES) {
        const fb = need(L, svg, f);
        expect(L.overlapShare(w, fb), `${id} over ${f}`).toBe(0);
        const ff = footOf(fb);
        expect(
          Math.hypot(wf[0] - ff[0], wf[1] - ff[1]),
          `${id} to ${f} foot to foot`,
        ).toBeGreaterThanOrEqual(300);
      }
    }
  });
  it.skipIf(n === 3)(
    "beat 4 (round 5): a wolf overlaps horse and carter by 0 percent",
    async () => {
      const L = await lib();
      const svg = beatSvg(4);
      for (const id of wolves(svg))
        for (const other of ["horse", "carter"])
          expect(L.overlapShare(need(L, svg, id), need(L, svg, other)), `${id} over ${other}`).toBe(
            0,
          );
    },
  );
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

describe("AC 7 (round 5): beat 4, horse and John ahead of the shafts", () => {
  // R = the largest right edge of the cart_body box, the wheels box and the rock path box (read from the files).
  const R = async (): Promise<number> => rightEdgeR(await lib(), beatSvg(4), sources().cartCamp);
  it("(a) the horse box starts between R and R + 25 and overlaps cart_body, wheels, tarp, trunk and the rock by 0 percent", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const r = await R();
    const h = need(L, svg, "horse");
    expect(h.x0, "horse left edge").toBeGreaterThanOrEqual(r - EPS);
    expect(h.x0, "horse left edge").toBeLessThanOrEqual(r + 25 + EPS);
    for (const id of ["cart_body", "wheels", "tarp", "trunk"])
      expect(L.overlapShare(h, need(L, svg, id)), `horse over ${id}`).toBe(0);
    const camp = sources().cartCamp;
    expect(find(camp, "rock"), "cart_camp.svg has the rock").toBeTruthy();
  });
  it("(a) the horse lies inside the board with its hooves on the road, y 640 to 880", async () => {
    const L = await lib();
    const h = need(L, beatSvg(4), "horse");
    expect(h.x1).toBeLessThanOrEqual(1600);
    expect(h.y1, "hooves").toBeGreaterThanOrEqual(640);
    expect(h.y1, "hooves").toBeLessThanOrEqual(880);
  });
  it("(b) the horse and old John are at least 100 percent of their beat 3 boxes in width and height", async () => {
    const L = await lib();
    for (const id of ["horse", "carter"]) {
      const b3 = need(L, beatSvg(3), id);
      const b4 = need(L, beatSvg(4), id);
      expect(b4.x1 - b4.x0, `${id} width`).toBeGreaterThanOrEqual(b3.x1 - b3.x0 - EPS);
      expect(b4.y1 - b4.y0, `${id} height`).toBeGreaterThanOrEqual(b3.y1 - b3.y0 - EPS);
    }
  });
  it("(c) John sits on the horse: at least 50 percent of his box over the horse box", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const j = need(L, svg, "carter");
    expect(L.overlapShare(j, need(L, svg, "horse")), "John over the horse").toBeGreaterThanOrEqual(
      0.5,
    );
  });
  it("(d) at most 25 percent of the drawn harness straps lie under the horse box", async () => {
    const L = await lib();
    const svg = beatSvg(4);
    const share = drawnShareInside(L, svg, "harness", need(L, svg, "horse"));
    expect(share, "share of the straps under the horse").toBeLessThanOrEqual(0.25);
  });
});

describe.each([3, 4, 5] as const)(
  "AC 18: beat_%i.svg ground contact (box check, same ground as the rear wheel)",
  (n) => {
    // Contract: G = lowest y of the transformed wheels group (beat 5: the cart of cart_camp.svg).
    // Snow-group leaves of at most 14 units height are flat contact shapes, taller ones are heaps;
    // mira, lili, dani and every heap have their bottom edge within 12 units of G, or rest on a bed or
    // heap that does, and a contact shape (>= 70 percent of the width, centre within 20 percent,
    // bottom edge inside it) or sit >= 8 units into a bigger heap (tests/helpers).
    const G = async (): Promise<number> =>
      groundY(await lib(), n === 5 ? sources().cartCamp : beatSvg(n));
    it("Mira, Lili and Dani each stand on a contact shape or a bigger heap", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      const parts = snowParts(L, svg);
      for (const id of FIGURES) {
        const b = need(L, svg, id);
        expect(contactGap(b, parts), `${id} (box ${JSON.stringify(b)}) floats`).toBe("");
      }
    });
    it("every snow heap has a contact shape under it or is sunk into a bigger heap", async () => {
      const L = await lib();
      const parts = snowParts(L, beatSvg(n));
      const heaps = parts.filter((p) => p.box.y1 - p.box.y0 > 14);
      for (const p of heaps)
        expect(
          contactGap(p.box, parts, p),
          `heap ${p.id} (box ${JSON.stringify(p.box)}) floats`,
        ).toBe("");
    });
    it("(1) the bottom edge of every figure and heap is within 12 units of the rear wheel's ground contact", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      const g = await G();
      const parts = snowParts(L, svg);
      for (const id of FIGURES)
        expect(groundGap(need(L, svg, id), parts, g), `${id} (G = ${g.toFixed(1)})`).toBe("");
      for (const p of parts.filter((q) => q.box.y1 - q.box.y0 > 14))
        expect(groundGap(p.box, parts, g, p), `heap ${p.id} (G = ${g.toFixed(1)})`).toBe("");
      expect(GROUND_TOL).toBe(12);
    });
  },
);

describe("AC 19: beat_3.svg, old John frozen, no hand on the cart", () => {
  it("no hand end of John lies within 4 units of the cart_body outline (filled leaf paths of cart_body, hands = #C68B5E leaves in his arm groups)", async () => {
    const L = await lib();
    const svg = beatSvg(3);
    const outline = cartBodyOutline(L, svg);
    expect(outline.length, "the cart body has an outline").toBeGreaterThan(50);
    const hands = handBoxes(L, svg);
    expect(hands.length, "John has hands").toBeGreaterThanOrEqual(2);
    for (const h of hands) {
      const d = Math.min(...outline.map((p) => distBoxPt(h.box, p)));
      expect(d, `hand ${h.where} against the cart_body outline`).toBeGreaterThan(4);
    }
  });
});

describe.each([3, 4] as const)(
  "AC 20: the family in beat_%i.svg lies where it wakes in beat 5",
  (n) => {
    it("(a, b) mira, lili and dani are drawn with the beat 5 ids, within 12 units in y and 24 in x of their beat 5 boxes", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      expect(topIds(svg)).toEqual(expect.arrayContaining([...FIG_NAMES]));
      for (const f of FIG_NAMES) {
        const b = need(L, svg, f);
        const r = need(L, beatSvg(5), f);
        expect(Math.abs(b.y1 - r.y1), `${f} bottom edge against beat 5`).toBeLessThanOrEqual(
          12 + EPS,
        );
        expect(
          Math.abs((b.x0 + b.x1) / 2 - (r.x0 + r.x1) / 2),
          `${f} centre x against beat 5`,
        ).toBeLessThanOrEqual(24 + EPS);
      }
    });
    it("(d) no closed-eye face, and no injury shape: no closed-eyes, tear, blood, wound, bump or dirt in a data-new kind", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      for (const f of FIG_NAMES) {
        const src = sources()[f];
        const open = new Set(L.leafSignatures(src, "eyes_open"));
        const closed = L.leafSignatures(src, "eyes_closed").filter((s) => !open.has(s));
        expect(closed.length, `${f}: the source has closed-eye shapes to forbid`).toBeGreaterThan(
          0,
        );
        const mine = new Set(L.leafSignatures(svg, f));
        expect(
          closed.filter((s) => mine.has(s)),
          `${f} shows a closed-eye face`,
        ).toEqual([]);
        for (const k of dataNewSigs(L, svg, f).kinds)
          expect(k, `${f} data-new`).not.toMatch(
            /closed|shut|sleep|tear|blood|wound|bump|dirt|limp|bent/,
          );
      }
    });
    it("(f) John, the horse and the wolves overlap no family figure (0 percent)", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      for (const f of FIG_NAMES)
        for (const other of ["carter", "horse", "wolves"])
          expect(L.overlapShare(need(L, svg, f), need(L, svg, other)), `${f} over ${other}`).toBe(
            0,
          );
    });
  },
);

describe.each([3, 4, 5] as const)(
  "AC 20 (c): the family in beat_%i.svg lies in front of the cart, not under it",
  (n) => {
    // Round 9 (BA decision on #66, the owner's "2 OK"): (i) each figure group is painted after every cart
    // group, (ii) 0 percent drawn overlap with the tarp (hanging sheet included), (iii) the foot point is at or
    // below the wheels' lowest y minus 12, (iv) the figure box touches or overlaps a cart box. (v) "still, not
    // unconscious" is manual. Beats 3 and 4 hold the cart; beat 5 is measured against the cart of
    // cart_camp.svg (its backdrop, which is always under the figures).
    const CART = ["cart_body", "wheels", "tarp", "trunk"] as const;
    it("(i) mira, lili and dani are painted after every cart group", () => {
      if (n === 5) return; // the cart is the backdrop of beat 5, not part of the file
      const svg = beatSvg(n);
      for (const g of CART) {
        const grp = find(svg, g);
        expect(grp, `${g} exists`).toBeDefined();
        for (const f of FIG_NAMES) {
          const fig = find(svg, f);
          expect(fig, `${f} exists`).toBeDefined();
          expect(fig?.start ?? 0, `${f} painted after ${g}`).toBeGreaterThanOrEqual(grp?.end ?? 0);
        }
      }
    });
    it("(ii) the drawn shapes of mira, lili and dani overlap the tarp (hanging sheet included) by 0 percent", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      const cartSvg = n === 5 ? sources().cartCamp : svg;
      need(L, cartSvg, "tarp");
      for (const f of FIG_NAMES) {
        need(L, svg, f);
        expect(drawnShare(L, svg, f, cartSvg, "tarp"), `${f} drawn over the tarp`).toBe(0);
      }
    }, 60000);
    it("(iii) the foot point of each figure is at or below the wheels' lowest y minus 12", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      const g = groundY(L, n === 5 ? sources().cartCamp : svg);
      for (const f of FIG_NAMES)
        expect(footOf(need(L, svg, f))[1], `${f} foot y against ${g - 12}`).toBeGreaterThanOrEqual(
          g - 12 - EPS,
        );
    });
    it("(iv) the box of each figure touches or overlaps a cart box", async () => {
      const L = await lib();
      const svg = beatSvg(n);
      const cartSvg = n === 5 ? sources().cartCamp : svg;
      const boxes = CART.map((g) => need(L, cartSvg, g));
      for (const f of FIG_NAMES) {
        const b = need(L, svg, f);
        expect(
          boxes.some((c) => b.x0 <= c.x1 && b.x1 >= c.x0 && b.y0 <= c.y1 && b.y1 >= c.y0),
          `${f} box touches a box of ${CART.join(", ")}`,
        ).toBe(true);
      }
    });
  },
);

describe("AC 8 / AC 20 (e): beat_5.svg, nobody has closed eyes", () => {
  it("mira, lili and dani show no closed-eye face", async () => {
    const L = await lib();
    const svg = beatSvg(5);
    for (const f of FIG_NAMES) {
      const src = sources()[f];
      const open = new Set(L.leafSignatures(src, "eyes_open"));
      const closed = L.leafSignatures(src, "eyes_closed").filter((s) => !open.has(s));
      const mine = new Set(L.leafSignatures(svg, f));
      expect(
        closed.filter((s) => mine.has(s)),
        `${f} shows a closed-eye face`,
      ).toEqual([]);
    }
  });
});

describe.each([1, 2] as const)("AC 21 / AC 22: beat_%i.svg, two reins held by old John", (n) => {
  // Contract: a top-level group `reins` holds exactly two stroke paths with the ids rein_near and
  // rein_far (a near-side and a far-side rein). A hand of John is a leaf filled #C68B5E inside
  // carter_arm_left, carter_arm_right or a data-new arm or hand wrapper (helpers: handBoxes).
  const strokes = async (): Promise<ReturnType<typeof reinStrokes>> =>
    reinStrokes(await lib(), beatSvg(n));
  it("(a) exactly two strokes, rein_near and rein_far", async () => {
    const s = await strokes();
    expect(s.map((r) => r.id).sort()).toEqual(["rein_far", "rein_near"]);
  });
  it("(b) each starts within 12 units of the horse head box, and the two starts are at least 8 units apart", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const head = need(L, svg, "horse_head");
    const s = await strokes();
    for (const r of s) expect(distBoxPt(head, r.start), `${r.id} start`).toBeLessThanOrEqual(12);
    const [p, q] = s;
    expect(
      Math.hypot((p?.start[0] ?? 0) - (q?.start[0] ?? 0), (p?.start[1] ?? 0) - (q?.start[1] ?? 0)),
    ).toBeGreaterThanOrEqual(8);
  });
  it("(c) each ends within 6 units of a hand of old John, one rein per hand (AC 22: his left hand holds one)", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    const hands = handBoxes(L, svg);
    expect(hands.length, "John has two hands").toBeGreaterThanOrEqual(2);
    const s = await strokes();
    const used = new Set<number>();
    for (const r of s) {
      let best = -1;
      let bestD = Infinity;
      hands.forEach((h, i) => {
        const d = distBoxPt(h.box, r.end);
        if (d < bestD && !used.has(i)) {
          bestD = d;
          best = i;
        }
      });
      expect(bestD, `${r.id} end to the nearest free hand`).toBeLessThanOrEqual(6);
      used.add(best);
    }
    expect(used.size).toBe(2);
  });
  it("(d) no rein starts or ends in the trunk, rope or tag box", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    for (const r of await strokes()) {
      // trunk and tag: the group box; rope: each leaf box (the group also holds the coil on the road)
      const boxes: [string, Box][] = [
        ["trunk", need(L, svg, "trunk")],
        ["tag", need(L, svg, "tag")],
      ];
      let k = 0;
      for (const { el, chain } of withAncestors(svg)) {
        if (
          chain[0]?.attrs["id"] !== "rope" ||
          !["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"].includes(el.name)
        )
          continue;
        const lb = leafBox(L, svg, el, chain);
        k++;
        if (lb) boxes.push([`rope leaf ${el.attrs["id"] ?? k}`, lb]);
      }
      for (const [id, b] of boxes) {
        expect(distBoxPt(b, r.start), `${r.id} start in ${id}`).toBeGreaterThan(0);
        expect(distBoxPt(b, r.end), `${r.id} end in ${id}`).toBeGreaterThan(0);
      }
    }
  });
  it("(e) the reins use bleak-set tones and not the rust accent", async () => {
    const P = await palette();
    const base = new Set([...P.allowedHexes("base")].map((h) => h.toUpperCase()));
    for (const r of await strokes())
      for (const hx of r.hexes) {
        expect(base.has(hx), `${r.id} ${hx} is a bleak-set tone`).toBe(true);
        expect(["#9A4B3C", "#6F362B"]).not.toContain(hx);
      }
  });
  it("AC 21 (d): no harness strap of any shape (path, line, polyline, rect, circle, ellipse, polygon) runs to the trunk or tag", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    expect(find(svg, "harness")).toBeTruthy();
    const luggage = ["trunk", "tag"] as const;
    const boxes = luggage.map((id) => [id, need(L, svg, id)] as const);
    let shapes = 0;
    for (const { el, chain } of withAncestors(svg)) {
      if (!SHAPES.has(el.name) || !chain.some((c) => c.attrs["id"] === "harness")) continue;
      shapes++;
      const open = chain
        .map((c) => (c.attrs["transform"] ? `<g transform="${c.attrs["transform"]}">` : "<g>"))
        .join("");
      const probe = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">${open}<g id="probe">${svg.slice(el.start, el.end)}</g>${"</g>".repeat(chain.length)}</svg>`;
      const m = chainMatrix(L, chain, el);
      const num = (k: string): number => Number(el.attrs[k] ?? 0);
      let ends: [number, number][] = [];
      let closed = true;
      if (el.name === "line") {
        closed = false;
        ends = [apply(m, num("x1"), num("y1")), apply(m, num("x2"), num("y2"))];
      } else if (el.name === "polyline") {
        closed = false;
        const pts = (el.attrs["points"] ?? "")
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        const pairs: [number, number][] = [];
        for (let i = 0; i + 1 < pts.length; i += 2)
          pairs.push([pts[i] as number, pts[i + 1] as number]);
        const a = pairs[0];
        const z = pairs[pairs.length - 1];
        ends = [a, z].flatMap((p) => (p ? [apply(m, p[0], p[1])] : []));
      } else if (el.name === "path" && !/z/i.test(el.attrs["d"] ?? "")) {
        closed = false;
        const lines = L.flattenPath(el.attrs["d"] ?? "").filter((l) => l.length > 0);
        const lastLine = lines[lines.length - 1] ?? [];
        ends = [lines[0]?.[0], lastLine[lastLine.length - 1]].flatMap((p) =>
          p ? [apply(m, p[0], p[1])] : [],
        );
      }
      const label = `${el.name} ${el.attrs["id"] ?? ""}`.trim();
      if (!closed) {
        for (const [id, b] of boxes)
          for (const p of ends)
            expect(distBoxPt(b, p), `open ${label} ends in the ${id} box`).toBeGreaterThan(0);
      } else {
        for (const id of luggage)
          expect(
            L.drawnOverlapShare(probe, "probe", svg, id),
            `closed ${label} is drawn over the ${id}`,
          ).toBe(0);
      }
    }
    expect(shapes, "the harness has shapes").toBeGreaterThan(0);
  });
});

describe.each(BEATS)("AC 9 (a, a2, a3): beat_%i.svg boxes", (n) => {
  it("the story carriers lie in x 530 to 1070 and start above y 800", async () => {
    const L = await lib();
    const svg = beatSvg(n);
    for (const id of ["carter", "mira", "lili", "dani", "trunk"]) {
      // beat 4: John is exempt from the core (AC 7 measures him, he is ahead of the shafts) and the trunk is not required (AC 9 a)
      if (n === 4 && id === "trunk") continue;
      const b = L.groupBox(svg, id);
      if (!b) continue;
      // Round 8: the x 530 to 1070 core no longer applies to the family in beats 3 to 5 (the cart body
      // fills the core); there they lie inside x 462 to 1138 (the 9:16 visible width). Beats 1 and 2 keep the core.
      const family = ["mira", "lili", "dani"].includes(id) && n >= 3;
      if (!(n === 4 && id === "carter")) {
        expect(b.x0, `${id} x0`).toBeGreaterThanOrEqual(family ? 462 : 530);
        expect(b.x1, `${id} x1`).toBeLessThanOrEqual(family ? 1138 : 1070);
      }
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
  it.each([1, 2, 3, 4, 5])(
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
  it.each([1, 2, 3, 4, 5])(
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
      // AC 13 / AC 19 / AC 22: faces and hands everywhere; new arm shapes only in beat 3 (AC 19) and beat 1 (AC 22)
      for (const k of newSet.kinds)
        if (n === 1 || n === 3) expect(k, "data-new on John").toMatch(/face|eye|mouth|hand|arm/);
        else
          expect(k, "data-new on John is for faces and hands only (no arm)").toMatch(
            /^(?!.*arm).*(face|eye|mouth|hand)/,
          );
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
