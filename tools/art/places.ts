// Generator for the #65 M1 places (scenes) and the cart prop. Run from the repository root:
//   npx tsx tools/art/places.ts
// Writes src/assets/scenes/{wood_road,cart_camp,wood_path,wood_clearing,cabin_loft,manor_gate,
// manor_gate.hu,default}.svg and src/assets/props/cart.svg. Repeated art (pines, dead trees, fog,
// planks, letters) is parametric here; edit this file and re-run rather than hand-copying shapes.
// Board 1600 x 1200, fit "cover", focal content in the centred 540 x 720 core (x 530 to 1070,
// y 240 to 960). Colours come from tools/art/lib.ts and tools/art/palette.ts, never written here:
// B is the bleak set (ADR 0006; wood_path is the #65 palette proof), K the #20 palette for the
// places that are redrawn bleak after the owner approves the proof. Every file ends with an empty
// top-level `details` group (#75 fills it).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PALETTE, darkerShade } from "./lib";
import { BLEAK_ACCENT, BLEAK_SET } from "./palette";

const P = (role: string): string => {
  const hex = PALETTE[role];
  if (!hex) throw new Error("not a palette role: " + role);
  return hex;
};
/** The #20 palette and one darker shade each, for the places not yet redrawn bleak (#65 step 3). */
const K = {
  night: P("night"),
  nightS: darkerShade(P("night")),
  deep: P("deepShadow"),
  deepS: darkerShade(P("deepShadow")),
  snow: P("snow"),
  snowS: darkerShade(P("snow")),
  warm: P("warmLight"),
  warmS: darkerShade(P("warmLight")),
  fire: P("fire"),
  fireS: darkerShade(P("fire")),
  brick: P("brick"),
  brickS: darkerShade(P("brick")),
  green: P("friendlyGreen"),
  greenS: darkerShade(P("friendlyGreen")),
  blue: P("coldBlue"),
  blueS: darkerShade(P("coldBlue")),
} as const;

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
      fill: o.trunk ?? K.fireS,
      stroke: o.trunkLine ?? K.deepS,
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
  for (const s of snows) kids.push(path(s, { fill: o.snowFill ?? K.snow }));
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
  capFill: string = K.snow,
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
  ellipse(cx, cy, rx, ry, { fill: K.blue, "fill-opacity": op });

