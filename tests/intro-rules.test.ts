import { randomBytes } from "node:crypto";
import { darkerShade } from "../tools/art/lib";
import { beforeAll, describe, expect, it } from "vitest";
import {
  FIG_NAMES,
  cartBodyOutline,
  drawnShare,
  find,
  groundY,
  handBoxes,
  lib,
  need,
  outer,
  rightEdgeR,
  rules,
  sources,
  tarpSheetBox,
  SHAPES,
  type Box,
  type IntroSources,
  type LibApi,
  type Problem,
  type RulesApi,
} from "./helpers/intro";
import { all } from "./helpers/svg-art";

// #66 AC 15: every broken beat fails with the file name and the offending element, path or colour.
// Small samples are built from the real sources (cart_camp's cart, carter.svg, the worn paths of
// mira, lili and dani) so the baselines pass and each test breaks exactly one thing.
// Contract: checkIntroBeat reports every problem it finds (it does not stop at the first), and
// its Problem is { file, rule: "AC n", where: element id, path or colour, message }.

// Round 3 (owner answers of 2026-12-07) contract additions for the tool (see the test report):
// - INTRO_GROUPS gains `reins` (13 ids); BEAT_GROUPS: reins required in beats 1 and 2; mira, lili,
//   dani required in beats 3 and 4.
// - IntroSources gains `beat5` (the reference place of the family in beats 3 and 4; AC 20).
// - Problem.where for the new rules is the group or element id (`mira`, `wolf_2`, `horse`,
//   `carter`,
//   `reins`, a heap id); a family-related AC 6 problem names the figure in where or message.
// - Round 4: AC 7 (c) has no half-width rule any more (only "John overlaps the horse box by 50
//   percent").
//   (The round 4 AC 20 (c) sheet-share rule is gone; the current AC 20 (c) is "in front of the
//   cart, not under
//   it", parts (i) to (iv), see round 9 below.)
// - AC 21 (d), harness: no harness strap runs to the luggage (trunk or tag), whatever its shape.
//   Contract: a <line>, <polyline> or open <path> is checked by its end points (an end inside the
//   trunk or tag box fails); a closed shape (<rect>, <circle>, <ellipse>, <polygon>, a <path>
//   closed with Z) is checked by its drawn overlap with the drawn trunk and tag (any overlap
//   fails). Failing: rule "AC 21", where "harness".
// Round 9 (BA decision on #66, comment 7495269990, the owner's "2 OK"), replaces the round 8
// 0-percent rule:
// - lib.ts exports drawnOverlapShare(svgA, idA, svgB, idB, cell?): the share (0 to 1) of group A's
//   drawn
//   area (fills and strokes of visible shapes, transforms applied, rasterised) that lies on group
//   B's drawn area.
// - AC 20 (c) is "in front of the cart, not under it". Rule id "AC 20", where = the figure id
//   (mira, lili,
//   dani); the cart of beats 3 and 4 is the cart of the beat file, the cart of beat 5 is
//   src.cartCamp's.
//   The cart groups are cart_body, wheels, tarp (hanging sheet included) and trunk. The message
//   holds a
//   keyword so the tests can tell the four rules apart:
//   (i)   paint order, beats 3 and 4 only (in beat 5 the cart is the backdrop and always under the
//   figures):
//         each figure group starts after the end of every cart group; failing: message has "paint"
//         and names
//         the cart group painted after the figure.
//   (ii)  the figure's drawn shapes overlap the tarp's drawn shapes (hanging sheet included) by 0
//   percent;
//         failing: message has "tarp". Overlap with cart_body, wheels or trunk is allowed.
//   (iii) the figure's foot point (bottom centre of its box) y is at least wheels' lowest y minus
//   12;
//         failing: message has "foot".
//   (iv)  the figure's box touches or overlaps at least one of the boxes of cart_body, wheels,
//   tarp, trunk;
//         failing: message has "touch".
//   (v)   still, not unconscious: manual.
// - AC 9 (a): in beats 3 to 5 mira, lili and dani lie in x 462 to 1138 (and start above y 800), not
//   in the
//   x 530 to 1070 core; beats 1 and 2 keep the core for them. Rule id "AC 9", where = the figure
//   id.

