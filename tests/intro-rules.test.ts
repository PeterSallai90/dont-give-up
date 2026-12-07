import { randomBytes } from "node:crypto";
import { darkerShade } from "../tools/art/lib";
import { beforeAll, describe, expect, it } from "vitest";
import {
  find,
  lib,
  outer,
  rules,
  sources,
  SHAPES,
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

let R: RulesApi;
let L: LibApi;
let src: IntroSources;
let base3 = "";
let base4 = "";
let base5 = "";
let beds: { fig: string; box: { x0: number; y0: number; x1: number; y1: number } }[] = [];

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
const figure = (name: string, file: string, dx: number): string =>
  `<g id="${name}" transform="translate(${dx} 0)"><g id="${name}_body">${leaves(file, "look_worn_body").join("")}</g><g id="${name}_head">${leaves(file, "look_worn_head").join("")}</g></g>`;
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

const HARNESS4 =
  '<g id="harness"><path d="M700 840 L780 850" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>';
/** Old John for beat 4: scaled to a box of the given height, centred at x, top at y. */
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
const bed = (x0: number, x1: number, y: number, id: string): string =>
  `<path id="${id}" d="M${x0.toFixed(1)} ${(y - 4).toFixed(1)} H${x1.toFixed(1)} V${(y + 6).toFixed(1)} H${x0.toFixed(1)} Z" fill="#D6DBDF"/>`;
const snowBeds = (bs: typeof beds): string =>
  `<g id="snow">${bs.map((b) => bed(b.box.x0, b.box.x1, b.box.y1, "bed_" + b.fig)).join("")}</g>`;

beforeAll(async () => {
  R = await rules();
  L = await lib();
  src = sources();
  const probe = svgOf(3, carterGroup(0));
  const b = L.groupBox(probe, "carter");
  if (!b) throw new Error("carter sample has no box");
  const dx = Math.round(900 - (b.x0 + b.x1) / 2);
  base3 = svgOf(3, WOLVES + HARNESS + HORSE + outer(src.cartCamp, "cart") + carterGroup(dx));
  base4 = svgOf(
    4,
    WOLVES +
      HARNESS4 +
      horse4(880, 640, 1138, 860) +
      outer(src.cartCamp, "cart") +
      john4(170, 960, 600),
  );
  const figs =
    figure("mira", src.mira, 0) + figure("lili", src.lili, 0) + figure("dani", src.dani, 0);
  const noSnow = svgOf(5, figs + STARS);
  beds = ["mira", "lili", "dani"].map((fig) => {
    const box = L.groupBox(noSnow, fig);
    if (!box) throw new Error(fig + " sample has no box");
    return { fig, box };
  });
  base5 = svgOf(5, figs + STARS + snowBeds(beds));
});

const hit = (ps: Problem[], file: string, rule: string, needle: string): boolean =>
  ps.some(
    (p) =>
      p.file === file &&
      p.rule === rule &&
      `${p.where} ${p.message}`.toLowerCase().includes(needle.toLowerCase()),
  );
const run3 = (svg: string): Problem[] => R.checkIntroBeat("beat_3.svg", svg, src);
const run4 = (svg: string): Problem[] =>
  R.checkIntroBeat("beat_4.svg", svg, { ...src, beat3: base3 });
const run5 = (svg: string): Problem[] => R.checkIntroBeat("beat_5.svg", svg, src);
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
    base3.replace("</svg>", `<g id="snow">${inner}</g></svg>`);
  it("fails an element that covers the board (a backdrop) with its id", () => {
    const ps = run3(
      snow('<rect id="backdrop" x="0" y="0" width="1600" height="1200" fill="#1D222B"/>'),
    );
    expect(hit(ps, "beat_3.svg", "AC 2", "backdrop")).toBe(true);
  });
  it("accepts a wide element under 95 percent of the board", () => {
    expect(
      run3(snow('<rect id="drift" x="0" y="900" width="1600" height="300" fill="#ECEFF1"/>')),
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
  it("fails a group that does not belong to the beat (a mira in beat 3) and a missing required group", () => {
    const withMira = base3.replace("</svg>", figure("mira", src.mira, 0) + "</svg>");
    expect(
      run3(withMira).some(
        (p) => p.file === "beat_3.svg" && `${p.where} ${p.message}`.includes("mira"),
      ),
    ).toBe(true);
    const noStars = base5.replace(STARS, "");
    expect(hit(run5(noStars), "beat_5.svg", "AC 2", "stars")).toBe(true);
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
      "</svg>",
      '<g id="snow"><path d="M1 1 L2 2" fill="#6F362B"/></g></svg>',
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

describe("AC 15 / AC 7: beat 4 placement and size", () => {
  const horse = base4Horse;
  function base4Horse(x0: number, y0: number, x1: number, y1: number): string {
    return base4.replace(/<g id="horse">[\s\S]*?<\/g><\/g>/, horse4(x0, y0, x1, y1));
  }
  it.each([
    ["too narrow (198 wide, under 70 percent of 350)", [940, 640, 1138, 860]],
    ["too short (150 tall, under 70 percent of 268)", [880, 700, 1138, 850]],
    ["the withdrawn round 3 box (x 960 to 1138, y 640 to 780)", [960, 640, 1138, 780]],
    ["lower than y 860", [880, 660, 1138, 880]],
    ["higher than y 640", [880, 620, 1138, 840]],
    ["starting left of x 880", [870, 640, 1138, 860]],
    ["past x 1138", [900, 640, 1160, 860]],
  ] as const)("fails a horse that is %s, naming the horse", (_l, [a, b, c, d]) => {
    expect(hit(run4(horse(a, b, c, d)), "beat_4.svg", "AC 7", "horse")).toBe(true);
  });
  it("accepts the horse exactly at 70 percent of the beat 3 box", () => {
    expect(run4(horse(893, 640, 1138, 828))).toEqual([]);
  });
  it.each([
    ["only 140 tall", () => john4(140, 960, 600)],
    ["starting at x 860", () => john4(170, 900, 600)],
    ["ending after x 1070", () => john4(170, 1040, 600)],
    ["with the top at y 540", () => john4(170, 960, 540)],
  ] as const)("fails old John %s, naming carter", (_l, make) => {
    const s = base4.replace(/<g id="carter"[\s\S]*$/, make() + "</svg>");
    expect(hit(run4(s), "beat_4.svg", "AC 7", "carter")).toBe(true);
  });
  it("fails old John with the top 1 unit above y 560 (slack stays under one unit)", () => {
    const s = base4.replace(/<g id="carter"[\s\S]*$/, john4(150, 975, 559) + "</svg>");
    expect(hit(run4(s), "beat_4.svg", "AC 7", "carter")).toBe(true);
  });
  it("accepts old John 150 tall facing the viewer at the box edges", () => {
    const s = base4.replace(/<g id="carter"[\s\S]*$/, john4(150, 975, 560) + "</svg>");
    expect(run4(s)).toEqual([]);
  });
  it("fails the loose straps lying under the horse box (more than 25 percent)", () => {
    const s = base4.replace(HARNESS4, () => HARNESS);
    expect(hit(run4(s), "beat_4.svg", "AC 7", "harness")).toBe(true);
  });
  it("accepts straps with a small part under the horse box", () => {
    const s = base4.replace(
      HARNESS4,
      '<g id="harness"><path d="M700 845 L900 845" fill="none" stroke="#9A4B3C" stroke-width="6"/></g>',
    );
    expect(hit(run4(s), "beat_4.svg", "AC 7", "harness")).toBe(false);
  });
});

describe("AC 15 / AC 18: beat 5 ground contact", () => {
  const bedOf = (fig: string): string => {
    const b = beds.find((x) => x.fig === fig);
    if (!b) throw new Error(fig);
    return bed(b.box.x0, b.box.x1, b.box.y1, "bed_" + fig);
  };
  const without = (fig: string): string => base5.replace(bedOf(fig), () => "");
  const swap = (fig: string, shape: string): string => base5.replace(bedOf(fig), () => shape);
  const box = (fig: string): { x0: number; y0: number; x1: number; y1: number } => {
    const b = beds.find((x) => x.fig === fig);
    if (!b) throw new Error(fig);
    return b.box;
  };
  const addHeap = (inner: string): string =>
    base5.replace('<g id="snow">', () => `<g id="snow">${inner}`);
  const HEAP_BED = '<path id="bed_heap" d="M598 736 H642 V746 H598 Z" fill="#D6DBDF"/>';
  const HEAP =
    '<path id="heap_small" d="M600 740 L640 740 L630 710 L610 710 Z" fill="#ECEFF1" stroke="#919FA9" stroke-width="3"/>';

  it.each(["mira", "lili", "dani"])("fails %s with no contact shape, naming the figure", (fig) => {
    expect(hit(run5(without(fig)), "beat_5.svg", "AC 18", fig)).toBe(true);
  });
  it("fails a contact shape narrower than 70 percent of the figure", () => {
    const b = box("mira");
    const w = b.x1 - b.x0;
    expect(
      hit(
        run5(swap("mira", bed(b.x0 + 0.3 * w, b.x1 - 0.4 * w + 0.1 * w, b.y1, "bed_mira"))),
        "beat_5.svg",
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
        run5(swap("lili", bed(b.x0 + 0.5 * w, b.x1 + 0.5 * w, b.y1, "bed_lili"))),
        "beat_5.svg",
        "AC 18",
        "lili",
      ),
    ).toBe(true);
  });
  it("fails a gap: the contact shape lies below the figure's bottom edge", () => {
    const b = box("dani");
    expect(
      hit(
        run5(swap("dani", bed(b.x0, b.x1, b.y1 + 20, "bed_dani"))),
        "beat_5.svg",
        "AC 18",
        "dani",
      ),
    ).toBe(true);
  });
  const driftBed = (b: { x0: number; x1: number; y1: number }): string =>
    `<path id="bed_drift" d="M${b.x0 - 40} ${b.y1 + 36} H${b.x1 + 40} V${b.y1 + 46} H${b.x0 - 40} Z" fill="#D6DBDF"/>`;
  it("accepts a figure sunk 8 units into a bigger heap instead of a bed", () => {
    const b = box("mira");
    const big = `<path id="drift_big" d="M${b.x0 - 40} ${b.y1 - 8} H${b.x1 + 40} V${b.y1 + 40} H${b.x0 - 40} Z" fill="#ECEFF1"/>${driftBed(b)}`;
    expect(run5(swap("mira", big))).toEqual([]);
  });
  it("fails a figure sunk only 4 units into a bigger heap", () => {
    const b = box("mira");
    const big = `<path id="drift_big" d="M${b.x0 - 40} ${b.y1 - 4} H${b.x1 + 40} V${b.y1 + 40} H${b.x0 - 40} Z" fill="#ECEFF1"/>${driftBed(b)}`;
    const ps = run5(swap("mira", big));
    expect(
      ps.some((p) => p.file === "beat_5.svg" && p.rule === "AC 18" && p.where === "mira"),
    ).toBe(true);
  });
  it("fails a floating heap, naming it", () => {
    expect(hit(run5(addHeap(HEAP)), "beat_5.svg", "AC 18", "heap_small")).toBe(true);
  });
  it("accepts a heap with a contact shape under it", () => {
    expect(run5(addHeap(HEAP + HEAP_BED))).toEqual([]);
  });
  it("accepts a heap sunk 8 units into a bigger heap that has its own contact shape", () => {
    const big = '<path id="heap_big" d="M500 700 H700 V760 H500 Z" fill="#ECEFF1"/>';
    const bigBed = '<path id="bed_big" d="M500 756 H700 V766 H500 Z" fill="#D6DBDF"/>';
    expect(run5(addHeap(big + bigBed + HEAP))).toEqual([]);
  });
  it("fails a heap sunk only 4 units into a bigger heap", () => {
    const big = '<path id="heap_big" d="M500 700 H700 V760 H500 Z" fill="#ECEFF1"/>';
    const bigBed = '<path id="bed_big" d="M500 756 H700 V766 H500 Z" fill="#D6DBDF"/>';
    const shallow =
      '<path id="heap_small" d="M600 704 L640 704 L630 674 L610 674 Z" fill="#ECEFF1" stroke="#919FA9" stroke-width="3"/>';
    expect(hit(run5(addHeap(big + bigBed + shallow)), "beat_5.svg", "AC 18", "heap_small")).toBe(
      true,
    );
  });
});