/** Snow mound with a blue underside. */
function drift(x0: number, x1: number, y: number, h: number): string {
  const m = (x0 + x1) / 2;
  return g({}, [
    path(D("M", x0, y, "C", x0 + (m - x0) * 0.4, y - h, x1 - (x1 - m) * 0.4, y - h, x1, y, "Z"), {
      fill: K.snow,
      stroke: K.blue,
      "stroke-width": 4,
      "stroke-opacity": 0.6,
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
      { fill: K.blue, "fill-opacity": 0.22 },
    ),
  ]);
}

// ---------------------------------------------------------------- the woods (wood_road, cart_camp, default)

type Sky = "dusk" | "overcast" | "day";
function skyDefs(kind: Sky): string {
  if (kind === "dusk")
    return linear("sky_fill", 0, 0, 0, 720, [
      [0, K.blueS],
      [0.42, K.blue],
      [0.74, K.blue, 0.8],
      [0.9, K.warm, 0.6],
      [1, K.fire, 0.5],
    ]);
  if (kind === "overcast")
    return linear("sky_fill", 0, 0, 0, 720, [
      [0, K.blue, 0.7],
      [0.6, K.blue, 0.35],
      [1, K.snow],
    ]);
  return linear("sky_fill", 0, 0, 0, 720, [
    [0, K.blue],
    [0.55, K.blue, 0.7],
    [1, K.snow],
  ]);
}
/** The sky layer: a snow base under the gradient, so opacity stops blend with snow, not with nothing. */
const skyLayer = (kids: string[] = [], h = 780): string =>
  g({ id: "sky" }, [
    rect(0, 0, 1600, h, { fill: K.snow }),
    rect(0, 0, 1600, h, { fill: "url(#sky_fill)" }),
    ...kids,
  ]);

/** The road: far edge, near edge, and the two wheel ruts, as functions of x. */
const ROAD_TOP = (x: number): number => 770 - x * 0.012 + Math.sin(x / 260) * 6;
const ROAD_BOTTOM = (x: number): number => 934 - x * 0.02 + Math.sin(x / 300 + 1) * 8;

function woodsGround(withRoad: boolean): string[] {
  const kids: string[] = [];
  kids.push(
    path("M0 690 C300 668 520 700 800 688 C1080 676 1300 664 1600 684 L1600 1200 L0 1200 Z", {
      fill: K.snow,
    }),
  );
  kids.push(
    path(
      "M0 700 C320 684 560 712 800 700 C1060 690 1320 676 1600 694 L1600 734 C1300 720 1060 736 800 746 C540 756 300 728 0 746 Z",
      { fill: K.blue, "fill-opacity": 0.2 },
    ),
  );
  if (withRoad) {
    const top = line(ROAD_TOP, -20, 1620, 8);
    const bottom = line(ROAD_BOTTOM, 1620, -20, 8);
    kids.push(
      g({ id: "road" }, [
        path(smooth(top) + " " + smooth(bottom, true) + " Z", {
          fill: K.blue,
          "fill-opacity": 0.3,
        }),
        path(
          smooth(line(ROAD_TOP, -20, 1620, 8, 44)) +
            " " +
            smooth(line(ROAD_BOTTOM, -20, 1620, 8, -46)),
          {
            fill: "none",
            stroke: K.blue,
            "stroke-opacity": 0.5,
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
            stroke: K.snow,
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
            fill: K.snow,
            stroke: K.blue,
            "stroke-width": 5,
            "stroke-opacity": 0.8,
            "stroke-linejoin": "round",
          },
        ),
        path(
          smooth(line(ROAD_BOTTOM, -20, 1620, 8, -4)) +
            " " +
            smooth(line(ROAD_BOTTOM, 1620, -20, 8, 22), true) +
            " Z",
          {
            fill: K.snow,
            stroke: K.blue,
            "stroke-width": 6,
            "stroke-opacity": 0.85,
            "stroke-linejoin": "round",
          },
        ),
      ]),
    );
  }
  return kids;
}

function woodsFar(): string[] {
  return [
    path(
      "M-20 640 C200 560 420 600 620 570 C820 540 1000 590 1200 560 C1380 534 1500 570 1620 556 L1620 720 L-20 720 Z",
      { fill: K.blue, "fill-opacity": 0.3 },
    ),
    farPines(11, 640, 34, 90, 170, K.blue, 0.55),
    farPines(12, 696, 26, 130, 220, K.blue, 0.9),
  ];
}

const PINE: PineOpts = { fill: K.green, line: K.greenS, snow: true };
function woodsMid(seed: number, gap: [number, number] = [470, 1130]): string[] {
  return [
    g({ id: "pines_back" }, pineRow(seed, [[gap[0] + 90, gap[1] - 70]], 712, 150, 220, 4, PINE)),
    g({ id: "pines_left" }, pineRow(seed + 1, [[-60, gap[0]]], 748, 330, 470, 4, PINE)),
    g({ id: "pines_right" }, pineRow(seed + 2, [[gap[1], 1660]], 748, 330, 470, 4, PINE)),
  ];
}

/** Dry grass and twigs poking out of the snow. */
function tufts(seed: number, spots: Pt[], colour: string = K.fireS): string {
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

function woodsNear(seed = 5): string[] {
  return [
    path(
      "M-20 1200 L-20 1020 C140 990 300 1040 470 1060 C640 1080 900 1072 1100 1058 C1300 1044 1460 1000 1620 1014 L1620 1200 Z",
      {
        fill: K.snow,
        stroke: K.blue,
        "stroke-width": 6,
        "stroke-opacity": 0.55,
        "stroke-linejoin": "round",
      },
    ),
    path("M120 1110 C300 1090 420 1120 600 1130 M1000 1124 C1200 1108 1340 1092 1500 1104", {
      fill: "none",
      stroke: K.blue,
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
    pine(-40, 1190, 780, 24, { ...PINE, width: 0.6 }),
    pine(1650, 1190, 800, -26, { ...PINE, width: 0.6 }),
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
      { fill: K.deep, stroke: K.deepS, "stroke-width": 5 },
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
      { fill: K.snow, stroke: K.blue, "stroke-width": 5, "stroke-linejoin": "round" },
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
        stroke: K.blue,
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
      { fill: "none", stroke: K.snow, "stroke-width": 8, "stroke-linecap": "round" },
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
      stroke: K.fireS,
      "stroke-width": 15,
      "stroke-linecap": "round",
    }),
    path(D(...spokes), {
      fill: "none",
      stroke: K.fire,
      "stroke-width": 7,
      "stroke-linecap": "round",
    }),
    circle(cx, cy, r * 0.92, { fill: "none", stroke: K.brickS, "stroke-width": 26 }),
    circle(cx, cy, r * 0.92, { fill: "none", stroke: K.brick, "stroke-width": 15 }),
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
      { fill: "none", stroke: K.snow, "stroke-width": 6, "stroke-linecap": "round" },
    ),
    circle(cx, cy, r * 0.22, { fill: K.warm, stroke: K.warmS, "stroke-width": 5 }),
    circle(cx, cy, r * 0.08, { fill: K.deep }),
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
      stroke: K.deepS,
      "stroke-width": 22,
      "stroke-linecap": "round",
    }),
    // the box: bendy planks
    path(
      "M560 640 C640 632 960 630 1040 636 C1046 668 1046 700 1040 734 C940 742 650 744 566 736 C556 704 556 670 560 640 Z",
      { fill: K.fire, stroke: K.fireS, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M562 670 C700 664 900 662 1044 668 M562 702 C700 698 900 696 1044 700", {
      fill: "none",
      stroke: K.fireS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path("M560 634 C640 624 960 622 1046 628 L1048 646 C960 640 640 642 558 652 Z", {
      fill: K.fireS,
    }),
    // corner posts and the front lantern post with its hook
    rect(550, 606, 24, 140, { fill: K.fireS, stroke: K.deepS, "stroke-width": 5, rx: 7 }),
    rect(1028, 548, 24, 196, { fill: K.fireS, stroke: K.deepS, "stroke-width": 5, rx: 7 }),
    path(D("M", 1046, 562, "C", 1060, 560, hx + 10, hy - 12, hx, hy), {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 7,
      "stroke-linecap": "round",
    }),
  ].join("\n");
  const wheels = [wheel(bx, by, br), wheel(fx, fy, fr)].join("\n");
  const shaft = "M1040 690 C1150 720 1250 790 1338 852";
  const shaft2 = "M1030 714 C1130 744 1220 806 1296 862";
  const shafts = [
    path(shaft, { fill: "none", stroke: K.fireS, "stroke-width": 24, "stroke-linecap": "round" }),
    path(shaft, { fill: "none", stroke: K.fire, "stroke-width": 13, "stroke-linecap": "round" }),
    path(shaft2, { fill: "none", stroke: K.fireS, "stroke-width": 24, "stroke-linecap": "round" }),
    path(shaft2, { fill: "none", stroke: K.fire, "stroke-width": 13, "stroke-linecap": "round" }),
    circle(1250, 794, 9, { fill: K.warm, stroke: K.warmS, "stroke-width": 4 }),
    circle(1212, 806, 9, { fill: K.warm, stroke: K.warmS, "stroke-width": 4 }),
  ].join("\n");
  // The trunk sits at the front of the bed, strapped down and shut; the tag is blank.
  const trunk = [
    path("M886 568 C886 556 902 542 944 540 C988 538 1008 552 1010 566 L1012 642 L884 644 Z", {
      fill: K.blue,
      stroke: K.blueS,
      "stroke-width": 7,
      "stroke-linejoin": "round",
    }),
    path("M886 578 C922 574 974 574 1010 578", {
      fill: "none",
      stroke: K.blueS,
      "stroke-width": 6,
    }),
    path("M906 546 C906 590 908 620 908 646 M990 544 C990 590 990 620 990 646", {
      fill: "none",
      stroke: K.fireS,
      "stroke-width": 10,
    }),
    rect(940, 574, 16, 20, { fill: K.warm, stroke: K.warmS, "stroke-width": 4, rx: 3 }),
    path("M884 628 L898 642 M1012 628 L998 642", {
      fill: "none",
      stroke: K.warm,
      "stroke-width": 8,
      "stroke-linecap": "round",
    }),
    path("M936 541 C936 530 960 530 960 541", { fill: "none", stroke: K.deep, "stroke-width": 6 }),
    g({ id: "tag" }, [
      path("M956 596 C960 606 962 610 966 614", {
        fill: "none",
        stroke: K.fireS,
        "stroke-width": 3,
      }),
      path("M962 610 L990 604 L996 628 L968 634 Z", {
        fill: K.snow,
        stroke: K.snowS,
        "stroke-width": 4,
        "stroke-linejoin": "round",
      }),
      circle(968, 616, 3, { fill: K.snowS }),
    ]),
  ].join("\n");
  const lantern = [
    circle(hx, hy + 8, 8, { fill: "none", stroke: K.deep, "stroke-width": 5 }),
    path(D("M", hx - 20, hy + 34, "C", hx - 18, hy + 18, hx + 18, hy + 18, hx + 20, hy + 34, "Z"), {
      fill: K.deep,
      stroke: K.deepS,
      "stroke-width": 5,
      "stroke-linejoin": "round",
    }),
    rect(hx - 17, hy + 34, 34, 46, { fill: K.blue, stroke: K.deepS, "stroke-width": 5, rx: 6 }),
    path(D("M", hx - 7, hy + 42, "L", hx - 7, hy + 70), {
      fill: "none",
      stroke: K.snow,
      "stroke-width": 5,
      "stroke-linecap": "round",
      "stroke-opacity": 0.8,
    }),
    path(D("M", hx, hy + 34, "L", hx, hy + 80), {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 4,
    }),
    rect(hx - 22, hy + 78, 44, 12, { fill: K.deep, stroke: K.deepS, "stroke-width": 5, rx: 4 }),
  ].join("\n");
  return { cart_body: body, wheels, shafts, trunk, lantern };
}

/** The tarp roped over the load (cart frame, upright). */
function tarpUpright(): string {
  return [
    path(
      "M566 640 C556 560 600 498 680 478 C770 456 850 466 892 500 C928 530 936 586 934 640 C840 648 660 650 566 640 Z",
      { fill: K.green, stroke: K.greenS, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M680 486 C700 540 704 600 696 646 M800 466 C810 530 812 590 806 648", {
      fill: "none",
      stroke: K.greenS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path(
      "M600 524 C650 484 740 462 820 466 C860 468 890 484 904 512 C870 500 830 494 790 498 C720 504 670 500 600 524 Z",
      { fill: K.snow, stroke: K.blue, "stroke-width": 3, "stroke-opacity": 0.6 },
    ),
  ].join("\n");
}
const ROPE_OVER =
  "M628 642 C636 580 664 520 706 486 M876 644 C892 590 896 530 880 494 M706 486 C760 516 830 520 880 494";
function ropeOver(): string {
  return [
    path(ROPE_OVER, {
      fill: "none",
      stroke: K.fireS,
      "stroke-width": 10,
      "stroke-linecap": "round",
    }),
    path(ROPE_OVER, {
      fill: "none",
      stroke: K.snowS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
  ].join("\n");
}
function ropeEnds(d: string): string {
  return [
    path(d, { fill: "none", stroke: K.fireS, "stroke-width": 9, "stroke-linecap": "round" }),
    path(d, { fill: "none", stroke: K.snowS, "stroke-width": 4, "stroke-linecap": "round" }),
  ].join("\n");
}
// loose trace ends tied to the shaft tips (upright: coiled on the snow)
const ROPE_ENDS_UPRIGHT =
  "M1336 852 C1360 870 1390 866 1396 852 C1402 838 1380 830 1372 846 M1294 862 C1300 884 1330 892 1346 884";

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
  'Board 1600 x 1200, fit "cover"; focal content in the centred 540 x 720 core\n(x 530 to 1070, y 240 to 960). Characters stand with their feet at about y 800.\nScenery only: no person, no dog. Made in-house by the AI team; generated by\ntools/art/places.ts (edit there and re-run).';
const veil = (id: string, top: number, bottom: number, colour: string = K.blue): string =>
  linear(id, 0, 0, 0, 1200, [
    [0, colour, top],
    [1, colour, bottom],
  ]);

function woodRoad(): string {
  return svgDoc(
    "wood_road: the narrow road through snowy pines at blue dusk, with a snow hump on the road where\na rock waits under the snow. No cart, no horse, no wolf (the cart is props/cart.svg, placed by\n#66). Don't Give Up, issue #65. " +
      BOARD,
    [
      skyDefs("dusk"),
      radial("dusk_glow", 800, 690, 640, [
        [0, K.warm, 0.35],
        [0.45, K.fire, 0.1],
        [1, K.fire, 0],
      ]),
      veil("evening_veil", 0.12, 0.4),
    ],
    [
      skyLayer([
        circle(250, 110, 3, { fill: K.snow }),
        circle(430, 64, 2.5, { fill: K.snow }),
        circle(1180, 84, 3, { fill: K.snow }),
        circle(1390, 150, 2.5, { fill: K.snow }),
      ]),
      layer("ground", [...woodsGround(true), rock(ROCK.x, ROCK.y, ROCK.w, ROCK.h)]),
      layer("far", woodsFar()),
      layer("mid", woodsMid(21)),
      layer("near", woodsNear()),
      layer("light", [
        rect(0, 0, 1600, 1200, { fill: "url(#dusk_glow)" }),
        rect(0, 0, 1600, 1200, { fill: "url(#evening_veil)" }),
      ]),
    ],
  );
}

function cartSvg(): string {
  const doc = svgDoc(
    "cart: the family's cart, upright, at scene scale on the shared 1600 x 1200 board (wheels on the\nroad at y 868), so #66 places it over wood_road without scaling. Named groups: cart_body, wheels,\nshafts, tarp, rope, lantern (unlit: cold glass, no light shape), trunk with a blank tag. The inner\nmarkup of cart_body, wheels, shafts, trunk and lantern is byte-identical in cart_camp.svg.\nDon't Give Up, issue #65. Made in-house by the AI team; generated by tools/art/places.ts.",
    [],
    [
      cartGroup({
        tarp: tarpUpright(),
        rope: [ropeOver(), ropeEnds(ROPE_ENDS_UPRIGHT)].join("\n"),
      }),
    ],
  );
  return fillTokens(doc);
}

/** cart_camp: the cart tipped back, its front wheel up on the hump, the shafts in the air. */
const TIP = { angle: -16, px: 650, py: 880, dx: 50 };
const TIP_T = "translate(" + TIP.dx + " 0) rotate(" + TIP.angle + " " + TIP.px + " " + TIP.py + ")";
const UNTIP_T =
  "rotate(" + -TIP.angle + " " + TIP.px + " " + TIP.py + ") translate(" + -TIP.dx + " 0)";

function cartCamp(): string {
  const [hx, hy] = CART.hook;
  const leanTo = [
    // the sheltered space under the lean-to
    path(
      "M380 902 C420 820 470 720 520 640 L560 650 C560 740 570 830 600 892 C520 904 450 906 380 902 Z",
      { fill: K.deep, "fill-opacity": 0.8 },
    ),
    path("M420 904 C470 890 540 892 600 892", {
      fill: "none",
      stroke: K.blue,
      "stroke-width": 6,
      "stroke-opacity": 0.5,
      "stroke-linecap": "round",
    }),
    // the loose side of the tarp, sagging from the load down to the snow
    path(
      "M566 548 C520 560 470 640 420 760 C400 810 380 860 360 900 C380 912 420 914 452 910 C474 830 506 730 560 650 Z",
      { fill: K.green, stroke: K.greenS, "stroke-width": 8, "stroke-linejoin": "round" },
    ),
    path("M520 600 C480 680 430 790 396 904 M548 616 C510 700 470 800 430 910", {
      fill: "none",
      stroke: K.greenS,
      "stroke-width": 5,
      "stroke-linecap": "round",
    }),
    path("M560 552 C520 566 480 630 446 700 C486 646 520 600 562 572 Z", { fill: K.snow }),
    circle(372, 904, 7, { fill: K.fireS, stroke: K.deepS, "stroke-width": 3 }),
  ].join("\n");
  const tarp = [tarpUpright(), g({ transform: UNTIP_T }, [leanTo])].join("\n");
  // shaft tips after the tip: about (1353, 663) and (1316, 684); the loose trace ends hang from them
  const ends =
    "M1352 664 C1362 720 1344 780 1362 840 C1372 872 1400 870 1404 852 M1316 686 C1318 740 1300 800 1318 860 C1326 884 1306 892 1296 880";
  const rope = [ropeOver(), g({ transform: UNTIP_T }, [ropeEnds(ends)])].join("\n");
  const doc = svgDoc(
    "cart_camp: the cart tipped on the road of wood_road (its front wheel up on the snow hump), the\ntarp still roped over the load and sagging into a lean-to, the trunk strapped on and shut, the\nlantern unlit on its hook, empty shafts with loose (not cut) rope ends. Fixes no hour: flat\novercast winter light, no sun, moon, stars or sunset (the text carries dusk, night and day; #18\ntints it). The cart parts are those of props/cart.svg. Don't Give Up, issue #65. " +
      BOARD,
    [skyDefs("overcast"), veil("overcast_veil", 0.1, 0.16)],
    [
      skyLayer(),
      layer("ground", [...woodsGround(true), rock(ROCK.x, ROCK.y, ROCK.w, ROCK.h)]),
      layer("far", woodsFar()),
      layer("mid", [
        ...woodsMid(21),
        shadow(820, 896, 360, 30, 0.3),
        cartGroup({
          transform: TIP_T,
          lantern: "rotate(" + -TIP.angle + " " + hx + " " + hy + ")",
          tarp,
          rope,
        }),
        g({ id: "drifts" }, [drift(600, 800, 900, 56), drift(1000, 1080, 872, 22)]),
      ]),
      layer("near", woodsNear()),
      layer("light", [rect(0, 0, 1600, 1200, { fill: "url(#overcast_veil)" })]),
    ],
  );
  return fillTokens(doc);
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

/** A long shadow on the snow from a base point, falling to the front right, away from the pale light. */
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

/** The carved lark over the door: incised lines on a pale, weathered board. */
function lark(cx: number, cy: number): string {
  const p = (x: number, y: number): string => num(cx + x) + " " + num(cy + y);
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
  return g({ id: "lark" }, [
    path("M" + p(-84, -50) + " L" + p(84, -46) + " L" + p(82, 40) + " L" + p(-82, 42) + " Z", {
      fill: B.fog,
      stroke: B.deadS,
      "stroke-width": 7,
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
        "stroke-width": 3,
        "stroke-opacity": 0.7,
        "stroke-linecap": "round",
      },
    ),
    path(body, {
      fill: B.wood,
      "fill-opacity": 0.55,
      stroke: B.deadS,
      "stroke-width": 5,
      "stroke-linejoin": "round",
    }),
    path(wing + " " + crest + " " + tail + " " + legs, {
      fill: "none",
      stroke: B.deadS,
      "stroke-width": 5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    circle(cx + 28, cy - 13, 3, { fill: B.deadS }),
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
        "stroke-width": 2,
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
      "M650 484 L650 444 M700 484 L700 402 M750 484 L750 362 M800 484 L800 330 M850 484 L850 362 M900 484 L900 402 M950 484 L950 444",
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
      "M546 498 C606 448 704 382 800 292 C896 382 994 448 1054 498 C1048 518 1030 518 1026 506 C1016 522 998 520 994 508 C956 474 880 410 800 338 C720 410 644 474 606 508 C600 522 580 520 574 508 C566 520 546 514 546 498 Z",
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
      "M908 358 L952 358 M908 382 L952 382 M908 406 L952 406 M930 336 L930 358 M920 358 L920 382 M940 382 L940 406",
      {
        fill: "none",
        stroke: B.stormS,
        "stroke-width": 3,
      },
    ),
    path("M900 340 C910 320 950 320 960 340 Z", { fill: B.ash, stroke: B.ashS, "stroke-width": 3 }),
    emptyWindow("window_left", 628, 566, 74, 84, true),
    emptyWindow("window_right", 898, 566, 74, 84, false),
    g({ id: "door" }, [
      rect(744, 554, 112, 184, { fill: B.dead, stroke: B.deadS, "stroke-width": 6, rx: 8 }),
      rect(756, 566, 88, 172, { fill: B.wood, stroke: B.deadS, "stroke-width": 5, rx: 6 }),
      // what is left of the old red paint, faded and peeling (the one accent of the place)
      path(
        "M760 572 L840 572 L840 618 C826 626 830 640 818 646 C806 652 812 668 796 672 C784 676 790 694 776 700 C768 704 766 716 760 722 Z",
        {
          fill: B.rust,
          stroke: B.rustS,
          "stroke-width": 3,
          "stroke-linejoin": "round",
        },
      ),
      path("M778 572 L778 736 M800 572 L800 736 M822 572 L822 736", {
        fill: "none",
        stroke: B.woodS,
        "stroke-width": 4,
      }),
      path("M756 600 L812 600 M756 704 L812 704", {
        fill: "none",
        stroke: B.deep,
        "stroke-width": 9,
        "stroke-linecap": "round",
      }),
      circle(830, 654, 7, { fill: B.storm, stroke: B.stormS, "stroke-width": 3 }),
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
    lark(800, 512),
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
  const pathTop = 752;
  const FOG = [
    fogBand("fog_far_fill", 33, 640, 110, 0.75),
    fogBand("fog_back_fill", 34, 566, 130, 0.6),
    fogBand("fog_ground_fill", 35, 770, 90, 0.5),
    fogBand("fog_low_fill", 36, 1130, 200, 0.55, B.fog),
  ] as const;
  return svgDoc(
    "wood_path: the path through the pines ends at the old hunting lodge, with a lark carved over the\ndoor (agrees with the faded map in cabin.svg). Bleak base (#65, ADR 0006): cold fog, bare dead\ntrees among the pines, empty dark windows, a cold chimney, long shadows on the snow; the faded\ndoor paint is the one accent. Fixes no hour: no sun, moon or sunset. The world light and the\ndetails of #75 and #76 go on top. Don't Give Up, issue #65. " +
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
          "M0 672 C320 658 560 690 800 680 C1060 670 1320 654 1600 672 L1600 720 C1300 700 1060 720 800 730 C540 740 300 712 0 730 Z",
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
              " C900 820 1000 900 1080 1000 C1160 1100 1180 1160 1200 1210 L440 1210 C470 1120 560 1040 640 960 C700 900 740 820 760 " +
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
            "M792 790 l-8 6 M812 812 l8 6 M786 850 l-10 7 M820 878 l10 7 M776 930 l-12 8 M830 968 l12 8 M764 1030 l-14 9 M846 1080 l14 9",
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
          "M-20 610 C200 540 420 580 620 550 C820 520 1000 570 1200 540 C1380 514 1500 550 1620 536 L1620 700 L-20 700 Z",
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
          "M-20 1200 L-20 1040 C120 1010 260 1060 400 1100 C440 1140 450 1180 452 1210 Z M1620 1200 L1620 1030 C1480 1004 1340 1050 1200 1100 C1170 1140 1180 1180 1190 1210 Z",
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
            "M560 1000 C640 990 700 1000 760 994 M880 1010 C960 1000 1030 1012 1100 1004 M300 960 C360 952 410 960 460 956",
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
      g({ id: "details" }, []),
    ],
  );
}

// ---- wood_clearing: rose hips and the old stump with the hazelnut store, no squirrel

function roseHips(): string {
  const stems =
    "M650 712 C640 640 600 590 570 540 M652 712 C660 630 690 580 690 510 M648 712 C620 670 580 650 548 630 M654 712 C680 670 720 640 752 610 M650 712 C646 650 640 590 632 520 M690 560 C706 548 724 540 736 524 M598 600 C584 590 574 574 572 560";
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
        ellipse(cx, cy, 12, 15, { fill: K.brick, stroke: K.brickS, "stroke-width": 4 }),
        ellipse(cx - 4, cy - 5, 3.5, 5, { fill: K.warm }),
        path(D("M", cx - 5, cy + 14, "L", cx, cy + 20, "L", cx + 5, cy + 14), {
          fill: "none",
          stroke: K.deep,
          "stroke-width": 3,
          "stroke-linecap": "round",
        }),
      ]),
    );
  }
  return g({ id: "rose_hips" }, [
    shadow(650, 716, 110, 14, 0.3),
    path(stems, { fill: "none", stroke: K.deepS, "stroke-width": 11, "stroke-linecap": "round" }),
    path(stems, { fill: "none", stroke: K.fireS, "stroke-width": 6, "stroke-linecap": "round" }),
    path(
      "M560 548 C570 538 582 540 586 548 Z M680 516 C690 504 704 506 706 516 Z M740 616 C750 606 762 608 764 616 Z M618 528 C628 518 640 520 644 528 Z",
      { fill: K.snow, stroke: K.blue, "stroke-width": 2 },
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
          { fill: K.fireS, stroke: K.deepS, "stroke-width": 4 },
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
          { fill: K.snowS },
        ),
        ellipse(x - 5, y + 5, 4, 5, { fill: K.fire }),
      ]),
    );
  }
  return g({}, [
    g({ id: "stump" }, [
      shadow(900, 760, 150, 18, 0.32),
      path(
        "M800 750 C820 740 826 700 824 640 L976 640 C974 700 980 740 1004 752 C970 760 950 750 936 760 C900 770 860 760 838 762 C824 760 812 758 800 750 Z",
        { fill: K.fireS, stroke: K.deepS, "stroke-width": 6, "stroke-linejoin": "round" },
      ),
      path(
        "M846 650 C842 690 846 720 850 750 M880 652 C878 700 882 730 884 758 M920 652 C922 700 918 730 922 760 M954 650 C956 690 960 720 966 752",
        { fill: "none", stroke: K.fire, "stroke-width": 6, "stroke-linecap": "round" },
      ),
      ellipse(900, 640, 78, 22, { fill: K.snowS, stroke: K.fireS, "stroke-width": 6 }),
      ellipse(900, 640, 52, 14, { fill: "none", stroke: K.fireS, "stroke-width": 3 }),
      ellipse(900, 640, 26, 7, { fill: "none", stroke: K.fireS, "stroke-width": 3 }),
      path(
        "M826 636 C844 616 880 612 900 618 C930 612 962 616 976 634 C950 628 930 634 910 630 C880 636 850 628 826 636 Z",
        { fill: K.snow, stroke: K.blue, "stroke-width": 3 },
      ),
      // the hollow under the roots where the store is
      path("M856 760 C856 720 944 718 946 760 Z", {
        fill: K.deep,
        stroke: K.deepS,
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
    stroke: K.blue,
    "stroke-width": 9,
    "stroke-opacity": 0.5,
    "stroke-linecap": "round",
  });
}

function woodClearing(): string {
  return svgDoc(
    "wood_clearing: a crisp, bright winter clearing; rose hips red against the snow and an old stump\nwith the hazelnut store under its roots. No squirrel (small tracks only). Don't Give Up, issue #65. " +
      BOARD,
    [
      skyDefs("day"),
      radial("sun_glow", 1300, 80, 900, [
        [0, K.warm, 0.45],
        [0.5, K.warm, 0.12],
        [1, K.warm, 0],
      ]),
    ],
    [
      skyLayer([], 660),
      layer("ground", [
        path("M0 600 C300 580 520 620 800 610 C1080 600 1300 580 1600 600 L1600 1200 L0 1200 Z", {
          fill: K.snow,
        }),
        path(
          "M0 610 C320 596 560 630 800 620 C1060 610 1320 594 1600 612 L1600 650 C1300 640 1060 660 800 664 C540 668 300 646 0 660 Z",
          { fill: K.blue, "fill-opacity": 0.2 },
        ),
        path("M200 860 C380 830 520 840 640 870 M960 900 C1120 870 1260 880 1420 860", {
          fill: "none",
          stroke: K.blue,
          "stroke-width": 12,
          "stroke-opacity": 0.18,
          "stroke-linecap": "round",
        }),
        tracks(),
      ]),
      layer("far", [
        path(
          "M-20 560 C200 500 420 540 620 510 C820 480 1000 530 1200 500 C1380 474 1500 510 1620 496 L1620 640 L-20 640 Z",
          { fill: K.blue, "fill-opacity": 0.28 },
        ),
        farPines(51, 580, 34, 80, 160, K.blue, 0.55),
        farPines(52, 624, 26, 120, 200, K.blue, 0.85),
      ]),
      layer("mid", [
        g({ id: "pines_left" }, pineRow(61, [[-60, 470]], 700, 360, 500, 4, PINE)),
        g({ id: "pines_right" }, pineRow(62, [[1140, 1660]], 700, 360, 500, 4, PINE)),
        roseHips(),
        stumpAndNuts(),
      ]),
      layer("near", [
        path(
          "M-20 1200 L-20 1040 C160 1010 320 1060 480 1080 C680 1100 920 1096 1120 1076 C1300 1058 1460 1016 1620 1030 L1620 1200 Z",
          {
            fill: K.snow,
            stroke: K.blue,
            "stroke-width": 6,
            "stroke-opacity": 0.5,
            "stroke-linejoin": "round",
          },
        ),
        tufts(9, [
          [220, 1060],
          [380, 1074],
          [1220, 1066],
          [1400, 1040],
        ]),
        pine(-50, 1200, 780, 26, { ...PINE, width: 0.6 }),
        pine(1650, 1200, 800, -26, { ...PINE, width: 0.6 }),
      ]),
      layer("light", [rect(0, 0, 1600, 1200, { fill: "url(#sun_glow)" })]),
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
    ellipse(cx, cy + 30, 120, 14, { fill: K.fireS, "fill-opacity": 0.4 }),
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
      { fill: K.brick, stroke: K.brickS, "stroke-width": 6, "stroke-linejoin": "round" },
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
      { fill: K.snow, stroke: K.snowS, "stroke-width": 5, "stroke-linejoin": "round" },
    ),
    path(D("M", cx, cy - 36, "L", cx, cy + 30), {
      fill: "none",
      stroke: K.snowS,
      "stroke-width": 5,
    }),
    // faded, illegible scribble only: no letters, no signature
    path(scrib(cx - 92) + " " + scrib(cx + 18), {
      fill: "none",
      stroke: K.snowS,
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
      { fill: K.warm, stroke: K.warmS, "stroke-width": 3 },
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
        fill: r() > 0.4 ? K.snow : K.warm,
        "fill-opacity": num(0.45 + r() * 0.5),
      }),
    );
  }
  return svgDoc(
    "cabin_loft: the loft under the lodge roof (# pov: lili). A stripe of light comes in through a\ncrack in the gable shutter, with dust in it, and the old guest book lies in the stripe as the\nfocal point; it shows no legible writing. The roof hole is not visible from here, so the picture\nholds before and after the roof is patched. Layers: sky is what shows through the gable gap,\nground is the loft floor, light is the stripe. Don't Give Up, issue #65. " +
      BOARD,
    [
      linear("gap_sky", 0, GAP.y, 0, GAP.y + GAP.h, [
        [0, K.blue],
        [1, K.snow],
      ]),
      linear("stripe_fill", GAP.x, GAP.y, 980, 860, [
        [0, K.warm, 0.75],
        [0.5, K.warm, 0.45],
        [1, K.warm, 0.3],
      ]),
      radial("floor_pool", 950, 846, 220, [
        [0, K.warm, 0.55],
        [1, K.warm, 0],
      ]),
      radial("loft_glow", 820, 560, 820, [
        [0, K.warm, 0.35],
        [0.6, K.warm, 0.1],
        [1, K.warm, 0],
      ]),
      linear("roof_dark", 0, 0, 0, 800, [
        [0, K.deep, 0.38],
        [1, K.deep, 0.04],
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
          { fill: K.green },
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
          { fill: K.snow },
        ),
      ]),
      layer("ground", [
        path("M-20 1210 L-20 760 L1620 760 L1620 1210 Z", { fill: K.snowS }),
        path("M-20 760 L1620 760", { fill: "none", stroke: K.fireS, "stroke-width": 8 }),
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
          { fill: "none", stroke: K.fireS, "stroke-width": 5 },
        ),
        path("M-20 840 L1620 840 M-20 960 L1620 960 M-20 1120 L1620 1120", {
          fill: "none",
          stroke: K.fireS,
          "stroke-width": 3,
          "stroke-opacity": 0.5,
        }),
      ]),
      layer("far", [
        // roof slopes seen from below, and the back gable wall with the gap
        path(
          "M-20 -20 L1620 -20 L1620 780 L1450 780 L1450 470 L800 120 L150 470 L150 780 L-20 780 Z",
          { fill: K.fire },
        ),
        planks(-20, 1620, 70, -20, 780, K.fireS, 5),
        path(
          "M-20 -20 L1620 -20 L1620 780 L1450 780 L1450 470 L800 120 L150 470 L150 780 L-20 780 Z",
          { fill: "url(#roof_dark)" },
        ),
        path(wall + " " + hole, {
          fill: K.fire,
          "fill-rule": "evenodd",
          stroke: K.fireS,
          "stroke-width": 8,
          "stroke-linejoin": "round",
        }),
        planks(214, 1400, 82, 130, 780, K.fireS, 4),
        path(hole, { fill: "none", stroke: K.fireS, "stroke-width": 14 }),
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
          { fill: K.fireS, stroke: K.deepS, "stroke-width": 5, "stroke-linejoin": "round" },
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
          { fill: "none", stroke: K.deep, "stroke-width": 6, "stroke-linecap": "round" },
        ),
        // rafters and the ridge
        path("M800 110 L-20 560 M800 110 L1620 560 M150 470 L150 780 M1450 470 L1450 780", {
          fill: "none",
          stroke: K.fireS,
          "stroke-width": 34,
          "stroke-linecap": "round",
        }),
        path("M800 110 L-20 560 M800 110 L1620 560", {
          fill: "none",
          stroke: K.fire,
          "stroke-width": 12,
          "stroke-linecap": "round",
        }),
        // snowshoes on the wall (left), an old coat peg rail (right)
        g({ id: "snowshoes" }, [
          ellipse(330, 560, 36, 80, {
            fill: "none",
            stroke: K.fireS,
            "stroke-width": 10,
            transform: "rotate(-10 330 560)",
          }),
          path("M300 520 L360 600 M360 520 L300 600 M296 560 L366 560", {
            fill: "none",
            stroke: K.snowS,
            "stroke-width": 4,
          }),
          ellipse(410, 570, 36, 80, {
            fill: "none",
            stroke: K.fireS,
            "stroke-width": 10,
            transform: "rotate(8 410 570)",
          }),
          path("M380 530 L440 610 M440 530 L380 610 M376 570 L446 570", {
            fill: "none",
            stroke: K.snowS,
            "stroke-width": 4,
          }),
        ]),
        rect(1180, 520, 180, 16, { fill: K.fireS, stroke: K.deepS, "stroke-width": 4, rx: 6 }),
        path("M1210 536 L1210 556 M1270 536 L1270 556 M1330 536 L1330 556", {
          fill: "none",
          stroke: K.deep,
          "stroke-width": 8,
          "stroke-linecap": "round",
        }),
        path("M1150 210 C1190 250 1230 260 1270 250 M1180 240 L1200 290 M1220 256 L1236 300", {
          fill: "none",
          stroke: K.snow,
          "stroke-width": 2,
          "stroke-opacity": 0.6,
        }),
      ]),
      layer("mid", [
        g({ id: "chest" }, [
          shadow(360, 790, 160, 14, 0.25),
          path("M220 690 C220 660 250 640 360 640 C470 640 500 660 500 690 L500 786 L220 786 Z", {
            fill: K.green,
            stroke: K.greenS,
            "stroke-width": 7,
            "stroke-linejoin": "round",
          }),
          path("M220 700 L500 700 M300 642 L300 786 M420 642 L420 786", {
            fill: "none",
            stroke: K.greenS,
            "stroke-width": 7,
          }),
          rect(348, 700, 24, 28, { fill: K.warm, stroke: K.warmS, "stroke-width": 4, rx: 3 }),
          path("M240 650 C300 636 420 636 480 650", {
            fill: "none",
            stroke: K.snow,
            "stroke-width": 4,
            "stroke-opacity": 0.6,
          }),
        ]),
        g({ id: "crates" }, [
          shadow(1300, 794, 190, 14, 0.25),
          rect(1140, 640, 170, 150, { fill: K.fire, stroke: K.fireS, "stroke-width": 7 }),
          path("M1140 690 L1310 690 M1140 740 L1310 740 M1150 650 L1300 780", {
            fill: "none",
            stroke: K.fireS,
            "stroke-width": 6,
          }),
          rect(1300, 690, 130, 100, { fill: K.fire, stroke: K.fireS, "stroke-width": 7 }),
          path("M1300 740 L1430 740 M1310 700 L1420 780", {
            fill: "none",
            stroke: K.fireS,
            "stroke-width": 6,
          }),
          path("M1180 640 C1176 600 1210 590 1230 604 C1250 590 1280 600 1272 640 Z", {
            fill: K.blue,
            stroke: K.blueS,
            "stroke-width": 5,
          }),
        ]),
        guestBook(950, 820),
      ]),
      layer("near", [
        path("M-20 -20 L240 -20 L-20 140 Z M1620 -20 L1360 -20 L1620 140 Z", {
          fill: K.fireS,
          stroke: K.deepS,
          "stroke-width": 6,
        }),
        rect(40, -20, 64, 1240, { fill: K.fireS, stroke: K.deepS, "stroke-width": 7 }),
        path("M64 -20 L64 1220", { fill: "none", stroke: K.fire, "stroke-width": 10 }),
        rect(1496, -20, 64, 1240, { fill: K.fireS, stroke: K.deepS, "stroke-width": 7 }),
        path("M1520 -20 L1520 1220", { fill: "none", stroke: K.fire, "stroke-width": 10 }),
        path("M-20 1140 L1620 1140 L1620 1220 L-20 1220 Z", {
          fill: K.fireS,
          stroke: K.deepS,
          "stroke-width": 7,
        }),
      ]),
      layer("light", [
        rect(0, 0, 1600, 1200, { fill: "url(#loft_glow)" }),
        path(stripe, { fill: "url(#stripe_fill)" }),
        ellipse(950, 846, 200, 46, { fill: "url(#floor_pool)" }),
        g({ id: "dust" }, motes),
      ]),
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
        { fill: K.nightS, stroke: K.deepS, "stroke-width": 5 },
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
        { fill: "none", stroke: K.deep, "stroke-width": 4 },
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
        { fill: K.snow },
      ),
    ]);
  const wins: string[] = [];
  for (const x of [600, 680, 880, 960]) wins.push(win(x, 400, 40, 66), win(x, 500, 40, 66));
  for (const x of [452, 1108]) wins.push(win(x, 470, 40, 60));
  return g({ id: "house" }, [
    // wings
    rect(420, 430, 140, 180, { fill: K.deep, stroke: K.deepS, "stroke-width": 6 }),
    rect(1040, 430, 140, 180, { fill: K.deep, stroke: K.deepS, "stroke-width": 6 }),
    path("M406 436 L490 380 L574 436 Z M1026 436 L1110 380 L1194 436 Z", {
      fill: K.night,
      stroke: K.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    // main block, roof, tower
    rect(560, 360, 480, 250, { fill: K.deep, stroke: K.deepS, "stroke-width": 6 }),
    path("M540 366 L800 220 L1060 366 Z", {
      fill: K.night,
      stroke: K.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    rect(470, 270, 70, 170, { fill: K.deep, stroke: K.deepS, "stroke-width": 6 }),
    path("M458 274 L505 170 L552 274 Z", {
      fill: K.night,
      stroke: K.deepS,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    }),
    rect(930, 236, 40, 70, { fill: K.deep, stroke: K.deepS, "stroke-width": 5 }),
    rect(640, 250, 36, 60, { fill: K.deep, stroke: K.deepS, "stroke-width": 5 }),
    // snow on the roofs
    path(
      "M540 366 L800 220 L1060 366 L1046 370 C1030 360 1020 372 1008 362 L800 246 L594 362 C580 372 568 360 556 372 Z",
      { fill: K.snow, "fill-opacity": 0.85 },
    ),
    path(
      "M458 274 L505 170 L552 274 L540 276 L505 200 L470 276 Z M406 436 L490 380 L574 436 L560 438 L490 394 L420 438 Z M1026 436 L1110 380 L1194 436 L1180 438 L1110 394 L1040 438 Z",
      { fill: K.snow, "fill-opacity": 0.85 },
    ),
    path("M926 236 L974 236 L972 228 L928 228 Z M636 250 L680 250 L678 242 L638 242 Z", {
      fill: K.snow,
    }),
    ...wins,
    win(492, 320, 26, 44),
    // the big front door, shut
    path("M760 610 L760 540 A40 40 0 0 1 840 540 L840 610 Z", {
      fill: K.nightS,
      stroke: K.deepS,
      "stroke-width": 5,
    }),
  ]);
}

function gate(): string {
  const bars: (string | number)[] = [];
  const tips: (string | number)[] = [];
  for (let x = 604; x <= 996; x += 28) {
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
      rect(x, 430, 80, 380, { fill: K.snowS, stroke: K.fireS, "stroke-width": 6 }),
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
        { fill: "none", stroke: K.fireS, "stroke-width": 4 },
      ),
      rect(x - 10, 416, 100, 22, { fill: K.snowS, stroke: K.fireS, "stroke-width": 6, rx: 4 }),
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
        { fill: K.snow, stroke: K.blue, "stroke-width": 3 },
      ),
    ]);
  return g({ id: "gate", transform: "translate(0 " + GATE_DY + ")" }, [
    shadow(800, 812, 330, 20, 0.3),
    // the two closed leaves
    path(D(...bars), {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 10,
      "stroke-linecap": "round",
    }),
    path(D(...tips), {
      fill: K.deep,
      stroke: K.deep,
      "stroke-width": 3,
      "stroke-linejoin": "round",
    }),
    path("M590 540 L1010 540 M590 760 L1010 760", {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 14,
      "stroke-linecap": "round",
    }),
    path("M594 532 L1006 532 M594 752 L1006 752", {
      fill: "none",
      stroke: K.snow,
      "stroke-width": 6,
      "stroke-linecap": "round",
    }),
    path(
      "M640 650 C640 610 700 610 700 650 C700 690 640 690 640 650 Z M900 650 C900 610 960 610 960 650 C960 690 900 690 900 650 Z",
      { fill: "none", stroke: K.deep, "stroke-width": 8 },
    ),
    // chain and padlock where the leaves meet: the gate is shut
    path("M786 620 C770 640 770 660 786 680 M814 620 C830 640 830 660 814 680", {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 8,
      "stroke-linecap": "round",
    }),
    path("M786 652 C786 636 814 636 814 652", { fill: "none", stroke: K.deep, "stroke-width": 6 }),
    rect(782, 650, 36, 32, { fill: K.deep, stroke: K.deepS, "stroke-width": 4, rx: 5 }),
    // the iron arch the name hangs in
    path(arch(SIGN.stroke / 2 + 14), {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 9,
      "stroke-linecap": "round",
    }),
    path(arch(-SIGN.cap - SIGN.stroke / 2 - 16), {
      fill: "none",
      stroke: K.deep,
      "stroke-width": 9,
      "stroke-linecap": "round",
    }),
    path(
      "M560 420 C540 380 560 330 596 340 C620 348 610 380 590 372 M1040 420 C1060 380 1040 330 1004 340 C980 348 990 380 1010 372",
      { fill: "none", stroke: K.deep, "stroke-width": 8, "stroke-linecap": "round" },
    ),
    path(
      "M560 420 L560 " +
        num(SIGN.baseline + SIGN.stroke / 2 + 14) +
        " M1040 420 L1040 " +
        num(SIGN.baseline + SIGN.stroke / 2 + 14),
      { fill: "none", stroke: K.deep, "stroke-width": 9 },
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
      stroke: K.snow,
      "stroke-width": SIGN.stroke + 10,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    path(d, {
      fill: "none",
      stroke: K.night,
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
        { fill: K.green, stroke: K.greenS, "stroke-width": 6, "stroke-linejoin": "round" },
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
        { fill: K.snow },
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
  return svgDoc(
    "manor_gate: dusk on the hill: the path climbs out of the trees to a closed iron gate with iron\nletters arched over it (the group sign; manor_gate.svg and manor_gate.hu.svg are identical except\nthat group), and the big dark house beyond with no lit window. Bushes by the path, no eyes in them.\nThe letters are paths, no font. Don't Give Up, issue #65. " +
      BOARD,
    [
      skyDefs("dusk"),
      radial("dusk_glow", 800, 620, 700, [
        [0, K.warm, 0.45],
        [0.45, K.fire, 0.12],
        [1, K.fire, 0],
      ]),
      veil("evening_veil", 0.06, 0.3),
    ],
    [
      skyLayer(
        [
          circle(220, 90, 3, { fill: K.snow }),
          circle(1320, 70, 3, { fill: K.snow }),
          circle(1460, 180, 2.5, { fill: K.snow }),
        ],
        700,
      ),
      layer("ground", [
        path(
          "M-20 760 C200 700 420 640 600 610 C700 596 900 596 1000 610 C1180 640 1400 700 1620 760 L1620 1210 L-20 1210 Z",
          { fill: K.snow },
        ),
        path(
          "M-20 780 C200 722 420 664 600 634 C700 620 900 620 1000 634 C1180 664 1400 722 1620 780 L1620 820 C1400 760 1180 704 1000 674 C900 660 700 660 600 674 C420 704 200 762 -20 820 Z",
          { fill: K.blue, "fill-opacity": 0.16 },
        ),
        g({ id: "path" }, [
          path(
            "M760 612 L840 612 C850 700 900 780 960 830 C1040 900 1120 1040 1160 1210 L440 1210 C480 1040 560 900 640 830 C700 780 750 700 760 612 Z",
            { fill: K.blue, "fill-opacity": 0.22 },
          ),
          path(
            "M760 612 C750 700 700 780 640 830 C560 900 480 1040 440 1210 M840 612 C850 700 900 780 960 830 C1040 900 1120 1040 1160 1210",
            { fill: "none", stroke: K.snow, "stroke-width": 12, "stroke-linecap": "round" },
          ),
        ]),
      ]),
      layer("far", [
        path(
          "M-20 600 C200 540 420 580 600 560 L600 700 L-20 700 Z M1000 560 C1180 580 1400 540 1620 600 L1620 700 L1000 700 Z",
          { fill: K.blue, "fill-opacity": 0.3 },
        ),
        farPines(71, 640, 16, 90, 170, K.blue, 0.6, -40, 560),
        farPines(72, 640, 16, 90, 170, K.blue, 0.6, 1040, 1640),
      ]),
      layer("mid", [
        // the house and the hill top sit 60 higher, the gate and its name 70 higher (further back)
        g({ id: "hill_top", transform: "translate(0 -60)" }, [
          manorHouse(),
          path(
            "M420 610 C560 596 700 590 800 590 C900 590 1040 596 1180 610 C1100 640 980 650 800 650 C620 650 500 640 420 610 Z",
            { fill: K.snow, stroke: K.blue, "stroke-width": 4, "stroke-opacity": 0.5 },
          ),
        ]),
        g({ id: "pines_left" }, pineRow(81, [[-80, 440]], 830, 360, 520, 4, PINE)),
        g({ id: "pines_right" }, pineRow(82, [[1160, 1680]], 830, 360, 520, 4, PINE)),
        gate(),
        sign(lang),
      ]),
      layer("near", [
        path(
          "M-20 1210 L-20 1060 C120 1040 260 1080 420 1130 L440 1210 Z M1620 1210 L1620 1060 C1480 1040 1340 1080 1180 1130 L1160 1210 Z",
          { fill: K.snow, stroke: K.blue, "stroke-width": 6, "stroke-opacity": 0.5 },
        ),
        bushes(),
      ]),
      layer("light", [
        rect(0, 0, 1600, 1200, { fill: "url(#dusk_glow)" }),
        rect(0, 0, 1600, 1200, { fill: "url(#evening_veil)" }),
      ]),
    ],
  );
}

// ---- default: a calm, neutral winter wood with no place name and nothing that marks a place

function defaultScene(): string {
  return svgDoc(
    "default: a calm, neutral winter wood, complete without a tint. It names no place and holds no\nfocal object of another place (no road hump, cart, door, lark, gate, sign, house or book). Shown\nfor a save without a scene id and for an unknown id (#18). Don't Give Up, issue #65. " +
      BOARD,
    [skyDefs("day"), veil("soft_veil", 0.06, 0.1, K.warm)],
    [
      skyLayer([], 720),
      layer("ground", [
        path("M0 680 C300 660 520 700 800 690 C1080 680 1300 660 1600 680 L1600 1200 L0 1200 Z", {
          fill: K.snow,
        }),
        path(
          "M0 690 C320 676 560 710 800 700 C1060 690 1320 674 1600 692 L1600 730 C1300 716 1060 736 800 744 C540 752 300 724 0 740 Z",
          { fill: K.blue, "fill-opacity": 0.2 },
        ),
        path("M300 900 C500 870 700 880 900 900 C1100 920 1260 900 1400 880", {
          fill: "none",
          stroke: K.blue,
          "stroke-width": 14,
          "stroke-opacity": 0.16,
          "stroke-linecap": "round",
        }),
        shadow(640, 860, 160, 16, 0.14),
        shadow(1000, 900, 180, 18, 0.14),
      ]),
      layer("far", woodsFar()),
      layer("mid", woodsMid(91, [440, 1160])),
      layer("near", woodsNear(13)),
      layer("light", [rect(0, 0, 1600, 1200, { fill: "url(#soft_veil)" })]),
    ],
  );
}

const OUT: Record<string, () => string> = {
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
    if (args.length && !args.some((o) => file.includes(o))) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, make(), "utf8");
    console.log("wrote " + file);
  }
}