const svgOf = (n: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" id="beat_${n}">${body}</svg>`;
const leaves = (svg: string, id: string): string[] => {
  const e = find(svg, id);
  return e
    ? all(e)
        .slice(1)
        .filter((x) => SHAPES.has(x.name))
        .map((x) => svg.slice(x.start, x.end))
    : [];
};
const recolour = (s: string): string =>
  s.replace(/#F77F00/gi, "#BF7340").replace(/#B25B00/gi, darkerShade("#BF7340").toUpperCase());
const figureTf = (name: string, file: string, tf: string): string =>
  `<g id="${name}" transform="${tf}"><g id="${name}_body">${leaves(file, "look_worn_body").join("")}</g><g id="${name}_head">${leaves(file, "look_worn_head").join("")}</g></g>`;
const WOLVES =
  '<g id="wolves"><path id="wolf_1" d="M1056 600 H1108 V490 H1056 Z" fill="#1D222B"/><path id="wolf_2" d="M1086 600 H1138 V480 H1086 Z" fill="#1D222B"/></g>';
const HARNESS =
  '<g id="harness"><path d="M1000 840 L1040 850" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>';
const HORSE =
  '<g id="horse"><path id="horse_body" d="M1060 868 H1410 V640 H1060 Z" fill="#2E3642"/><g id="horse_head" data-pivot="1380 650"><path id="horse_head_shape" d="M1360 650 H1410 V600 H1360 Z" fill="#2E3642"/></g></g>';
/** A beat 4 horse sample: one box x0..x1, y0..y1 whose head tip is at the right edge. */
const horse4 = (x0: number, y0: number, x1: number, y1: number): string =>
  `<g id="horse"><path id="horse_body" d="M${x0} ${y1} H${x1} V${y0 + 20} H${x0} Z" fill="#2E3642"/><g id="horse_head" data-pivot="${x1 - 20} ${y0 + 20}"><path id="horse_head_shape" d="M${x1 - 40} ${y0} H${x1} V${y0 + 50} H${x1 - 40} Z" fill="#2E3642"/></g></g>`;
const STARS =
  '<g id="stars" data-pivot="800 360"><path d="M800 340 L808 360 L828 360 L812 372 L818 392 L800 380 L782 392 L788 372 L772 360 L792 360 Z" fill="#ECEFF1"/></g>';
const carterGroup = (dx: number, tf = `translate(${dx} 0)`): string =>
  `<g id="carter" transform="${tf}">${["body", "head", "accent"]
    .map((id) => `<g id="carter_${id}">${leaves(src.carter, id).map(recolour).join("")}</g>`)
    .join("")}</g>`;
/**
 * Old John unscaled, with both arms (the hands are the #C68B5E leaves); arm wrappers may move by
 * dx dy.
 */
const carterArms = (
  dx: number,
  right: [number, number] = [0, 0],
  left: [number, number] = [0, 0],
): string =>
  `<g id="carter" transform="translate(${dx} 0)">${(["right", "left"] as const)
    .map((s) => {
      const [mx, my] = s === "right" ? right : left;
      return `<g id="carter_arm_${s}" transform="translate(${mx} ${my})">${leaves(src.carter, "arm_" + s).join("")}</g>`;
    })
    .join("")}${["body", "head", "accent"]
    .map((id) => `<g id="carter_${id}">${leaves(src.carter, id).map(recolour).join("")}</g>`)
    .join("")}</g>`;

const HARNESS4 =
  '<g id="harness"><path d="M700 840 L780 850" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>';
/** Old John scaled to a box of the given height, centred at x, top at y. */
let johnNatural: { x0: number; y0: number; x1: number; y1: number } | null = null;
const john4 = (height: number, cx: number, top: number): string => {
  if (!johnNatural) {
    johnNatural = L.groupBox(svgOf(4, carterGroup(0)), "carter");
    if (!johnNatural) throw new Error("carter sample has no box");
  }
  const s = height / (johnNatural.y1 - johnNatural.y0);
  const tx = cx - (s * (johnNatural.x0 + johnNatural.x1)) / 2;
  const ty = top - s * johnNatural.y0;
  return carterGroup(0, `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})`);
};
/** The width of john4(height, ...) */
const john4Width = (height: number): number => {
  john4(height, 0, 0);
  const n = johnNatural as { x0: number; y0: number; x1: number; y1: number };
  return (n.x1 - n.x0) * (height / (n.y1 - n.y0));
};
const bed = (x0: number, x1: number, y: number, id: string): string =>
  `<path id="${id}" d="M${x0.toFixed(1)} ${(y - 4).toFixed(1)} H${x1.toFixed(1)} V${(y + 6).toFixed(1)} H${x0.toFixed(1)} Z" fill="#D6DBDF"/>`;

// ---- the family sample (AC 18, 20): each figure stands FAM_H units tall (a small upright figure;
// its box starts above y 800), with
// its bottom edge on the ground line G of the cart's rear wheel, in the free ground right of John's
// sample, in front of the cart (painted after it): the drawn shapes touch no cart shape here (the
// boxes do overlap the wheels
// box, which is loose), at least 300 units foot to foot from the wolves. Same place in beats 3, 4
// and 5.
const FAM_H = 92;
let G = 0;
let sheetBox: { x0: number; y0: number; x1: number; y1: number } | null = null;
let rockR = 0;
type Place = {
  tx: number;
  ty: number;
  s: number;
  box: { x0: number; y0: number; x1: number; y1: number };
};
const place: Record<string, Place> = {};
type Adj = Record<string, [number, number]>;
const famTf = (f: string, adj: Adj = {}): string => {
  const p = place[f] as Place;
  const [dx, dy] = adj[f] ?? [0, 0];
  return `translate(${(p.tx + dx).toFixed(3)} ${(p.ty + dy).toFixed(3)}) scale(${p.s.toFixed(5)})`;
};
const famBox = (f: string, adj: Adj = {}): { x0: number; y0: number; x1: number; y1: number } => {
  const b = (place[f] as Place).box;
  const [dx, dy] = adj[f] ?? [0, 0];
  return { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy };
};
const FAMILY = (adj: Adj = {}): string =>
  [
    ["mira", src.mira],
    ["lili", src.lili],
    ["dani", src.dani],
  ]
    .map(([n, f]) => figureTf(n as string, f as string, famTf(n as string, adj)))
    .join("");
const bedFor = (f: string, adj: Adj = {}): string => {
  const b = famBox(f, adj);
  return bed(b.x0, b.x1, b.y1, "bed_" + f);
};
const SNOW = (adj: Adj = {}): string =>
  `<g id="snow">${FIG_NAMES.map((f) => bedFor(f, adj)).join("")}</g>`;

let CART_CAMP_CART = "";
let CART1 = "";
let John3 = "";
let johnX4 = 0;
let rains: { ends: [number, number][] } = { ends: [] };
const build3 = (adj: Adj = {}, john = John3): string =>
  svgOf(3, WOLVES + HARNESS + HORSE + CART_CAMP_CART + FAMILY(adj) + john + SNOW(adj));
type B4 = { adj?: Adj; horse?: [number, number, number, number]; john?: string; wolves?: string };
const build4 = (o: B4 = {}): string =>
  svgOf(
    4,
    (o.wolves ?? WOLVES) +
      HARNESS4 +
      horse4(...(o.horse ?? [rockR + 10, 600, rockR + 10 + 350, 868])) +
      CART_CAMP_CART +
      FAMILY(o.adj) +
      (o.john ?? john4(268, johnX4, 600)) +
      SNOW(o.adj),
  );
const build5 = (adj: Adj = {}): string => svgOf(5, FAMILY(adj) + STARS + SNOW(adj));

// ---- the beat 1 sample (AC 21, 22): reins from the horse head to John's two hands.
const reinPath = (id: string, s: [number, number], e: [number, number]): string =>
  `<path id="${id}" d="M${s[0].toFixed(1)} ${s[1].toFixed(1)} C1200 780 1000 780 ${e[0].toFixed(1)} ${e[1].toFixed(1)}" fill="none" stroke="#2E3642" stroke-width="5" stroke-linecap="round"/>`;
const NEAR_START: [number, number] = [1370, 655];
const FAR_START: [number, number] = [1395, 655];
const reinsOf = (...paths: string[]): string => `<g id="reins">${paths.join("")}</g>`;
const build1 = (o: { reins?: string; harness?: string; john?: string } = {}): string =>
  svgOf(
    1,
    (o.reins ??
      reinsOf(
        reinPath("rein_near", NEAR_START, rains.ends[0] as [number, number]),
        reinPath("rein_far", FAR_START, rains.ends[1] as [number, number]),
      )) +
      (o.harness ?? HARNESS) +
      HORSE +
      FAMILY() +
      CART1 +
      (o.john ?? JOHN1),
  );
let JOHN1 = "";

let R: RulesApi;
let L: LibApi;
let src: IntroSources;
let base1 = "";
let base3 = "";
let base4 = "";
let base5 = "";

beforeAll(async () => {
  R = await rules();
  L = await lib();
  src = sources();
  CART_CAMP_CART = outer(src.cartCamp, "cart");
  CART1 = outer(src.cart, "cart").replace(
    '<g id="cart"',
    () => '<g id="cart" transform="translate(-45 0)"',
  );
  const camp = svgOf(3, CART_CAMP_CART);
  G = groundY(L, camp);
  sheetBox = tarpSheetBox(L, camp);
  if (!sheetBox) throw new Error("cart_camp's cart has no hanging tarp sheet");
  rockR = rightEdgeR(L, camp, src.cartCamp);
  const johnRight = 800 + john4Width(268) / 2;
  [
    ["mira", src.mira],
    ["lili", src.lili],
    ["dani", src.dani],
  ].forEach(([name, file], i) => {
    const nb = L.groupBox(
      svgOf(5, figureTf(name as string, file as string, "translate(0 0)")),
      name as string,
    );
    if (!nb) throw new Error(name + " sample has no box");
    const x0 = johnRight + 6 + 6 * i;
    const s = FAM_H / (nb.y1 - nb.y0);
    const tx = x0 - s * nb.x0;
    // bottoms 10 units apart (G, G - 10, G + 10, all within the 12 of AC 18) so that a neighbour's
    // bed never serves a figure
    const gy = G + ([0, -10, 10][i] ?? 0);
    const ty = gy - s * nb.y1;
    const box = { x0, y0: gy - FAM_H, x1: x0 + s * (nb.x1 - nb.x0), y1: gy };
    place[name as string] = { tx, ty, s, box };
    // the wolves of the samples stand at feet (1082, 600) and (1112, 600): 300 foot to foot
    const foot = [(box.x0 + box.x1) / 2, box.y1] as const;
    if (Math.hypot(foot[0] - 1082, foot[1] - 600) < 300 + 5)
      throw new Error(
        `${name} sample foot (${foot[0].toFixed(0)}, ${foot[1].toFixed(0)}) is too near the wolves`,
      );
    if (box.x1 > 1050) throw new Error(`${name} sample reaches the horse box`);
  });
  John3 = john4(268, 800, 618);
  johnX4 = 1138 + 40 + john4Width(268) / 2 + 0.5;
  base3 = build3();
  base4 = build4();
  base5 = build5();
  JOHN1 = carterArms(94);
  const hands = handBoxes(L, svgOf(1, JOHN1));
  if (hands.length < 2) throw new Error("John sample has no hands");
  rains = {
    ends: hands
      .slice(0, 2)
      .map((h) => [(h.box.x0 + h.box.x1) / 2, (h.box.y0 + h.box.y1) / 2] as [number, number]),
  };
  base1 = build1();
});

const hit = (ps: Problem[], file: string, rule: string, needle: string): boolean =>
  ps.some(
    (p) =>
      p.file === file &&
      p.rule === rule &&
      `${p.where} ${p.message}`.toLowerCase().includes(needle.toLowerCase()),
  );
const run1 = (svg: string): Problem[] => R.checkIntroBeat("beat_1.svg", svg, src);
const run3 = (svg: string, ref5 = base5): Problem[] =>
  R.checkIntroBeat("beat_3.svg", svg, { ...src, beat5: ref5 });
const run4raw = (svg: string, ref5 = base5): Problem[] =>
  R.checkIntroBeat("beat_4.svg", svg, { ...src, beat3: base3, beat5: ref5 });
const run4 = run4raw;
const run5 = (svg: string): Problem[] => R.checkIntroBeat("beat_5.svg", svg, src);
const hitAny = (ps: Problem[], file: string, rules: string[], needle: string): boolean =>
  ps.some(
    (p) =>
      p.file === file &&
      rules.includes(p.rule) &&
      `${p.where} ${p.message}`.toLowerCase().includes(needle.toLowerCase()),
  );
const inGroup = (svg: string, id: string, add: string): string => {
  const e = find(svg, id);
  if (!e) throw new Error("no " + id);
  return svg.slice(0, e.closeStart) + add + svg.slice(e.closeStart);
};
const filler = (n: number): string => randomBytes(n / 2).toString("hex");

describe("the samples are sound (so each failure below is the one broken thing)", () => {
  it("the beat 3 sample has no problem", () => {
    expect(run3(base3)).toEqual([]);
  });
  it("the beat 5 sample has no problem", () => {
    expect(run5(base5)).toEqual([]);
  });
});

describe("the beat 4 sample is sound", () => {
  it("the beat 4 sample has no problem", () => {
    expect(run4(base4)).toEqual([]);
  });
});
describe("the beat 1 sample is sound", () => {
  it("the beat 1 sample has no problem", () => {
    expect(run1(base1)).toEqual([]);
  });
});

describe("AC 15 / AC 1: the directory", () => {
  const five = ["beat_1.svg", "beat_2.svg", "beat_3.svg", "beat_4.svg", "beat_5.svg"];
  it("passes exactly the five files, in any order", () => {
    expect(R.checkIntroDir(five)).toEqual([]);
    expect(R.checkIntroDir([...five].reverse())).toEqual([]);
  });
  it.each([
    ["a sixth file", [...five, "beat_6.svg"], "beat_6.svg"],
    [
      "a zero-padded file",
      [...five.filter((f) => f !== "beat_3.svg"), "beat_03.svg"],
      "beat_03.svg",
    ],
    ["a wrong-case file", [...five.filter((f) => f !== "beat_3.svg"), "Beat_3.SVG"], "Beat_3.SVG"],
  ])("fails %s with the file name", (_label, names, bad) => {
    expect(hit(R.checkIntroDir(names), bad, "AC 1", "")).toBe(true);
  });
  it("fails a missing beat with the missing file name", () => {
    const ps = R.checkIntroDir(five.filter((f) => f !== "beat_4.svg"));
    expect(
      ps.some(
        (p) => p.rule === "AC 1" && `${p.file} ${p.where} ${p.message}`.includes("beat_4.svg"),
      ),
    ).toBe(true);
  });
  it("fails a wrong viewBox and a root id that differs from the file name", () => {
    const wrongBox = base3.replace('viewBox="0 0 1600 1200"', 'viewBox="0 0 1600 1000"');
    expect(hit(run3(wrongBox), "beat_3.svg", "AC 1", "viewbox")).toBe(true);
    const wrongId = base3.replace('id="beat_3"', 'id="beat_2"');
    expect(hit(run3(wrongId), "beat_3.svg", "AC 1", "beat_2")).toBe(true);
  });
});

describe("AC 15 / AC 2: layers, groups, banned elements", () => {
  const snow = (inner: string): string =>
    base3.replace('<g id="snow">', () => `<g id="snow">${inner}`);
  it("fails an element that covers the board (a backdrop) with its id", () => {
    const ps = run3(
      snow('<rect id="backdrop" x="0" y="0" width="1600" height="1200" fill="#1D222B"/>'),
    );
    expect(hit(ps, "beat_3.svg", "AC 2", "backdrop")).toBe(true);
  });
  it("accepts a wide element under 95 percent of the board", () => {
    // beat 1: AC 18 does not apply there, so the wide snow rect has no contact problem
    expect(
      run1(
        base1.replace(
          "</svg>",
          '<g id="snow"><rect id="drift" x="0" y="900" width="1600" height="300" fill="#ECEFF1"/></g></svg>',
        ),
      ),
    ).toEqual([]);
  });
  it.each([
    ["filter", '<filter id="blur_it"><feGaussianBlur stdDeviation="2"/></filter>', "filter"],
    ["text", '<text id="caption">hi</text>', "text"],
    ["image", '<image id="pic" href="data:image/png;base64,AA"/>', "image"],
    ["mask", '<mask id="cut"><rect width="5" height="5"/></mask>', "mask"],
    [
      "blend mode",
      '<path id="glow" d="M1 1 L2 2" fill="#ECEFF1" style="mix-blend-mode:screen"/>',
      "blend",
    ],
    [
      "display none",
      '<path id="hidden_bit" d="M1 1 L2 2" fill="#ECEFF1" display="none"/>',
      "hidden_bit",
    ],
    [
      "a duplicate id",
      '<path id="dup" d="M1 1 L2 2" fill="#ECEFF1"/><path id="dup" d="M3 3 L4 4" fill="#ECEFF1"/>',
      "dup",
    ],
  ])("fails %s with the offending element", (_label, add, needle) => {
    expect(hit(run3(snow(add)), "beat_3.svg", "AC 2", needle)).toBe(true);
  });
  it("fails a combined family group", () => {
    const ps = run5(
      base5.replace("</svg>", '<g id="family"><path d="M0 0 L1 1" fill="#2E3642"/></g></svg>'),
    );
    expect(hit(ps, "beat_5.svg", "AC 2", "family")).toBe(true);
  });
  it("fails a top-level group outside the fixed set", () => {
    const ps = run3(
      base3.replace("</svg>", '<g id="tree"><path d="M0 0 L1 1" fill="#2E3642"/></g></svg>'),
    );
    expect(hit(ps, "beat_3.svg", "AC 2", "tree")).toBe(true);
  });
  it("fails a group that does not belong to the beat (stars in beat 3, reins in beat 3) and a missing required group", () => {
    const withStars = base3.replace("</svg>", STARS + "</svg>");
    expect(hit(run3(withStars), "beat_3.svg", "AC 2", "stars")).toBe(true);
    const withReins = base3.replace(
      "</svg>",
      '<g id="reins"><path d="M1 1 L2 2" fill="none" stroke="#2E3642"/></g></svg>',
    );
    expect(hit(run3(withReins), "beat_3.svg", "AC 2", "reins")).toBe(true);
    const noStars = base5.replace(STARS, "");
    expect(hit(run5(noStars), "beat_5.svg", "AC 2", "stars")).toBe(true);
  });
  it("fails a beat 3 without Lili and a beat 1 without reins, naming the group", () => {
    const noLili = base3.replace(/<g id="lili"[\s\S]*?<\/g><\/g>/, "");
    expect(noLili).not.toBe(base3);
    expect(hitAny(run3(noLili), "beat_3.svg", ["AC 2", "AC 20"], "lili")).toBe(true);
    const noReins = base1.replace(/<g id="reins">[\s\S]*?<\/g>/, "");
    expect(noReins).not.toBe(base1);
    expect(hit(run1(noReins), "beat_1.svg", "AC 2", "reins")).toBe(true);
  });
});

describe("AC 15 / AC 3: colours", () => {
  it("fails #000000, with the colour", () => {
    const ps = run3(inGroup(base3, "harness", '<path d="M1 1 L2 2" fill="#000000"/>'));
    expect(hit(ps, "beat_3.svg", "AC 3", "#000000")).toBe(true);
  });
  it("fails #D62828 in Mira", () => {
    const g = find(base5, "mira");
    const s = base5.slice(0, g?.end ?? 0).replace(/#E1C2A8/, "#D62828") + base5.slice(g?.end ?? 0);
    expect(hit(run5(s), "beat_5.svg", "AC 3", "#D62828")).toBe(true);
  });
  it("fails a gaunt skin tone in Mira", () => {
    const g = find(base5, "mira");
    const s = base5.slice(0, g?.end ?? 0).replace(/#E1C2A8/, "#D9CCBF") + base5.slice(g?.end ?? 0);
    expect(hit(run5(s), "beat_5.svg", "AC 3", "#D9CCBF")).toBe(true);
  });
  it("fails the #20 skin tone in Lili", () => {
    const g = find(base5, "lili");
    const s = base5.slice(0, g?.end ?? 0) + base5.slice(g?.end ?? 0);
    const t = s.replace(/(<g id="lili"[\s\S]*?)#E1C2A8/, "$1#E8B98F");
    expect(hit(run5(t), "beat_5.svg", "AC 3", "#E8B98F")).toBe(true);
  });
  it("fails #F77F00 in John, with the colour", () => {
    const ps = run3(inGroup(base3, "carter", '<path d="M0 0 L5 5" fill="#F77F00"/>'));
    expect(hit(ps, "beat_3.svg", "AC 3", "#F77F00")).toBe(true);
  });
  it("fails a rust accent in the horse, and in a second group next to the harness", () => {
    expect(
      hit(
        run3(base3.replace(/(<path id="horse_body"[^>]*)#2E3642/, "$1#9A4B3C")),
        "beat_3.svg",
        "AC 3",
        "horse",
      ),
    ).toBe(true);
    const two = base3.replace(
      '<g id="snow">',
      () => '<g id="snow"><path d="M1 1 L2 2" fill="#6F362B"/>',
    );
    expect(hit(run3(two), "beat_3.svg", "AC 3", "snow")).toBe(true);
  });
  it("accepts the rust accent in the harness alone", () => {
    expect(run3(base3)).toEqual([]);
  });
});

describe("AC 15 / AC 4: size", () => {
  it("fails a file over 150 KB gzip", () => {
    const fat = base3.replace("</svg>", `<!-- ${filler(450_000)} --></svg>`);
    expect(hit(run3(fat), "beat_3.svg", "AC 4", "")).toBe(true);
  });
});

describe("AC 15 / AC 6: the wolves", () => {
  const withWolf = (d: string): string => base3.replace(/(<path id="wolf_1" d=")[^"]*/, `$1${d}`);
  it("fails a wolf 150 units tall", () => {
    expect(
      hit(run3(withWolf("M1056 600 H1108 V450 H1056 Z")), "beat_3.svg", "AC 6", "wolf_1"),
    ).toBe(true);
  });
  it("fails a wolf 90 units tall (the minimum is 100), in beat 3 and in beat 4", () => {
    expect(
      hit(run3(withWolf("M1056 600 H1108 V510 H1056 Z")), "beat_3.svg", "AC 6", "wolf_1"),
    ).toBe(true);
    const low = base4.replace(/(<path id="wolf_1" d=")[^"]*/, "$1M1056 600 H1108 V510 H1056 Z");
    expect(hit(run4(low), "beat_4.svg", "AC 6", "wolf_1")).toBe(true);
  });
  it("accepts a wolf 144 units tall and fails one 145 units tall, in beat 4 too", () => {
    expect(run3(withWolf("M1056 600 H1108 V456 H1056 Z"))).toEqual([]);
    expect(
      hit(run3(withWolf("M1056 600 H1108 V455 H1056 Z")), "beat_3.svg", "AC 6", "wolf_1"),
    ).toBe(true);
    const tall = base4.replace(/(<path id="wolf_1" d=")[^"]*/, "$1M1056 600 H1108 V456 H1056 Z");
    expect(run4(tall)).toEqual([]);
  });
  it("fails feet at y 720", () => {
    expect(
      hit(run3(withWolf("M1056 720 H1108 V620 H1056 Z")), "beat_3.svg", "AC 6", "wolf_1"),
    ).toBe(true);
  });
  it("fails a wolf too close to the cart, naming the distance", () => {
    expect(hit(run3(withWolf("M700 600 H752 V504 H700 Z")), "beat_3.svg", "AC 6", "distance")).toBe(
      true,
    );
  });
  it("fails a wolf outside x 462 to 1138", () => {
    expect(
      hit(run3(withWolf("M1100 600 H1160 V500 H1100 Z")), "beat_3.svg", "AC 6", "wolf_1"),
    ).toBe(true);
  });
  it("fails a light shape inside a wolf (an eye or a tooth)", () => {
    const eye = base3.replace(
      '<path id="wolf_1"',
      '<path id="wolf_eye" d="M1070 520 h6 v6 h-6 z" fill="#ECEFF1"/><path id="wolf_1"',
    );
    expect(run3(eye).some((p) => p.file === "beat_3.svg" && p.rule === "AC 6")).toBe(true);
  });
  it("fails a wolf in beat 1, 2 or 5", () => {
    const five = base5.replace("</svg>", WOLVES + "</svg>");
    expect(
      run5(five).some(
        (p) => p.file === "beat_5.svg" && `${p.where} ${p.message}`.includes("wolves"),
      ),
    ).toBe(true);
  });
  it("fails a wolf covering the horse or John by more than 25 percent", () => {
    const onHorse = withWolf("M1100 700 H1150 V620 H1100 Z");
    expect(run3(onHorse).some((p) => p.file === "beat_3.svg" && p.rule === "AC 6")).toBe(true);
  });
  it("(iii) fails a wolf box that overlaps a family figure, naming the figure, in beats 3 and 4", () => {
    const mira = famBox("mira");
    const on = `M${mira.x0 + 10} ${mira.y0 + 10} H${mira.x0 + 60} V${mira.y0 - 90} H${mira.x0 + 10} Z`;
    expect(hitAny(run3(withWolf(on)), "beat_3.svg", ["AC 6"], "mira")).toBe(true);
    const on4 = base4.replace(/(<path id="wolf_1" d=")[^"]*/, `$1${on}`);
    expect(hitAny(run4(on4), "beat_4.svg", ["AC 6"], "mira")).toBe(true);
  });
  it("(iii) fails a wolf foot closer than 300 units to a family foot, naming the figure", () => {
    // dani's foot at x 1100: about 288 units from the feet of the wolves (1082, 600) and (1112,
    // 600)
    const db = famBox("dani");
    const adj: Adj = { dani: [1100 - (db.x0 + db.x1) / 2, 0] };
    const s = build3(adj);
    const ps = run3(s, build5(adj));
    expect(ps.some((p) => /wolf_\d foot is 2\d\d units from dani/.test(JSON.stringify(p)))).toBe(
      true,
    );
    expect(hitAny(ps, "beat_3.svg", ["AC 6"], "dani")).toBe(true);
  });
  it("accepts a family foot 300 or more from the wolves (the baselines)", () => {
    expect(run3(base3)).toEqual([]);
  });
  const wolf4 = (d1: string, d2 = "M1086 600 H1138 V480 H1086 Z"): string =>
    `<g id="wolves"><path id="wolf_1" d="${d1}" fill="#1D222B"/><path id="wolf_2" d="${d2}" fill="#1D222B"/></g>`;
  it("beat 4 (round 5): fails a wolf left of the strip x 904, naming the wolf", () => {
    const s = build4({ wolves: wolf4("M880 600 H932 V500 H880 Z") });
    expect(hit(run4(s), "beat_4.svg", "AC 6", "wolf_1")).toBe(true);
  });
  it("beat 4 (round 5): fails a pack that ends less than 40 units left of John, and accepts exactly 40", () => {
    const w = john4Width(268);
    const near = build4({ john: john4(268, 1138 + 30 + w / 2, 600) });
    expect(hitAny(run4(near), "beat_4.svg", ["AC 6", "AC 7"], "wolf_2")).toBe(true);
    const exact = build4({ john: john4(268, 1138 + 40 + w / 2 + 0.01, 600) });
    expect(hitAny(run4(exact), "beat_4.svg", ["AC 6"], "wolf_")).toBe(false);
  });
  it("beat 4 (round 5): fails a wolf that overlaps John or the horse by even a little (0 percent rule)", () => {
    const w = john4Width(268);
    const onJohn = build4({ john: john4(268, 1100 + w / 2, 560) });
    expect(hit(run4(onJohn), "beat_4.svg", "AC 6", "wolf_2")).toBe(true);
    const onHorse = build4({ horse: [rockR + 10, 590, rockR + 10 + 350, 868] });
    expect(hit(run4(onHorse), "beat_4.svg", "AC 6", "wolf_2")).toBe(true);
  });
  it("beat 4 (round 5): wolves on the cart's side with a 25 percent overlap on the cart_body box are still rejected", () => {
    const s = build4({ wolves: wolf4("M940 600 H992 V490 H940 Z", "M980 600 H1032 V480 H980 Z") });
    expect(hit(run4(s), "beat_4.svg", "AC 6", "wolf_1")).toBe(true);
  });
});

describe("AC 15 / AC 11: the cart", () => {
  it("fails one changed cart coordinate, naming the path or group", () => {
    const cart = outer(src.cartCamp, "cart");
    const changed = cart.replace(/ d="M\s?(\d+)/, (_m, d: string) => ` d="M ${Number(d) + 1}`);
    expect(changed).not.toBe(cart);
    const ps = run3(base3.replace(cart, () => changed));
    expect(ps.some((p) => p.file === "beat_3.svg" && p.rule === "AC 11")).toBe(true);
  });
  it("fails a cart transform that differs from cart_camp's", () => {
    const ps = run3(
      base3.replace(/(<g id="cart" transform=")[^"]*/, "$1translate(60 0) rotate(-16 650 880)"),
    );
    expect(ps.some((p) => p.file === "beat_3.svg" && p.rule === "AC 11")).toBe(true);
  });
});

describe("AC 15 / AC 12: the family paths", () => {
  it("fails a new path in Mira that is not marked data-new", () => {
    const ps = run5(
      inGroup(base5, "mira_head", '<path d="M0 0 L5 5" fill="none" stroke="#2E2347"/>'),
    );
    expect(hit(ps, "beat_5.svg", "AC 12", "mira")).toBe(true);
  });
  it("accepts the same path inside a data-new wrapper in the worn tones", () => {
    const ps = run5(
      inGroup(
        base5,
        "mira",
        '<g data-new="o_mouth"><path d="M0 0 L5 5" fill="none" stroke="#2E2347"/></g>',
      ),
    );
    expect(ps.filter((p) => p.rule === "AC 12")).toEqual([]);
  });
  it("fails a data-new path in a tone outside the worn table", () => {
    const ps = run5(
      inGroup(base5, "mira", '<g data-new="o_mouth"><path d="M0 0 L5 5" fill="#F77F00"/></g>'),
    );
    expect(ps.some((p) => p.file === "beat_5.svg" && p.rule === "AC 3")).toBe(true);
  });
  it("fails a worn path changed by one digit", () => {
    const first = leaves(base5, "mira_head")[0] ?? "";
    const changed = first.replace(/(\d+)/, (m) => String(Number(m) + 1));
    expect(changed).not.toBe(first);
    const ps = run5(base5.replace(first, () => changed));
    expect(hit(ps, "beat_5.svg", "AC 12", "mira")).toBe(true);
  });
  it("fails a gaunt path in Dani", () => {
    const gaunt = leaves(src.dani, "look_gaunt_head")[0] ?? "";
    expect(gaunt).not.toBe("");
    const ps = run5(inGroup(base5, "dani_head", gaunt));
    expect(
      ps.some(
        (p) =>
          p.file === "beat_5.svg" && (p.rule === "AC 12" || p.rule === "AC 3") && p.where !== "",
      ),
    ).toBe(true);
    expect(hit(ps, "beat_5.svg", "AC 12", "dani")).toBe(true);
  });
});

describe("AC 15 / AC 13: old John", () => {
  it("fails a new path in John that is not marked data-new", () => {
    const ps = run3(inGroup(base3, "carter", '<path d="M0 0 L5 5" fill="none" stroke="#211933"/>'));
    expect(hit(ps, "beat_3.svg", "AC 13", "carter")).toBe(true);
  });
  it("accepts a new face shape in a data-new wrapper in carter.svg's tones", () => {
    const ps = run3(
      inGroup(
        base3,
        "carter",
        '<g data-new="face_open_mouth"><path d="M0 0 L5 5" fill="none" stroke="#211933"/></g>',
      ),
    );
    expect(ps.filter((p) => p.rule === "AC 13")).toEqual([]);
  });
  it("accepts a data-new arm_reach shape in carter.svg's tones in beat 3 (AC 13 / AC 19)", () => {
    const ps = run3(
      inGroup(
        base3,
        "carter",
        '<g data-new="arm_reach"><path d="M0 0 L5 5" fill="none" stroke="#211933"/></g>',
      ),
    );
    expect(hit(ps, "beat_3.svg", "AC 13", "carter")).toBe(false);
  });
  it("fails the same arm_reach shape in beat 4, naming carter (arms are beat 3 only)", () => {
    const s = inGroup(
      base4,
      "carter",
      '<g data-new="arm_reach"><path d="M0 0 L5 5" fill="none" stroke="#211933"/></g>',
    );
    expect(hit(run4(s), "beat_4.svg", "AC 13", "carter")).toBe(true);
  });
  it("fails a carter path changed by one digit", () => {
    const first = leaves(base3, "carter_head")[0] ?? "";
    const changed = first.replace(/(\d+)/, (m) => String(Number(m) + 1));
    expect(changed).not.toBe(first);
    expect(hit(run3(base3.replace(first, () => changed)), "beat_3.svg", "AC 13", "carter")).toBe(
      true,
    );
  });
  it("fails the unmuted muffler: #F77F00 or #B25B00 kept from carter.svg", () => {
    const muffler = leaves(src.carter, "accent")[0] ?? "";
    expect(muffler).toMatch(/#F77F00|#B25B00/i);
    const ps = run3(inGroup(base3, "carter", muffler));
    expect(ps.some((p) => p.file === "beat_3.svg" && p.rule === "AC 13")).toBe(true);
  });
});

describe("AC 15 / AC 7: beat 4 placement and size (round 5)", () => {
  const H4 = (x0: number, y0: number, x1: number, y1: number): string =>
    build4({ horse: [x0, y0, x1, y1] });
  it("the baseline horse starts at R + 10 with the beat 3 size", () => {
    expect(run4(base4)).toEqual([]);
  });
  it.each([
    ["the horse starts left of R (on the hump)", () => H4(rockR - 5, 600, rockR - 5 + 350, 868)],
    [
      "the horse starts more than 25 units right of R",
      () => H4(rockR + 40, 600, rockR + 40 + 350, 868),
    ],
    ["the horse is narrower than beat 3 (300 wide)", () => H4(rockR + 10, 600, rockR + 310, 868)],
    ["the horse is lower than beat 3 (250 tall)", () => H4(rockR + 10, 618, rockR + 360, 868)],
    ["the horse hooves are below y 880", () => H4(rockR + 10, 620, rockR + 360, 888)],
    ["the horse hooves are above y 640", () => H4(rockR + 10, 340, rockR + 360, 630)],
    ["the horse leaves the board (x past 1600)", () => H4(rockR + 10, 600, 1611, 868)],
  ])("fails %s, naming the horse", (_l, make) => {
    expect(hit(run4(make()), "beat_4.svg", "AC 7", "horse")).toBe(true);
  });
  it("accepts a horse bigger than beat 3 and a left edge exactly at R + 25", () => {
    expect(run4(H4(rockR + 25 - 0.005, 600, rockR + 25 + 380, 878))).toEqual([]);
  });
  it("fails a horse that covers the cart's wheels or the trunk (0 percent rule)", () => {
    const s = build4({ horse: [900, 600, 1250, 868] });
    expect(hit(run4(s), "beat_4.svg", "AC 7", "horse")).toBe(true);
  });
  it.each([
    ["narrower than beat 3 (width 120)", (w: number) => john4(268 * (120 / w), 1210, 600)],
    ["shorter than beat 3 (260 tall)", () => john4(260, 1245, 608)],
  ])("fails old John %s, naming carter", (_l, make) => {
    const s = build4({ john: make(john4Width(268)) });
    expect(hit(run4(s), "beat_4.svg", "AC 7", "carter")).toBe(true);
  });
  it("fails old John who overlaps the horse by less than 50 percent, naming carter", () => {
    const s = build4({
      john: john4(268, 1500, 600),
      horse: [rockR + 10, 600, rockR + 10 + 350, 868],
    });
    expect(hit(run4(s), "beat_4.svg", "AC 7", "carter")).toBe(true);
  });
  it("(c) has no half-width rule: John mostly right of x 1138 is accepted while he overlaps the horse by 50 percent", () => {
    expect(run4raw(base4).filter((p) => p.rule === "AC 7")).toEqual([]);
    const w = john4Width(268);
    expect(
      hit(run4raw(build4({ john: john4(268, 1160 + w / 2, 600) })), "beat_4.svg", "AC 7", "half"),
    ).toBe(false);
  });
  it("fails the loose straps lying under the horse box (more than 25 percent)", () => {
    const s = base4.replace(
      HARNESS4,
      () =>
        '<g id="harness"><path d="M' +
        (rockR + 20) +
        " 845 L" +
        (rockR + 330) +
        ' 845" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>',
    );
    expect(hit(run4(s), "beat_4.svg", "AC 7", "harness")).toBe(true);
  });
  it("accepts straps with a small part under the horse box", () => {
    const s = base4.replace(
      HARNESS4,
      `<g id="harness"><path d="M${rockR - 300} 845 L${rockR + 30} 845" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>`,
    );
    expect(hit(run4(s), "beat_4.svg", "AC 7", "harness")).toBe(false);
  });
});

describe.each([3, 4, 5] as const)(
  "AC 15 / AC 18: beat %i ground contact (same ground as the rear wheel)",
  (n) => {
    const file = `beat_${n}.svg`;
    const mk = (adj: Adj = {}, extra = ""): string => {
      const s = n === 3 ? build3(adj) : n === 4 ? build4({ adj }) : build5(adj);
      return extra ? s.replace('<g id="snow">', () => `<g id="snow">${extra}`) : s;
    };
    const run = (s: string, adj: Adj = {}): Problem[] =>
      n === 3 ? run3(s, build5(adj)) : n === 4 ? run4(s, build5(adj)) : run5(s);
    const bedOf = (fig: string): string => bedFor(fig);
    const box = (fig: string): { x0: number; y0: number; x1: number; y1: number } => famBox(fig);
    const without = (fig: string): string => mk().replace(bedOf(fig), () => "");
    const swap = (fig: string, shape: string): string => mk().replace(bedOf(fig), () => shape);
    const heapBed = (x: number): string =>
      `<path id="bed_heap" d="M${x - 2} ${G - 4} H${x + 42} V${G + 6} H${x - 2} Z" fill="#D6DBDF"/>`;
    const heap = (x: number, bottom = G): string =>
      `<path id="heap_small" d="M${x} ${bottom} L${x + 40} ${bottom} L${x + 30} ${bottom - 30} L${x + 10} ${bottom - 30} Z" fill="#ECEFF1" stroke="#919FA9" stroke-width="3"/>`;

    it("the baseline has no problem", () => {
      expect(run(mk())).toEqual([]);
    });
    it.each(["mira", "lili", "dani"])(
      "fails %s with no contact shape, naming the figure",
      (fig) => {
        expect(hit(run(without(fig)), file, "AC 18", fig)).toBe(true);
      },
    );
    it("fails a contact shape narrower than 70 percent of the figure", () => {
      const b = box("mira");
      const w = b.x1 - b.x0;
      expect(
        hit(
          run(swap("mira", bed(b.x0 + 0.3 * w, b.x1 - 0.4 * w + 0.1 * w, b.y1, "bed_mira"))),
          file,
          "AC 18",
          "mira",
        ),
      ).toBe(true);
    });
    it("fails a contact shape whose centre is off by more than 20 percent of the width", () => {
      const b = box("lili");
      const w = b.x1 - b.x0;
      expect(
        hit(
          run(swap("lili", bed(b.x0 + 0.5 * w, b.x1 + 0.5 * w, b.y1, "bed_lili"))),
          file,
          "AC 18",
          "lili",
        ),
      ).toBe(true);
    });
    it("fails a gap: the contact shape lies below the figure's bottom edge", () => {
      const b = box("dani");
      expect(
        hit(run(swap("dani", bed(b.x0, b.x1, b.y1 + 20, "bed_dani"))), file, "AC 18", "dani"),
      ).toBe(true);
    });
    // a real heap (more than 14 tall) around a figure, its bottom 10 below the figure's, on its own
    // flat bed
    // Mira is lifted 150 so that a heap bigger than her (by area) can reach the ground line:
    // drift_big runs from y1 - sunk down to G, on its own flat bed on G.
    const lift: Adj = { mira: [0, -150] };
    const driftFor = (sunk: number): string => {
      const b = famBox("mira", lift);
      return `<path id="drift_big" d="M${b.x0 - 100} ${b.y1 - sunk} H${b.x1 + 100} V${G} H${b.x0 - 100} Z" fill="#ECEFF1"/><path id="bed_drift" d="M${b.x0 - 100} ${G - 4} H${b.x1 + 100} V${G + 6} H${b.x0 - 100} Z" fill="#D6DBDF"/>`;
    };
    const swapLift = (shape: string): string => mk(lift).replace(bedFor("mira", lift), () => shape);
    it("accepts a figure sunk 9 units into a bigger heap instead of a bed (no AC 18 problem; the 150 lift itself breaks AC 20 iii and AC 6, which this test does not judge)", () => {
      expect(hit(run(swapLift(driftFor(9)), lift), file, "AC 18", "mira")).toBe(false);
    });
    it("fails a figure sunk only 4 units into a bigger heap", () => {
      const ps = run(swapLift(driftFor(4)), lift);
      expect(ps.some((p) => p.file === file && p.rule === "AC 18" && p.where === "mira")).toBe(
        true,
      );
    });
    it("(1) fails a figure whose bottom edge is 20 units above the ground line (bed moved with it), accepts 10", () => {
      const up14: Adj = { mira: [0, -20] };
      expect(hit(run(mk(up14), up14), file, "AC 18", "mira")).toBe(true);
      const up10: Adj = { mira: [0, -10] };
      expect(run(mk(up10), up10)).toEqual([]);
    });
    it("(1) fails a figure 14 units below the ground line (Dani sits 10 below G), accepts one that lands on it", () => {
      const dn14: Adj = { dani: [0, 14] };
      expect(hit(run(mk(dn14), dn14), file, "AC 18", "dani")).toBe(true);
      const onG: Adj = { lili: [0, 10] };
      expect(run(mk(onG), onG)).toEqual([]);
    });
    it("fails a floating heap, naming it", () => {
      expect(hit(run(mk({}, heap(1250))), file, "AC 18", "heap_small")).toBe(true);
    });
    it("(1) fails a heap whose bottom edge is 20 units above the ground line even with a bed under it", () => {
      const high = `<path id="bed_heap" d="M1248 ${G - 24} H1292 V${G - 14} H1248 Z" fill="#D6DBDF"/>`;
      expect(hit(run(mk({}, heap(1250, G - 20) + high)), file, "AC 18", "heap_small")).toBe(true);
    });
    it("accepts a heap with a contact shape under it on the ground line", () => {
      expect(run(mk({}, heap(1250) + heapBed(1250)))).toEqual([]);
    });
    const big = (): string =>
      `<path id="heap_big" d="M1200 ${G - 60} H1400 V${G} H1200 Z" fill="#ECEFF1"/>`;
    const bigBed = (): string =>
      `<path id="bed_big" d="M1200 ${G - 4} H1400 V${G + 6} H1200 Z" fill="#D6DBDF"/>`;
    it("accepts a heap sunk 8 units into a bigger heap that has its own contact shape on the ground line", () => {
      expect(run(mk({}, big() + bigBed() + heap(1250, G - 20)))).toEqual([]);
    });
    it("fails a heap sunk only 4 units into a bigger heap", () => {
      const shallow = heap(1250, G - 56);
      expect(hit(run(mk({}, big() + bigBed() + shallow)), file, "AC 18", "heap_small")).toBe(true);
    });
  },
);

describe("AC 15 / AC 19: beat 3, John frozen, no hand on the cart", () => {
  const withArms = (right: [number, number], left: [number, number]): string =>
    build3({}, carterArms(94, right, left));
  const onOutline = (): [number, number] => {
    const pts = cartBodyOutline(L, svgOf(3, CART_CAMP_CART)).filter(
      (p) => p[0] > 700 && p[0] < 800,
    );
    const p = pts[Math.floor(pts.length / 2)] as [number, number];
    return p;
  };
  const handCentre = (arms: string): [number, number] => {
    const h = handBoxes(L, svgOf(3, arms))[0];
    if (!h) throw new Error("no hand");
    return [(h.box.x0 + h.box.x1) / 2, (h.box.y0 + h.box.y1) / 2];
  };
  it("fails a hand that lies on the cart_body outline, naming carter", () => {
    const natural = handCentre(carterArms(94));
    const target = onOutline();
    const s = withArms([target[0] - natural[0], target[1] - natural[1]], [0, 400]);
    expect(hit(run3(s), "beat_3.svg", "AC 19", "carter")).toBe(true);
  });
  it("accepts arms that hang far from the cart_body outline", () => {
    const s = withArms([0, 300], [0, 300]);
    expect(hit(run3(s), "beat_3.svg", "AC 19", "carter")).toBe(false);
  });
});

describe("AC 15 / AC 20: the family in beats 3 and 4", () => {
  const files = { 3: "beat_3.svg", 4: "beat_4.svg" } as const;
  const mk = (n: 3 | 4, adj: Adj = {}): string => (n === 3 ? build3(adj) : build4({ adj }));
  const run = (n: 3 | 4, s: string, adj: Adj = {}): Problem[] =>
    n === 3 ? run3(s, build5(adj)) : run4(s, build5(adj));
  it.each([3, 4] as const)(
    "beat %i: fails a figure moved more than 12 units in y from beat 5, naming it",
    (n) => {
      const adj: Adj = { lili: [0, -14] };
      expect(hit(run(n, mk(n, adj)), files[n], "AC 20", "lili")).toBe(true);
    },
  );
  it.each([3, 4] as const)(
    "beat %i: fails a figure moved more than 24 units in x from beat 5, accepts 20",
    (n) => {
      expect(hit(run(n, mk(n, { dani: [30, 0] })), files[n], "AC 20", "dani")).toBe(true);
      expect(run(n, mk(n, { dani: [20, 0] }))).toEqual([]);
    },
  );
  // AC 20 (c) (ii) and (iv): the box is not the measure; only a drawn overlap with the tarp counts,
  // and the figure may lie over the wheels box.
  it.each([3, 4] as const)(
    "beat %i: accepts a figure whose box lies over the wheels box and whose drawn shapes touch no cart shape (boxes are not the measure)",
    (n) => {
      const f = famBox("mira");
      const w = need(L, svgOf(3, CART_CAMP_CART), "wheels");
      expect(L.overlapShare(f, w), "the sample box lies over the loose wheels box").toBeGreaterThan(
        0,
      );
      expect(hit(run(n, mk(n)), files[n], "AC 20", "wheels")).toBe(false);
    },
  );
  it.each([3, 4] as const)(
    "beat %i: accepts a figure that is the last group painted (after the cart, round 9 AC 20 i)",
    (n) => {
      const s = mk(n);
      const m = find(s, "mira");
      const one = s.slice(m?.start ?? 0, m?.end ?? 0);
      const moved = s.replace(one, () => "").replace("</svg>", () => one + "</svg>");
      expect(moved).not.toBe(s);
      expect(run(n, moved)).toEqual([]);
    },
  );
  it.each([3, 4] as const)(
    "beat %i: accepts no figure under the tarp sheet at all (the 30 to 70 percent sheet rule is gone)",
    (n) => {
      expect(hit(run(n, mk(n)), files[n], "AC 20", "sheet")).toBe(false);
      expect(run(n, mk(n))).toEqual([]);
    },
  );
  it.each([3, 4] as const)("beat %i: fails a closed-eye face on a figure, naming it", (n) => {
    const closed = leaves(src.dani, "eyes_closed").join("");
    expect(closed).not.toBe("");
    const s = inGroup(mk(n), "dani", closed);
    expect(hit(run(n, s), files[n], "AC 20", "dani")).toBe(true);
  });
  it.each([3, 4] as const)("beat %i: fails a missing figure, naming it", (n) => {
    const s = mk(n).replace(/<g id="dani"[\s\S]*?<\/g><\/g>/, "");
    expect(hitAny(run(n, s), files[n], ["AC 2", "AC 20"], "dani")).toBe(true);
  });
  it("beat 3: fails John standing on a family figure (0 percent rule)", () => {
    const m = famBox("mira");
    const s = build3({}, john4(268, (m.x0 + m.x1) / 2, m.y1 - 268));
    expect(hitAny(run3(s), "beat_3.svg", ["AC 20"], "carter")).toBe(true);
  });
  it("the beat 3 and 4 baselines have no problem", () => {
    expect(run3(base3)).toEqual([]);
    expect(run4(base4)).toEqual([]);
  });
});

describe("AC 15 / AC 20 (c) round 9: the family lies in front of the cart, not under it", () => {
  const files = { 3: "beat_3.svg", 4: "beat_4.svg", 5: "beat_5.svg" } as const;
  const CART_GROUPS = ["cart_body", "wheels", "tarp", "trunk"] as const;
  const camp = (): string => svgOf(3, CART_CAMP_CART);
  const nat = (): Box => {
    const b = L.groupBox(svgOf(5, figureTf("mira", src.mira, "translate(0 0)")), "mira");
    if (!b) throw new Error("mira sample has no box");
    return b;
  };
  /** mira scaled to height h, horizontally centred on cx, bottom edge on footY. */
  const tfAt = (cx: number, footY: number, h = FAM_H): string => {
    const n = nat();
    const k = h / (n.y1 - n.y0);
    return `translate(${(cx - (k * (n.x0 + n.x1)) / 2).toFixed(3)} ${(footY - k * n.y1).toFixed(3)}) scale(${k.toFixed(5)})`;
  };
  /** mira scaled to fill the target box (its drawn shapes lie on the target). */
  const fitTf = (t: Box): string => {
    const n = nat();
    const k = (t.x1 - t.x0) / (n.x1 - n.x0);
    const tx = (t.x0 + t.x1) / 2 - (k * (n.x0 + n.x1)) / 2;
    const ty = (t.y0 + t.y1) / 2 - (k * (n.y0 + n.y1)) / 2;
    return `translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(5)})`;
  };
  const swap = (svg: string, tf: string): string =>
    svg.replace(outer(svg, "mira"), () => figureTf("mira", src.mira, tf));
  const baseOf = (n: 3 | 4 | 5): string => (n === 3 ? base3 : n === 4 ? base4 : base5);
  /** the beat with mira drawn with tf (its beat 5 reference moves with it, so AC 20 b stays quiet).
   */
  const withTf = (n: 3 | 4 | 5, tf: string): Problem[] => {
    const s = swap(baseOf(n), tf);
    return n === 3 ? run3(s, swap(base5, tf)) : n === 4 ? run4(s, swap(base5, tf)) : run5(s);
  };
  /** the beat with mira moved by adj (the same on beat 5). */
  const withAdj = (n: 3 | 4 | 5, adj: Adj): Problem[] => {
    const s = n === 3 ? build3(adj) : n === 4 ? build4({ adj }) : build5(adj);
    return n === 3 ? run3(s, build5(adj)) : n === 4 ? run4(s, build5(adj)) : run5(s);
  };
  const ac20 = (ps: Problem[], n: 3 | 4 | 5, fig: string, kw: string, grp = ""): boolean =>
    ps.some(
      (p) =>
        p.file === files[n] &&
        p.rule === "AC 20" &&
        p.where.toLowerCase().includes(fig) &&
        p.message.toLowerCase().includes(kw) &&
        p.message.toLowerCase().includes(grp),
    );

  describe("the samples", () => {
    it.each([3, 4, 5] as const)(
      "beat %i: the baseline has no AC 20 problem for any figure",
      (n) => {
        const ps = n === 3 ? run3(base3) : n === 4 ? run4(base4) : run5(base5);
        expect(ps.filter((p) => p.rule === "AC 20")).toEqual([]);
      },
    );
    it("the baseline figures lie in front of the wheels: foot at or below G - 12, boxes touch a cart box, no tarp overlap", () => {
      for (const f of FIG_NAMES) {
        const b = famBox(f);
        expect(b.y1, `${f} foot`).toBeGreaterThanOrEqual(G - 12);
        const touch = CART_GROUPS.some((g) => {
          const c = need(L, camp(), g);
          return b.x0 <= c.x1 && b.x1 >= c.x0 && b.y0 <= c.y1 && b.y1 >= c.y0;
        });
        expect(touch, `${f} box touches a cart box`).toBe(true);
      }
    });
  });

  describe("(i) paint order: each figure group comes after every cart group (beats 3 and 4)", () => {
    // The cart is one top-level group holding cart_body, wheels, tarp and trunk, so a figure is too
    // early
    // when it is drawn before the whole cart (the order of the old sample).
    const before = (n: 3 | 4, figs: readonly string[]): string => {
      const s = baseOf(n);
      const moved = figs.map((f) => outer(s, f));
      const rest = moved.reduce((acc, m) => acc.replace(m, () => ""), s);
      const out = rest.replace(/(<svg[^>]*>)/, (m) => m + moved.join(""));
      expect(out).not.toBe(s);
      return out;
    };
    describe.each([3, 4] as const)("beat %i", (n) => {
      const runN = (s: string): Problem[] => (n === 3 ? run3(s) : run4(s));
      it("accepts every figure after the cart", () => {
        const ps = runN(baseOf(n));
        for (const f of FIG_NAMES) expect(ac20(ps, n, f, "paint"), f).toBe(false);
      });
      it("fails a figure painted before the cart, naming the figure and a cart group", () => {
        const ps = runN(before(n, FIG_NAMES));
        for (const f of FIG_NAMES) {
          expect(ac20(ps, n, f, "paint"), f).toBe(true);
          expect(
            CART_GROUPS.some((g) => ac20(ps, n, f, "paint", g)),
            `${f} problem names a cart group`,
          ).toBe(true);
        }
      });
      it("does not blame lili or dani when only mira is painted too early", () => {
        const ps = runN(before(n, ["mira"]));
        expect(ac20(ps, n, "mira", "paint")).toBe(true);
        expect(ac20(ps, n, "lili", "paint")).toBe(false);
        expect(ac20(ps, n, "dani", "paint")).toBe(false);
      });
    });
    it("beat 5: has no paint-order problem (the cart is the backdrop, always under the figures)", () => {
      for (const f of FIG_NAMES) expect(ac20(run5(base5), 5, f, "paint"), f).toBe(false);
    });
  });

  describe("(ii) 0 percent drawn overlap with the tarp; overlap with the body, wheels and trunk is allowed", () => {
    const targets = (): [string, Box][] => [
      ["tarp", need(L, camp(), "tarp")],
      ["the hanging tarp sheet", sheetBox as Box],
    ];
    describe.each([3, 4, 5] as const)("beat %i", (n) => {
      it.each([0, 1])(
        "fails a figure drawn over the tarp (target %i), naming mira and the tarp",
        (i) => {
          const [, box] = targets()[i] as [string, Box];
          const tf = fitTf(box);
          const svg = swap(baseOf(n), tf);
          expect(drawnShare(L, svg, "mira", n === 5 ? camp() : svg, "tarp")).toBeGreaterThan(0);
          const ps = withTf(n, tf);
          expect(ac20(ps, n, "mira", "tarp"), JSON.stringify(ps)).toBe(true);
        },
        60000,
      );
      it("does not blame lili or dani when only mira is drawn over the tarp", () => {
        const ps = withTf(n, fitTf(need(L, camp(), "tarp")));
        expect(ac20(ps, n, "lili", "tarp")).toBe(false);
        expect(ac20(ps, n, "dani", "tarp")).toBe(false);
      }, 60000);
    });
    // spots in front of the cart where mira's drawn shapes lie on the target but not on the tarp
    // (no spot exists
    // for the trunk: it lies above any figure that stands on the ground line, so it is not sampled)
    const spots: Record<string, string | null> = {};
    const spotOn = (target: string): string => {
      if (spots[target] === undefined) {
        spots[target] = null;
        const cart = need(L, camp(), "cart_body");
        for (const [h, cx] of [92, 150, 190].flatMap((hh) =>
          Array.from({ length: 20 }, (_, k) => [hh, cart.x0 + 20 + k * 30] as const),
        )) {
          if (spots[target] || cx >= cart.x1) continue;
          const tf = tfAt(cx, G, h);
          const svg = svgOf(3, CART_CAMP_CART + figureTf("mira", src.mira, tf));
          if (
            drawnShare(L, svg, "mira", svg, target) > 0 &&
            drawnShare(L, svg, "mira", svg, "tarp") === 0
          )
            spots[target] = tf;
        }
      }
      const tf = spots[target];
      if (!tf)
        throw new Error(
          `no spot where a figure of 92 to 190 units lies on ${target} but not on the tarp`,
        );
      return tf;
    };
    describe.each([3, 4, 5] as const)("beat %i", (n) => {
      it.each(["cart_body", "wheels"])(
        "accepts a figure whose drawn shapes lie on %s (0 percent applies to the tarp only)",
        (g) => {
          const tf = spotOn(g);
          const svg = swap(baseOf(n), tf);
          expect(
            drawnShare(L, svg, "mira", n === 5 ? camp() : svg, g),
            "the sample overlaps",
          ).toBeGreaterThan(0);
          const ps = withTf(n, tf);
          expect(ac20(ps, n, "mira", "tarp"), JSON.stringify(ps)).toBe(false);
          expect(ac20(ps, n, "mira", g), JSON.stringify(ps)).toBe(false);
        },
        120000,
      );
    });
  });

  describe("(iii) the foot point is at or below the wheels' lowest y minus 12", () => {
    describe.each([3, 4, 5] as const)("beat %i", (n) => {
      it("accepts a foot point 11.9 above the wheels' lowest y", () => {
        expect(ac20(withAdj(n, { mira: [0, -11.9] }), n, "mira", "foot")).toBe(false);
      });
      it("accepts a foot point on and below the wheels' lowest y (Dani sits 10 below)", () => {
        const ps = withAdj(n, {});
        for (const f of FIG_NAMES) expect(ac20(ps, n, f, "foot"), f).toBe(false);
      });
      it("fails a foot point 12.1 above the wheels' lowest y, naming mira", () => {
        const ps = withAdj(n, { mira: [0, -12.1] });
        expect(ac20(ps, n, "mira", "foot"), JSON.stringify(ps)).toBe(true);
      });
      it("fails a figure lying behind the wheels (foot 80 above), not Lili or Dani", () => {
        const ps = withAdj(n, { mira: [0, -80] });
        expect(ac20(ps, n, "mira", "foot")).toBe(true);
        expect(ac20(ps, n, "lili", "foot")).toBe(false);
        expect(ac20(ps, n, "dani", "foot")).toBe(false);
      });
    });
  });

  describe("(iv) the figure box touches or overlaps a cart box", () => {
    const minX0 = (): number => Math.min(...CART_GROUPS.map((g) => need(L, camp(), g).x0));
    const maxY1 = (): number => Math.max(...CART_GROUPS.map((g) => need(L, camp(), g).y1));
    describe.each([3, 4, 5] as const)("beat %i", (n) => {
      it("accepts a box that overlaps a cart box by half a unit at the bottom edge of the wheels", () => {
        const ps = withAdj(n, { mira: [0, G - 0.5 - famBox("mira").y0] });
        expect(ac20(ps, n, "mira", "touch"), JSON.stringify(ps)).toBe(false);
      });
      it("fails a figure lying 28 units below every cart box, naming mira", () => {
        const ps = withAdj(n, { mira: [0, maxY1() + 28 - famBox("mira").y0] });
        expect(ac20(ps, n, "mira", "touch"), JSON.stringify(ps)).toBe(true);
        expect(ac20(ps, n, "lili", "touch")).toBe(false);
      });
      it("fails a figure left of every cart box, naming mira", () => {
        const ps = withAdj(n, { mira: [minX0() - 5 - famBox("mira").x1, 0] });
        expect(ac20(ps, n, "mira", "touch"), JSON.stringify(ps)).toBe(true);
      });
    });
  });
});

describe("AC 15 / AC 9 (a): the family lies in x 462 to 1138 in beats 3 to 5, not in the core", () => {
  const files = { 3: "beat_3.svg", 4: "beat_4.svg", 5: "beat_5.svg" } as const;
  const lo = (): number => Math.min(...FIG_NAMES.map((f) => famBox(f).x0));
  const hi = (): number => Math.max(...FIG_NAMES.map((f) => famBox(f).x1));
  const adjAll = (dx: number): Adj => ({ mira: [dx, 0], lili: [dx, 0], dani: [dx, 0] });
  const mk = (n: 3 | 4 | 5, adj: Adj): string =>
    n === 3 ? build3(adj) : n === 4 ? build4({ adj }) : build5(adj);
  const run = (n: 3 | 4 | 5, adj: Adj): Problem[] => {
    const s = mk(n, adj);
    return n === 3 ? run3(s, build5(adj)) : n === 4 ? run4(s, build5(adj)) : run5(s);
  };
  it.each([3, 4, 5] as const)(
    "beat %i: fails a figure that starts left of x 462 (AC 9), naming it",
    (n) => {
      const adj: Adj = { dani: [455 - famBox("dani").x0, 0] };
      expect(hit(run(n, adj), files[n], "AC 9", "dani")).toBe(true);
    },
  );
  it.each([3, 4, 5] as const)(
    "beat %i: fails a figure that ends right of x 1138 (AC 9), naming it",
    (n) => {
      const adj: Adj = { lili: [1145 - famBox("lili").x1, 0] };
      expect(hit(run(n, adj), files[n], "AC 9", "lili")).toBe(true);
    },
  );
  it("beat 5: accepts the family at x 462 to 1138 where the old core x 530 to 1070 would reject it", () => {
    const left = adjAll(466 - lo());
    expect(hit(run(5, left), "beat_5.svg", "AC 9", "mira")).toBe(false);
    expect(hit(run(5, left), "beat_5.svg", "AC 9", "lili")).toBe(false);
    expect(hit(run(5, left), "beat_5.svg", "AC 9", "dani")).toBe(false);
    const right = adjAll(1134 - hi());
    expect(hit(run(5, right), "beat_5.svg", "AC 9", "mira")).toBe(false);
    expect(hit(run(5, right), "beat_5.svg", "AC 9", "lili")).toBe(false);
    expect(hit(run(5, right), "beat_5.svg", "AC 9", "dani")).toBe(false);
  });
  it("beat 5: fails a figure whose box starts at y 800 or lower (AC 9)", () => {
    const adj: Adj = { mira: [0, 800 - famBox("mira").y0 + 1] };
    expect(hit(run(5, adj), "beat_5.svg", "AC 9", "mira")).toBe(true);
  });
});

describe("lib.drawnOverlapShare: the rasterised overlap the AC 20 (c) rule is built on", () => {
  const doc = (body: string): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">${body}</svg>`;
  const rect = (id: string, x: number, y: number, w: number, h: number, extra = ""): string =>
    `<g id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#2E3642" ${extra}/></g>`;
  it("is 0.5 for a filled rectangle half over another", () => {
    const s = doc(rect("a", 0, 0, 100, 100) + rect("b", 50, 0, 100, 100));
    expect(drawnShare(L, s, "a", s, "b")).toBeCloseTo(0.5, 1);
    expect(drawnShare(L, s, "b", s, "a")).toBeCloseTo(0.5, 1);
  });
  it("is 0 for shapes that only touch or lie apart, and 1 for a shape inside another", () => {
    const touch = doc(rect("a", 0, 0, 100, 100) + rect("b", 100, 0, 100, 100));
    expect(drawnShare(L, touch, "a", touch, "b")).toBe(0);
    const apart = doc(rect("a", 0, 0, 100, 100) + rect("b", 300, 300, 50, 50));
    expect(drawnShare(L, apart, "a", apart, "b")).toBe(0);
    const inside = doc(rect("a", 20, 20, 40, 40) + rect("b", 0, 0, 100, 100));
    expect(drawnShare(L, inside, "a", inside, "b")).toBeCloseTo(1, 1);
  });
  it("measures the drawn area, not the box: a ring is not hit in its hole, a stroke counts with its width", () => {
    const ring = `<g id="ring"><circle cx="100" cy="100" r="60" fill="none" stroke="#2E3642" stroke-width="10"/></g>`;
    const hole = doc(ring + rect("dot", 90, 90, 20, 20));
    expect(drawnShare(L, hole, "dot", hole, "ring")).toBe(0);
    expect(drawnShare(L, hole, "ring", hole, "dot")).toBe(0);
    const line = `<g id="line"><path d="M0 50 H100" fill="none" stroke="#2E3642" stroke-width="10"/></g>`;
    const s = doc(line + rect("b", 50, 0, 100, 100));
    expect(drawnShare(L, s, "line", s, "b")).toBeCloseTo(0.5, 1);
  });
  it("applies every transform, and compares groups of two different files", () => {
    const a = doc(
      `<g id="a" transform="translate(40 0)"><rect x="0" y="0" width="100" height="100" fill="#2E3642"/></g>`,
    );
    const b = doc(rect("b", 90, 0, 100, 100));
    expect(drawnShare(L, a, "a", b, "b")).toBeCloseTo(0.5, 1);
    const rot = doc(
      `<g id="a" transform="rotate(90 50 50)"><rect x="0" y="40" width="100" height="20" fill="#2E3642"/></g>`,
    );
    const col = doc(rect("b", 40, 0, 20, 50));
    expect(drawnShare(L, rot, "a", col, "b")).toBeCloseTo(0.5, 1);
  });
  it("is 0 (not NaN) for a missing group or a group that draws nothing", () => {
    const s = doc(
      rect("a", 0, 0, 100, 100) +
        `<g id="empty"><rect x="0" y="0" width="50" height="50" fill="none"/></g>`,
    );
    expect(drawnShare(L, s, "a", s, "nope")).toBe(0);
    expect(drawnShare(L, s, "nope", s, "a")).toBe(0);
    expect(drawnShare(L, s, "empty", s, "a")).toBe(0);
    expect(drawnShare(L, s, "a", s, "empty")).toBe(0);
  });
});

describe("AC 15 / AC 21 and AC 22: two reins held by old John (beat 1)", () => {
  const ends = (): [number, number][] => rains.ends;
  const two = (s1 = NEAR_START, s2 = FAR_START, e1 = ends()[0], e2 = ends()[1]): string =>
    reinsOf(
      reinPath("rein_near", s1, e1 as [number, number]),
      reinPath("rein_far", s2, e2 as [number, number]),
    );
  const bad = (reins: string): Problem[] => run1(build1({ reins }));
  const trunk = (): { x0: number; y0: number; x1: number; y1: number } => {
    const b = L.groupBox(base1, "trunk");
    if (!b) throw new Error("no trunk");
    return b;
  };
  it("fails one rein, naming reins", () => {
    expect(
      hit(
        bad(reinsOf(reinPath("rein_near", NEAR_START, ends()[0] as [number, number]))),
        "beat_1.svg",
        "AC 21",
        "reins",
      ),
    ).toBe(true);
  });
  it("fails three reins, naming reins", () => {
    const three = reinsOf(
      reinPath("rein_near", NEAR_START, ends()[0] as [number, number]),
      reinPath("rein_far", FAR_START, ends()[1] as [number, number]),
      reinPath("rein_extra", FAR_START, ends()[1] as [number, number]),
    );
    expect(hit(bad(three), "beat_1.svg", "AC 21", "reins")).toBe(true);
  });
  it("fails a rein that ends in the air, 30 units from the hand", () => {
    const e = ends()[0] as [number, number];
    expect(
      hit(
        bad(two(NEAR_START, FAR_START, [e[0] - 30, e[1] - 30], ends()[1])),
        "beat_1.svg",
        "AC 21",
        "reins",
      ),
    ).toBe(true);
  });
  it("accepts a rein that ends 5 units from the hand", () => {
    const e = ends()[0] as [number, number];
    expect(
      hit(
        bad(two(NEAR_START, FAR_START, [e[0] + 3, e[1] + 4], ends()[1])),
        "beat_1.svg",
        "AC 21",
        "reins",
      ),
    ).toBe(false);
  });
  it("fails a rein that ends in the luggage (the trunk box)", () => {
    const t = trunk();
    expect(
      hit(
        bad(two(NEAR_START, FAR_START, [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2], ends()[1])),
        "beat_1.svg",
        "AC 21",
        "reins",
      ),
    ).toBe(true);
  });
  it("fails two reins that end on the same hand (one rein per hand)", () => {
    expect(
      hit(bad(two(NEAR_START, FAR_START, ends()[0], ends()[0])), "beat_1.svg", "AC 21", "reins"),
    ).toBe(true);
  });
  it("fails a rein that starts 40 units from the horse's head", () => {
    expect(
      hit(
        bad(two([NEAR_START[0] - 60, NEAR_START[1] + 20], FAR_START)),
        "beat_1.svg",
        "AC 21",
        "reins",
      ),
    ).toBe(true);
  });
  it("fails two reins that start on the same spot (the same side of the head)", () => {
    expect(
      hit(bad(two(NEAR_START, [NEAR_START[0] + 3, NEAR_START[1]])), "beat_1.svg", "AC 21", "reins"),
    ).toBe(true);
  });
  it("fails a rein in the rust accent, naming reins", () => {
    const rust = two().replaceAll("#2E3642", "#9A4B3C");
    expect(hitAny(bad(rust), "beat_1.svg", ["AC 3", "AC 21"], "reins")).toBe(true);
  });
  it("fails a rope from the horse's mouth to the luggage kept in the harness", () => {
    const t = trunk();
    const rope = `<g id="harness"><path d="M1370 655 L${(t.x0 + t.x1) / 2} ${(t.y0 + t.y1) / 2}" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>`;
    expect(hit(run1(build1({ harness: rope })), "beat_1.svg", "AC 21", "")).toBe(true);
  });
  describe("AC 21 (d): a harness strap of any shape never runs to the luggage (trunk or tag)", () => {
    const harnessOf = (shape: string): string => `<g id="harness">${shape}</g>`;
    const aim = (id: "trunk" | "tag"): { cx: number; cy: number; w: number; h: number } => {
      const b = L.groupBox(base1, id);
      if (!b) throw new Error(`no ${id}`);
      return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, w: b.x1 - b.x0, h: b.y1 - b.y0 };
    };
    const ac21 = (shape: string): Problem[] =>
      run1(build1({ harness: harnessOf(shape) })).filter((p) => p.rule === "AC 21");
    const strapAt = (kind: string, cx: number, cy: number, w: number, h: number): string => {
      const f = 'fill="#9A4B3C"';
      if (kind === "polygon")
        return `<polygon ${f} points="${cx - w / 2},${cy - h / 2} ${cx + w / 2},${cy - h / 2} ${cx + w / 2},${cy + h / 2} ${cx - w / 2},${cy + h / 2}"/>`;
      if (kind === "rect")
        return `<rect ${f} x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}"/>`;
      return `<line x1="1000" y1="840" x2="${cx}" y2="${cy}" stroke="#9A4B3C" stroke-width="6"/>`;
    };
    it.each(["polygon", "rect", "line"])("fails a %s strap that reaches the trunk", (kind) => {
      const t = aim("trunk");
      const ps = ac21(strapAt(kind, t.cx, t.cy, Math.max(t.w / 2, 20), Math.max(t.h / 2, 20)));
      expect(ps.length, `${kind} strap on the trunk`).toBeGreaterThan(0);
      expect(ps.every((p) => p.file === "beat_1.svg" && p.where === "harness")).toBe(true);
    });
    it.each(["polygon", "rect", "line"])("fails a %s strap that reaches the tag", (kind) => {
      const t = aim("tag");
      const ps = ac21(strapAt(kind, t.cx, t.cy, Math.max(t.w / 2, 8), Math.max(t.h / 2, 8)));
      expect(ps.length, `${kind} strap on the tag`).toBeGreaterThan(0);
      expect(ps.every((p) => p.file === "beat_1.svg" && p.where === "harness")).toBe(true);
    });
    it("fails a closed <path> strap (with Z) drawn over the trunk", () => {
      const t = aim("trunk");
      const d = `M${t.cx - 15} ${t.cy - 15} H${t.cx + 15} V${t.cy + 15} H${t.cx - 15} Z`;
      expect(ac21(`<path d="${d}" fill="#9A4B3C"/>`).length).toBeGreaterThan(0);
    });
    it.each(["polygon", "rect", "line"])(
      "accepts a %s strap that ends away from the luggage",
      (kind) => {
        expect(ac21(strapAt(kind, 1010, 845, 30, 12))).toEqual([]);
      },
    );
  });
  it("AC 22: fails a left hand that holds no rein (both reins on the right hand)", () => {
    const r = ends()[0] as [number, number];
    expect(
      hit(bad(two(NEAR_START, FAR_START, r, [r[0] + 1, r[1]])), "beat_1.svg", "AC 21", "reins"),
    ).toBe(true);
  });
  it("AC 13 / AC 22: a data-new arm shape on John passes in beat 1 (and still fails in beat 4)", () => {
    const arm = '<g data-new="arm_reins"><path d="M0 0 L5 5" fill="none" stroke="#211933"/></g>';
    expect(
      hit(
        run1(build1({ john: carterArms(94).replace("</g></g>", () => "</g>" + arm + "</g>") })),
        "beat_1.svg",
        "AC 13",
        "carter",
      ),
    ).toBe(false);
  });
});
