// Generator for the #65 M1 places (scenes) and the cart prop. Run from the repository root:
//   npx tsx tools/art/places.ts [name...]
// Writes src/assets/scenes/{cabin,wood_road,cart_camp,wood_path,wood_clearing,cabin_loft,
// manor_gate,manor_gate.hu,default}.svg and src/assets/props/cart.svg. Repeated art (pines, dead
// trees, fog, planks, letters) is parametric here; edit this file and re-run rather than
// hand-copying shapes.
// Board 1600 x 1200, fit "cover", focal content in the centred 540 x 720 core (x 530 to 1070,
// y 240 to 960). Colours come only from tools/art/palette.ts (B, the bleak set of ADR 0006, each
// entry with its one darker shade from lib.ts), never written here. Every file ends with the
// top-level `details` group: the hidden hope details of #75 (section "hope details" below) and, in
// the cabin, the three hidden patch groups over the hole in the wall (#81, ADR 0006 point 7) and
// the three hidden fire groups of the lit stove (#166, ADR 0006 point 8).
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { darkerShade, PALETTE } from "./lib";
import { BLEAK_ACCENT, BLEAK_SET, DETAIL_WARM } from "./palette";

const BK = (name: string): string => {
  const hex = BLEAK_SET[name];
  if (!hex) throw new Error("not in BLEAK_SET: " + name);
  return hex;
};
/** The bleak set of tools/art/palette.ts (ADR 0006); `...S` is the entry's one darker shade. */
const B = {
  night: BK("night_slate"),
  nightS: darkerShade(BK("night_slate")),
  deep: BK("deep_slate"),
  deepS: darkerShade(BK("deep_slate")),
  shadow: BK("shadow_blue"),
  shadowS: darkerShade(BK("shadow_blue")),
  storm: BK("storm_grey"),
  stormS: darkerShade(BK("storm_grey")),
  mist: BK("mist_blue"),
  mistS: darkerShade(BK("mist_blue")),
  fog: BK("fog"),
  fogS: darkerShade(BK("fog")),
  ash: BK("ash"),
  ashS: darkerShade(BK("ash")),
  frost: BK("frost"),
  frostS: darkerShade(BK("frost")),
  pine: BK("pine_shade"),
  pineS: darkerShade(BK("pine_shade")),
  lichen: BK("lichen"),
  lichenS: darkerShade(BK("lichen")),
  dead: BK("dead_wood"),
  deadS: darkerShade(BK("dead_wood")),
  wood: BK("weathered_wood"),
  woodS: darkerShade(BK("weathered_wood")),
  rust: BK(BLEAK_ACCENT),
  rustS: darkerShade(BK(BLEAK_ACCENT)),
} as const;

const WK = (role: string): string => {
  const hex = PALETTE[role];
  if (!hex || !DETAIL_WARM.includes(role)) throw new Error("not in DETAIL_WARM: " + role);
  return hex;
};
/** The warm tones of the hope details (#75), used only inside `details` (docs/art-style.md). */
const W = {
  light: WK("warmLight"),
  green: WK("friendlyGreen"),
  greenS: darkerShade(WK("friendlyGreen")),
  blue: WK("coldBlue"),
} as const;

type Attrs = Record<string, string | number>;
const num = (v: number): string => String(Math.round(v * 10) / 10);
const at = (a: Attrs): string =>
  Object.entries(a)
    .map(([k, v]) => " " + k + '="' + (typeof v === "number" ? num(v) : v) + '"')
    .join("");
const indent = (s: string, by = "  "): string =>
  s
    .split("\n")
    .map((l) => (l.length ? by + l : l))
    .join("\n");
const g = (a: Attrs, kids: string[]): string =>
  "<g" +
  at(a) +
  ">\n" +
  kids
    .filter(Boolean)
    .map((k) => indent(k))
    .join("\n") +
  "\n</g>";
const path = (d: string, a: Attrs): string => '<path d="' + d + '"' + at(a) + "/>";
const rect = (x: number, y: number, w: number, h: number, a: Attrs): string =>
  "<rect" + at({ x, y, width: w, height: h, ...a }) + "/>";
const circle = (cx: number, cy: number, r: number, a: Attrs): string =>
  "<circle" + at({ cx, cy, r, ...a }) + "/>";
const ellipse = (cx: number, cy: number, rx: number, ry: number, a: Attrs): string =>
  "<ellipse" + at({ cx, cy, rx, ry, ...a }) + "/>";
/** Path data from tokens: numbers are rounded to one decimal. */
const D = (...t: (string | number)[]): string =>
  t.map((v) => (typeof v === "number" ? num(v) : v)).join(" ");

type Pt = [number, number];
/** A smooth open curve through points (Catmull-Rom as cubic Beziers); no leading M when cont. */
function smooth(pts: Pt[], cont = false): string {
  const P = (i: number): Pt => pts[Math.max(0, Math.min(pts.length - 1, i))] as Pt;
  const out: (string | number)[] = cont ? ["L", P(0)[0], P(0)[1]] : ["M", P(0)[0], P(0)[1]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    out.push(
      "C",
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
  return D(...out);
}
const line = (f: (x: number) => number, x0: number, x1: number, n: number, off = 0): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n;
    return [x, f(x) + off] as Pt;
  });

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Stop = [offset: number, colour: string, opacity?: number];
function linear(id: string, x1: number, y1: number, x2: number, y2: number, stops: Stop[]): string {
  return (
    "<linearGradient" +
    at({ id, x1, y1, x2, y2, gradientUnits: "userSpaceOnUse" }) +
    ">\n" +
    stops
      .map(([o, c, op]) =>
        indent(
          "<stop" +
            at({
              offset: o,
              "stop-color": c,
              ...(op === undefined ? {} : { "stop-opacity": op }),
            }) +
            "/>",
        ),
      )
      .join("\n") +
    "\n</linearGradient>"
  );
}
function radial(id: string, cx: number, cy: number, r: number, stops: Stop[]): string {
  return (
    "<radialGradient" +
    at({ id, cx, cy, r, gradientUnits: "userSpaceOnUse" }) +
    ">\n" +
    stops
      .map(([o, c, op]) =>
        indent(
          "<stop" +
            at({
              offset: o,
              "stop-color": c,
              ...(op === undefined ? {} : { "stop-opacity": op }),
            }) +
            "/>",
        ),
      )
      .join("\n") +
    "\n</radialGradient>"
  );
}

// ---------------------------------------------------------------- shared scenery pieces

/** One pine tier: bendy sides, a scalloped, drooping lower edge. */
function tier(ax: number, ay: number, hw: number, h: number, cx: number, scallops: number): string {
  const by = ay + h;
  const parts: (string | number)[] = [
    "M",
    ax,
    ay,
    "C",
    ax + hw * 0.25,
    ay + h * 0.45,
    cx + hw * 0.75,
    by - h * 0.2,
    cx + hw,
    by,
  ];
  const step = (2 * hw) / scallops;
  for (let i = 0; i < scallops; i++) {
    const x0 = cx + hw - step * i;
    const x1 = x0 - step;
    parts.push("Q", (x0 + x1) / 2, by + h * 0.16, x1, by - (i < scallops - 1 ? h * 0.04 : 0));
  }
  parts.push("C", cx - hw * 0.75, by - h * 0.2, ax - hw * 0.25, ay + h * 0.45, ax, ay, "Z");
  return D(...parts);
}

type PineOpts = {
  fill: string;
  line: string;
  snow: boolean;
  snowFill?: string;
  trunk?: string;
  trunkLine?: string;
  width?: number;
  opacity?: number;
  tiers?: number;
};
/** A rubber-hose pine: stacked bendy tiers with round snow caps and a short trunk. */
function pine(x: number, base: number, h: number, lean: number, o: PineOpts): string {
  const n = o.tiers ?? (h > 260 ? 4 : 3);
  const w = h * (o.width ?? 0.56);
  const top = base - h;
  const kids: string[] = [];
  const trunkH = h * 0.1;
  kids.push(
    rect(x - w * 0.07, base - trunkH - 4, w * 0.14, trunkH + 4, {
      fill: o.trunk ?? B.dead,
      stroke: o.trunkLine ?? B.deepS,
      "stroke-width": 4,
    }),
  );
  const tiers: string[] = [];
  const snows: string[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n;
    const ty = top + (((base - trunkH - top) * i) / n) * 0.92;
    const th = ((base - trunkH - top) / n) * 1.25;
    const hw = (w / 2) * (0.38 + 0.62 * f);
    const ax = x + lean * (1 - i / n);
    const cx = x + lean * (1 - (i + 1) / n) * 0.5;
    tiers.push(tier(ax, ty, hw, th, cx, 3 + (i > 1 ? 1 : 0)));
    if (o.snow) snows.push(tier(ax, ty - 2, hw * 0.62, th * 0.5, (ax + cx) / 2, 3));
  }
  for (const t of tiers)
    kids.push(
      path(t, {
        fill: o.fill,
        stroke: o.line,
        "stroke-width": o.line === "none" ? 0 : 5,
        "stroke-linejoin": "round",
      }),
    );
  for (const s of snows) kids.push(path(s, { fill: o.snowFill ?? B.ash }));
  const a: Attrs = {};
  if (o.opacity !== undefined) a["opacity"] = o.opacity;
  return g(a, kids);
}

/** A row of simple far pines on a hill line (one path, filled flat). */
function farRow(
  seed: number,
  y: number,
  count: number,
  hMin: number,
  hMax: number,
  x0 = -40,
  x1 = 1640,
): string {
  const r = rng(seed);
  const parts: (string | number)[] = [];
  const caps: (string | number)[] = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + ((x1 - x0) * (i + r() * 0.6)) / count;
    const h = hMin + (hMax - hMin) * r();
    const w = h * 0.42;
    const by = y + r() * 16;
    parts.push(
      "M",
      x,
      by - h,
      "C",
      x + w * 0.15,
      by - h * 0.5,
      x + w * 0.5,
      by - h * 0.15,
      x + w * 0.55,
      by,
      "L",
      x - w * 0.55,
      by,
      "C",
      x - w * 0.5,
      by - h * 0.15,
      x - w * 0.15,
      by - h * 0.5,
      x,
      by - h,
      "Z",
    );
    caps.push(
      "M",
      x,
      by - h,
      "C",
      x + w * 0.08,
      by - h * 0.78,
      x + w * 0.2,
      by - h * 0.66,
      x + w * 0.24,
      by - h * 0.6,
      "Q",
      x,
      by - h * 0.66,
      x - w * 0.24,
      by - h * 0.6,
      "C",
      x - w * 0.2,
      by - h * 0.66,
      x - w * 0.08,
      by - h * 0.78,
      x,
      by - h,
      "Z",
    );
  }
  return [D(...parts), D(...caps)].join("|");
}

function farPines(
  seed: number,
  y: number,
  count: number,
  hMin: number,
  hMax: number,
  fill: string,
  opacity: number,
  x0 = -40,
  x1 = 1640,
  capFill: string = B.ash,
): string {
  const [body, caps] = farRow(seed, y, count, hMin, hMax, x0, x1).split("|") as [string, string];
  return g({}, [
    path(body, { fill, "fill-opacity": opacity }),
    path(caps, { fill: capFill, "fill-opacity": 0.85 }),
  ]);
}

/** Pines of a mid row, placed by a seeded generator, skipping a clear x range. */
function pineRow(
  seed: number,
  xs: [number, number][],
  base: number,
  hMin: number,
  hMax: number,
  count: number,
  o: PineOpts,
): string[] {
  const r = rng(seed);
  const out: string[] = [];
  for (const [a, b] of xs) {
    for (let i = 0; i < count; i++) {
      const x = a + ((b - a) * (i + 0.2 + r() * 0.6)) / count;
      const h = hMin + (hMax - hMin) * r();
      out.push(pine(x, base + r() * 30, h, (r() - 0.5) * h * 0.12, o));
    }
  }
  return out;
}

/** Soft blue snow shadow under something. */
const shadow = (cx: number, cy: number, rx: number, ry: number, op = 0.28): string =>
  ellipse(cx, cy, rx, ry, { fill: B.shadow, "fill-opacity": op });

/** Snow mound with a blue underside. */
function drift(x0: number, x1: number, y: number, h: number): string {
  const m = (x0 + x1) / 2;
  return g({}, [
    path(D("M", x0, y, "C", x0 + (m - x0) * 0.4, y - h, x1 - (x1 - m) * 0.4, y - h, x1, y, "Z"), {
      fill: B.ash,
      stroke: B.ashS,
      "stroke-width": 4,
    }),
    path(
      D(
        "M",
        x0 + (x1 - x0) * 0.12,
        y - 2,
        "C",
        m - (x1 - x0) * 0.1,
        y - h * 0.35,
        m + (x1 - x0) * 0.2,
        y - h * 0.3,
        x1 - (x1 - x0) * 0.05,
        y - 2,
        "Z",
      ),
      { fill: B.shadow, "fill-opacity": 0.22 },
    ),
  ]);
}

// ------------------------------------------------------- the woods (wood_road, cart_camp, default)

/** How a bleak outdoor place is lit: blue dusk (wood_road, manor_gate), flat overcast or calm. */
type Mood = "dusk" | "overcast" | "calm";

/** Sky, the pale light behind the trees, cold veil and edge shade; no sun, moon or stars. */
function bleakDefs(mood: Mood, horizon = 720): string[] {
  const sky: Stop[] =
    mood === "dusk"
      ? [
          [0, B.deep],
          [0.4, B.shadow],
          [0.78, B.storm],
          [1, B.mist],
        ]
      : [
          [0, B.shadow],
          [0.35, B.storm],
          [0.7, B.mist],
          [1, B.fog],
        ];
  const pale = mood === "dusk" ? 0.34 : 0.6;
  const edge = mood === "dusk" ? 0.62 : mood === "calm" ? 0.4 : 0.55;
  const veil = mood === "dusk" ? B.shadow : B.fog;
  return [
    linear("sky_fill", 0, 0, 0, horizon, sky),
    radial("pale_sky_fill", 800, horizon - 290, 520, [
      [0, B.frost, pale],
      [0.5, B.frost, pale * 0.37],
      [1, B.frost, 0],
    ]),
    linear("cold_veil_fill", 0, 0, 0, 1200, [
      [0, veil, 0.16],
      [0.55, veil, 0.04],
      [1, B.mist, 0.14],
    ]),
    radial("edge_shade_fill", 800, 560, 1050, [
      [0, B.night, 0],
      [0.5, B.night, 0],
      [1, B.night, edge],
    ]),
  ];
}

/** The sky layer: a fog base under the gradient, and the pale light behind the trees. */
const skyLayer = (h = 720): string =>
  g({ id: "sky" }, [
    rect(0, 0, 1600, h, { fill: B.fog }),
    rect(0, 0, 1600, h, { fill: "url(#sky_fill)" }),
    g({ id: "pale_sky" }, [rect(0, 0, 1600, h, { fill: "url(#pale_sky_fill)" })]),
  ]);

/** The light layer of a bleak outdoor place: low fog, snow sheen, cold veil and edge shade. */
function bleakLight(fog: string[], sheen: string): string {
  return layer("light", [
    g({ id: "fog_bands" }, fog),
    g({ id: "snow_sheen" }, [
      path(sheen, {
        fill: "none",
        stroke: B.frost,
        "stroke-width": 6,
        "stroke-opacity": 0.6,
        "stroke-linecap": "round",
      }),
    ]),
    g({ id: "cold_veil" }, [rect(0, 0, 1600, 1200, { fill: "url(#cold_veil_fill)" })]),
    g({ id: "edge_shade" }, [rect(0, 0, 1600, 1200, { fill: "url(#edge_shade_fill)" })]),
  ]);
}

/** Four fog bands (far, behind the back pines, on the ground, low in front), as in wood_path. */
function woodsFog(
  seed: number,
  far = 640,
  back = 690,
  ground = 790,
): { defs: string[]; far: string; back: string; ground: string; low: string } {
  const f = [
    fogBand("fog_far_fill", seed, far, 110, 0.75),
    fogBand("fog_back_fill", seed + 1, back, 120, 0.55),
    fogBand("fog_ground_fill", seed + 2, ground, 90, 0.45),
    fogBand("fog_low_fill", seed + 3, 1130, 200, 0.5),
  ] as const;
  return {
    defs: f.map((x) => x.def),
    far: f[0].shape,
    back: f[1].shape,
    ground: f[2].shape,
    low: f[3].shape,
  };
}

/** The road: far edge, near edge, and the two wheel ruts, as functions of x. */
const ROAD_TOP = (x: number): number => 770 - x * 0.012 + Math.sin(x / 260) * 6;
const ROAD_BOTTOM = (x: number): number => 934 - x * 0.02 + Math.sin(x / 300 + 1) * 8;

function woodsGround(withRoad: boolean, shadows: string[]): string[] {
  const kids: string[] = [];
  kids.push(
    path("M0 690 C300 668 520 700 800 688 C1080 676 1300 664 1600 684 L1600 1200 L0 1200 Z", {
      fill: B.ash,
    }),
  );
  kids.push(
    path(
      "M0 700 C320 684 560 712 800 700 C1060 690 1320 676 1600 694 L1600 734 C1300 720 1060 736" +
        " 800 746 C540 756 300 728 0 746 Z",
      { fill: B.mist, "fill-opacity": 0.35 },
    ),
  );
  if (withRoad) {
    const top = line(ROAD_TOP, -20, 1620, 8);
    const bottom = line(ROAD_BOTTOM, 1620, -20, 8);
    kids.push(
      g({ id: "road" }, [
        path(smooth(top) + " " + smooth(bottom, true) + " Z", {
          fill: B.mist,
          "fill-opacity": 0.3,
        }),
        path(
          smooth(line(ROAD_TOP, -20, 1620, 8, 44)) +
            " " +
            smooth(line(ROAD_BOTTOM, -20, 1620, 8, -46)),
          {
            fill: "none",
            stroke: B.shadow,
            "stroke-opacity": 0.4,
            "stroke-width": 12,
            "stroke-linecap": "round",
          },
        ),
        path(
          smooth(line(ROAD_TOP, -20, 1620, 8, 60)) +
            " " +
            smooth(line(ROAD_BOTTOM, -20, 1620, 8, -30)),
          {
            fill: "none",
            stroke: B.frost,
            "stroke-opacity": 0.8,
            "stroke-width": 6,
            "stroke-linecap": "round",
          },
        ),
        // the snow banks along both edges
        path(
          smooth(line(ROAD_TOP, -20, 1620, 8, -16)) +
            " " +
            smooth(line(ROAD_TOP, 1620, -20, 8, 4), true) +
            " Z",
          {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 5,
            "stroke-linejoin": "round",
          },
        ),
        path(
          smooth(line(ROAD_BOTTOM, -20, 1620, 8, -4)) +
            " " +
            smooth(line(ROAD_BOTTOM, 1620, -20, 8, 22), true) +
            " Z",
          {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 6,
            "stroke-linejoin": "round",
          },
        ),
      ]),
    );
  }
  kids.push(g({ id: "long_shadows" }, shadows));
  return kids;
}

/** The far hills: two rows of pines lost in the fog and a few bare trees between them. */
function woodsFar(seed: number, dy = 0): string[] {
  const kids = [
    path(
      "M-20 640 C200 560 420 600 620 570 C820 540 1000 590 1200 560 C1380 534 1500 570 1620 556" +
        " L1620 720 L-20 720 Z",
      { fill: B.mist, "fill-opacity": 0.55 },
    ),
    farPines(seed, 620, 34, 90, 170, B.storm, 0.45, -40, 1640, B.fog),
    g(
      { id: "far_dead_trees" },
      [150, 520, 1080, 1460].map((x, i) =>
        deadTree(x, 636, 170 + i * 10, i % 2 ? -8 : 10, seed * 10 + i, {
          fill: B.storm,
          line: B.stormS,
          width: 7,
          opacity: 0.55,
        }),
      ),
    ),
    farPines(seed + 1, 676, 24, 130, 220, B.storm, 0.7, -40, 1640, B.fog),
  ];
  return dy ? [g({ transform: "translate(0 " + dy + ")" }, kids)] : kids;
}

/** A tree of a mid row: a snowy pine or, every few trees, a bare dead one. */
type Tree = { x: number; base: number; h: number; lean: number; dead: boolean };
function woodsTrees(
  seed: number,
  range: [number, number],
  base: number,
  hMin: number,
  hMax: number,
  count: number,
  deadEvery: number,
): Tree[] {
  const r = rng(seed);
  const out: Tree[] = [];
  for (let i = 0; i < count; i++) {
    const x = range[0] + ((range[1] - range[0]) * (i + 0.2 + r() * 0.6)) / count;
    const h = hMin + (hMax - hMin) * r();
    out.push({
      x,
      base: base + r() * 30,
      h,
      lean: (r() - 0.5) * h * 0.12,
      dead: deadEvery > 0 && i % deadEvery === 1,
    });
  }
  return out;
}
const drawTrees = (ts: Tree[], seed: number): string[] =>
  ts.map((t, i) =>
    t.dead
      ? deadTree(t.x, t.base, t.h * 1.1, t.lean * 2, seed + i, DEAD)
      : pine(t.x, t.base, t.h, t.lean, PINE_BLEAK),
  );
const treeShadows = (ts: Tree[]): string[] =>
  ts.map((t) => longShadow(t.x, t.base, t.dead ? 30 : t.h * 0.08 + 14, t.h * 0.72));

/** The mid pines either side of a clear gap, with fog behind the back row; and their shadows. */
function woodsMid(
  seed: number,
  gap: [number, number],
  deadEvery: number,
  backFog: string,
): { mid: string[]; shadows: string[] } {
  const back = woodsTrees(seed, [gap[0] + 90, gap[1] - 70], 712, 150, 220, 4, 0);
  const left = woodsTrees(seed + 1, [-60, gap[0]], 748, 330, 470, 4, deadEvery);
  const right = woodsTrees(seed + 2, [gap[1], 1660], 748, 330, 470, 4, deadEvery);
  return {
    mid: [
      g(
        { id: "pines_back" },
        back.map((t) => pine(t.x, t.base, t.h, t.lean, PINE_FOG)),
      ),
      backFog,
      g({ id: "pines_left" }, drawTrees(left, seed * 10)),
      g({ id: "pines_right" }, drawTrees(right, seed * 10 + 5)),
    ],
    shadows: treeShadows([...left, ...right]),
  };
}

/** Dry grass and twigs poking out of the snow. */
function tufts(seed: number, spots: Pt[], colour: string = B.dead): string {
  const r = rng(seed);
  const d: (string | number)[] = [];
  for (const [x, y] of spots) {
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 9 + (r() - 0.5) * 6;
      const h = 22 + r() * 26;
      d.push(
        "M",
        x + dx,
        y,
        "Q",
        x + dx + (r() - 0.5) * 14,
        y - h * 0.6,
        x + dx + (r() - 0.3) * 18,
        y - h,
      );
    }
  }
  return path(D(...d), {
    fill: "none",
    stroke: colour,
    "stroke-width": 5,
    "stroke-linecap": "round",
  });
}

/** The near snow bank, dry grass, a dead tree on the left (or a pine) and a pine on the right. */
function woodsNear(seed: number, deadLeft = true): string[] {
  return [
    path(
      "M-20 1200 L-20 1020 C140 990 300 1040 470 1060 C640 1080 900 1072 1100 1058 C1300 1044" +
        " 1460 1000 1620 1014 L1620 1200 Z",
      {
        fill: B.ash,
        stroke: B.ashS,
        "stroke-width": 6,
        "stroke-linejoin": "round",
      },
    ),
    path("M120 1110 C300 1090 420 1120 600 1130 M1000 1124 C1200 1108 1340 1092 1500 1104", {
      fill: "none",
      stroke: B.shadow,
      "stroke-width": 10,
      "stroke-opacity": 0.22,
      "stroke-linecap": "round",
    }),
    tufts(seed, [
      [250, 1062],
      [420, 1072],
      [1180, 1056],
      [1360, 1040],
    ]),
    deadLeft
      ? g({ id: "dead_tree_near" }, [
          deadTree(-10, 1230, 860, 60, seed * 7, { ...DEAD, width: 38 }),
        ])
      : pine(-40, 1190, 780, 24, { ...PINE_BLEAK, width: 0.6 }),
    pine(1650, 1190, 800, -26, { ...PINE_BLEAK, width: 0.6 }),
  ];
}

/** The snow hump on the road where a rock waits under the snow. */
function rock(cx: number, by: number, w: number, h: number): string {
  return g({ id: "rock" }, [
    shadow(cx + 12, by + 4, w * 0.62, 16, 0.35),
    path(
      D(
        "M",
        cx - w * 0.42,
        by + 6,
        "C",
        cx - w * 0.34,
        by - h * 0.24,
        cx + w * 0.2,
        by - h * 0.3,
        cx + w * 0.4,
        by + 6,
        "Z",
      ),
      { fill: B.deep, stroke: B.deepS, "stroke-width": 5 },
    ),
    path(
      D(
        "M",
        cx - w / 2,
        by,
        "C",
        cx - w * 0.42,
        by - h * 0.9,
        cx - w * 0.1,
        by - h * 1.05,
        cx + w * 0.08,
        by - h,
        "C",
        cx + w * 0.3,
        by - h * 0.95,
        cx + w * 0.48,
        by - h * 0.6,
        cx + w / 2,
        by,
        "C",
        cx + w * 0.3,
        by - h * 0.2,
        cx + w * 0.05,
        by - h * 0.12,
        cx - w * 0.1,
        by - h * 0.26,
        "C",
        cx - w * 0.28,
        by - h * 0.14,
        cx - w * 0.4,
        by - h * 0.12,
        cx - w / 2,
        by,
        "Z",
      ),
      { fill: B.ash, stroke: B.ashS, "stroke-width": 5, "stroke-linejoin": "round" },
    ),
    path(
      D(
        "M",
        cx + w * 0.12,
        by - h * 0.78,
        "C",
        cx + w * 0.28,
        by - h * 0.7,
        cx + w * 0.36,
        by - h * 0.5,
        cx + w * 0.4,
        by - h * 0.3,
      ),
      {
        fill: "none",
        stroke: B.shadow,
        "stroke-opacity": 0.4,
        "stroke-width": 9,
        "stroke-linecap": "round",
      },
    ),
    path(
      D(
        "M",
        cx - w * 0.3,
        by - h * 0.62,
        "C",
        cx - w * 0.22,
        by - h * 0.8,
        cx - w * 0.1,
        by - h * 0.86,
        cx,
        by - h * 0.86,
      ),
      { fill: "none", stroke: B.frost, "stroke-width": 8, "stroke-linecap": "round" },
    ),
  ]);
}
/** Where the hump sits on the road (wood_road and cart_camp share it). */
const ROCK = { x: 990, y: 862, w: 170, h: 74 };

// ---------------------------------------------------------------- the cart

const CART = {
  backWheel: [650, 772, 96] as const,
  frontWheel: [962, 790, 78] as const,
  ground: 868,
  hook: [1046, 574] as const,
};

function wheel(cx: number, cy: number, r: number): string {
  const spokes: (string | number)[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8 + 0.2;
    spokes.push(
      "M",
      cx + Math.cos(a) * r * 0.2,
      cy + Math.sin(a) * r * 0.2,
      "L",
      cx + Math.cos(a) * r * 0.86,
      cy + Math.sin(a) * r * 0.86,
    );
  }
  return [
    path(D(...spokes), {
      fill: "none",
      stroke: B.dead,
      "stroke-width": 15,
      "stroke-linecap": "round",
    }),
    path(D(...spokes), {
      fill: "none",
      stroke: B.wood,
      "stroke-width": 7,
      "stroke-linecap": "round",
    }),
    circle(cx, cy, r * 0.92, { fill: "none", stroke: B.stormS, "stroke-width": 26 }),
    circle(cx, cy, r * 0.92, { fill: "none", stroke: B.storm, "stroke-width": 15 }),
    path(
      D(
        "M",
        cx - r * 0.62,
        cy - r * 0.62,
        "A",
        r * 0.92,
        r * 0.92,
        0,
        0,
        1,
        cx + r * 0.3,
        cy - r * 0.87,
      ),
      { fill: "none", stroke: B.fog, "stroke-width": 6, "stroke-linecap": "round" },
    ),
    circle(cx, cy, r * 0.22, { fill: B.storm, stroke: B.stormS, "stroke-width": 5 }),
    circle(cx, cy, r * 0.08, { fill: B.deep }),
  ].join("\n");
}

function cartParts(): Record<"cart_body" | "wheels" | "shafts" | "trunk" | "lantern", string> {
  const [bx, by, br] = CART.backWheel;
  const [fx, fy, fr] = CART.frontWheel;
  const [hx, hy] = CART.hook;
  const body = [
    // axle beam
    path(D("M", bx - 30, by, "L", fx + 30, fy - 4), {
      fill: "none",
      stroke: B.deepS,
      "stroke-width": 22,
      "stroke-linecap": "round",
    }),
    // the box: bendy planks
    path(
      "M560 640 C640 632 960 630 1040 636 C1046 668 1046 700 1040 734 C940 742 650 744 566 736" +
        " C556 704 556 670 560 640 Z",
      { fill: B.wood, stroke: B.dead, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M562 670 C700 664 900 662 1044 668 M562 702 C700 698 900 696 1044 700", {
      fill: "none",
      stroke: B.dead,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path("M560 634 C640 624 960 622 1046 628 L1048 646 C960 640 640 642 558 652 Z", {
      fill: B.dead,
    }),
    // corner posts and the front lantern post with its hook
    rect(550, 606, 24, 140, { fill: B.dead, stroke: B.deepS, "stroke-width": 5, rx: 7 }),
    rect(1028, 548, 24, 196, { fill: B.dead, stroke: B.deepS, "stroke-width": 5, rx: 7 }),
    path(D("M", 1046, 562, "C", 1060, 560, hx + 10, hy - 12, hx, hy), {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 7,
      "stroke-linecap": "round",
    }),
  ].join("\n");
  const wheels = [wheel(bx, by, br), wheel(fx, fy, fr)].join("\n");
  const shaft = "M1040 690 C1150 720 1250 790 1338 852";
  const shaft2 = "M1030 714 C1130 744 1220 806 1296 862";
  const shafts = [
    path(shaft, { fill: "none", stroke: B.dead, "stroke-width": 24, "stroke-linecap": "round" }),
    path(shaft, { fill: "none", stroke: B.wood, "stroke-width": 13, "stroke-linecap": "round" }),
    path(shaft2, { fill: "none", stroke: B.dead, "stroke-width": 24, "stroke-linecap": "round" }),
    path(shaft2, { fill: "none", stroke: B.wood, "stroke-width": 13, "stroke-linecap": "round" }),
    circle(1250, 794, 9, { fill: B.storm, stroke: B.stormS, "stroke-width": 4 }),
    circle(1212, 806, 9, { fill: B.storm, stroke: B.stormS, "stroke-width": 4 }),
  ].join("\n");
  // The trunk sits at the front of the bed, strapped down and shut; the tag is blank.
  // The faded, peeling rust-red paint of the trunk is the one accent of the cart (never a light).
  const trunk = [
    path("M886 568 C886 556 902 542 944 540 C988 538 1008 552 1010 566 L1012 642 L884 644 Z", {
      fill: B.rust,
      stroke: B.rustS,
      "stroke-width": 7,
      "stroke-linejoin": "round",
    }),
    path("M884 644 L884 606 C896 600 902 612 914 606 C926 600 930 620 946 616 L950 644 Z", {
      fill: B.wood,
      stroke: B.rustS,
      "stroke-width": 3,
      "stroke-linejoin": "round",
    }),
    path("M886 578 C922 574 974 574 1010 578", {
      fill: "none",
      stroke: B.rustS,
      "stroke-width": 6,
    }),
    path("M906 546 C906 590 908 620 908 646 M990 544 C990 590 990 620 990 646", {
      fill: "none",
      stroke: B.dead,
      "stroke-width": 10,
    }),
    rect(940, 574, 16, 20, { fill: B.storm, stroke: B.stormS, "stroke-width": 4, rx: 3 }),
    path("M884 628 L898 642 M1012 628 L998 642", {
      fill: "none",
      stroke: B.storm,
      "stroke-width": 8,
      "stroke-linecap": "round",
    }),
    path("M936 541 C936 530 960 530 960 541", { fill: "none", stroke: B.deep, "stroke-width": 6 }),
    g({ id: "tag" }, [
      path("M956 596 C960 606 962 610 966 614", {
        fill: "none",
        stroke: B.dead,
        "stroke-width": 3,
      }),
      path("M962 610 L990 604 L996 628 L968 634 Z", {
        fill: B.ash,
        stroke: B.ashS,
        "stroke-width": 4,
        "stroke-linejoin": "round",
      }),
      circle(968, 616, 3, { fill: B.ashS }),
    ]),
  ].join("\n");
  const lantern = [
    circle(hx, hy + 8, 8, { fill: "none", stroke: B.deep, "stroke-width": 5 }),
    path(D("M", hx - 20, hy + 34, "C", hx - 18, hy + 18, hx + 18, hy + 18, hx + 20, hy + 34, "Z"), {
      fill: B.deep,
      stroke: B.deepS,
      "stroke-width": 5,
      "stroke-linejoin": "round",
    }),
    rect(hx - 17, hy + 34, 34, 46, { fill: B.night, stroke: B.deepS, "stroke-width": 5, rx: 6 }),
    path(D("M", hx - 7, hy + 42, "L", hx - 7, hy + 70), {
      fill: "none",
      stroke: B.storm,
      "stroke-width": 5,
      "stroke-linecap": "round",
      "stroke-opacity": 0.8,
    }),
    path(D("M", hx, hy + 34, "L", hx, hy + 80), {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 4,
    }),
    rect(hx - 22, hy + 78, 44, 12, { fill: B.deep, stroke: B.deepS, "stroke-width": 5, rx: 4 }),
  ].join("\n");
  return { cart_body: body, wheels, shafts, trunk, lantern };
}

/** The tarp roped over the load (cart frame, upright). */
function tarpUpright(): string {
  return [
    path(
      "M566 640 C556 560 600 498 680 478 C770 456 850 466 892 500 C928 530 936 586 934 640 C840" +
        " 648 660 650 566 640 Z",
      { fill: B.lichen, stroke: B.lichenS, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M680 486 C700 540 704 600 696 646 M800 466 C810 530 812 590 806 648", {
      fill: "none",
      stroke: B.lichenS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path(
      "M600 524 C650 484 740 462 820 466 C860 468 890 484 904 512 C870 500 830 494 790 498 C720" +
        " 504 670 500 600 524 Z",
      { fill: B.ash, stroke: B.ashS, "stroke-width": 3 },
    ),
  ].join("\n");
}
const ROPE_OVER =
  "M628 642 C636 580 664 520 706 486 M876 644 C892 590 896 530 880 494 M706 486 C760 516 830" +
  " 520 880 494";
function ropeOver(): string {
  return [
    path(ROPE_OVER, {
      fill: "none",
      stroke: B.dead,
      "stroke-width": 10,
      "stroke-linecap": "round",
    }),
    path(ROPE_OVER, {
      fill: "none",
      stroke: B.ashS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
  ].join("\n");
}
function ropeEnds(d: string): string {
  return [
    path(d, { fill: "none", stroke: B.dead, "stroke-width": 9, "stroke-linecap": "round" }),
    path(d, { fill: "none", stroke: B.ashS, "stroke-width": 4, "stroke-linecap": "round" }),
  ].join("\n");
}
// loose trace ends tied to the shaft tips (upright: coiled on the snow)
const ROPE_ENDS_UPRIGHT =
  "M1336 852 C1360 870 1390 866 1396 852 C1402 838 1380 830 1372 846 M1294 862 C1300 884 1330" +
  " 892 1346 884";

/** Raw inner markup for a cart part: the same bytes in cart.svg and cart_camp.svg. */
const RAW_IN = "        ";
const RAW_CLOSE = "      ";
const raw = (body: string): string =>
  "\n" +
  body
    .split("\n")
    .map((l) => RAW_IN + l)
    .join("\n") +
  "\n" +
  RAW_CLOSE;
const TOKEN = (id: string): string => "@@" + id + "@@";

function cartGroup(o: {
  transform?: string;
  lantern?: string;
  tarp: string;
  rope: string;
}): string {
  const a: Attrs = { id: "cart" };
  if (o.transform) a["transform"] = o.transform;
  const part = (id: string, t?: string): string =>
    "<g" + at({ id, ...(t ? { transform: t } : {}) }) + ">" + TOKEN(id) + "</g>";
  return g(a, [
    part("shafts"),
    part("cart_body"),
    g({ id: "tarp" }, [o.tarp]),
    part("trunk"),
    g({ id: "rope" }, [o.rope]),
    part("wheels"),
    part("lantern", o.lantern),
  ]);
}
function fillTokens(svg: string): string {
  let out = svg;
  for (const [id, body] of Object.entries(cartParts())) out = out.split(TOKEN(id)).join(raw(body));
  return out;
}

// ---------------------------------------------------------------- the gate letters (paths)

/** Stroke letters on a unit box: x in letter widths, y 0 (cap) to 1 (baseline). */
const LETTERS: Record<string, { w: number; d: (w: number) => (string | number)[] }> = {
  L: { w: 0.56, d: (w) => ["M", 0, 0, "L", 0, 1, "L", w, 1] },
  A: {
    w: 0.74,
    d: (w) => ["M", 0, 1, "L", w / 2, 0, "L", w, 1, "M", w * 0.2, 0.64, "L", w * 0.8, 0.64],
  },
  R: {
    w: 0.64,
    d: (w) => [
      "M",
      0,
      1,
      "L",
      0,
      0,
      "L",
      w * 0.5,
      0,
      "C",
      w * 1.08,
      0,
      w * 1.08,
      0.52,
      w * 0.5,
      0.52,
      "L",
      0,
      0.52,
      "M",
      w * 0.46,
      0.52,
      "L",
      w,
      1,
    ],
  },
  K: {
    w: 0.64,
    d: (w) => ["M", 0, 0, "L", 0, 1, "M", w, 0, "L", 0, 0.58, "M", w * 0.3, 0.38, "L", w, 1],
  },
  H: { w: 0.66, d: (w) => ["M", 0, 0, "L", 0, 1, "M", w, 0, "L", w, 1, "M", 0, 0.5, "L", w, 0.5] },
  I: { w: 0.0, d: () => ["M", 0, 0, "L", 0, 1] },
  P: {
    w: 0.6,
    d: (w) => [
      "M",
      0,
      1,
      "L",
      0,
      0,
      "L",
      w * 0.5,
      0,
      "C",
      w * 1.1,
      0,
      w * 1.1,
      0.54,
      w * 0.5,
      0.54,
      "L",
      0,
      0.54,
    ],
  },
  C: {
    w: 0.66,
    d: (w) => [
      "M",
      w,
      0.18,
      "C",
      w * 0.78,
      -0.06,
      0,
      -0.08,
      0,
      0.5,
      "C",
      0,
      1.08,
      w * 0.78,
      1.06,
      w,
      0.82,
    ],
  },
  S: {
    w: 0.6,
    d: (w) => [
      "M",
      w * 0.96,
      0.14,
      "C",
      w * 0.8,
      -0.04,
      w * 0.04,
      -0.06,
      w * 0.04,
      0.26,
      "C",
      w * 0.04,
      0.5,
      w,
      0.46,
      w,
      0.74,
      "C",
      w,
      1.06,
      w * 0.14,
      1.06,
      0,
      0.84,
    ],
  },
  T: { w: 0.66, d: (w) => ["M", 0, 0, "L", w, 0, "M", w / 2, 0, "L", w / 2, 1] },
  D: {
    w: 0.66,
    d: (w) => ["M", 0, 0, "L", 0, 1, "L", w * 0.4, 1, "C", w * 1.1, 1, w * 1.1, 0, w * 0.4, 0, "Z"],
  },
  O: {
    w: 0.78,
    d: (w) => [
      "M",
      w / 2,
      0,
      "C",
      w * 1.0,
      0,
      w,
      0.24,
      w,
      0.5,
      "C",
      w,
      0.76,
      w * 1.0,
      1,
      w / 2,
      1,
      "C",
      0,
      1,
      0,
      0.76,
      0,
      0.5,
      "C",
      0,
      0.24,
      0,
      0,
      w / 2,
      0,
      "Z",
    ],
  },
  M: { w: 0.84, d: (w) => ["M", 0, 1, "L", 0, 0, "L", w / 2, 0.66, "L", w, 0, "L", w, 1] },
  B: {
    w: 0.6,
    d: (w) => [
      "M",
      0,
      1,
      "L",
      0,
      0,
      "L",
      w * 0.46,
      0,
      "C",
      w * 0.98,
      0,
      w * 0.98,
      0.46,
      w * 0.46,
      0.46,
      "L",
      0,
      0.46,
      "M",
      w * 0.5,
      0.46,
      "C",
      w * 1.08,
      0.46,
      w * 1.08,
      1,
      w * 0.5,
      1,
      "L",
      0,
      1,
    ],
  },
};

const SIGN = { cap: 44, stroke: 8, gap: 0.26, cx: 800, baseline: 392, sag: 24, span: 280 };

/** The sign letters on a gentle arch; returns path data and the measured width. */
function signPath(word: string): { d: string; width: number } {
  const H = SIGN.cap;
  const units = [...word].map((ch) => (ch === " " ? 0.5 : (LETTERS[ch]?.w ?? 0)));
  const total = units.reduce((s, u) => s + u, 0) + SIGN.gap * (word.length - 1);
  let x = SIGN.cx - (total * H) / 2;
  const out: string[] = [];
  [...word].forEach((ch, i) => {
    const w = (units[i] ?? 0) * H;
    const L = LETTERS[ch];
    if (L) {
      const mid = x + w / 2;
      const t = (mid - SIGN.cx) / SIGN.span;
      const lift = SIGN.sag * (1 - t * t);
      const slope = (-2 * SIGN.sag * t) / SIGN.span; // dy/dx of the baseline (negative of lift)
      const ang = Math.atan(-slope);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const ops = L.d(L.w);
      const toks: string[] = [];
      for (let k = 0; k < ops.length;) {
        const op = ops[k];
        if (typeof op === "string") {
          toks.push(op);
          k++;
          continue;
        }
        const ux = (ops[k] as number) * H - w / 2;
        const uy = ((ops[k + 1] as number) - 1) * H;
        const px = mid + ux * cos - uy * sin;
        const py = SIGN.baseline - lift + ux * sin + uy * cos;
        toks.push(num(px), num(py));
        k += 2;
      }
      out.push(toks.join(" "));
    }
    x += w + SIGN.gap * H;
  });
  return { d: out.join(" "), width: total * H };
}

// ---------------------------------------------------------------- documents

function svgDoc(comment: string, defs: string[], layers: string[]): string {
  const head =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">\n' +
    indent("<!-- " + comment.trim().split("\n").join("\n     ") + " -->") +
    "\n";
  const d = defs.length
    ? indent("<defs>\n" + defs.map((x) => indent(x)).join("\n") + "\n</defs>") + "\n"
    : "";
  return head + d + layers.map((l) => indent(l)).join("\n") + "\n</svg>\n";
}
const layer = (id: string, kids: string[]): string => g({ id }, kids);
const BOARD =
  'Board 1600 x 1200, fit "cover"; focal content in the centred 540 x 720 core\n' +
  "(x 530 to 1070, y 240 to 960). Characters stand with their feet at about y 800.\n" +
  "Scenery only: no person, no dog. Made in-house by the AI team; generated by\n" +
  "tools/art/places.ts (edit there and re-run).";

const HOPE_NOTE =
  "The hope details of #75 are hidden groups in details; #76 shows them (ADR 0006).\n";

const WOODS_SHEEN =
  "M560 1000 C640 990 700 1000 760 994 M880 1010 C960 1000 1030 1012 1100 1004 M300 960 C360" +
  " 952 410 960 460 956";

function woodRoad(): string {
  const fog = woodsFog(21);
  const m = woodsMid(21, [470, 1130], 3, fog.back);
  return svgDoc(
    "wood_road: the narrow road through the pines at blue dusk, with a snow hump on the road" +
      " where a\n" +
      "rock waits under the snow. Bleak base (#65, ADR 0006): cold fog, bare dead trees among" +
      " the\n" +
      "pines, long shadows across the road, no warm light; no accent. No cart, no horse, no wolf" +
      " (the\n" +
      "cart is props/cart.svg, placed by #66). Don't Give Up, issue #65. " +
      BOARD,
    [...bleakDefs("dusk"), ...fog.defs],
    [
      skyLayer(),
      layer("ground", [...woodsGround(true, m.shadows), rock(ROCK.x, ROCK.y, ROCK.w, ROCK.h)]),
      layer("far", [...woodsFar(11), fog.far]),
      layer("mid", m.mid),
      layer("near", woodsNear(5)),
      bleakLight([fog.ground, fog.low], WOODS_SHEEN),
      g({ id: "details" }, []),
    ],
  );
}

function cartSvg(): string {
  const doc = svgDoc(
    "cart: the family's cart, upright, at scene scale on the shared 1600 x 1200 board (wheels" +
      " on the\n" +
      "road at y 868), so #66 places it over wood_road without scaling. Named groups: cart_body," +
      " wheels,\n" +
      "shafts, tarp, rope, lantern (unlit: dark, empty glass, no light shape), trunk with a blank" +
      " tag.\n" +
      "Bleak set (#65, ADR 0006): grey weathered wood, iron, a lichen-grey tarp; the faded rust" +
      " paint\n" +
      "of the trunk is the one accent. The inner markup of cart_body, wheels, shafts, trunk and" +
      " lantern\n" +
      "is byte-identical in cart_camp.svg. Empty top-level details group for #75.\n" +
      "Don't Give Up, issue #65. Made in-house by the AI team; generated by tools/art/places.ts.",
    [],
    [
      cartGroup({
        tarp: tarpUpright(),
        rope: [ropeOver(), ropeEnds(ROPE_ENDS_UPRIGHT)].join("\n"),
      }),
      g({ id: "details" }, []),
    ],
  );
  return fillTokens(doc);
}

/** cart_camp: the cart tipped back, its front wheel up on the hump, the shafts in the air. */
const TIP = { angle: -16, px: 650, py: 880, dx: 50 };
const TIP_T = "translate(" + TIP.dx + " 0) rotate(" + TIP.angle + " " + TIP.px + " " + TIP.py + ")";
const UNTIP_T =
  "rotate(" + -TIP.angle + " " + TIP.px + " " + TIP.py + ") translate(" + -TIP.dx + " 0)";

// ---- #79: lighter scene files (cart_camp, wood_path, wood_clearing decode under 40 ms)
//
// The cut is made on the generated markup, after every shape is drawn, so the random draws and the
// shapes that stay are byte for byte what they were (one element or tag per line, as g() and the
// shape helpers write them). Only the three scenes pass their cut; no shared helper changes.

/** A leaf element alone on its line. */
const CUT_LEAF = /^\s*<(path|rect|circle|ellipse|polygon|polyline|line)\b[^>]*\/>$/;
const CUT_OPEN = /^\s*<g\b([^>]*)>$/;
const CUT_CLOSE = /^\s*<\/g>$/;

/** A generated leaf line's fingerprint: the first 12 hex digits of the trimmed line's sha256. */
const leafFingerprint = (line: string): string =>
  createHash("sha256").update(line.trim()).digest("hex").slice(0, 12);

/**
 * For each line, whether the cut leaves it alone: inside `<defs>`, or inside (or the open or close
 * tag of) a group whose id is in `keep`.
 */
function keptLines(lines: readonly string[], keep: ReadonlySet<string>): boolean[] {
  const out: boolean[] = [];
  const stack: boolean[] = [];
  let defs = false;
  for (const l of lines) {
    if (/^\s*<defs>/.test(l)) defs = true;
    const open = CUT_OPEN.exec(l);
    if (open) {
      const id = /\bid="([^"]+)"/.exec(open[1] ?? "")?.[1];
      stack.push((stack.at(-1) ?? false) || (id !== undefined && keep.has(id)));
    }
    out.push(defs || (stack.at(-1) ?? false));
    if (CUT_CLOSE.test(l)) stack.pop();
    if (/^\s*<\/defs>/.test(l)) defs = false;
  }
  return out;
}

/** Paint attributes that merge safely: one opaque flat fill, no stroke, no opacity, no id. */
const mergeable = (attrs: string): boolean =>
  /\sfill="#[0-9A-Fa-f]{6}"/.test(attrs) && !/\s(id|stroke[\w-]*|[\w-]*opacity)="/.test(attrs);

/** `--uncut`: write the three scenes without the cut, to measure the hidden leaves again. */
const UNCUT = process.argv.includes("--uncut");

type SceneCut = { hidden: readonly string[]; keep: readonly string[] };

/**
 * The #79 cut of one scene, with the allowed methods of the issue only:
 * (1) drop the leaves whose fingerprint is in `hidden` (each measured fully hidden: with it left
 * out the whole board renders pixel-identical at 1, 1.25, 1.75 and 2 times board size; behind
 * other shapes or off the board), and any group without an id this leaves empty;
 * (2) merge neighbouring sibling paths with the same opaque flat fill, no stroke and no opacity;
 * (3) round path data to whole units (lower coordinate precision);
 * (4) remove the attribute-less `<g>` wrappers (`unwrapBareGroups`).
 * Lines inside `<defs>` and inside the `keep` groups (the focal objects) never change. Throws when
 * a fingerprint does not match exactly one leaf outside them: the art changed, so measure again on
 * the uncut output (`--uncut`).
 */
function cutScene(svg: string, cut: SceneCut): string {
  if (UNCUT) return svg;
  const lines = svg.split("\n");
  const kept = keptLines(lines, new Set(cut.keep));
  const want = new Set(cut.hidden);
  const hits = new Map<string, number>();
  const dropped = lines.map((l, i) => {
    if (!CUT_LEAF.test(l)) return false;
    const f = leafFingerprint(l);
    if (!want.has(f)) return false;
    hits.set(f, (hits.get(f) ?? 0) + (kept[i] ? 2 : 1));
    return true;
  });
  for (const f of want) {
    if (hits.get(f) !== 1)
      throw new Error("#79 cut: hidden leaf " + f + " not found once; measure again");
  }
  // 1. the groups without an id that lost all their children go too
  const opens: { at: number; named: boolean; lost: boolean; left: boolean }[] = [];
  lines.forEach((l, i) => {
    const open = CUT_OPEN.exec(l);
    if (open) {
      opens.push({ at: i, named: /\bid="/.test(open[1] ?? ""), lost: false, left: false });
      return;
    }
    const top = opens.at(-1);
    if (!top) return;
    if (CUT_CLOSE.test(l)) {
      opens.pop();
      const empty = !top.named && top.lost && !top.left;
      if (empty) dropped[top.at] = dropped[i] = true;
      const parent = opens.at(-1);
      if (parent && empty) parent.lost = true;
      else if (parent) parent.left = true;
    } else if (l.trim() !== "") {
      if (dropped[i]) top.lost = true;
      else top.left = true;
    }
  });
  // 2. merge neighbouring paths with the same opaque flat fill
  const PATH = /^(\s*)<path d="([^"]*)"(.*)\/>$/;
  const rows: { l: string; kept: boolean }[] = [];
  lines.forEach((l, i) => {
    if (dropped[i]) return;
    const prev = rows.at(-1);
    const a = prev && !prev.kept ? PATH.exec(prev.l) : null;
    const b = kept[i] ? null : PATH.exec(l);
    if (prev && a && b && a[1] === b[1] && a[3] === b[3] && mergeable(a[3] ?? "")) {
      prev.l = a[1] + '<path d="' + a[2] + " " + b[2] + '"' + a[3] + "/>";
    } else rows.push({ l, kept: kept[i] ?? false });
  });
  // 3. path data in whole units
  const whole = (d: string): string =>
    d.replace(/-?\d*\.\d+/g, (v) => String(Math.round(Number(v)) || 0));
  const out = rows.map((r) => ({
    kept: r.kept,
    l: r.kept ? r.l : r.l.replace(/^(\s*<path d=")([^"]*)"/, (_m, h, d) => h + whole(d) + '"'),
  }));
  return unwrapBareGroups(out).join("\n");
}

/**
 * (4) Remove the attribute-less `<g>` wrappers (owner decision on #79: allowed only where the
 * render stays pixel-identical; an attribute-less group adds no paint, transform or layer). The
 * wrapper's open and close lines go and its children move up one level (two spaces). A wrapper
 * that holds a kept line (a focal object) stays, so those lines never change.
 */
function unwrapBareGroups(rows: readonly { l: string; kept: boolean }[]): string[] {
  const drop = rows.map(() => false);
  const dedent = rows.map(() => 0);
  const opens: { at: number; bare: boolean; kept: boolean }[] = [];
  rows.forEach((r, i) => {
    if (CUT_OPEN.exec(r.l)) {
      if (r.kept) opens.forEach((o) => (o.kept = true));
      opens.push({ at: i, bare: !r.kept && /^\s*<g>$/.test(r.l), kept: r.kept });
      return;
    }
    if (!CUT_CLOSE.test(r.l)) {
      if (r.kept) opens.forEach((o) => (o.kept = true));
      return;
    }
    const o = opens.pop();
    if (!o) return;
    if (o.kept) opens.forEach((p) => (p.kept = true));
    if (!o.bare || o.kept) return;
    drop[o.at] = drop[i] = true;
    for (let k = o.at + 1; k < i; k++) dedent[k] = (dedent[k] ?? 0) + 2;
  });
  return rows.flatMap((r, i) =>
    drop[i] ? [] : [r.l.slice(Math.min(dedent[i] ?? 0, /^ */.exec(r.l)?.[0].length ?? 0))],
  );
}

/** The focal objects of the three scenes (#79 AC 7, 10, 11): never cut, merged or rounded. */
const CUT_KEEP = [
  "cart",
  "rock",
  "details",
  "lodge",
  "path",
  "road",
  "rose_hips",
  "stump",
  "hazelnuts",
  "tracks",
];

/**
 * The leaves of each scene measured fully hidden on the uncut output (#79): fingerprint, then the
 * nearest named group, the element and its start point.
 */
const CUT: Record<"cart_camp" | "wood_path" | "wood_clearing", SceneCut> = {
  cart_camp: {
    keep: CUT_KEEP,
    hidden: [
      "40841f2863ed", // sky rect 0 0
      "c5d4adfa08dd", // pines_back rect 610 698
      "70daa62412e9", // pines_back path 615 539
      "c6515c178a70", // pines_back path 616 589
      "3b56df872c19", // pines_back path 617 639
      "bc49ac3fcee6", // pines_back path 615 537
      "9e4151654850", // pines_back path 616 587
      "a1e3dc77fa4e", // pines_back path 617 637
      "ad936b05c1bd", // pines_back path 742 526
      "58d6f28869e3", // pines_back path 743 584
      "f4dc83c5bca8", // pines_back path 742 524
      "867dafc4d2d0", // pines_back path 743 582
      "7cc6854072fe", // pines_back path 744 641
      "f5991318e3f2", // pines_back path 864 513
      "c9d8eea36bd4", // pines_back path 866 570
      "9dfa8554b9e4", // pines_back path 864 511
      "4b82d351a5e3", // pines_back path 866 568
      "10cbc75c812f", // pines_back path 867 624
      "7371373ff1e8", // pines_back path 1015 541
      "56c497974a36", // pines_back path 1015 539
      "97ececd578ef", // pines_back path 1012 587
      "08cecf36932c", // pines_left rect 2 714
      "77f8123392db", // pines_right rect 1543 722
      "95dee1c73200", // dead_tree_near path -10 873
      "afad22f570f5", // dead_tree_near path -70 562
      "c17284994553", // dead_tree_near path -302 786
      "f00a650db738", // dead_tree_near path -10 873
      "6579e8defa4d", // dead_tree_near path -70 562
      "429623ffcf87", // dead_tree_near path -302 786
      "9ab470d9d47e", // near rect 1616 1106
    ],
  },
  wood_path: {
    keep: CUT_KEEP,
    hidden: [
      "40841f2863ed", // sky rect 0 0
      "2fda79a67a62", // far_dead_trees path 470 636
      "01ce29337cca", // far_dead_trees path 470 554
      "afcf6d5f7b9e", // far_dead_trees path 470 636
      "67bc0daaa7d2", // far_dead_trees path 470 554
      "cec775dc8e49", // pines_back rect 505 557
      "b3cb2c84e2b0", // pines_back rect 657 566
      "7e81a1d21d1b", // pines_back path 678 288
      "6ad5909cc07b", // pines_back path 679 408
      "d32501326dbb", // pines_back path 678 286
      "0c8a51ac5e1e", // pines_back path 679 406
      "f5a92bc6e82d", // pines_back rect 736 560
      "51dab13aa886", // pines_back path 750 145
      "c748d7bf013f", // pines_back path 754 270
      "a59de67ed155", // pines_back path 757 396
      "a76c1a9cb1d0", // pines_back path 750 143
      "081632e0f483", // pines_back path 754 268
      "5e38b2f0410c", // pines_back path 757 394
      "08e1bc10c9e2", // pines_back rect 913 545
      "2fe1b7b08f04", // pines_back path 927 240
      "2a38d5d921cc", // pines_back path 932 372
      "85a2cad864b9", // pines_back path 927 238
      "dca41b09ee42", // pines_back path 932 370
      "e47e94d497ab", // pines_back rect 1059 560
      "ef0c6a8b12ec", // dead_tree_near path -108 701
      "b298600c48ae", // dead_tree_near path -65 540
      "ff3a54238539", // dead_tree_near path -108 701
      "477689c6679a", // dead_tree_near path -65 540
      "f15afa12a8b0", // near rect 1625 1132
    ],
  },
  wood_clearing: {
    keep: CUT_KEEP,
    hidden: [
      "395bb7ac2ce1", // sky rect 0 0
      "a656980d0045", // far_dead_trees path 1458 554
      "fab2eb95c4c9", // far_dead_trees path 1458 554
      "5c2f03d0b317", // pines_left rect -8 677
      "b63449e30fc2", // pines_right path 1577 460
      "0294346eb342", // pines_right path 1577 460
      "716e3d85b973", // near rect -83 1118
      "b7afb57dee9c", // dead_tree_near path 1608 718
      "5bd242875d3f", // dead_tree_near path 1653 441
      "29e6a73ce9f1", // dead_tree_near path 1653 441
    ],
  },
};

function cartCamp(): string {
  const [hx, hy] = CART.hook;
  const leanTo = [
    // the sheltered space under the lean-to
    path(
      "M380 902 C420 820 470 720 520 640 L560 650 C560 740 570 830 600 892 C520 904 450 906 380" +
        " 902 Z",
      { fill: B.deep, "fill-opacity": 0.8 },
    ),
    path("M420 904 C470 890 540 892 600 892", {
      fill: "none",
      stroke: B.shadow,
      "stroke-width": 6,
      "stroke-opacity": 0.5,
      "stroke-linecap": "round",
    }),
    // the loose side of the tarp, sagging from the load down to the snow
    path(
      "M566 548 C520 560 470 640 420 760 C400 810 380 860 360 900 C380 912 420 914 452 910 C474" +
        " 830 506 730 560 650 Z",
      { fill: B.lichen, stroke: B.lichenS, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M520 600 C480 680 430 790 396 904 M548 616 C510 700 470 800 430 910", {
      fill: "none",
      stroke: B.lichenS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path("M560 552 C520 566 480 630 446 700 C486 646 520 600 562 572 Z", { fill: B.ash }),
    circle(372, 904, 7, { fill: B.dead, stroke: B.deepS, "stroke-width": 3 }),
  ].join("\n");
  const tarp = [tarpUpright(), g({ transform: UNTIP_T }, [leanTo])].join("\n");
  // shaft tips after the tip: about (1353, 663) and (1316, 684); the loose trace ends hang from
  // them
  const ends =
    "M1352 664 C1362 720 1344 780 1362 840 C1372 872 1400 870 1404 852 M1316 686 C1318 740 1300" +
    " 800 1318 860 C1326 884 1306 892 1296 880";
  const rope = [ropeOver(), g({ transform: UNTIP_T }, [ropeEnds(ends)])].join("\n");
  const fog = woodsFog(21);
  const m = woodsMid(21, [470, 1130], 3, fog.back);
  const doc = svgDoc(
    "cart_camp: the cart tipped on the road of wood_road (its front wheel up on the snow hump)," +
      " the\n" +
      "tarp still roped over the load and sagging into a lean-to, the trunk strapped on and shut," +
      " the\n" +
      "lantern unlit on its hook, empty shafts with loose (not cut) rope ends. The same road and" +
      " trees\n" +
      "as wood_road. Bleak base (#65, ADR 0006): cold fog, dead trees, long shadows; the faded" +
      " trunk\n" +
      "paint is the one accent. Fixes no hour: flat overcast light, no sun, moon, stars or sunset" +
      " (the\n" +
      "text carries dusk, night and day; #76 lights it). The cart parts are those of" +
      " props/cart.svg.\n" +
      "Don't Give Up, issue #65.\n" +
      HOPE_NOTE +
      BOARD,
    [...bleakDefs("overcast"), ...fog.defs],
    [
      skyLayer(),
      layer("ground", [...woodsGround(true, m.shadows), rock(ROCK.x, ROCK.y, ROCK.w, ROCK.h)]),
      layer("far", [...woodsFar(11), fog.far]),
      layer("mid", [
        ...m.mid,
        shadow(820, 896, 360, 30, 0.3),
        cartGroup({
          transform: TIP_T,
          lantern: "rotate(" + -TIP.angle + " " + hx + " " + hy + ")",
          tarp,
          rope,
        }),
        g({ id: "drifts" }, [drift(600, 800, 900, 56), drift(1000, 1080, 872, 22)]),
      ]),
      layer("near", woodsNear(5)),
      bleakLight([fog.ground, fog.low], WOODS_SHEEN),
      g({ id: "details" }, cartCampDetails()),
    ],
  );
  return cutScene(fillTokens(doc), CUT.cart_camp);
}

// ---- wood_path: the path through the pines to the lodge door with the carved lark (bleak proof)

/**
 * A bare, dead-looking tree in the rubber-hose line: a bendy trunk and crooked, drooping boughs as
 * round-capped strokes, the outline stroke under the fill stroke so the whole tree reads as one
 * shape. No knots, hollows or pairs of marks that could read as a face or eyes.
 */
type DeadOpts = { fill: string; line: string; snow?: string; width: number; opacity?: number };
function deadTree(
  x: number,
  base: number,
  h: number,
  lean: number,
  seed: number,
  o: DeadOpts,
): string {
  const r = rng(seed);
  const segs: { d: string; w: number }[] = [];
  const snow: string[] = [];
  const tx = x + lean;
  const ty = base - h;
  const c1: Pt = [x - lean * 0.5 + (r() - 0.5) * h * 0.06, base - h * 0.38];
  const c2: Pt = [x + lean * 1.3, base - h * 0.72];
  segs.push({ d: D("M", x, base + 6, "C", c1[0], c1[1], c2[0], c2[1], tx, ty), w: o.width });
  const onTrunk = (t: number): Pt => {
    const u = 1 - t;
    return [
      u * u * u * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * tx,
      u * u * u * base + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * ty,
    ];
  };
  const bough = (p: Pt, ang: number, len: number, w: number, depth: number): void => {
    const kink = (r() - 0.5) * 0.9;
    const m: Pt = [p[0] + Math.cos(ang) * len * 0.55, p[1] + Math.sin(ang) * len * 0.55];
    const a2 = ang + kink + 0.25;
    const e: Pt = [m[0] + Math.cos(a2) * len * 0.45, m[1] + Math.sin(a2) * len * 0.45];
    const d = D(
      "M",
      p[0],
      p[1],
      "Q",
      (p[0] + m[0]) / 2,
      (p[1] + m[1]) / 2 - len * 0.08,
      m[0],
      m[1],
      "L",
      e[0],
      e[1],
    );
    segs.push({ d, w });
    if (o.snow && depth === 0 && Math.abs(Math.sin(ang)) < 0.8)
      snow.push(
        D(
          "M",
          p[0],
          p[1] - w * 0.45,
          "Q",
          (p[0] + m[0]) / 2,
          (p[1] + m[1]) / 2 - len * 0.08 - w * 0.45,
          m[0],
          m[1] - w * 0.4,
        ),
      );
    if (depth >= 2) return;
    const kids = depth === 0 ? 2 : 1 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const t = 0.45 + r() * 0.5;
      const from: Pt =
        t < 0.55 ? m : [m[0] + (e[0] - m[0]) * (t - 0.5), m[1] + (e[1] - m[1]) * (t - 0.5)];
      const side = i % 2 === 0 ? -1 : 1;
      bough(
        from,
        a2 + side * (0.45 + r() * 0.45),
        len * (0.42 + r() * 0.18),
        Math.max(3, w * 0.55),
        depth + 1,
      );
    }
  };
  const n = h > 500 ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const t = 0.38 + (0.56 * i) / (n - 1) + (r() - 0.5) * 0.06;
    const side = i % 2 === 0 ? -1 : 1;
    const ang = -Math.PI / 2 + side * (0.75 + r() * 0.55) + (i === n - 1 ? -side * 0.5 : 0);
    bough(
      onTrunk(t),
      ang,
      h * (0.34 - i * 0.04) * (0.85 + r() * 0.3),
      o.width * (0.5 - i * 0.04),
      0,
    );
  }
  segs.push({
    d: D("M", tx, ty, "l", lean * 0.05 + 10, -h * 0.06),
    w: Math.max(3, o.width * 0.35),
  });
  const byWidth = new Map<number, string[]>();
  for (const s of segs) {
    const w = Math.max(3, Math.round(s.w));
    byWidth.set(w, [...(byWidth.get(w) ?? []), s.d]);
  }
  const widths = [...byWidth.keys()].sort((a, b) => b - a);
  const stroke = (colour: string, extra: number): string[] =>
    widths.map((w) =>
      path((byWidth.get(w) ?? []).join(" "), {
        fill: "none",
        stroke: colour,
        "stroke-width": w + extra,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  const kids = [...stroke(o.line, 9), ...stroke(o.fill, 0)];
  if (o.snow && snow.length)
    kids.push(
      path(snow.join(" "), {
        fill: "none",
        stroke: o.snow,
        "stroke-width": Math.max(4, o.width * 0.22),
        "stroke-linecap": "round",
      }),
    );
  const a: Attrs = {};
  if (o.opacity !== undefined) a["opacity"] = o.opacity;
  return g(a, kids);
}

/**
 * A long shadow on the snow from a base point, falling to the front right, away from the pale
 * light.
 */
function longShadow(x: number, y: number, w: number, len: number, op = 0.24): string {
  const dx = len * 0.55;
  return path(
    D(
      "M",
      x - w / 2,
      y,
      "L",
      x + w / 2,
      y,
      "L",
      x + w * 0.9 + dx,
      y + len,
      "C",
      x + w * 0.5 + dx,
      y + len + Math.min(w, 60) * 0.3,
      x - w * 0.2 + dx,
      y + len + Math.min(w, 60) * 0.3,
      x - w * 0.6 + dx,
      y + len,
      "Z",
    ),
    { fill: B.shadow, "fill-opacity": op },
  );
}

/**
 * A soft fog band without filters: one wavy shape filled with a vertical gradient that fades to
 * nothing at both edges. Returns the gradient (for defs) and the shape.
 */
function fogBand(
  id: string,
  seed: number,
  y: number,
  h: number,
  op: number,
  colour: string = B.fog,
): { def: string; shape: string } {
  const r = rng(seed);
  const wave = (yy: number, amp: number): Pt[] =>
    Array.from({ length: 9 }, (_, i) => [-60 + i * 215, yy + (r() - 0.5) * amp] as Pt);
  const top = wave(y - h / 2, h * 0.35);
  const bottom = wave(y + h / 2, h * 0.25).reverse();
  return {
    def: linear(id, 0, y - h / 2, 0, y + h / 2, [
      [0, colour, 0],
      [0.45, colour, op],
      [0.6, colour, op],
      [1, colour, 0],
    ]),
    shape: path(smooth(top) + " " + smooth(bottom, true) + " Z", { fill: "url(#" + id + ")" }),
  };
}

/** The lines of the lark: over the lodge door and, drawn with a finger, in the window frost. */
function larkLines(
  cx: number,
  cy: number,
  scale: number,
): Record<"body" | "wing" | "crest" | "tail" | "legs", string> {
  const p = (x: number, y: number): string => num(cx + x * scale) + " " + num(cy + y * scale);
  const body =
    "M" +
    p(-40, 8) +
    " C" +
    p(-30, -10) +
    " " +
    p(-4, -14) +
    " " +
    p(12, -8) +
    " C" +
    p(18, -20) +
    " " +
    p(30, -22) +
    " " +
    p(36, -14) +
    " L" +
    p(48, -12) +
    " L" +
    p(38, -6) +
    " C" +
    p(36, 6) +
    " " +
    p(22, 18) +
    " " +
    p(0, 18) +
    " C" +
    p(-14, 18) +
    " " +
    p(-28, 16) +
    " " +
    p(-40, 8) +
    " Z";
  const crest = "M" + p(26, -20) + " C" + p(22, -32) + " " + p(30, -38) + " " + p(34, -30);
  const wing =
    "M" +
    p(-10, 0) +
    " C" +
    p(-20, -30) +
    " " +
    p(-4, -44) +
    " " +
    p(14, -36) +
    " C" +
    p(6, -24) +
    " " +
    p(6, -10) +
    " " +
    p(4, -2);
  const tail = "M" + p(-40, 8) + " L" + p(-62, 0) + " M" + p(-40, 8) + " L" + p(-60, 16);
  const legs = "M" + p(-4, 18) + " L" + p(-8, 28) + " M" + p(8, 18) + " L" + p(10, 28);
  return { body, wing, crest, tail, legs };
}

/**
 * The carved lark over the door: incised lines on a pale, weathered board, nailed to the wall. The
 * scale goes into the coordinates and the lines, not into a transform, so tests can read the board.
 */
function lark(cx: number, cy: number, scale: number): string {
  const p = (x: number, y: number): string => num(cx + x * scale) + " " + num(cy + y * scale);
  // a line may not get thinner than 2 units
  const line = (w: number): number => Math.max(2, Math.round(w * scale * 10) / 10);
  // round caps on lines of almost no length: the heads of the four nails
  const nail = (x: number, y: number): string => " M" + p(x, y) + " h0.1";
  const nails = nail(-74, -34) + nail(74, -31) + nail(-73, 32) + nail(73, 30);
  const { body, wing, crest, tail, legs } = larkLines(cx, cy, scale);
  return g({ id: "lark" }, [
    path("M" + p(-84, -50) + " L" + p(84, -46) + " L" + p(82, 40) + " L" + p(-82, 42) + " Z", {
      fill: B.fog,
      stroke: B.deadS,
      "stroke-width": line(7),
      "stroke-linejoin": "round",
    }),
    // grain and a split in the old board
    path(
      "M" +
        p(-76, 28) +
        " L" +
        p(76, 26) +
        " M" +
        p(-70, -34) +
        " C" +
        p(-40, -30) +
        " " +
        p(-20, -38) +
        " " +
        p(10, -34) +
        " M" +
        p(60, 40) +
        " L" +
        p(52, 22) +
        " L" +
        p(58, 10),
      {
        fill: "none",
        stroke: B.woodS,
        "stroke-width": line(3),
        "stroke-opacity": 0.7,
        "stroke-linecap": "round",
      },
    ),
    path(body, {
      fill: B.wood,
      "fill-opacity": 0.55,
      stroke: B.deadS,
      "stroke-width": line(5.5),
      "stroke-linejoin": "round",
    }),
    path(wing + " " + crest + " " + tail + " " + legs + nails, {
      fill: "none",
      stroke: B.deadS,
      "stroke-width": line(5.5),
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    circle(cx + 28 * scale, cy - 13 * scale, line(3.5), { fill: B.deadS }),
    path(
      "M" +
        p(-86, -50) +
        " C" +
        p(-40, -62) +
        " " +
        p(40, -58) +
        " " +
        p(86, -46) +
        " L" +
        p(80, -40) +
        " C" +
        p(40, -50) +
        " " +
        p(-40, -54) +
        " " +
        p(-80, -44) +
        " Z",
      {
        fill: B.frost,
        stroke: B.frostS,
        "stroke-width": line(2),
      },
    ),
  ]);
}

function logs(x0: number, x1: number, y0: number, y1: number, h: number): string[] {
  const out: string[] = [];
  for (let y = y1 - h; y >= y0 - 1; y -= h) {
    out.push(
      rect(x0, y, x1 - x0, h, { fill: B.wood, stroke: B.deadS, "stroke-width": 4, rx: h / 2 }),
    );
    out.push(
      path(D("M", x0 + h / 2, y + h * 0.7, "L", x1 - h / 2, y + h * 0.7), {
        fill: "none",
        stroke: B.woodS,
        "stroke-width": h * 0.18,
        "stroke-linecap": "round",
      }),
    );
    out.push(
      ellipse(x0 - 4, y + h / 2, h * 0.42, h / 2, {
        fill: B.fog,
        stroke: B.deadS,
        "stroke-width": 4,
      }),
    );
    out.push(
      ellipse(x1 + 4, y + h / 2, h * 0.42, h / 2, {
        fill: B.fog,
        stroke: B.deadS,
        "stroke-width": 4,
      }),
    );
  }
  return out;
}

/** An empty, dark window: no light behind it, a cracked pane, one shutter hanging askew. */
function emptyWindow(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  hangLeft: boolean,
): string {
  const hinge = hangLeft ? x - 4 : x + w + 4;
  const shutterX = hangLeft ? x - 4 - w / 2 : x + w + 4;
  const tilt = hangLeft ? -14 : 12;
  return g({ id }, [
    rect(x - 6, y - 6, w + 12, h + 12, { fill: B.dead, stroke: B.deadS, "stroke-width": 5, rx: 4 }),
    rect(x, y, w, h, { fill: B.night, stroke: B.nightS, "stroke-width": 3 }),
    path(
      D("M", x + w / 2, y, "L", x + w / 2, y + h, "M", x, y + h * 0.48, "L", x + w, y + h * 0.48),
      {
        fill: "none",
        stroke: B.dead,
        "stroke-width": 6,
      },
    ),
    // a crack and a cold sheen of fog on the glass, no light behind it
    path(
      D(
        "M",
        x + w * 0.62,
        y + h * 0.1,
        "L",
        x + w * 0.72,
        y + h * 0.28,
        "L",
        x + w * 0.66,
        y + h * 0.4,
      ),
      {
        fill: "none",
        stroke: B.storm,
        "stroke-width": 2.5,
        "stroke-linecap": "round",
      },
    ),
    path(D("M", x + 6, y + h * 0.42, "L", x + w * 0.36, y + 6), {
      fill: "none",
      stroke: B.shadow,
      "stroke-width": 5,
      "stroke-opacity": 0.8,
      "stroke-linecap": "round",
    }),
    g({ transform: "rotate(" + tilt + " " + hinge + " " + (y + 6) + ")" }, [
      rect(shutterX, y - 2, w / 2, h + 4, { fill: B.wood, stroke: B.deadS, "stroke-width": 4 }),
      path(
        D(
          "M",
          shutterX + w / 6,
          y + 4,
          "L",
          shutterX + w / 6,
          y + h - 2,
          "M",
          shutterX + w / 3,
          y + 4,
          "L",
          shutterX + w / 3,
          y + h - 2,
        ),
        {
          fill: "none",
          stroke: B.woodS,
          "stroke-width": 3,
        },
      ),
    ]),
    path(
      D(
        "M",
        x - 14,
        y + h + 6,
        "C",
        x + w * 0.3,
        y + h - 6,
        x + w * 0.7,
        y + h - 4,
        x + w + 14,
        y + h + 6,
        "L",
        x + w + 10,
        y + h + 14,
        "L",
        x - 10,
        y + h + 14,
        "Z",
      ),
      {
        fill: B.ash,
        stroke: B.ashS,
        "stroke-width": 3,
      },
    ),
  ]);
}

/** Icicles hanging from a roof edge between two points. */
function icicles(seed: number, a: Pt, b: Pt, count: number): string {
  const r = rng(seed);
  const d: (string | number)[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.3 + r() * 0.4) / count;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const w = 4 + r() * 4;
    d.push("M", x - w, y, "L", x, y + 10 + r() * 22, "L", x + w, y, "Z");
  }
  return path(D(...d), {
    fill: B.frost,
    stroke: B.frostS,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

function lodgeFront(): string {
  // drawn at 1.5 times about the door step (800, 740): the lodge is further back than the feet line
  return g({ id: "lodge", transform: "matrix(1.5 0 0 1.5 -400 -370)" }, [
    // gable planks, one missing, and the logs
    path("M600 484 L800 320 L1000 484 Z", { fill: B.wood, stroke: B.woodS, "stroke-width": 6 }),
    path(
      "M650 484 L650 444 M700 484 L700 402 M750 484 L750 362 M800 484 L800 330 M850 484 L850" +
        " 362 M900 484 L900 402 M950 484 L950 444",
      {
        fill: "none",
        stroke: B.woodS,
        "stroke-width": 5,
      },
    ),
    path("M852 380 L898 414 L898 478 L852 478 Z", {
      fill: B.deep,
      stroke: B.deadS,
      "stroke-width": 4,
    }),
    ...logs(600, 1000, 480, 736, 32),
    // the sagging roof and the heavy snow on it
    path(
      "M560 500 Q690 414 800 306 Q906 414 1040 500 L1022 512 Q906 428 800 334 Q690 430 578 512 Z",
      {
        fill: B.dead,
        stroke: B.deadS,
        "stroke-width": 5,
        "stroke-linejoin": "round",
      },
    ),
    path(
      "M546 498 C606 448 704 382 800 292 C896 382 994 448 1054 498 C1048 518 1030 518 1026 506" +
        " C1016 522 998 520 994 508 C956 474 880 410 800 338 C720 410 644 474 606 508 C600 522" +
        " 580 520 574 508 C566 520 546 514 546 498 Z",
      {
        fill: B.ash,
        stroke: B.ashS,
        "stroke-width": 5,
        "stroke-linejoin": "round",
      },
    ),
    path("M600 470 C660 430 730 376 800 312 C760 360 700 414 630 466 Z", { fill: B.frost }),
    icicles(61, [580, 512], [700, 430], 7),
    icicles(62, [900, 430], [1020, 512], 7),
    // the cold chimney: no smoke
    rect(908, 336, 44, 84, { fill: B.storm, stroke: B.stormS, "stroke-width": 5 }),
    path(
      "M908 358 L952 358 M908 382 L952 382 M908 406 L952 406 M930 336 L930 358 M920 358 L920" +
        " 382 M940 382 L940 406",
      {
        fill: "none",
        stroke: B.stormS,
        "stroke-width": 3,
      },
    ),
    path("M900 340 C910 320 950 320 960 340 Z", { fill: B.ash, stroke: B.ashS, "stroke-width": 3 }),
    emptyWindow("window_left", 628, 566, 74, 84, true),
    emptyWindow("window_right", 898, 566, 74, 84, false),
    // the same door as in cabin (#109): its proportions, straps, handle and peeling edge. The frame
    // is 1.21 times as high as Mira in both pictures (docs/art-style.md)
    g({ id: "door" }, [
      rect(754, 488, 92, 250, { fill: B.dead, stroke: B.deadS, "stroke-width": 5, rx: 4 }),
      rect(762, 497, 76, 241, { fill: B.wood, stroke: B.deadS, "stroke-width": 4, rx: 2 }),
      // what is left of the old red paint, faded and peeling (the one accent of the place)
      path(
        "M764 499 L836 499 L836 533 C831 539 834 548 828 555 C822 560 826 571 817 577 C810 582" +
          " 813 593 806 600 C800 605 803 617 795 622 C786 626 791 643 780 647 C772 651 775 669" +
          " 764 674 Z",
        {
          fill: B.rust,
          stroke: B.rustS,
          "stroke-width": 3,
          "stroke-linejoin": "round",
        },
      ),
      path("M781 499 L781 736 M800 499 L800 736 M819 499 L819 736", {
        fill: "none",
        stroke: B.woodS,
        "stroke-width": 3,
      }),
      path("M766 533 L834 533 M766 695 L834 695 M768 693 L832 536", {
        fill: "none",
        stroke: B.deep,
        "stroke-width": 8,
        "stroke-linecap": "round",
      }),
      path("M827 606 L827 625 M821 615 L833 615", {
        fill: "none",
        stroke: B.deep,
        "stroke-width": 5,
        "stroke-linecap": "round",
      }),
      circle(827, 615, 4, { fill: B.storm }),
      path("M730 738 L870 738 L878 752 L722 752 Z", {
        fill: B.wood,
        stroke: B.deadS,
        "stroke-width": 4,
      }),
      // snow drifted against the shut door
      path("M736 740 C752 712 790 716 806 728 C826 712 852 722 864 740 Z", {
        fill: B.ash,
        stroke: B.ashS,
        "stroke-width": 3,
      }),
    ]),
    // on the gable planks, its lower edge on the top log: the door needs the wall below
    lark(800, 450, 0.7),
  ]);
}

const PINE_BLEAK: PineOpts = {
  fill: B.pine,
  line: B.pineS,
  snow: true,
  snowFill: B.ash,
  trunk: B.dead,
  trunkLine: B.deadS,
};
const PINE_FOG: PineOpts = {
  fill: B.storm,
  line: B.stormS,
  snow: true,
  snowFill: B.fog,
  trunk: B.storm,
  trunkLine: B.stormS,
};
const DEAD: DeadOpts = { fill: B.dead, line: B.deadS, snow: B.ash, width: 22 };

function woodPath(): string {
  return cutScene(woodPathUncut(), CUT.wood_path);
}

function woodPathUncut(): string {
  const pathTop = 752;
  const FOG = [
    fogBand("fog_far_fill", 33, 640, 110, 0.75),
    fogBand("fog_back_fill", 34, 566, 130, 0.6),
    fogBand("fog_ground_fill", 35, 770, 90, 0.5),
    fogBand("fog_low_fill", 36, 1130, 200, 0.55, B.fog),
  ] as const;
  return svgDoc(
    "wood_path: the path through the pines ends at the old hunting lodge, with a lark carved" +
      " over the\n" +
      "door (agrees with the faded map in cabin.svg). Bleak base (#65, ADR 0006): cold fog, bare" +
      " dead\n" +
      "trees among the pines, empty dark windows, a cold chimney, long shadows on the snow; the" +
      " faded\n" +
      "door paint is the one accent. Fixes no hour: no sun, moon or sunset. The world light" +
      " (#76)\n" +
      "goes on top. Don't Give Up, issue #65.\n" +
      HOPE_NOTE +
      BOARD,
    [
      linear("sky_fill", 0, 0, 0, 720, [
        [0, B.shadow],
        [0.35, B.storm],
        [0.7, B.mist],
        [1, B.fog],
      ]),
      radial("pale_sky_fill", 800, 430, 520, [
        [0, B.frost, 0.6],
        [0.5, B.frost, 0.22],
        [1, B.frost, 0],
      ]),
      linear("cold_veil_fill", 0, 0, 0, 1200, [
        [0, B.fog, 0.16],
        [0.55, B.fog, 0.04],
        [1, B.mist, 0.14],
      ]),
      radial("edge_shade_fill", 800, 560, 1050, [
        [0, B.night, 0],
        [0.5, B.night, 0],
        [1, B.night, 0.55],
      ]),
      ...FOG.map((f) => f.def),
    ],
    [
      layer("sky", [
        rect(0, 0, 1600, 720, { fill: B.fog }),
        rect(0, 0, 1600, 720, { fill: "url(#sky_fill)" }),
        g({ id: "pale_sky" }, [rect(0, 0, 1600, 720, { fill: "url(#pale_sky_fill)" })]),
      ]),
      layer("ground", [
        path("M0 660 C300 640 520 680 800 668 C1080 656 1300 640 1600 660 L1600 1200 L0 1200 Z", {
          fill: B.ash,
        }),
        path(
          "M0 672 C320 658 560 690 800 680 C1060 670 1320 654 1600 672 L1600 720 C1300 700 1060" +
            " 720 800 730 C540 740 300 712 0 730 Z",
          {
            fill: B.mist,
            "fill-opacity": 0.35,
          },
        ),
        g({ id: "long_shadows" }, [
          longShadow(800, 752, 600, 70, 0.2),
          longShadow(80, 800, 40, 360),
          longShadow(300, 790, 30, 340),
          longShadow(470, 776, 34, 300),
          longShadow(1150, 784, 30, 320),
          longShadow(1330, 800, 40, 360),
          longShadow(1520, 790, 30, 320),
        ]),
        g({ id: "path" }, [
          path(
            "M760 " +
              pathTop +
              " L840 " +
              pathTop +
              " C900 820 1000 900 1080 1000 C1160 1100 1180 1160 1200 1210 L440 1210 C470 1120" +
              " 560 1040 640 960 C700 900 740 820 760 " +
              pathTop +
              " Z",
            {
              fill: B.mist,
              "fill-opacity": 0.32,
            },
          ),
          path(
            "M760 " +
              pathTop +
              " C740 820 700 900 640 960 C560 1040 470 1120 440 1210 M840 " +
              pathTop +
              " C900 820 1000 900 1080 1000 C1160 1100 1180 1160 1200 1210",
            {
              fill: "none",
              stroke: B.frost,
              "stroke-width": 14,
              "stroke-linecap": "round",
            },
          ),
          path(
            "M792 790 l-8 6 M812 812 l8 6 M786 850 l-10 7 M820 878 l10 7 M776 930 l-12 8 M830" +
              " 968 l12 8 M764 1030 l-14 9 M846 1080 l14 9",
            {
              fill: "none",
              stroke: B.shadow,
              "stroke-width": 9,
              "stroke-opacity": 0.35,
              "stroke-linecap": "round",
            },
          ),
        ]),
      ]),
      layer("far", [
        path(
          "M-20 610 C200 540 420 580 620 550 C820 520 1000 570 1200 540 C1380 514 1500 550 1620" +
            " 536 L1620 700 L-20 700 Z",
          {
            fill: B.mist,
            "fill-opacity": 0.55,
          },
        ),
        farPines(31, 620, 34, 90, 170, B.storm, 0.45, -40, 1640, B.fog),
        g({ id: "far_dead_trees" }, [
          deadTree(130, 640, 190, 10, 301, {
            fill: B.storm,
            line: B.stormS,
            width: 8,
            opacity: 0.55,
          }),
          deadTree(470, 630, 170, -8, 302, {
            fill: B.storm,
            line: B.stormS,
            width: 7,
            opacity: 0.55,
          }),
          deadTree(1270, 626, 200, 12, 303, {
            fill: B.storm,
            line: B.stormS,
            width: 8,
            opacity: 0.55,
          }),
          deadTree(1500, 640, 180, -10, 304, {
            fill: B.storm,
            line: B.stormS,
            width: 7,
            opacity: 0.55,
          }),
        ]),
        farPines(32, 664, 24, 130, 220, B.storm, 0.7, -40, 1640, B.fog),
        FOG[0].shape,
      ]),
      layer("mid", [
        g({ id: "pines_back" }, pineRow(41, [[420, 1180]], 600, 520, 640, 5, PINE_FOG)),
        FOG[1].shape,
        lodgeFront(),
        g({ id: "pines_left" }, [
          pine(80, 800, 470, 10, PINE_BLEAK),
          deadTree(300, 790, 520, 26, 311, DEAD),
          pine(470, 776, 380, -8, { ...PINE_BLEAK, tiers: 3 }),
        ]),
        g({ id: "pines_right" }, [
          deadTree(1150, 784, 460, -30, 312, DEAD),
          pine(1330, 800, 500, 6, PINE_BLEAK),
          deadTree(1520, 790, 540, -20, 313, DEAD),
        ]),
      ]),
      layer("near", [
        path(
          "M-20 1200 L-20 1040 C120 1010 260 1060 400 1100 C440 1140 450 1180 452 1210 Z M1620" +
            " 1200 L1620 1030 C1480 1004 1340 1050 1200 1100 C1170 1140 1180 1180 1190 1210 Z",
          {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 6,
            "stroke-linejoin": "round",
          },
        ),
        tufts(
          7,
          [
            [200, 1070],
            [330, 1096],
            [1290, 1080],
            [1420, 1050],
          ],
          B.dead,
        ),
        g({ id: "dead_tree_near" }, [deadTree(40, 1230, 900, 70, 321, { ...DEAD, width: 40 })]),
        pine(1660, 1220, 840, -30, { ...PINE_BLEAK, width: 0.6 }),
      ]),
      layer("light", [
        g({ id: "fog_bands" }, [FOG[2].shape, FOG[3].shape]),
        g({ id: "snow_sheen" }, [
          path(
            "M560 1000 C640 990 700 1000 760 994 M880 1010 C960 1000 1030 1012 1100 1004 M300" +
              " 960 C360 952 410 960 460 956",
            {
              fill: "none",
              stroke: B.frost,
              "stroke-width": 6,
              "stroke-opacity": 0.6,
              "stroke-linecap": "round",
            },
          ),
        ]),
        g({ id: "cold_veil" }, [rect(0, 0, 1600, 1200, { fill: "url(#cold_veil_fill)" })]),
        g({ id: "edge_shade" }, [rect(0, 0, 1600, 1200, { fill: "url(#edge_shade_fill)" })]),
      ]),
      g({ id: "details" }, woodPathDetails()),
    ],
  );
}

// ---- wood_clearing: rose hips and the old stump with the hazelnut store, no squirrel

function roseHips(): string {
  const stems =
    "M650 712 C640 640 600 590 570 540 M652 712 C660 630 690 580 690 510 M648 712 C620 670 580" +
    " 650 548 630 M654 712 C680 670 720 640 752 610 M650 712 C646 650 640 590 632 520 M690 560" +
    " C706 548 724 540 736 524 M598 600 C584 590 574 574 572 560";
  const r = rng(77);
  const tips: Pt[] = [
    [570, 540],
    [690, 510],
    [548, 630],
    [752, 610],
    [632, 520],
    [736, 524],
    [572, 560],
    [610, 580],
    [660, 560],
    [700, 600],
    [590, 660],
    [720, 650],
    [650, 600],
    [680, 540],
  ];
  const hips: string[] = [];
  for (const [x, y] of tips) {
    const cx = x + (r() - 0.5) * 10;
    const cy = y + 10 + (r() - 0.5) * 6;
    hips.push(
      g({ transform: "rotate(" + num((r() - 0.5) * 40) + " " + num(cx) + " " + num(cy) + ")" }, [
        ellipse(cx, cy, 12, 15, { fill: B.rust, stroke: B.rustS, "stroke-width": 4 }),
        ellipse(cx - 4, cy - 5, 3.5, 5, { fill: B.fog, "fill-opacity": 0.6 }),
        path(D("M", cx - 5, cy + 14, "L", cx, cy + 20, "L", cx + 5, cy + 14), {
          fill: "none",
          stroke: B.deep,
          "stroke-width": 3,
          "stroke-linecap": "round",
        }),
      ]),
    );
  }
  return g({ id: "rose_hips" }, [
    shadow(650, 716, 110, 14, 0.3),
    path(stems, { fill: "none", stroke: B.deepS, "stroke-width": 11, "stroke-linecap": "round" }),
    path(stems, { fill: "none", stroke: B.dead, "stroke-width": 6, "stroke-linecap": "round" }),
    path(
      "M560 548 C570 538 582 540 586 548 Z M680 516 C690 504 704 506 706 516 Z M740 616 C750" +
        " 606 762 608 764 616 Z M618 528 C628 518 640 520 644 528 Z",
      { fill: B.ash, stroke: B.ashS, "stroke-width": 2 },
    ),
    ...hips,
    drift(570, 740, 722, 30),
  ]);
}

function stumpAndNuts(): string {
  const nuts: string[] = [];
  const spots: Pt[] = [
    [872, 750],
    [902, 756],
    [930, 750],
    [884, 778],
    [914, 782],
    [944, 774],
    [852, 774],
    [962, 796],
    [826, 790],
  ];
  for (const [x, y] of spots) {
    nuts.push(
      g({}, [
        path(
          D(
            "M",
            x - 15,
            y + 2,
            "C",
            x - 15,
            y - 18,
            x + 15,
            y - 18,
            x + 15,
            y + 2,
            "C",
            x + 15,
            y + 18,
            x - 15,
            y + 18,
            x - 15,
            y + 2,
            "Z",
          ),
          { fill: B.wood, stroke: B.deadS, "stroke-width": 4 },
        ),
        path(
          D(
            "M",
            x - 15,
            y - 3,
            "C",
            x - 12,
            y - 18,
            x + 12,
            y - 18,
            x + 15,
            y - 3,
            "C",
            x + 7,
            y - 8,
            x - 7,
            y - 8,
            x - 15,
            y - 3,
            "Z",
          ),
          { fill: B.dead },
        ),
        ellipse(x - 5, y + 5, 4, 5, { fill: B.fog }),
      ]),
    );
  }
  return g({}, [
    g({ id: "stump" }, [
      shadow(900, 760, 150, 18, 0.32),
      path(
        "M800 750 C820 740 826 700 824 640 L976 640 C974 700 980 740 1004 752 C970 760 950 750" +
          " 936 760 C900 770 860 760 838 762 C824 760 812 758 800 750 Z",
        { fill: B.dead, stroke: B.deepS, "stroke-width": 6, "stroke-linejoin": "round" },
      ),
      path(
        "M846 650 C842 690 846 720 850 750 M880 652 C878 700 882 730 884 758 M920 652 C922 700" +
          " 918 730 922 760 M954 650 C956 690 960 720 966 752",
        { fill: "none", stroke: B.wood, "stroke-width": 6, "stroke-linecap": "round" },
      ),
      ellipse(900, 640, 78, 22, { fill: B.ashS, stroke: B.dead, "stroke-width": 6 }),
      ellipse(900, 640, 52, 14, { fill: "none", stroke: B.dead, "stroke-width": 3 }),
      ellipse(900, 640, 26, 7, { fill: "none", stroke: B.dead, "stroke-width": 3 }),
      path(
        "M826 636 C844 616 880 612 900 618 C930 612 962 616 976 634 C950 628 930 634 910 630" +
          " C880 636 850 628 826 636 Z",
        { fill: B.ash, stroke: B.ashS, "stroke-width": 3 },
      ),
      // the hollow under the roots where the store is
      path("M856 760 C856 720 944 718 946 760 Z", {
        fill: B.deep,
        stroke: B.deepS,
        "stroke-width": 5,
      }),
    ]),
    g({ id: "hazelnuts" }, nuts),
  ]);
}

function tracks(): string {
  const d: (string | number)[] = [];
  const pts: Pt[] = [
    [260, 1000],
    [360, 960],
    [460, 930],
    [560, 900],
    [660, 866],
    [740, 836],
    [800, 806],
  ];
  for (const [x, y] of pts)
    d.push(
      "M",
      x,
      y,
      "l",
      6,
      -2,
      "M",
      x + 4,
      y + 14,
      "l",
      6,
      -2,
      "M",
      x + 24,
      y - 6,
      "l",
      8,
      -3,
      "M",
      x + 26,
      y + 8,
      "l",
      8,
      -3,
    );
  return path(D(...d), {
    id: "tracks",
    fill: "none",
    stroke: B.shadow,
    "stroke-width": 9,
    "stroke-opacity": 0.5,
    "stroke-linecap": "round",
  });
}

function woodClearing(): string {
  return cutScene(woodClearingUncut(), CUT.wood_clearing);
}

function woodClearingUncut(): string {
  const fog = woodsFog(55, 590, 640, 720);
  const left = woodsTrees(61, [-60, 470], 700, 360, 500, 4, 2);
  const right = woodsTrees(62, [1140, 1660], 700, 360, 500, 4, 2);
  return svgDoc(
    "wood_clearing: a small clearing in the bleak wood by day; the rose hips (the one accent," +
      " faded\n" +
      "rust red against the snow) and an old stump with the hazelnut store under its roots. Bleak" +
      " base\n" +
      "(#65, ADR 0006): flat cold light, fog, dead trees among the pines, long shadows. No" +
      " squirrel\n" +
      "(small tracks only), no sun (a pale one is a hidden hope detail).\n" +
      "Don't Give Up, issue #65.\n" +
      HOPE_NOTE +
      BOARD,
    [...bleakDefs("overcast", 660), ...fog.defs],
    [
      skyLayer(660),
      layer("ground", [
        path("M0 600 C300 580 520 620 800 610 C1080 600 1300 580 1600 600 L1600 1200 L0 1200 Z", {
          fill: B.ash,
        }),
        path(
          "M0 610 C320 596 560 630 800 620 C1060 610 1320 594 1600 612 L1600 650 C1300 640 1060" +
            " 660 800 664 C540 668 300 646 0 660 Z",
          { fill: B.mist, "fill-opacity": 0.35 },
        ),
        g({ id: "long_shadows" }, [
          ...treeShadows([...left, ...right]),
          longShadow(650, 716, 120, 150, 0.18),
          longShadow(900, 760, 180, 170, 0.2),
        ]),
        tracks(),
      ]),
      layer("far", [...woodsFar(51, -60), fog.far]),
      layer("mid", [
        fog.back,
        g({ id: "pines_left" }, drawTrees(left, 610)),
        g({ id: "pines_right" }, drawTrees(right, 620)),
        roseHips(),
        stumpAndNuts(),
      ]),
      layer("near", [
        path(
          "M-20 1200 L-20 1040 C160 1010 320 1060 480 1080 C680 1100 920 1096 1120 1076 C1300" +
            " 1058 1460 1016 1620 1030 L1620 1200 Z",
          {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 6,
            "stroke-linejoin": "round",
          },
        ),
        tufts(9, [
          [220, 1060],
          [380, 1074],
          [1220, 1066],
          [1400, 1040],
        ]),
        pine(-50, 1200, 780, 26, { ...PINE_BLEAK, width: 0.6 }),
        g({ id: "dead_tree_near" }, [deadTree(1640, 1230, 880, -60, 631, { ...DEAD, width: 38 })]),
      ]),
      bleakLight([fog.ground, fog.low], WOODS_SHEEN),
      g({ id: "details" }, woodClearingDetails()),
    ],
  );
}

// ---- cabin_loft: the stripe of light through the gable gap, dust, the guest book in it

function planks(
  x0: number,
  x1: number,
  step: number,
  y0: number,
  y1: number,
  colour: string,
  w = 4,
): string {
  const d: (string | number)[] = [];
  for (let x = x0; x <= x1; x += step) d.push("M", x, y0, "L", x + (x % 3) - 1, y1);
  return path(D(...d), { fill: "none", stroke: colour, "stroke-width": w });
}

function guestBook(cx: number, cy: number): string {
  const r = rng(5);
  const scrib = (x0: number): string => {
    const d: (string | number)[] = [];
    for (let i = 0; i < 6; i++) {
      const y = cy - 26 + i * 9;
      d.push("M", x0, y);
      for (let k = 1; k <= 5; k++)
        d.push("Q", x0 + k * 10 - 5, y + (r() - 0.5) * 6, x0 + k * 10, y);
    }
    return D(...d);
  };
  const t =
    "rotate(-8 " +
    cx +
    " " +
    cy +
    ") translate(" +
    cx +
    " " +
    cy +
    ") scale(0.82) translate(" +
    -cx +
    " " +
    -cy +
    ")";
  return g({ id: "guest_book", transform: t }, [
    ellipse(cx, cy + 30, 120, 14, { fill: B.dead, "fill-opacity": 0.4 }),
    path(
      D(
        "M",
        cx - 112,
        cy - 36,
        "L",
        cx + 112,
        cy - 36,
        "L",
        cx + 120,
        cy + 34,
        "L",
        cx - 120,
        cy + 34,
        "Z",
      ),
      { fill: B.rust, stroke: B.rustS, "stroke-width": 6, "stroke-linejoin": "round" },
    ),
    path(
      D(
        "M",
        cx - 104,
        cy - 42,
        "C",
        cx - 60,
        cy - 50,
        cx - 20,
        cy - 46,
        cx,
        cy - 36,
        "C",
        cx + 20,
        cy - 46,
        cx + 60,
        cy - 50,
        cx + 104,
        cy - 42,
        "L",
        cx + 110,
        cy + 26,
        "C",
        cx + 60,
        cy + 18,
        cx + 20,
        cy + 22,
        cx,
        cy + 30,
        "C",
        cx - 20,
        cy + 22,
        cx - 60,
        cy + 18,
        cx - 110,
        cy + 26,
        "Z",
      ),
      { fill: B.ash, stroke: B.ashS, "stroke-width": 5, "stroke-linejoin": "round" },
    ),
    path(D("M", cx, cy - 36, "L", cx, cy + 30), {
      fill: "none",
      stroke: B.ashS,
      "stroke-width": 5,
    }),
    // faded, illegible scribble only: no letters, no signature
    path(scrib(cx - 92) + " " + scrib(cx + 18), {
      fill: "none",
      stroke: B.ashS,
      "stroke-width": 3,
      "stroke-linecap": "round",
    }),
    path(
      D(
        "M",
        cx + 40,
        cy - 40,
        "L",
        cx + 40,
        cy + 40,
        "L",
        cx + 48,
        cy + 32,
        "L",
        cx + 56,
        cy + 42,
        "L",
        cx + 56,
        cy - 40,
      ),
      { fill: B.fog, stroke: B.fogS, "stroke-width": 3 },
    ),
  ]);
}

const GAP = { x: 688, y: 214, w: 96, h: 120 };

function cabinLoft(): string {
  const wall = "M150 780 L150 470 L800 120 L1450 470 L1450 780 Z";
  const hole = D(
    "M",
    GAP.x,
    GAP.y,
    "L",
    GAP.x + GAP.w,
    GAP.y,
    "L",
    GAP.x + GAP.w,
    GAP.y + GAP.h,
    "L",
    GAP.x,
    GAP.y + GAP.h,
    "Z",
  );
  const stripe = D(
    "M",
    GAP.x + 14,
    GAP.y + GAP.h,
    "L",
    GAP.x + GAP.w - 4,
    GAP.y + 40,
    "L",
    1060,
    830,
    "L",
    840,
    860,
    "Z",
  );
  const r = rng(99);
  const motes: string[] = [];
  for (let i = 0; i < 34; i++) {
    const t = r();
    const sx = GAP.x + 30 + t * (950 - GAP.x - 30) + (r() - 0.5) * 70;
    const sy = GAP.y + 90 + t * (830 - GAP.y - 90) + (r() - 0.5) * 40;
    motes.push(
      circle(sx, sy, 2 + r() * 3.5, {
        fill: r() > 0.4 ? B.ash : B.frost,
        "fill-opacity": num(0.45 + r() * 0.5),
      }),
    );
  }
  return svgDoc(
    "cabin_loft: the loft under the lodge roof (# pov: lili). A stripe of pale, cold light\n" +
      "comes in through a crack in the gable shutter, with dust in it, and the old guest book\n" +
      "lies in the stripe as the focal point; it shows no legible writing, and its faded rust\n" +
      "cover is the one accent. Bleak base (#65, ADR 0006): grey weathered boards, dark roof,\n" +
      "washed-out floor. The hole in the wall is not visible from here, so the picture holds\n" +
      "before and after the patch (#81). Layers: sky is what shows through the gable gap\n" +
      "(hour-neutral fog), ground is the loft floor, light holds the stripe (sub-group stripe)\n" +
      "and the dust. Don't Give Up, issue #65.\n" +
      HOPE_NOTE +
      BOARD,
    [
      linear("gap_sky", 0, GAP.y, 0, GAP.y + GAP.h, [
        [0, B.mist],
        [1, B.fog],
      ]),
      linear("stripe_fill", GAP.x, GAP.y, 980, 860, [
        [0, B.frost, 0.75],
        [0.5, B.frost, 0.45],
        [1, B.frost, 0.3],
      ]),
      radial("floor_pool", 950, 846, 220, [
        [0, B.frost, 0.55],
        [1, B.frost, 0],
      ]),
      radial("loft_wash", 820, 560, 820, [
        [0, B.frost, 0.18],
        [0.6, B.frost, 0.05],
        [1, B.frost, 0],
      ]),
      linear("roof_dark", 0, 0, 0, 800, [
        [0, B.night, 0.6],
        [1, B.night, 0.08],
      ]),
      radial("loft_edge_fill", 800, 600, 1000, [
        [0, B.night, 0],
        [0.55, B.night, 0],
        [1, B.night, 0.6],
      ]),
    ],
    [
      layer("sky", [
        rect(GAP.x - 20, GAP.y - 20, GAP.w + 40, GAP.h + 40, { fill: "url(#gap_sky)" }),
        path(
          D(
            "M",
            GAP.x - 20,
            GAP.y + 96,
            "L",
            GAP.x + 10,
            GAP.y + 50,
            "L",
            GAP.x + 30,
            GAP.y + 80,
            "L",
            GAP.x + 56,
            GAP.y + 36,
            "L",
            GAP.x + 86,
            GAP.y + 84,
            "L",
            GAP.x + 116,
            GAP.y + 60,
            "L",
            GAP.x + 116,
            GAP.y + 140,
            "L",
            GAP.x - 20,
            GAP.y + 140,
            "Z",
          ),
          { fill: B.storm },
        ),
        path(
          D(
            "M",
            GAP.x - 20,
            GAP.y + 110,
            "L",
            GAP.x + 116,
            GAP.y + 104,
            "L",
            GAP.x + 116,
            GAP.y + 140,
            "L",
            GAP.x - 20,
            GAP.y + 140,
            "Z",
          ),
          { fill: B.ash },
        ),
      ]),
      layer("ground", [
        path("M-20 1210 L-20 760 L1620 760 L1620 1210 Z", { fill: B.fog }),
        path("M-20 760 L1620 760", { fill: "none", stroke: B.dead, "stroke-width": 8 }),
        path(
          D(
            ...Array.from({ length: 15 }, (_, i) => [
              "M",
              150 + i * 93,
              762,
              "L",
              -400 + i * 172,
              1210,
            ]).flat(),
          ),
          { fill: "none", stroke: B.dead, "stroke-width": 5 },
        ),
        path("M-20 840 L1620 840 M-20 960 L1620 960 M-20 1120 L1620 1120", {
          fill: "none",
          stroke: B.dead,
          "stroke-width": 3,
          "stroke-opacity": 0.5,
        }),
      ]),
      layer("far", [
        // roof slopes seen from below, and the back gable wall with the gap
        path(
          "M-20 -20 L1620 -20 L1620 780 L1450 780 L1450 470 L800 120 L150 470 L150 780 L-20 780 Z",
          { fill: B.wood },
        ),
        planks(-20, 1620, 70, -20, 780, B.dead, 5),
        path(
          "M-20 -20 L1620 -20 L1620 780 L1450 780 L1450 470 L800 120 L150 470 L150 780 L-20 780 Z",
          { fill: "url(#roof_dark)" },
        ),
        path(wall + " " + hole, {
          fill: B.wood,
          "fill-rule": "evenodd",
          stroke: B.dead,
          "stroke-width": 8,
          "stroke-linejoin": "round",
        }),
        planks(214, 1400, 82, 130, 780, B.dead, 4),
        path(hole, { fill: "none", stroke: B.dead, "stroke-width": 14 }),
        // the shutter, hanging askew: the crack is where the light gets in
        path(
          D(
            "M",
            GAP.x - 4,
            GAP.y - 4,
            "L",
            GAP.x + 58,
            GAP.y + 2,
            "L",
            GAP.x + 52,
            GAP.y + GAP.h + 8,
            "L",
            GAP.x - 8,
            GAP.y + GAP.h + 4,
            "Z",
          ),
          { fill: B.dead, stroke: B.deepS, "stroke-width": 5, "stroke-linejoin": "round" },
        ),
        path(
          D(
            "M",
            GAP.x + 4,
            GAP.y + 30,
            "L",
            GAP.x + 50,
            GAP.y + 34,
            "M",
            GAP.x + 2,
            GAP.y + 84,
            "L",
            GAP.x + 48,
            GAP.y + 88,
          ),
          { fill: "none", stroke: B.deep, "stroke-width": 6, "stroke-linecap": "round" },
        ),
        // rafters and the ridge
        path("M800 110 L-20 560 M800 110 L1620 560 M150 470 L150 780 M1450 470 L1450 780", {
          fill: "none",
          stroke: B.dead,
          "stroke-width": 34,
          "stroke-linecap": "round",
        }),
        path("M800 110 L-20 560 M800 110 L1620 560", {
          fill: "none",
          stroke: B.wood,
          "stroke-width": 12,
          "stroke-linecap": "round",
        }),
        // snowshoes on the wall (left), an old coat peg rail (right)
        g({ id: "snowshoes" }, [
          ellipse(330, 560, 36, 80, {
            fill: "none",
            stroke: B.dead,
            "stroke-width": 10,
            transform: "rotate(-10 330 560)",
          }),
          path("M300 520 L360 600 M360 520 L300 600 M296 560 L366 560", {
            fill: "none",
            stroke: B.ashS,
            "stroke-width": 4,
          }),
          ellipse(410, 570, 36, 80, {
            fill: "none",
            stroke: B.dead,
            "stroke-width": 10,
            transform: "rotate(8 410 570)",
          }),
          path("M380 530 L440 610 M440 530 L380 610 M376 570 L446 570", {
            fill: "none",
            stroke: B.ashS,
            "stroke-width": 4,
          }),
        ]),
        rect(1180, 520, 180, 16, { fill: B.dead, stroke: B.deepS, "stroke-width": 4, rx: 6 }),
        path("M1210 536 L1210 556 M1270 536 L1270 556 M1330 536 L1330 556", {
          fill: "none",
          stroke: B.deep,
          "stroke-width": 8,
          "stroke-linecap": "round",
        }),
        path("M1150 210 C1190 250 1230 260 1270 250 M1180 240 L1200 290 M1220 256 L1236 300", {
          fill: "none",
          stroke: B.ash,
          "stroke-width": 2,
          "stroke-opacity": 0.6,
        }),
      ]),
      layer("mid", [
        g({ id: "chest" }, [
          shadow(360, 790, 160, 14, 0.25),
          path("M220 690 C220 660 250 640 360 640 C470 640 500 660 500 690 L500 786 L220 786 Z", {
            fill: B.lichen,
            stroke: B.lichenS,
            "stroke-width": 7,
            "stroke-linejoin": "round",
          }),
          path("M220 700 L500 700 M300 642 L300 786 M420 642 L420 786", {
            fill: "none",
            stroke: B.lichenS,
            "stroke-width": 7,
          }),
          rect(348, 700, 24, 28, { fill: B.storm, stroke: B.stormS, "stroke-width": 4, rx: 3 }),
          path("M240 650 C300 636 420 636 480 650", {
            fill: "none",
            stroke: B.ash,
            "stroke-width": 4,
            "stroke-opacity": 0.6,
          }),
        ]),
        g({ id: "crates" }, [
          shadow(1300, 794, 190, 14, 0.25),
          rect(1140, 640, 170, 150, { fill: B.wood, stroke: B.dead, "stroke-width": 7 }),
          path("M1140 690 L1310 690 M1140 740 L1310 740 M1150 650 L1300 780", {
            fill: "none",
            stroke: B.dead,
            "stroke-width": 6,
          }),
          rect(1300, 690, 130, 100, { fill: B.wood, stroke: B.dead, "stroke-width": 7 }),
          path("M1300 740 L1430 740 M1310 700 L1420 780", {
            fill: "none",
            stroke: B.dead,
            "stroke-width": 6,
          }),
          path("M1180 640 C1176 600 1210 590 1230 604 C1250 590 1280 600 1272 640 Z", {
            fill: B.mist,
            stroke: B.mistS,
            "stroke-width": 5,
          }),
        ]),
        guestBook(950, 820),
      ]),
      layer("near", [
        path("M-20 -20 L240 -20 L-20 140 Z M1620 -20 L1360 -20 L1620 140 Z", {
          fill: B.dead,
          stroke: B.deepS,
          "stroke-width": 6,
        }),
        rect(40, -20, 64, 1240, { fill: B.dead, stroke: B.deepS, "stroke-width": 7 }),
        path("M64 -20 L64 1220", { fill: "none", stroke: B.wood, "stroke-width": 10 }),
        rect(1496, -20, 64, 1240, { fill: B.dead, stroke: B.deepS, "stroke-width": 7 }),
        path("M1520 -20 L1520 1220", { fill: "none", stroke: B.wood, "stroke-width": 10 }),
        path("M-20 1140 L1620 1140 L1620 1220 L-20 1220 Z", {
          fill: B.dead,
          stroke: B.deepS,
          "stroke-width": 7,
        }),
      ]),
      layer("light", [
        rect(0, 0, 1600, 1200, { fill: "url(#loft_wash)" }),
        rect(0, 0, 1600, 1200, { fill: "url(#loft_edge_fill)" }),
        g({ id: "stripe" }, [
          path(stripe, { fill: "url(#stripe_fill)" }),
          ellipse(950, 846, 200, 46, { fill: "url(#floor_pool)" }),
        ]),
        g({ id: "dust" }, motes),
      ]),
      g({ id: "details" }, cabinLoftDetails()),
    ],
  );
}

// ---- manor_gate (and manor_gate.hu): the closed iron gate with the name over it, the dark house

/** The gate stands this much higher than drawn (further back than the feet line). */
const GATE_DY = -70;
const SIGN_WORD = { en: "LARK HILL", hu: "PACSIRTADOMB" } as const;

function manorHouse(): string {
  const win = (x: number, y: number, w: number, h: number): string =>
    g({}, [
      path(
        D(
          "M",
          x,
          y + h,
          "L",
          x,
          y + w / 2,
          "A",
          w / 2,
          w / 2,
          0,
          0,
          1,
          x + w,
          y + w / 2,
          "L",
          x + w,
          y + h,
          "Z",
        ),
        { fill: B.nightS, stroke: B.deepS, "stroke-width": 5 },
      ),
      path(
        D(
          "M",
          x + w / 2,
          y + 4,
          "L",
          x + w / 2,
          y + h,
          "M",
          x,
          y + h * 0.55,
          "L",
          x + w,
          y + h * 0.55,
        ),
        { fill: "none", stroke: B.deep, "stroke-width": 4 },
      ),
      path(
        D(
          "M",
          x - 8,
          y + h,
          "L",
          x + w + 8,
          y + h,
          "L",
          x + w + 4,
          y + h + 8,
          "L",
          x - 4,
          y + h + 8,
          "Z",
        ),
        { fill: B.ash },
      ),
    ]);
  const wins: string[] = [];
  for (const x of [600, 680, 880, 960]) wins.push(win(x, 400, 40, 66), win(x, 500, 40, 66));
  for (const x of [452, 1108]) wins.push(win(x, 470, 40, 60));
  return g({ id: "house" }, [
    // wings
    rect(420, 430, 140, 180, { fill: B.deep, stroke: B.deepS, "stroke-width": 6 }),
    rect(1040, 430, 140, 180, { fill: B.deep, stroke: B.deepS, "stroke-width": 6 }),
    path("M406 436 L490 380 L574 436 Z M1026 436 L1110 380 L1194 436 Z", {
      fill: B.night,
      stroke: B.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    // main block, roof, tower
    rect(560, 360, 480, 250, { fill: B.deep, stroke: B.deepS, "stroke-width": 6 }),
    path("M540 366 L800 220 L1060 366 Z", {
      fill: B.night,
      stroke: B.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    rect(470, 270, 70, 170, { fill: B.deep, stroke: B.deepS, "stroke-width": 6 }),
    path("M458 274 L505 170 L552 274 Z", {
      fill: B.night,
      stroke: B.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    rect(930, 236, 40, 70, { fill: B.deep, stroke: B.deepS, "stroke-width": 5 }),
    rect(640, 250, 36, 60, { fill: B.deep, stroke: B.deepS, "stroke-width": 5 }),
    // snow on the roofs
    path(
      "M540 366 L800 220 L1060 366 L1046 370 C1030 360 1020 372 1008 362 L800 246 L594 362 C580" +
        " 372 568 360 556 372 Z",
      { fill: B.ash, "fill-opacity": 0.85 },
    ),
    path(
      "M458 274 L505 170 L552 274 L540 276 L505 200 L470 276 Z M406 436 L490 380 L574 436 L560" +
        " 438 L490 394 L420 438 Z M1026 436 L1110 380 L1194 436 L1180 438 L1110 394 L1040 438 Z",
      { fill: B.ash, "fill-opacity": 0.85 },
    ),
    path("M926 236 L974 236 L972 228 L928 228 Z M636 250 L680 250 L678 242 L638 242 Z", {
      fill: B.ash,
    }),
    ...wins,
    win(492, 320, 26, 44),
    // the big front door, shut
    path("M760 610 L760 540 A40 40 0 0 1 840 540 L840 610 Z", {
      fill: B.nightS,
      stroke: B.deepS,
      "stroke-width": 5,
    }),
  ]);
}

/** The ring collar of the gate: one small ring between each pair of bars, none at the gap. */
function collarRings(xs: number[]): string {
  const d: (string | number)[] = [];
  const r = 11;
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i] as number;
    const b = xs[i + 1] as number;
    if (b - a < 28) continue;
    const cx = (a + b) / 2;
    d.push("M", cx - r, 559, "A", r, r, 0, 1, 0, cx + r, 559, "A", r, r, 0, 1, 0, cx - r, 559, "Z");
  }
  return D(...d);
}

/** Links along a cubic curve: face-on links as small rings, edge-on links as short strokes. */
function chainLinks(c: [Pt, Pt, Pt, Pt], step: number, d0: number): { face: string; edge: string } {
  const at = (t: number): Pt => {
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
    return [
      c.reduce((s, p, i) => s + (k[i] as number) * p[0], 0),
      c.reduce((s, p, i) => s + (k[i] as number) * p[1], 0),
    ];
  };
  const pts: Pt[] = [];
  for (let i = 0; i <= 400; i++) pts.push(at(i / 400));
  const face: (string | number)[] = [];
  const edge: (string | number)[] = [];
  let run = 0;
  let next = d0;
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1] as Pt;
    const [x1, y1] = pts[i] as Pt;
    run += Math.hypot(x1 - x0, y1 - y0);
    if (run < next) continue;
    next += step;
    const a = Math.atan2(y1 - y0, x1 - x0);
    const dx = Math.cos(a) * 7;
    const dy = Math.sin(a) * 7;
    if (n++ % 2 === 0) {
      const deg = (a * 180) / Math.PI;
      face.push("M", x1 - dx, y1 - dy, "A", 7, 4.5, deg, 1, 0, x1 + dx, y1 + dy);
      face.push("A", 7, 4.5, deg, 1, 0, x1 - dx, y1 - dy, "Z");
    } else edge.push("M", x1 - dx, y1 - dy, "L", x1 + dx, y1 + dy);
  }
  return { face: D(...face), edge: D(...edge) };
}

/** The slack chain on the left leaf: round the stile, a loop to the bar at 716, then down. */
function chain(): string[] {
  const loop = chainLinks(
    [
      [794, 612],
      [776, 690],
      [728, 676],
      [716, 628],
    ],
    10,
    8,
  );
  const drop = chainLinks(
    [
      [716, 628],
      [714, 646],
      [712, 662],
      [712, 676],
    ],
    10,
    10,
  );
  return [
    // two turns round the closing stile
    path("M780 604 C786 598 800 600 802 608 M780 616 C786 610 800 612 802 620", {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path(loop.face + " " + drop.face, { fill: "none", stroke: B.deep, "stroke-width": 3.5 }),
    path(loop.edge + " " + drop.edge, {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
  ];
}

function gate(): string {
  const bars: (string | number)[] = [];
  const tips: (string | number)[] = [];
  // the leaves meet at two closing stiles (x 790 and 810) instead of one bar at 800: the thin gap
  // between them shows that nothing holds the leaves together
  const xs: number[] = [];
  for (let x = 604; x <= 996; x += 28) xs.push(...(x === 800 ? [790, 810] : [x]));
  for (const x of xs) {
    const top = 478 + Math.pow((x - 800) / 200, 2) * 22 * -1 + 22;
    bars.push("M", x, 800, "L", x, top);
    tips.push("M", x - 8, top + 6, "L", x, top - 14, "L", x + 8, top + 6, "Z");
  }
  const arch = (off: number): string =>
    smooth(
      line(
        (x) => SIGN.baseline - SIGN.sag * (1 - Math.pow((x - SIGN.cx) / SIGN.span, 2)) + off,
        560,
        1040,
        8,
      ),
    );
  const pillar = (x: number): string =>
    g({}, [
      rect(x, 430, 80, 380, { fill: B.mist, stroke: B.stormS, "stroke-width": 6 }),
      path(
        D(
          "M",
          x,
          500,
          "L",
          x + 80,
          500,
          "M",
          x,
          570,
          "L",
          x + 80,
          570,
          "M",
          x,
          640,
          "L",
          x + 80,
          640,
          "M",
          x,
          710,
          "L",
          x + 80,
          710,
          "M",
          x + 40,
          430,
          "L",
          x + 40,
          500,
          "M",
          x + 20,
          500,
          "L",
          x + 20,
          570,
          "M",
          x + 60,
          570,
          "L",
          x + 60,
          640,
          "M",
          x + 30,
          640,
          "L",
          x + 30,
          710,
          "M",
          x + 50,
          710,
          "L",
          x + 50,
          806,
        ),
        { fill: "none", stroke: B.stormS, "stroke-width": 4 },
      ),
      rect(x - 10, 416, 100, 22, { fill: B.storm, stroke: B.stormS, "stroke-width": 6, rx: 4 }),
      path(
        D(
          "M",
          x - 14,
          420,
          "C",
          x + 10,
          396,
          x + 70,
          396,
          x + 94,
          420,
          "C",
          x + 80,
          430,
          x + 10,
          430,
          x - 14,
          420,
          "Z",
        ),
        { fill: B.ash, stroke: B.ashS, "stroke-width": 3 },
      ),
    ]);
  return g({ id: "gate", transform: "translate(0 " + GATE_DY + ")" }, [
    shadow(800, 812, 330, 20, 0.3),
    // the two closed leaves
    path(D(...bars), {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 10,
      "stroke-linecap": "round",
    }),
    path(D(...tips), {
      fill: B.deep,
      stroke: B.deep,
      "stroke-width": 3,
      "stroke-linejoin": "round",
    }),
    // the rails stop at the gap, one pair per leaf
    path("M590 540 L788 540 M812 540 L1010 540 M590 760 L788 760 M812 760 L1010 760", {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 14,
      "stroke-linecap": "round",
    }),
    path("M594 532 L784 532 M816 532 L1006 532 M594 752 L784 752 M816 752 L1006 752", {
      fill: "none",
      stroke: B.ash,
      "stroke-width": 6,
      "stroke-linecap": "round",
    }),
    // a band of small rings under the top rail, across both leaves (no pair of big rings: with the
    // padlock between them they would read as a face)
    path("M590 578 L788 578 M812 578 L1010 578", {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 7,
      "stroke-linecap": "round",
    }),
    path(collarRings(xs), { fill: "none", stroke: B.deep, "stroke-width": 5 }),
    // the latch: the drop bar hangs loose from the right stile, out of its keeper
    path("M816 640 L826 680 M774 652 L784 652", {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 6,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    // a slack chain from the left leaf only: wrapped round the stile, a loose loop over to the bar
    // at 716, then hanging down; the padlock hangs open from its last link
    ...chain(),
    // the old padlock, rusted and open (the one accent of the place; on the gate, never at the
    // house): the long leg of the shackle stays in the body, the short leg is out with a gap
    path("M724 712 L724 690 C724 672 700 672 700 690 L700 696", {
      fill: "none",
      stroke: B.storm,
      "stroke-width": 6,
      "stroke-linecap": "round",
    }),
    rect(694, 710, 36, 32, { fill: B.rust, stroke: B.rustS, "stroke-width": 4, rx: 5 }),
    // the iron arch the name hangs in
    path(arch(SIGN.stroke / 2 + 14), {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 9,
      "stroke-linecap": "round",
    }),
    path(arch(-SIGN.cap - SIGN.stroke / 2 - 16), {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 9,
      "stroke-linecap": "round",
    }),
    path(
      "M560 420 C540 380 560 330 596 340 C620 348 610 380 590 372 M1040 420 C1060 380 1040 330" +
        " 1004 340 C980 348 990 380 1010 372",
      { fill: "none", stroke: B.deep, "stroke-width": 8, "stroke-linecap": "round" },
    ),
    path(
      "M560 420 L560 " +
        num(SIGN.baseline + SIGN.stroke / 2 + 14) +
        " M1040 420 L1040 " +
        num(SIGN.baseline + SIGN.stroke / 2 + 14),
      { fill: "none", stroke: B.deep, "stroke-width": 9 },
    ),
    pillar(500),
    pillar(1020),
  ]);
}

function sign(lang: "en" | "hu"): string {
  const { d } = signPath(SIGN_WORD[lang]);
  return g({ id: "sign", transform: "translate(0 " + GATE_DY + ")" }, [
    path(d, {
      fill: "none",
      stroke: B.ash,
      "stroke-width": SIGN.stroke + 10,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    path(d, {
      fill: "none",
      stroke: B.night,
      "stroke-width": SIGN.stroke,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function bushes(): string {
  const bush = (x: number, y: number, w: number, h: number): string =>
    g({}, [
      path(
        D(
          "M",
          x - w / 2,
          y,
          "C",
          x - w / 2 - 10,
          y - h * 0.7,
          x - w * 0.2,
          y - h,
          x,
          y - h * 0.9,
          "C",
          x + w * 0.2,
          y - h * 1.05,
          x + w / 2 + 10,
          y - h * 0.6,
          x + w / 2,
          y,
          "Z",
        ),
        { fill: B.pine, stroke: B.pineS, "stroke-width": 6, "stroke-linejoin": "round" },
      ),
      path(
        D(
          "M",
          x - w * 0.38,
          y - h * 0.62,
          "C",
          x - w * 0.2,
          y - h * 0.98,
          x + w * 0.2,
          y - h * 1.02,
          x + w * 0.4,
          y - h * 0.6,
          "C",
          x + w * 0.2,
          y - h * 0.72,
          x - w * 0.2,
          y - h * 0.74,
          x - w * 0.38,
          y - h * 0.62,
          "Z",
        ),
        { fill: B.ash },
      ),
    ]);
  return g({ id: "bushes" }, [
    bush(330, 1060, 300, 180),
    bush(150, 1120, 280, 200),
    bush(1290, 1060, 300, 180),
    bush(1460, 1120, 280, 200),
  ]);
}

function manorGate(lang: "en" | "hu"): string {
  const fog = woodsFog(75, 600, 560, 760);
  const left = woodsTrees(81, [-80, 440], 830, 360, 520, 4, 0).map((t, i) => ({
    ...t,
    dead: i === 0,
  }));
  const right = woodsTrees(82, [1160, 1680], 830, 360, 520, 4, 2);
  return svgDoc(
    "manor_gate: dusk on the hill: the path climbs out of the trees to a closed iron gate with" +
      " iron\n" +
      "letters arched over it (the group sign; manor_gate.svg and manor_gate.hu.svg are identical" +
      " except\n" +
      "that group), and the big dark house beyond with no lit window. Bushes by the path, no eyes" +
      " in them.\n" +
      "Bleak base (#65, ADR 0006): blue dusk, fog at the foot of the house, dead trees, long" +
      " shadows;\n" +
      "the rusted padlock, hanging open on a slack chain, is the one accent; the leaves are shut" +
      " but\n" +
      "not held (a thin gap at the latch). The letters are paths, no font. Don't Give Up, issue" +
      " #65. " +
      HOPE_NOTE +
      BOARD,
    [...bleakDefs("dusk", 700), ...fog.defs],
    [
      skyLayer(700),
      layer("ground", [
        path(
          "M-20 760 C200 700 420 640 600 610 C700 596 900 596 1000 610 C1180 640 1400 700 1620" +
            " 760 L1620 1210 L-20 1210 Z",
          { fill: B.ash },
        ),
        path(
          "M-20 780 C200 722 420 664 600 634 C700 620 900 620 1000 634 C1180 664 1400 722 1620" +
            " 780 L1620 820 C1400 760 1180 704 1000 674 C900 660 700 660 600 674 C420 704 200 762" +
            " -20 820 Z",
          { fill: B.mist, "fill-opacity": 0.3 },
        ),
        g({ id: "path" }, [
          path(
            "M760 612 L840 612 C850 700 900 780 960 830 C1040 900 1120 1040 1160 1210 L440 1210" +
              " C480 1040 560 900 640 830 C700 780 750 700 760 612 Z",
            { fill: B.mist, "fill-opacity": 0.3 },
          ),
          path(
            "M760 612 C750 700 700 780 640 830 C560 900 480 1040 440 1210 M840 612 C850 700 900" +
              " 780 960 830 C1040 900 1120 1040 1160 1210",
            { fill: "none", stroke: B.frost, "stroke-width": 12, "stroke-linecap": "round" },
          ),
        ]),
        g({ id: "long_shadows" }, [
          ...treeShadows([...left, ...right]),
          longShadow(800, 742, 520, 90, 0.2),
        ]),
      ]),
      layer("far", [
        path(
          "M-20 600 C200 540 420 580 600 560 L600 700 L-20 700 Z M1000 560 C1180 580 1400 540" +
            " 1620 600 L1620 700 L1000 700 Z",
          { fill: B.mist, "fill-opacity": 0.5 },
        ),
        farPines(71, 640, 16, 90, 170, B.storm, 0.6, -40, 560, B.fog),
        farPines(72, 640, 16, 90, 170, B.storm, 0.6, 1040, 1640, B.fog),
        fog.far,
      ]),
      layer("mid", [
        // the house and the hill top sit 60 higher, the gate and its name 70 higher (further back)
        g({ id: "hill_top", transform: "translate(0 -60)" }, [
          manorHouse(),
          path(
            "M420 610 C560 596 700 590 800 590 C900 590 1040 596 1180 610 C1100 640 980 650 800" +
              " 650 C620 650 500 640 420 610 Z",
            { fill: B.ash, stroke: B.ashS, "stroke-width": 4 },
          ),
        ]),
        fog.back,
        g({ id: "pines_left" }, drawTrees(left, 810)),
        g({ id: "pines_right" }, drawTrees(right, 820)),
        gate(),
        sign(lang),
      ]),
      layer("near", [
        path(
          "M-20 1210 L-20 1060 C120 1040 260 1080 420 1130 L440 1210 Z M1620 1210 L1620 1060" +
            " C1480 1040 1340 1080 1180 1130 L1160 1210 Z",
          { fill: B.ash, stroke: B.ashS, "stroke-width": 6 },
        ),
        bushes(),
      ]),
      bleakLight([fog.ground, fog.low], WOODS_SHEEN),
      g({ id: "details" }, manorGateDetails()),
    ],
  );
}

// ---- default: a calm, neutral winter wood with no place name and nothing that marks a place

function defaultScene(): string {
  const fog = woodsFog(95);
  const m = woodsMid(91, [440, 1160], 4, fog.back);
  return svgDoc(
    "default: a calm, neutral winter wood, complete without a tint or details. It names no" +
      " place and\n" +
      "holds no focal object of another place (no road hump, cart, door, lark, gate, sign, house" +
      " or\n" +
      "book). Bleak base (#65, ADR 0006): quiet fog, a few bare trees among the pines, soft" +
      " long\n" +
      "shadows; no accent. Shown for a save without a scene id and for an unknown id (#18).\n" +
      "Don't Give Up, issue #65. " +
      BOARD,
    [...bleakDefs("calm"), ...fog.defs],
    [
      skyLayer(),
      layer("ground", [
        ...woodsGround(false, m.shadows),
        path("M300 900 C500 870 700 880 900 900 C1100 920 1260 900 1400 880", {
          fill: "none",
          stroke: B.shadow,
          "stroke-width": 14,
          "stroke-opacity": 0.14,
          "stroke-linecap": "round",
        }),
      ]),
      layer("far", [...woodsFar(13), fog.far]),
      layer("mid", m.mid),
      layer("near", woodsNear(13, false)),
      bleakLight([fog.ground, fog.low], WOODS_SHEEN),
      g({ id: "details" }, []),
    ],
  );
}

// ---- cabin: the lodge inside, the cold stove corner and the woodshed door (#20 layout, redrawn
// bleak)

/** The frosted window pane (what the sky layer shows through). */
const WIN = { x: 1116, y: 296, w: 144, h: 136 };
const WIN_HOLE = D(
  "M",
  WIN.x,
  WIN.y,
  "L",
  WIN.x,
  WIN.y + WIN.h,
  "L",
  WIN.x + WIN.w,
  WIN.y + WIN.h,
  "L",
  WIN.x + WIN.w,
  WIN.y,
  "Z",
);

/** Horizontal log seams across the wall, broken where the window is. */
function wallSeams(): string {
  const d: (string | number)[] = [];
  for (let y = 252; y <= 700; y += 44) {
    const wob = (y % 3) - 1;
    if (y > WIN.y - 16 && y < WIN.y + WIN.h + 28)
      d.push("M", -10, y, "L", 1100, y + wob, "M", 1276, y + wob, "L", 1610, y);
    else d.push("M", -10, y, "L", 1610, y + wob);
  }
  return path(D(...d), {
    fill: "none",
    stroke: B.woodS,
    "stroke-width": 6,
    "stroke-linecap": "round",
  });
}

function cabinMap(): string {
  return g({ id: "map" }, [
    path("M736 238 L876 246 L872 342 L732 334 Z", {
      fill: B.fog,
      stroke: B.fogS,
      "stroke-width": 5,
      "stroke-linejoin": "round",
    }),
    // faded hills and the valley path, dashed, from the lodge to the house on the hill
    path("M740 300 C770 292 790 300 812 290 C832 280 846 288 870 276", {
      fill: "none",
      stroke: B.mist,
      "stroke-width": 3,
    }),
    path("M770 318 C786 310 800 318 814 306 C826 296 836 300 842 292", {
      fill: "none",
      stroke: B.shadow,
      "stroke-width": 3,
      "stroke-dasharray": "6 6",
      "stroke-linecap": "round",
    }),
    g({ id: "map_lodge" }, [
      path("M750 326 L750 312 L762 302 L774 312 L774 326 Z", {
        fill: "none",
        stroke: B.deadS,
        "stroke-width": 3,
        "stroke-linejoin": "round",
      }),
      path("M759 326 L759 317 L765 317 L765 326", {
        fill: "none",
        stroke: B.deadS,
        "stroke-width": 2,
      }),
    ]),
    g({ id: "map_lark" }, [
      path("M754 292 C757 286 765 285 768 289 L774 288 L769 292 C767 296 759 297 754 292 Z", {
        fill: B.deadS,
        stroke: B.deadS,
        "stroke-width": 1.5,
        "stroke-linejoin": "round",
      }),
      path("M754 292 L748 289 M754 292 L748 295", {
        fill: "none",
        stroke: B.deadS,
        "stroke-width": 1.5,
        "stroke-linecap": "round",
      }),
    ]),
    g({ id: "map_house" }, [
      path("M818 296 C830 280 852 276 868 282", {
        fill: "none",
        stroke: B.storm,
        "stroke-width": 3,
        "stroke-linecap": "round",
      }),
      path(
        "M826 284 L826 268 L834 260 L842 268 L842 264 L850 258 L858 264 L858 282 Z M832 260" +
          " L832 250 L836 250 L836 264",
        { fill: "none", stroke: B.deadS, "stroke-width": 3, "stroke-linejoin": "round" },
      ),
    ]),
    circle(742, 246, 4, { fill: B.storm }),
    circle(868, 254, 4, { fill: B.storm }),
  ]);
}

/**
 * The hole in the lodge wall (#81, owner revisions of 2026-12-08 and 2026-12-09; placement rough
 * B approved 2026-12-09, box in issue comment 7546538434). HOLE is the opening, wall_hole_fill:
 * dull grey winter daylight in the fog tones of the window, a pale ground band at the bottom;
 * no sky detail, frost, snow, light or glow. Round it a broken frame of dark log ends (8 a side)
 * with four splinters, and the log seams run on to its edge. It sits in the free wall left of the
 * stove pipe, inside the 20:9 crop. All path data below is relative to HOLE's top-left corner.
 */
const HOLE = { x: 434, y: 294, w: 164, h: 52 };
/** Path data (absolute M, L, C and Z only) relative to HOLE, moved onto the board. */
function atHole(d: string): string {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (v) => num(Number(v) + (i++ % 2 ? HOLE.y : HOLE.x)));
}
const HOLE_FRAME = atHole(
  "M-6 -6 L12.6 -7.3 L25.2 -5.9 L37.8 -6.6 L50.5 -7.8 L63.1 -6.6 L75.7 -8 L88.3 " +
    "-7.3 L100.9 -7.9 L113.5 -6.8 L126.2 -8 L138.8 -6.5 L151.4 -7.8 L170 -6 L171.3 " +
    "13 L172 26 L170.2 39 L170 58 L151.4 57.7 L138.8 58.3 L126.2 59.9 L113.5 58.6 " +
    "L100.9 59.9 L88.3 60 L75.7 59.2 L63.1 58.6 L50.5 59.1 L37.8 59.8 L25.2 59 " +
    "L12.6 59.5 L-6 58 L-7.7 39 L-8 26 L-7.5 13 Z",
);
const HOLE_OPENING = atHole(
  "M6.8 6.8 L12.6 5 L25.2 6.8 L37.8 4.9 L50.5 0.2 L63.1 6.5 L75.7 0 L88.3 5.4 " +
    "L100.9 1.6 L113.5 2 L126.2 0 L138.8 6.2 L151.4 5 L155.2 8.8 L158.9 13 L164 26 " +
    "L162.1 39 L156.3 44.3 L151.4 45.9 L138.8 49.5 L126.2 50.6 L113.5 47.1 L100.9 " +
    "49.5 L88.3 52 L75.7 47.5 L63.1 48.5 L50.5 51.1 L37.8 48.4 L25.2 46 L12.6 46.7 " +
    "L7.6 44.4 L5.2 39 L0 26 L0.7 13 Z",
);
const HOLE_SPLINTERS = [
  "M40.7 1.9 L37.8 11.3 L34.9 1.9 Z",
  "M116.9 -1 L113.5 12.4 L110.1 -1 Z",
  "M98.2 52.5 L100.9 40.3 L103.6 52.5 Z",
  "M2.2 36.3 L11.7 39 L2.2 41.7 Z",
];

function wallHole(): string {
  // the log seams of wallSeams() that cross the frame, redrawn on its left and right edge
  const seams: (string | number)[] = [];
  for (let y = 252; y <= 700; y += 44) {
    if (y <= HOLE.y - 8 || y >= HOLE.y + HOLE.h + 8) continue;
    seams.push("M", HOLE.x - 8, y, "L", HOLE.x - 2, y);
    seams.push("M", HOLE.x + HOLE.w + 2, y, "L", HOLE.x + HOLE.w + 8, y);
  }
  return g({ id: "wall_hole" }, [
    g({ id: "wall_hole_frame" }, [
      path(HOLE_FRAME, {
        fill: B.dead,
        stroke: B.deadS,
        "stroke-width": 3,
        "stroke-linejoin": "round",
      }),
      path(D(...seams), {
        fill: "none",
        stroke: B.deadS,
        "stroke-width": 4,
        "stroke-linecap": "round",
      }),
    ]),
    path(HOLE_OPENING, { id: "wall_hole_fill", fill: "url(#wall_hole_fill_grad)" }),
    path(HOLE_OPENING, {
      fill: "none",
      stroke: B.deep,
      "stroke-width": 5,
      "stroke-linejoin": "round",
    }),
    g(
      { id: "wall_hole_frame_splinters" },
      HOLE_SPLINTERS.map((d) =>
        path(atHole(d), {
          fill: B.wood,
          stroke: B.deadS,
          "stroke-width": 2.5,
          "stroke-linejoin": "round",
        }),
      ),
    ),
  ]);
}

/**
 * The patch over the hole, one hidden group per mg_patch band (#81, ADR 0006 point 7; #89 shows the
 * one for mg_patch). The set of #89, version C: the owner approved the three together, so change
 * none alone. Each is told apart by its silhouette, not by the depth of its sag alone:
 * - good: flat and tight in a square, closed frame with one straight diagonal brace.
 * - fair: four crooked boards of unequal length over a lopsided belly; no daylight, no drop.
 * - poor: torn loose on the right (toward the stove) and hanging from a tilted board, so daylight
 *   shows there, with a loose flap at the torn corner and one drop, Gerald, at its lowest point.
 * Material-neutral: a dull blue-grey mass (the shade of fog, so it stands out from the wall but is
 * darker than the daylight) with a night slate outline, held by dark board strips; it must fit cart
 * tarp as well as boughs and moss, so no weave, rope or needles. Every part is drawn clockwise, so
 * the shade copy (all outlines in one path, nonzero fill) shades their union once; the folds lie
 * inside the body and are left out of it. The shade copy is the last child and is filled with
 * ceiling_dark_fill, so the patch is as dull as the wall round it.
 */
type PatchPart = { d: string; a: Attrs; fold?: true };
const patchShape = (d: string, fill: string, width: number): PatchPart => ({
  d,
  a: { fill, stroke: B.night, "stroke-width": width, "stroke-linejoin": "round" },
});
const patchBody = (d: string, width = 4): PatchPart => patchShape(d, B.fogS, width);
const patchFold = (d: string): PatchPart => ({
  d,
  a: {
    fill: "none",
    stroke: B.deep,
    "stroke-width": 3,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  },
  fold: true,
});
/** A board strip from x1 y1 to x2 y2, w thick, its ends sawn a little askew (2 units). */
function patchBoard(x1: number, y1: number, x2: number, y2: number, w: number): PatchPart {
  const l = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / l, (y2 - y1) / l];
  const [nx, ny] = [(-uy * w) / 2, (ux * w) / 2];
  const at = (x: number, y: number): string => num(x) + " " + num(y);
  const corners = [
    at(x1 - nx + ux * 2, y1 - ny + uy * 2),
    at(x2 - nx, y2 - ny),
    at(x2 + nx - ux * 2, y2 + ny - uy * 2),
    at(x1 + nx, y1 + ny),
  ];
  return patchShape("M" + corners.join(" L") + " Z", B.deadS, 2);
}
function patchGroup(band: "poor" | "fair" | "good", parts: PatchPart[]): string {
  const outline = parts.filter((p) => !p.fold).map((p) => atHole(p.d));
  return g({ id: "detail_patch_" + band, display: "none" }, [
    ...parts.map((p) => path(atHole(p.d), p.a)),
    path(outline.join(" "), { fill: "url(#ceiling_dark_fill)" }),
  ]);
}
function patchDetails(): string[] {
  return [
    patchGroup("poor", [
      patchBody("M-8 2 L116 -8 C 112 14 91 24 82 46 C 76 66 68 80 50 79.5 C 28 78 10 66 -8 62 Z"),
      patchFold("M22 8 C 32 28 38 46 46 64"),
      patchFold("M62 6 C 64 26 58 42 54 60"),
      patchShape("M114 -8 L126 6 L108 14 Z", B.mist, 3), // the loose flap
      patchBoard(-11, 1, 122, -8, 12),
      patchBoard(-6, 0, -4, 58, 11),
      // Gerald: one drop under the lowest point of the sag
      {
        d: "M50 79 C 57 83 57 89 50 89 C 43 89 43 83 50 79 Z",
        a: { fill: B.fog, stroke: B.deep, "stroke-width": 2 },
      },
    ]),
    patchGroup("fair", [
      patchBody(
        "M-8 -6 C 30 -11 60 -3 90 -9 C 120 -5 140 -10 168 -6 C 162 14 168 30 166 48 " +
          "C 158 60 146 76 112 76 C 78 76 72 58 46 57 C 26 56 10 58 -8 53 C -4 34 -10 14 -8 -6 Z",
      ),
      patchFold("M66 54 C 76 64 90 68 104 68"),
      patchFold("M126 50 C 126 60 122 66 116 70"),
      patchBoard(8, -13, -3, 64, 13),
      patchBoard(40, -8, 56, 80, 13),
      patchBoard(103, -13, 90, 54, 13),
      patchBoard(134, -9, 157, 68, 13),
    ]),
    patchGroup("good", [
      patchBody("M-8 -8 L168 -8 L168 60 L-8 60 Z", 3),
      patchBoard(-4, 56, 164, -4, 12), // the brace, under the frame
      patchBoard(-12, -7, 173, -7, 12),
      patchBoard(-12, 59, 173, 59, 12),
      patchBoard(-6, -13, -6, 65, 12),
      patchBoard(166, -13, 166, 65, 12),
    ]),
  ];
}

// ---- the stove door and the lit stove (#166)
/** The light of the fire, used only inside `details` (docs/art-style.md). */
const F = {
  light: WK("warmLight"),
  fire: WK("fire"),
  fireS: darkerShade(WK("fire")),
  brick: WK("brick"),
  brickS: darkerShade(WK("brick")),
} as const;
/**
 * The one round fire door of the stove, for the cold stove and for all three fires: middle, radius
 * of the opening and thickness of its ring, in board px. Everything of the door is made from these
 * numbers, so the shut and the open door cannot drift apart. The hinges are on the left.
 */
const DOOR = { x: 622, y: 644, r: 46, ring: 8 } as const;
/** A circle as path data, drawn clockwise. */
const disc = (x: number, y: number, r: number): string =>
  D("M", x - r, y, "A", r, r, 0, 0, 1, x + r, y, "A", r, r, 0, 0, 1, x - r, y, "Z");
/** A filled circle that ends under the middle of the ring: the shut plate, the open mouth. */
const doorDisc = (id: string, fill: string): string =>
  circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, { id, fill });
/** The ring round the door: its own shape, the same in all four states but for the id. */
const doorRing = (id: string): string =>
  circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, {
    id,
    fill: "none",
    stroke: B.storm,
    "stroke-width": DOOR.ring,
  });
/** The shut door of the cold stove. The open one covers all of it but the hinges. */
function doorShut(): string {
  const hinges = [-24, 24].flatMap((dy) => {
    const y = DOOR.y + dy;
    return ["M", DOOR.x - 58, y, "L", DOOR.x - 48, y];
  });
  const line = { fill: "none", "stroke-linecap": "round" };
  const handle = D("M", DOOR.x + 8, DOOR.y, "L", DOOR.x + 38, DOOR.y);
  return g({ id: "stove_door" }, [
    path(D(...hinges), { ...line, stroke: B.storm, "stroke-width": 10 }),
    doorDisc("stove_door_plate", B.shadowS),
    doorRing("stove_door_ring"),
    circle(DOOR.x, DOOR.y, 31, { fill: "none", stroke: B.deepS, "stroke-width": 5 }),
    g({ id: "stove_door_handle" }, [
      path(handle, { ...line, stroke: B.nightS, "stroke-width": 17 }),
      path(handle, { ...line, stroke: B.mist, "stroke-width": 9 }),
    ]),
  ]);
}
/** The same door swung open to the left: its mouth, its ring, and its plate from the side. */
const LEAF = { x: DOOR.x - 65, rx: 8.5, ry: DOOR.r + 5 } as const;
const doorOpen = (band: string, inside: string): string[] => [
  doorDisc("fire_" + band + "_opening", inside),
  doorRing("fire_" + band + "_door_ring"),
  ellipse(LEAF.x, DOOR.y, LEAF.rx, LEAF.ry, {
    id: "fire_" + band + "_door_leaf",
    fill: B.shadowS,
    stroke: B.storm,
    "stroke-width": 5,
  }),
];
/** The outline of the open door, for its shade copy. */
const doorOutline = (): string =>
  D(
    disc(DOOR.x, DOOR.y, DOOR.r + DOOR.ring),
    ...["M", LEAF.x - LEAF.rx, DOOR.y, "A", LEAF.rx, LEAF.ry, 0, 0, 1, LEAF.x + LEAF.rx, DOOR.y],
    ...["A", LEAF.rx, LEAF.ry, 0, 0, 1, LEAF.x - LEAF.rx, DOOR.y, "Z"],
  );
/** One lit state: behind the door, the open door with its shade, then the fire (not shaded). */
const fireGroup = (band: string, behind: string[], inside: string, lit: string[]): string =>
  g({ id: "detail_fire_" + band, display: "none" }, [
    ...behind,
    ...doorOpen(band, inside),
    path(doorOutline(), { fill: "url(#ceiling_dark_fill)" }),
    ...lit,
  ]);
/** A flame: the orange body with its darker edge, and its yellow heart. */
const flame = (id: string, body: string, heart: string): string[] => [
  path(body, { id, fill: F.fire, stroke: F.fireS, "stroke-width": 4, "stroke-linejoin": "round" }),
  path(heart, { id: id + "_heart", fill: F.light }),
];
/** A log lying in the opening, with a pale sawn end. */
const log = (x1: number, y1: number, x2: number, y2: number): string[] => [
  ...[
    [B.deadS, 15],
    [B.wood, 9],
  ].map(([stroke, w]) =>
    path(D("M", x1, y1, "L", x2, y2), {
      fill: "none",
      stroke: stroke as string,
      "stroke-width": w as number,
      "stroke-linecap": "round",
    }),
  ),
  circle(x2, y2, 3, { fill: B.ash }),
];
/** The painted glow, inside board x 546 to 714: it never lights a figure. */
const glow = (id: string, x: number, y: number, r: number, power: number): string[] => [
  defs([
    radial(id + "_fill", x, y, r, [
      [0, F.light, power],
      [0.6, F.fire, power * 0.6],
      [1, F.fire, 0],
    ]),
  ]),
  circle(x, y, r, { id, fill: "url(#" + id + "_fill)" }),
];
/** A dull ember: a dark lump that still glows a little on top; r is half its width. */
const ember = (x: number, y: number, r: number): string[] => [
  path(
    D(
      ...["M", x - r, y + r * 0.7, "C", x - r * 1.05, y - r * 0.5, x - r * 0.3, y - r],
      ...[x + r * 0.2, y - r * 0.9, "C", x + r * 1.1, y - r * 0.6, x + r, y + r * 0.3],
      ...[x + r * 0.9, y + r * 0.7, "Z"],
    ),
    { fill: F.brickS, stroke: B.nightS, "stroke-width": 2, "stroke-linejoin": "round" },
  ),
  ellipse(x, y - r * 0.2, r * 0.6, r * 0.34, { fill: F.brick }),
  ellipse(x + r * 0.1, y - r * 0.3, r * 0.2, r * 0.12, { fill: F.fire }),
];
/** One soft cloud of round puffs [x, y, r]: a common edge, the fill, and its lit upper left. */
type Puff = [x: number, y: number, r: number];
const cloud = (id: string, puffs: Puff[]): string => {
  const whole = puffs.map((p) => disc(...p)).join(" ");
  const lit = puffs
    .filter(([, , r]) => r >= 16)
    .map(([x, y, r]) => disc(x - r * 0.12, y - r * 0.14, r * 0.72));
  return g({ id }, [
    path(whole, { fill: B.mist, stroke: B.stormS, "stroke-width": 6 }),
    path(whole, { fill: B.mist }),
    path(lit.join(" "), { fill: B.fog }),
  ]);
};
/**
 * The lit stove, one hidden group per mg_fire band (#166, ADR 0006). The same open round door in
 * all three; the fire tells them apart by its shape and size, never by colour or glow alone:
 * - poor: three dull embers on a heap of ash, a cloud of smoke out of the door and soot round it.
 * - fair: one small flame on a log, most of the opening stays dark.
 * - good: flames fill the opening and lick out over its upper edge.
 * Flame and embers stay in the fire box, board x 576 to 660, y 540 to 700, clear of every figure.
 */
function fireDetails(): string[] {
  return [
    fireGroup(
      "poor",
      [
        path(
          "M578 690 C562 692 550 682 554 670 C546 662 546 644 552 636 C545 626 546 606 554 600 " +
            "C545 592 545 574 554 568 C546 558 550 542 562 542 C566 530 584 530 594 540 " +
            "C598 530 616 526 626 536 " +
            "C640 526 656 536 656 550 C672 550 682 566 676 580 C688 590 690 606 682 616 " +
            "L680 660 C676 676 664 688 650 690 Z",
          { id: "fire_poor_soot", fill: B.nightS, "fill-opacity": 0.9 },
        ),
      ],
      B.nightS,
      [
        path(
          "M582 612 C590 598 606 590 622 590 C640 590 654 600 662 612 C656 612 652 606 646 608 " +
            "C640 610 640 600 632 602 C624 604 622 612 614 606 C606 602 602 612 594 608 " +
            "C590 606 586 614 582 612 Z",
          { id: "fire_poor_soot_door", fill: B.nightS, "fill-opacity": 0.5 },
        ),
        path(
          "M590 677 C598 668 610 664 622 664 C636 664 646 669 654 677 C646 686 636 689 622 689 " +
            "C608 689 598 686 590 677 Z",
          { fill: B.storm, stroke: B.stormS, "stroke-width": 3 },
        ),
        g({ id: "fire_poor_embers" }, [
          ...ember(606, 674, 10),
          ...ember(625, 670, 12),
          ...ember(643, 675, 9),
        ]),
        cloud("fire_poor_smoke", [
          [626, 642, 4],
          [623, 636, 6],
          [619, 628, 8],
          [614, 618, 10],
          [609, 607, 13],
          [604, 594, 15],
          [599, 578, 18],
          [606, 560, 18],
          [586, 552, 16],
          [598, 530, 22],
          [578, 516, 22],
          [606, 498, 24],
          [580, 482, 26],
          [606, 462, 23],
          [584, 450, 20],
        ]),
      ],
    ),
    fireGroup("fair", [], B.nightS, [
      ...glow("fire_fair_glow", 620, 648, 40, 0.4),
      ...log(601, 677, 643, 677),
      ...flame(
        "fire_fair_flame",
        "M606 673 C592 663 595 644 608 633 C619 623 621 616 612 607 C632 608 642 621 639 634 " +
          "C650 645 648 665 634 673 Z",
        "M612 671 C604 664 607 653 615 647 C622 642 624 637 621 632 C631 637 632 645 630 651 " +
          "C637 657 636 666 629 671 Z",
      ),
    ]),
    fireGroup("good", glow("fire_good_glow", 630, 630, 84, 0.7), F.brickS, [
      ...flame(
        "fire_good_flame",
        "M602 678 C587 670 580 657 580 643 C580 632 586 624 591 616 C596 620 599 625 601 631 " +
          "C600 606 616 584 606 545 C632 558 643 582 638 612 C645 612 648 610 649 607 " +
          "C657 620 658 632 658 643 C658 658 652 671 642 678 Z",
        "M609 676 C596 669 591 658 594 645 C599 649 603 655 605 661 C606 638 620 618 614 584 " +
          "C630 600 636 620 632 640 C638 637 642 633 643 627 C649 638 650 652 646 663 " +
          "C643 670 639 674 634 676 Z",
      ),
      ...log(601, 677, 643, 677),
    ]),
  ];
}

function cabin(): string {
  const r = rng(201);
  const motes: string[] = [];
  for (let i = 0; i < 18; i++) {
    const t = r();
    motes.push(
      circle(1150 - t * 360 + (r() - 0.5) * 80, 420 + t * 420 + (r() - 0.5) * 60, 2 + r() * 2.5, {
        fill: B.frost,
        "fill-opacity": num(0.35 + r() * 0.4),
      }),
    );
  }
  const brick: (string | number)[] = [];
  for (let row = 0, y = 390; y < 714; y += 30, row++) {
    brick.push("M", 546, y, "L", 714, y);
    for (let x = 546 + (row % 2 ? 21 : 42); x < 714; x += 42) brick.push("M", x, y, "L", x, y + 30);
  }
  return svgDoc(
    "cabin: the old hunting lodge, inside: the cold stove corner, the woodshed door, a\n" +
      "frosted window and the faded map (the lodge with a small lark, the valley path and a big\n" +
      "house on a hill, as in wood_path and manor_gate). Bleak base (#65, ADR 0006; the #20\n" +
      "layout and groups): grey weathered logs, a cold stove with its round door shut (no\n" +
      "flame, glow or smoke), an almost empty woodbox, frost on the window and under the door;\n" +
      "the faded paint of the woodshed door is the one accent. The hole in the wall is drawn\n" +
      "open as wall_hole in far (#81), in the free wall left of the stove pipe: dull grey\n" +
      "daylight through a broken frame of log ends; no sky detail, frost, snow, light or glow.\n" +
      "The patch minigame result is one of three hidden groups in details: detail_patch_poor,\n" +
      "detail_patch_fair and detail_patch_good (display none here; #89 shows the one for\n" +
      "mg_patch). Each ends with a shade copy filled with ceiling_dark_fill, so the patch is as\n" +
      "dull as the wall. The fire minigame result is one of three more hidden groups there:\n" +
      "detail_fire_poor, detail_fire_fair and detail_fire_good (#166 shows the one for\n" +
      "mg_fire). Each draws the round door of stove_door again, open, the same size in the same\n" +
      "place, with its fire: dull embers with smoke and soot, one small flame, or flames that\n" +
      "fill the door.\n" +
      "Layers: sky is what shows through the frosted window (hour-neutral fog), ground holds\n" +
      "floor, far the wall and wall_hole, mid the hearth, stove, shelf, map, door and window,\n" +
      "near the woodbox and bench_chest; light holds the cold daylight and dust. Don't Give Up,\n" +
      "issues #65 (redraw of the #20 style proof), #81 and #166.\n" +
      HOPE_NOTE +
      BOARD,
    [
      linear("window_sky_fill", 0, WIN.y, 0, WIN.y + WIN.h, [
        [0, B.mist],
        [1, B.fog],
      ]),
      linear("ceiling_dark_fill", 0, 0, 0, 724, [
        [0, B.night, 0.85],
        [0.4, B.night, 0.3],
        [1, B.night, 0.02],
      ]),
      linear("floor_dark_fill", 0, 724, 0, 1200, [
        [0, B.night, 0],
        [0.5, B.night, 0.08],
        [1, B.night, 0.45],
      ]),
      linear("side_dark_fill", 0, 0, 1600, 0, [
        [0, B.night, 0.7],
        [0.28, B.night, 0],
        [0.72, B.night, 0],
        [1, B.night, 0.6],
      ]),
      linear("daylight_fill", 1188, 432, 820, 980, [
        [0, B.frost, 0.32],
        [1, B.frost, 0.04],
      ]),
      // the view through the hole in the wall: grey daylight over a pale band of snowy ground
      linear("wall_hole_fill_grad", 0, HOLE.y, 0, HOLE.y + HOLE.h, [
        [0, B.mist],
        [0.7, B.fog],
        [0.78, B.ash],
        [1, B.ash],
      ]),
    ],
    [
      layer("sky", [
        rect(WIN.x - 10, WIN.y - 10, WIN.w + 20, WIN.h + 20, { fill: "url(#window_sky_fill)" }),
        path(
          D(
            "M",
            WIN.x - 10,
            WIN.y + 96,
            "L",
            WIN.x + 20,
            WIN.y + 50,
            "L",
            WIN.x + 38,
            WIN.y + 82,
            "L",
            WIN.x + 70,
            WIN.y + 30,
            "L",
            WIN.x + 104,
            WIN.y + 84,
            "L",
            WIN.x + 154,
            WIN.y + 60,
            "L",
            WIN.x + 154,
            WIN.y + 146,
            "L",
            WIN.x - 10,
            WIN.y + 146,
            "Z",
          ),
          {
            fill: B.storm,
            "fill-opacity": 0.6,
          },
        ),
        path(
          D(
            "M",
            WIN.x - 10,
            WIN.y + 112,
            "C",
            WIN.x + 40,
            WIN.y + 100,
            WIN.x + 100,
            WIN.y + 116,
            WIN.x + 154,
            WIN.y + 104,
            "L",
            WIN.x + 154,
            WIN.y + 146,
            "L",
            WIN.x - 10,
            WIN.y + 146,
            "Z",
          ),
          {
            fill: B.ash,
          },
        ),
      ]),
      layer("ground", [
        g({ id: "floor" }, [
          rect(-10, 724, 1620, 486, { fill: B.fog }),
          path(
            "M0 760 L1600 760 M0 800 L1600 800 M0 850 L1600 850 M0 915 L1600 915 M0 995 L1600" +
              " 995 M0 1090 L1600 1090 M150 730 L150 760 M520 730 L520 760 M930 730 L930 760" +
              " M1330 730 L1330 760 M310 760 L310 800 M700 760 L700 800 M1120 760 L1120 800 M1480" +
              " 760 L1480 800 M90 800 L90 850 M460 800 L460 850 M880 800 L880 850 M1260 800 L1260" +
              " 850 M250 850 L250 915 M640 850 L640 915 M1050 850 L1050 915 M1430 850 L1430 915" +
              " M120 915 L120 995 M520 915 L520 995 M960 915 L960 995 M1360 915 L1360 995 M300" +
              " 995 L300 1090 M760 995 L760 1090 M1180 995 L1180 1090 M80 1090 L80 1200 M560 1090" +
              " L560 1200 M1010 1090 L1010 1200 M1450 1090 L1450 1200",
            { fill: "none", stroke: B.woodS, "stroke-width": 5, "stroke-linecap": "round" },
          ),
          // a worn rag rug, its colour long gone
          ellipse(800, 842, 250, 52, { fill: B.ash, stroke: B.mist, "stroke-width": 6 }),
          ellipse(800, 842, 196, 38, { fill: "none", stroke: B.mist, "stroke-width": 8 }),
          ellipse(800, 842, 140, 26, { fill: "none", stroke: B.fog, "stroke-width": 6 }),
          // snow blown in under the woodshed door
          path("M900 736 C930 744 960 760 1010 764 C980 770 930 760 900 750 Z", {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 3,
          }),
        ]),
      ]),
      layer("far", [
        g({ id: "wall" }, [
          path("M-10 -10 L1610 -10 L1610 740 L-10 740 Z " + WIN_HOLE, {
            fill: B.wood,
            "fill-rule": "evenodd",
          }),
          wallSeams(),
          rect(-10, -10, 1620, 210, { fill: B.dead }),
          path("M-10 60 L1610 60 M-10 120 L1610 120", {
            fill: "none",
            stroke: B.deadS,
            "stroke-width": 5,
          }),
          rect(-10, 170, 1620, 44, { fill: B.dead, stroke: B.deadS, "stroke-width": 6 }),
          rect(276, 170, 44, 560, { fill: B.dead, stroke: B.deadS, "stroke-width": 6 }),
          rect(1280, 170, 44, 560, { fill: B.dead, stroke: B.deadS, "stroke-width": 6 }),
          rect(-10, 716, 1620, 20, { fill: B.dead, stroke: B.deadS, "stroke-width": 6 }),
          // old cobwebs in the corners
          path("M320 214 C340 250 380 262 420 254 M330 236 L346 280 M360 252 L372 296", {
            fill: "none",
            stroke: B.ash,
            "stroke-width": 2,
            "stroke-opacity": 0.6,
          }),
          path("M1280 214 C1260 246 1226 258 1190 252 M1270 234 L1256 272", {
            fill: "none",
            stroke: B.ash,
            "stroke-width": 2,
            "stroke-opacity": 0.6,
          }),
        ]),
        wallHole(),
      ]),
      layer("mid", [
        g({ id: "hearth" }, [
          rect(546, 390, 168, 334, { fill: B.fog, stroke: B.fogS, "stroke-width": 6 }),
          path(D(...brick), { fill: "none", stroke: B.fogS, "stroke-width": 4 }),
          // cold grey ash spilled on the hearth stone
          path("M560 724 C590 712 660 712 700 724 Z", { fill: B.storm, "fill-opacity": 0.5 }),
        ]),
        g({ id: "stove" }, [
          rect(614, 200, 30, 300, { fill: B.deep, stroke: B.deepS, "stroke-width": 6 }),
          path("M610 262 L648 262 M610 400 L648 400", {
            fill: "none",
            stroke: B.deepS,
            "stroke-width": 6,
          }),
          path("M584 706 L578 726 M676 706 L682 726", {
            fill: "none",
            stroke: B.deepS,
            "stroke-width": 12,
            "stroke-linecap": "round",
          }),
          path(
            "M590 512 C566 540 562 610 568 660 C572 690 584 708 600 712 L660 712 C676 708 688" +
              " 690 692 660 C698 610 694 540 670 512 Z",
            { fill: B.deep, stroke: B.deepS, "stroke-width": 6, "stroke-linejoin": "round" },
          ),
          rect(574, 494, 112, 22, { fill: B.deep, stroke: B.deepS, "stroke-width": 6, rx: 6 }),
          doorShut(),
          path("M680 540 C690 580 690 640 680 684 M638 202 L638 488", {
            fill: "none",
            stroke: B.storm,
            "stroke-width": 4,
            "stroke-linecap": "round",
          }),
        ]),
        g({ id: "shelf" }, [
          rect(652, 402, 104, 14, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 4 }),
          path("M664 416 L676 440 M744 416 L732 440", {
            fill: "none",
            stroke: B.deadS,
            "stroke-width": 6,
            "stroke-linecap": "round",
          }),
          // an empty jar and a burnt-down candle stub, unlit
          path("M664 364 C664 356 690 356 690 364 L692 396 C692 402 662 402 662 396 Z", {
            fill: B.fog,
            "fill-opacity": 0.6,
            stroke: B.fogS,
            "stroke-width": 5,
          }),
          rect(660, 352, 34, 10, { fill: B.storm, stroke: B.stormS, "stroke-width": 4, rx: 3 }),
          ellipse(730, 396, 20, 7, { fill: B.storm, stroke: B.stormS, "stroke-width": 4 }),
          path("M720 394 L720 378 C724 374 736 374 740 378 L740 394 Z", {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 4,
          }),
          path("M730 376 L730 366", {
            fill: "none",
            stroke: B.deep,
            "stroke-width": 3,
            "stroke-linecap": "round",
          }),
        ]),
        cabinMap(),
        g({ id: "door" }, [
          rect(890, 246, 176, 482, { fill: B.dead, stroke: B.deadS, "stroke-width": 6 }),
          rect(904, 262, 148, 460, { fill: B.wood, stroke: B.deadS, "stroke-width": 6 }),
          // what is left of the old red paint, faded and peeling (the one accent of the place)
          path(
            "M904 262 L1052 262 L1052 330 C1040 342 1046 360 1032 372 C1020 382 1028 404 1012" +
              " 414 C998 424 1004 446 990 458 C978 468 984 492 968 500 C950 508 960 540 940 548" +
              " C924 556 930 590 904 600 Z",
            { fill: B.rust, stroke: B.rustS, "stroke-width": 3, "stroke-linejoin": "round" },
          ),
          path("M941 264 L941 720 M978 264 L978 720 M1015 264 L1015 720", {
            fill: "none",
            stroke: B.woodS,
            "stroke-width": 4,
          }),
          path("M908 330 L1048 330 M908 640 L1048 640 M912 636 L1044 336", {
            fill: "none",
            stroke: B.deep,
            "stroke-width": 16,
            "stroke-linecap": "round",
          }),
          path("M1030 470 L1030 506 M1018 488 L1042 488", {
            fill: "none",
            stroke: B.deep,
            "stroke-width": 8,
            "stroke-linecap": "round",
          }),
          circle(1030, 488, 6, { fill: B.storm }),
          // the cold draught: frost along the gap under the door
          rect(900, 720, 156, 6, { fill: B.frost }),
          path("M904 726 C912 712 926 706 940 712 C952 704 968 708 974 726 Z", {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 4,
          }),
        ]),
        g({ id: "window" }, [
          path("M1104 284 L1272 284 L1272 444 L1104 444 Z " + WIN_HOLE, {
            fill: B.dead,
            "fill-rule": "evenodd",
            stroke: B.deadS,
            "stroke-width": 6,
          }),
          // frost creeping in from the corners of the pane
          path(
            "M1116 296 L1156 296 C1140 304 1130 318 1116 340 Z M1260 296 L1220 296 C1238 306" +
              " 1250 320 1260 342 Z M1116 432 L1116 396 C1128 412 1142 424 1166 432 Z M1260 432" +
              " L1260 394 C1248 412 1234 424 1210 432 Z",
            { fill: B.frost, "fill-opacity": 0.85 },
          ),
          path("M1188 296 L1188 432 M1116 364 L1260 364", {
            fill: "none",
            stroke: B.dead,
            "stroke-width": 10,
          }),
          rect(1096, 440, 184, 16, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 5 }),
          path("M1100 440 C1120 428 1150 432 1170 438 C1200 428 1240 430 1276 440 Z", {
            fill: B.ash,
            stroke: B.ashS,
            "stroke-width": 4,
          }),
        ]),
      ]),
      layer("near", [
        g({ id: "woodbox" }, [
          // only two logs left
          circle(432, 620, 19, { fill: B.fog, stroke: B.woodS, "stroke-width": 6 }),
          circle(432, 620, 8, { fill: "none", stroke: B.woodS, "stroke-width": 4 }),
          circle(472, 624, 19, { fill: B.fog, stroke: B.woodS, "stroke-width": 6 }),
          circle(472, 624, 8, { fill: "none", stroke: B.woodS, "stroke-width": 4 }),
          rect(388, 630, 140, 96, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 8 }),
          path("M396 662 L520 662 M396 694 L520 694", {
            fill: "none",
            stroke: B.deadS,
            "stroke-width": 4,
          }),
        ]),
        g({ id: "bench_chest" }, [
          rect(1094, 612, 236, 112, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 8 }),
          rect(1086, 600, 252, 26, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 8 }),
          path("M1140 626 L1140 724 M1284 626 L1284 724", {
            fill: "none",
            stroke: B.deadS,
            "stroke-width": 10,
          }),
          rect(1200, 634, 24, 26, { fill: B.storm, stroke: B.stormS, "stroke-width": 4, rx: 4 }),
        ]),
      ]),
      layer("light", [
        rect(0, 0, 1600, 724, { fill: "url(#ceiling_dark_fill)" }),
        rect(0, 724, 1600, 476, { fill: "url(#floor_dark_fill)" }),
        g({ id: "cold_daylight" }, [
          path("M1116 432 L1260 432 L1060 1000 L700 1000 Z", { fill: "url(#daylight_fill)" }),
        ]),
        rect(0, 0, 1600, 1200, { fill: "url(#side_dark_fill)" }),
        g({ id: "dust" }, motes),
      ]),
      g({ id: "details" }, [...cabinDetails(), ...patchDetails(), ...fireDetails()]),
    ],
  );
}

// ---- hope details (#75): swappable groups on top of the finished picture, hidden as authored
//
// #76 shows detail_steady_* at hope 3 to 5 and detail_steady_* with detail_bright_* at 6 to 10.
// Rules (checked by tests/hope-details*.test.ts and tools/art/details.ts): every shape inside board
// x 0 to 1600, y 300 to 740, out of the gear corner (x over 1460 with y under 412), clear of every
// figure box and of the focal things; absolute path commands, no transform. They are painted over
// the light layer, so they use dull tones themselves; in the cabin each ends with a shade copy.

const hopeDetail = (id: string, kids: string[]): string => g({ id, display: "none" }, kids);
const defs = (kids: string[]): string =>
  "<defs>\n" + kids.map((k) => indent(k)).join("\n") + "\n</defs>";

/** Path data (absolute M, L, C, Q, Z) moved to a point, scaled, and mirrored for dir -1. */
function placed(d: string, cx: number, cy: number, scale: number, dir: 1 | -1 = 1): string {
  let isX = true;
  return d.replace(/[A-Z]|-?\d+(?:\.\d+)?/g, (token) => {
    if (/[A-Z]/.test(token)) {
      isX = true;
      return token;
    }
    const v = isX ? cx + Number(token) * scale * dir : cy + Number(token) * scale;
    isX = !isX;
    return num(v);
  });
}

type BirdPose = { body: string; wing: string };
/** Plain bird silhouettes, facing right; perched ones have their feet at 0, 0. No eye (12+). */
const BIRD: Record<"perched" | "perky" | "wings_up" | "wings_down", BirdPose> = {
  perched: {
    body:
      "M34 -33 L25 -30 C26 -15 15 -5 2 -5 C-7 -5 -14 -9 -19 -14 L-41 -5 L-43 -13 C-32 -19 -24 -26" +
      " -15 -33 C-8 -38 -3 -50 10 -50 C19 -50 25 -45 26 -37 Z M-1 -6 L-3 1 M8 -7 L8 1",
    wing: "M3 -32 C9 -19 -3 -11 -25 -14 C-18 -21 -11 -31 3 -32 Z",
  },
  perky: {
    body:
      "M33 -36 L24 -32 C25 -16 15 -5 2 -5 C-9 -5 -16 -12 -18 -20 L-37 -38 L-31 -44 C-24 " +
      "-36 -18 -33" +
      " -11 -33 C-6 -37 -3 -52 10 -52 C19 -52 24 -47 25 -40 Z M-1 -6 L-2 1 M8 -7 L9 1",
    wing: "M4 -32 C9 -18 -2 -10 -20 -19 C-15 -24 -9 -32 4 -32 Z",
  },
  wings_up: {
    body:
      "M36 -1 L26 3 C18 10 0 11 -12 5 L-36 9 L-35 1 L-13 -4 C-20 -16 -28 -28 -26 -38 " +
      "C-10 -34 2 -20" +
      " 8 -8 C14 -11 24 -10 27 -4 Z",
    wing: "M6 -8 C6 -20 10 -32 20 -38 C24 -28 20 -16 14 -9 Z",
  },
  wings_down: {
    body:
      "M36 -3 L26 1 C20 6 16 7 12 8 C6 20 -8 30 -24 31 C-22 20 -18 12 -12 5 L-36 5 L-35 " +
      "-3 L-12 -6" +
      " C0 -11 12 -13 20 -11 C24 -10 26 -8 27 -6 Z",
    wing: "M4 -10 C4 -18 0 -24 -8 -28 C0 -32 14 -24 16 -12 Z",
  },
};
type BirdTone = { fill: string; line: string; wing: string };
const BIRD_DAY: BirdTone = { fill: B.deep, line: B.nightS, wing: B.shadow };
/** Paler against the dusk sky of the gate: the last light is on them. */
const BIRD_DUSK: BirdTone = { fill: B.mist, line: B.nightS, wing: B.storm };
const SPARROW: BirdTone = { fill: B.dead, line: B.nightS, wing: B.wood };
function bird(
  pose: keyof typeof BIRD,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  tone: BirdTone = BIRD_DAY,
): string {
  const line: Attrs = { "stroke-linecap": "round", "stroke-linejoin": "round" };
  const shape = BIRD[pose];
  const flying = pose.startsWith("wings");
  const wing = path(placed(shape.wing, x, y, scale, dir), {
    fill: tone.wing,
    ...(flying ? { stroke: tone.line, "stroke-width": 3, ...line } : {}),
  });
  const body = path(placed(shape.body, x, y, scale, dir), {
    fill: tone.fill,
    stroke: tone.line,
    "stroke-width": 3,
    ...line,
  });
  return g({}, flying ? [wing, body] : [body, wing]);
}

/**
 * Needle sprigs in the bendy line of the bare trees: for each stem (from, bend, to) the stem and
 * pairs of short needles that lean to its tip, as one path of open lines (stroke it, never fill).
 */
type Stem = [from: Pt, bend: Pt, to: Pt, pairs: number];
function sprigs(stems: Stem[], len: number, from = 0): string {
  const out: (string | number)[] = [];
  for (const [a, c, b, pairs] of stems) {
    out.push("M", a[0], a[1], "Q", c[0], c[1], b[0], b[1]);
    for (let i = 0; i < pairs; i++) {
      const s = from + ((1 - from) * (i + 0.3)) / pairs;
      const [u, v] = [1 - s, s];
      const x = u * u * a[0] + 2 * u * v * c[0] + v * v * b[0];
      const y = u * u * a[1] + 2 * u * v * c[1] + v * v * b[1];
      const turn = Math.atan2(
        u * (c[1] - a[1]) + v * (b[1] - c[1]),
        u * (c[0] - a[0]) + v * (b[0] - c[0]),
      );
      const l = len * (1 - 0.45 * s);
      for (const side of [-0.8, 0.8])
        out.push("M", x, y, "L", x + Math.cos(turn + side) * l, y + Math.sin(turn + side) * l);
    }
  }
  return D(...out);
}
const sprigLine = (stroke: string, width: number): Attrs => ({
  fill: "none",
  stroke,
  "stroke-width": width,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
});

/** A soft round fill that fades to nothing at the edge of the shape it paints. */
const soft = (id: string, stops: Stop[]): string =>
  radial(id, 0.5, 0.5, 0.5, stops).replace(' gradientUnits="userSpaceOnUse"', "");

/** A thin strand of fog, pointed at both ends. */
const strand = (x0: number, x1: number, y: number, h: number, sag = 0): string => {
  const [w, m] = [x1 - x0, y + sag];
  return D(
    ...["M", x0, y, "C", x0 + w * 0.3, m - h, x0 + w * 0.65, m - h * 0.4, x1, y],
    ...["C", x0 + w * 0.7, m + h * 0.5, x0 + w * 0.35, m + h * 0.3, x0, y, "Z"],
  );
};

/**
 * Thinner fog: streaks of pale sky with a faint haze round them (ellipses cx, cy, rx, ry; strength
 * is the opacity of the haze in its middle). No sun, no blue: it names no hour. Each list of
 * streaks is one path (the two parts of wood_path).
 */
function fogBreak(
  haze: [number, number, number, number][],
  strength: number,
  ...streaks: string[][]
): string {
  return hopeDetail("detail_bright_fog_break", [
    defs([
      soft("fog_break_fill", [
        [0, B.frost, strength],
        [0.55, B.frost, strength / 2],
        [1, B.frost, 0],
      ]),
    ]),
    ...haze.map(([cx, cy, rx, ry]) => ellipse(cx, cy, rx, ry, { fill: "url(#fog_break_fill)" })),
    ...streaks.map((s) => path(s.join(" "), { fill: B.frost, "fill-opacity": 0.5 })),
  ]);
}

function cartCampDetails(): string[] {
  return [
    hopeDetail("detail_steady_birds", [
      bird("perky", 384, 361, 0.82, -1),
      bird("perched", 432, 465, 0.82, 1),
    ]),
    fogBreak([[830, 366, 370, 64]], 0.6, [
      strand(600, 920, 324, 16, -2),
      strand(780, 1120, 342, 20, 2),
      strand(490, 860, 358, 22, -2),
      strand(700, 1170, 378, 24, 3),
      strand(540, 800, 394, 15, 1),
      strand(840, 1060, 408, 14, 2),
    ]),
  ];
}

function woodPathDetails(): string[] {
  // the snow caps of the third and fourth tier of the pine on the right (PINE_BLEAK at x 1330)
  const boughs = tier(1333, 505, 76, 74, 1332, 3) + " " + tier(1332, 609, 90, 74, 1331, 3);
  return [
    hopeDetail("detail_steady_birds", [
      // feet on the bare tree left of the lodge: the end of its upper twig and its low, thick limb
      bird("perky", 348, 529, 0.82, 1),
      bird("perched", 233, 648, 0.82, 1),
    ]),
    hopeDetail("detail_bright_green_boughs", [
      path(boughs, {
        fill: B.pine,
        stroke: B.pineS,
        "stroke-width": 4,
        "stroke-linejoin": "round",
      }),
      path(boughs, { fill: W.greenS, "fill-opacity": 0.6 }),
      path(
        "M1332 528 L1332 550 M1318 540 L1310 562 M1347 540 L1356 562 M1298 554 L1286 570 " +
          "M1368 554" +
          " L1380 570 M1332 634 L1332 656 M1314 646 L1306 668 M1350 646 L1358 668 M1292 658 L1280" +
          " 674 M1374 658 L1388 674 M1270 668 L1259 677 M1396 668 L1407 677",
        { ...sprigLine(W.green, 3.5), "stroke-opacity": 0.5 },
      ),
    ]),
    fogBreak(
      [
        [1230, 349, 72, 46],
        [826, 40, 100, 38],
      ],
      0.34,
      [
        strand(1190, 1292, 322, 11, 0),
        strand(1172, 1268, 341, 13, 1),
        strand(1196, 1286, 361, 13, 1),
        strand(1206, 1268, 378, 8, 1),
      ],
      [strand(778, 872, 20, 10, 0), strand(786, 890, 39, 14, 1), strand(804, 866, 57, 9, 1)],
    ),
  ];
}

function woodClearingDetails(): string[] {
  const [x, y] = [850, 354];
  return [
    hopeDetail("detail_steady_birds", [
      bird("perched", 460, 407, 0.82, -1),
      bird("perky", 548, 377, 0.82, 1),
    ]),
    hopeDetail("detail_bright_sun", [
      defs([
        soft("sun_haze_fill", [
          [0, B.frost, 0.75],
          [0.35, B.frost, 0.4],
          [1, B.frost, 0],
        ]),
        // the disc sinks into the fog: both of its tones fade towards the bottom
        linear("sun_disc_fill", 0, y - 34, 0, y + 34, [
          [0, B.frost, 1],
          [0.45, B.frost, 0.9],
          [1, B.frost, 0.1],
        ]),
        linear("sun_warm_fill", 0, y - 34, 0, y + 34, [
          [0, W.light, 0.3],
          [0.45, W.light, 0.24],
          [1, W.light, 0.03],
        ]),
      ]),
      ellipse(x, y, 170, 54, { fill: "url(#sun_haze_fill)" }),
      circle(x, y, 34, { fill: "url(#sun_disc_fill)" }),
      circle(x, y, 34, { fill: "url(#sun_warm_fill)" }),
      path(strand(x - 110, x + 80, y + 8, 8, 1) + " " + strand(x - 60, x + 130, y + 26, 9, 2), {
        fill: B.fog,
        "fill-opacity": 0.85,
      }),
    ]),
    hopeDetail("detail_bright_green", [
      ...juniper([
        [1160, 733, 1],
        [1254, 734, 0.8],
      ]),
    ]),
  ];
}

/** Juniper sprigs that stand up out of the snow at the edge of the clearing, no berries. */
function juniper(spots: [x: number, y: number, scale: number][]): string[] {
  const stems = spots.flatMap(([x, y, s]) =>
    (
      [
        [-40, -24, -26, -4],
        [-24, -42, -16, -14],
        [-4, -54, -6, -24],
        [18, -46, 12, -18],
        [38, -28, 24, -6],
      ] as const
    ).map(([dx, dy, bx, by]): Stem => [
      [x, y],
      [x + bx * s, y + by * s],
      [x + dx * s, y + dy * s],
      4,
    ]),
  );
  return [
    path(sprigs(stems, 14, 0.3), sprigLine(B.pine, 7)),
    path(sprigs(stems, 14, 0.3), { ...sprigLine(W.greenS, 3.5), "stroke-opacity": 0.85 }),
  ];
}

function cabinDetails(): string[] {
  // the sprig: three twigs out of the jar on the shelf; the lip of the jar covers its old lid
  const twigs = sprigs(
    [
      [[677, 356], [677, 330], [669, 312], 6],
      [[678, 356], [686, 336], [706, 322], 6],
      [[676, 356], [668, 342], [658, 336], 4],
    ],
    11,
    0.1,
  );
  const lip = "M659 349 L695 349 Q698 349 698 357 Q698 365 695 365 L659 365 Q656 365 656 357 Z";
  // the lark, drawn with a finger in the frost of the lower left pane; it moves with the window
  const [px, py] = [WIN.x + 3, WIN.y + 74];
  const frost = placed(
    "M0 8 C10 2 22 4 32 1 C44 0 56 4 64 2 L64 60 C44 61 20 59 0 60 Z",
    px,
    py,
    1,
  );
  const bird = larkLines(px + 36, py + 36, 0.5);
  return [
    hopeDetail("detail_steady_sprig", [
      path(twigs, sprigLine(B.pineS, 6)),
      path(twigs, sprigLine(W.greenS, 3)),
      path(lip, { fill: B.mist, stroke: B.fogS, "stroke-width": 3, "stroke-linejoin": "round" }),
      path(twigs, sprigLine("url(#ceiling_dark_fill)", 6)),
      path(lip, { fill: "url(#ceiling_dark_fill)" }),
    ]),
    hopeDetail("detail_bright_frost_lark", [
      path(frost, { fill: B.frost, "fill-opacity": 0.9 }),
      path([bird.body, bird.wing, bird.crest, bird.tail, bird.legs].join(" "), {
        fill: "none",
        stroke: B.storm,
        "stroke-width": 3,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
      path(frost, { fill: "url(#ceiling_dark_fill)" }),
    ]),
  ];
}

function cabinLoftDetails(): string[] {
  // the opening beside the shutter, without the snow on its sill
  const gap = "M752 221 L777 221 L777 319 L752 320 Z";
  return [
    hopeDetail("detail_steady_sparrow", [bird("perched", 681, 338, 0.68, 1, SPARROW)]),
    hopeDetail("detail_bright_blue_sky", [
      path(gap, { fill: B.frost, "fill-opacity": 0.5 }),
      path(gap, { fill: W.blue, "fill-opacity": 0.2 }),
    ]),
  ];
}

function manorGateDetails(): string[] {
  const [x, y] = [1312, 331];
  const star = "M0 -20 C2 -6 5 -3 16 0 C5 3 2 6 0 20 C-2 6 -5 3 -16 0 C-5 -3 -2 -6 0 -20 Z";
  return [
    hopeDetail("detail_steady_birds", [
      bird("wings_up", 292, 334, 0.8, 1, BIRD_DUSK),
      bird("wings_down", 220, 366, 0.72, 1, BIRD_DUSK),
      bird("wings_up", 158, 346, 0.64, 1, BIRD_DUSK),
      bird("wings_up", 760, 60, 0.8, 1, BIRD_DUSK),
      bird("wings_down", 676, 82, 0.72, 1, BIRD_DUSK),
    ]),
    hopeDetail("detail_bright_star", [
      defs([
        soft("star_haze_fill", [
          [0, B.frost, 0.5],
          [0.4, B.frost, 0.18],
          [1, B.frost, 0],
        ]),
      ]),
      circle(x, y, 29, { fill: "url(#star_haze_fill)" }),
      path(placed(star, x, y, 1), { fill: B.frost }),
      path(placed(star, x, y, 1), { fill: W.light, "fill-opacity": 0.22 }),
    ]),
  ];
}

const OUT: Record<string, () => string> = {
  "src/assets/scenes/cabin.svg": cabin,
  "src/assets/scenes/wood_road.svg": woodRoad,
  "src/assets/scenes/cart_camp.svg": cartCamp,
  "src/assets/scenes/wood_path.svg": woodPath,
  "src/assets/scenes/wood_clearing.svg": woodClearing,
  "src/assets/scenes/cabin_loft.svg": cabinLoft,
  "src/assets/scenes/manor_gate.svg": () => manorGate("en"),
  "src/assets/scenes/manor_gate.hu.svg": () => manorGate("hu"),
  "src/assets/scenes/default.svg": defaultScene,
  "src/assets/props/cart.svg": cartSvg,
};

const args = process.argv.slice(2);
if (args[0] === "--sign") {
  for (const [lang, word] of Object.entries(SIGN_WORD)) {
    console.log(
      "cap top (board) " +
        num(SIGN.baseline + GATE_DY - SIGN.sag - SIGN.cap) +
        ", " +
        lang +
        " " +
        word +
        ": width " +
        num(signPath(word).width) +
        ", cap " +
        SIGN.cap +
        ", stroke " +
        SIGN.stroke,
    );
  }
} else {
  for (const [file, make] of Object.entries(OUT)) {
    const names = args.filter((a) => !a.startsWith("--"));
    if (names.length && !names.some((o) => file.includes(o))) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, make(), "utf8");
    console.log("wrote " + file);
  }
}
