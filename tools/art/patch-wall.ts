// Generator for the close view of the patch minigame (#165): the hole in the lodge wall seen close,
// the cart tarp and the old sack over its mat of boughs and moss (flat, half lifted, full billow),
// the wind, the six nail spots with their marks, the nails, the hammer, the hit signs, the ends of
// the board strips and the three end pictures of both materials. Run from the repository root:
//   npx tsx tools/art/patch-wall.ts <out.svg>
// Draft for the owner's stills (#165 AC 18): nothing is written into src/ before the owner approved.
// Every group is a direct child of the root with its own data-box and its own defs, so the game can
// cut it out as one picture (docs/art-style.md, Minigame close views). Mira is not drawn here: she
// is src/assets/characters/mira.svg, placed by PATCH_LAYOUTS. Colours: the bleak set only.
// The end pictures are the cabin patch of #89, version C (patchDetails in tools/art/places.ts): the
// same outlines and boards, PATCH_SCALE times as large, with the surface of the material on top.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { darkerShade } from "./lib";
import { BLEAK_SET } from "./palette";

const bleak = (name: string): string => {
  const hex = BLEAK_SET[name];
  if (!hex) throw new Error("no such colour: " + name);
  return hex;
};
const shade = (name: string): string => darkerShade(bleak(name));
const B = {
  night: bleak("night_slate"),
  deep: bleak("deep_slate"),
  storm: bleak("storm_grey"),
  stormS: shade("storm_grey"),
  mist: bleak("mist_blue"),
  mistS: shade("mist_blue"),
  fog: bleak("fog"),
  fogS: shade("fog"),
  ash: bleak("ash"),
  frost: bleak("frost"),
  pine: bleak("pine_shade"),
  lichen: bleak("lichen"),
  lichenS: shade("lichen"),
  dead: bleak("dead_wood"),
  deadS: shade("dead_wood"),
  wood: bleak("weathered_wood"),
  woodS: shade("weathered_wood"),
  rust: bleak("rust"),
} as const;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Side = "left" | "right";
export type Material = "tarp" | "sack";
export type Band = "good" | "fair" | "poor";

export const PATCH_BOARD = { w: 1200, h: 800 } as const;
/** How much larger than in the cabin; the hole there is HOLE of tools/art/places.ts. */
export const PATCH_SCALE = 3.5;
const HOLE_Y = 475;
/**
 * The two layouts of the stills: which side Mira stands on. hole: the left edge of the hole; mira:
 * board = her units x scale + x (and + y); safe: fully visible at every size.
 */
export const PATCH_LAYOUTS = {
  left: {
    hole: 420,
    mira: { scale: 1.24, x: 202 - 800 * 1.24, y: 425 - 338 * 1.24 },
    safe: { x: 112, y: 400, w: 976, h: 400 },
  },
  right: {
    hole: 204,
    mira: { scale: 1.24, x: 1010 - 800 * 1.24, y: 425 - 338 * 1.24 },
    safe: { x: 112, y: 400, w: 986, h: 400 },
  },
} as const;
/** The nail spots from left to right, measured from the hole in units of the cabin. They sit along
 * the edge that stays at the wall in every state; the wind lifts only the lower part. */
const SPOTS: readonly [number, number][] = [
  [4, 28],
  [23, 2],
  [62, 2],
  [102, 2],
  [141, 2],
  [160, 28],
];
export const spotAt = (side: Side, i: number): { x: number; y: number } => {
  const [x, y] = SPOTS[i] as [number, number];
  return { x: PATCH_LAYOUTS[side].hole + x * PATCH_SCALE, y: HOLE_Y + y * PATCH_SCALE };
};

type Attrs = Record<string, string | number>;
const num = (v: number): string => String(Math.round(v * 10) / 10);
const at = (a: Attrs): string =>
  Object.entries(a)
    .map(([k, v]) => " " + k + '="' + (typeof v === "number" ? num(v) : v) + '"')
    .join("");
const tag = (name: string, a: Attrs): string => "<" + name + at(a) + "/>";
const path = (d: string, a: Attrs): string => tag("path", { d, ...a });
const circle = (cx: number, cy: number, r: number, a: Attrs): string =>
  tag("circle", { cx, cy, r, ...a });
const rect = (b: Box, a: Attrs): string =>
  tag("rect", { x: b.x, y: b.y, width: b.w, height: b.h, ...a });
const g = (a: Attrs, kids: string[]): string =>
  "<g" + at(a) + ">\n" + kids.map((k) => k.replace(/^/gmu, "  ")).join("\n") + "\n</g>";
const group = (id: string, b: Box, kids: string[]): string =>
  g({ id, "data-box": [b.x, b.y, b.w, b.h].map(num).join(" ") }, kids);
const solid = (fill: string, stroke: string, width: number): Attrs => ({
  fill,
  stroke,
  "stroke-width": width,
  "stroke-linejoin": "round",
});
const stroke = (colour: string, width: number): Attrs => ({
  fill: "none",
  stroke: colour,
  "stroke-width": width,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
});
type Point = readonly [number, number];

export function patchWall(side: Side = "left"): string {
  const { hole: holeX, safe } = PATCH_LAYOUTS[side];
  const X = (x: number): number => holeX + x * PATCH_SCALE;
  const Y = (y: number): number => HOLE_Y + y * PATCH_SCALE;
  /** Path data (absolute M, L, C and Z only) of the cabin patch, moved to the close view. */
  const close = (d: string): string => {
    let i = 0;
    return d.replace(/-?\d*\.?\d+/gu, (v) => num(i++ % 2 ? Y(Number(v)) : X(Number(v))));
  };

  // ---- the wall: the logs of the lodge wall seen close, with the hole of the cabin
  const LAP = 10;
  const SIDE = 1590;
  const right = safe.x + safe.w;
  const low = { y: safe.y - LAP, h: safe.h + 2 * LAP };
  const WALL: Box = { x: safe.x - LAP, y: -420, w: safe.w + 2 * LAP, h: 1230 };
  const LEFT: Box = { x: safe.x - SIDE, w: SIDE + LAP, ...low };
  const RIGHT: Box = { x: right - LAP, w: SIDE + LAP, ...low };
  const logs = (b: Box): string[] => {
    const seams: string[] = [];
    const grain: string[] = [];
    for (let y = -346, i = 0; y < 810; y += 154, i++) {
      if (y > b.y - 5)
        seams.push("M" + num(b.x - 10) + " " + y + " L" + num(b.x + b.w + 10) + " " + y);
      const from = -1500 + ((i * 710) % 900);
      for (let x = from; x < b.x + b.w; x += 940) {
        if (y + 76 < b.y || x + 180 < b.x) continue;
        grain.push("M" + num(x) + " " + (y + 76) + " L" + num(x + 180) + " " + (y + 76));
      }
    }
    return [
      rect(b, { fill: B.woodS }),
      path(grain.join(" "), stroke(B.dead, 7)),
      path(seams.join(" "), stroke(B.deadS, 10)),
    ];
  };
  const web = (x: number, y: number, m: 1 | -1, k = 1): string => {
    const p = (dx: number, dy: number): string => num(x + dx * m * k) + " " + num(y + dy * k);
    return path(
      "M" +
        p(0, 0) +
        " C" +
        p(40, 74) +
        " " +
        p(110, 96) +
        " " +
        p(196, 88) +
        " M" +
        p(14, 30) +
        " L" +
        p(44, 128) +
        " M" +
        p(66, 74) +
        " L" +
        p(92, 168) +
        " M" +
        p(4, 78) +
        " C" +
        p(24, 96) +
        " " +
        p(50, 104) +
        " " +
        p(76, 104),
      stroke(B.fogS, 5),
    );
  };
  const post = (x: number, b: Box): string[] => [
    rect({ x, y: b.y - 20, w: 120, h: b.h + 40 }, solid(B.dead, B.deadS, 10)),
    path("M" + (x + 38) + " " + b.y + " L" + (x + 38) + " " + (b.y + b.h), stroke(B.deadS, 6)),
  ];
  const HOLE_FRAME = close(
    "M-6 -6 L12.6 -7.3 L25.2 -5.9 L37.8 -6.6 L50.5 -7.8 L63.1 -6.6 L75.7 -8 L88.3 " +
      "-7.3 L100.9 -7.9 L113.5 -6.8 L126.2 -8 L138.8 -6.5 L151.4 -7.8 L170 -6 L171.3 " +
      "13 L172 26 L170.2 39 L170 58 L151.4 57.7 L138.8 58.3 L126.2 59.9 L113.5 58.6 " +
      "L100.9 59.9 L88.3 60 L75.7 59.2 L63.1 58.6 L50.5 59.1 L37.8 59.8 L25.2 59 " +
      "L12.6 59.5 L-6 58 L-7.7 39 L-8 26 L-7.5 13 Z",
  );
  const HOLE_OPENING = close(
    "M6.8 6.8 L12.6 5 L25.2 6.8 L37.8 4.9 L50.5 0.2 L63.1 6.5 L75.7 0 L88.3 5.4 " +
      "L100.9 1.6 L113.5 2 L126.2 0 L138.8 6.2 L151.4 5 L155.2 8.8 L158.9 13 L164 26 " +
      "L162.1 39 L156.3 44.3 L151.4 45.9 L138.8 49.5 L126.2 50.6 L113.5 47.1 L100.9 " +
      "49.5 L88.3 52 L75.7 47.5 L63.1 48.5 L50.5 51.1 L37.8 48.4 L25.2 46 L12.6 46.7 " +
      "L7.6 44.4 L5.2 39 L0 26 L0.7 13 Z",
  );
  const SPLINTERS = close(
    "M40.7 1.9 L37.8 11.3 L34.9 1.9 Z M116.9 -1 L113.5 12.4 L110.1 -1 Z " +
      "M98.2 52.5 L100.9 40.3 L103.6 52.5 Z M2.2 36.3 L11.7 39 L2.2 41.7 Z",
  );
  const wall = (): string[] => [
    group("wall_left", LEFT, [
      ...logs(LEFT),
      ...post(safe.x - 300, LEFT),
      web(safe.x - 176, 404, 1, 0.5),
    ]),
    group("wall_right", RIGHT, [...logs(RIGHT), ...post(right + 190, RIGHT)]),
    group("wall", WALL, [
      ...logs(WALL),
      // only tall pictures show this: the beam over the wall and a cobweb in its corner
      rect({ x: WALL.x - 20, y: -440, w: WALL.w + 40, h: 460 }, solid(B.dead, B.deadS, 10)),
      path("M" + num(WALL.x) + " -30 L" + num(right + 20) + " -30", stroke(B.deadS, 7)),
      web(side === "left" ? right - 6 : safe.x + 6, 48, side === "left" ? -1 : 1),
      path(HOLE_FRAME, solid(B.dead, B.deadS, 10)),
      '<defs><linearGradient id="patch_day" x1="0" y1="0" x2="0" y2="1">' +
        tag("stop", { offset: "0", "stop-color": B.fog }) +
        tag("stop", { offset: "0.55", "stop-color": B.ash }) +
        tag("stop", { offset: "1", "stop-color": B.frost }) +
        "</linearGradient></defs>",
      path(HOLE_OPENING, solid("url(#patch_day)", B.deep, 13)),
      path(SPLINTERS, solid(B.wood, B.deadS, 7)),
    ]),
  ];

  // ---- boards: broken pieces of the old wall
  const plank = (x1: number, y1: number, x2: number, y2: number, w: number): string[] => {
    const l = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / l, (y2 - y1) / l];
    const [nx, ny] = [(-uy * w) / 2, (ux * w) / 2];
    const p = (x: number, y: number): string => num(X(x)) + " " + num(Y(y));
    const body =
      "M" +
      p(x1 - nx + ux * 2, y1 - ny + uy * 2) +
      " L" +
      p(x2 - nx, y2 - ny) +
      " L" +
      p(x2 + nx - ux * 2, y2 + ny - uy * 2) +
      " L" +
      p(x1 + nx, y1 + ny) +
      " Z";
    const [a, b] = [l * 0.3, l * 0.68];
    return [
      path(body, solid(B.deadS, B.night, 9)),
      path(
        "M" + p(x1 + ux * a, y1 + uy * a) + " L" + p(x1 + ux * b, y1 + uy * b),
        stroke(B.dead, 6),
      ),
    ];
  };
  const head = (x: number, y: number): string => circle(X(x), Y(y), 8, solid(B.fog, B.night, 5));
  const strips = (): string => {
    // [middle of the top end, height of the top end, lean, width]
    const ends: [number, number, number, number][] = [
      [14, 738, -9, 44],
      [44, 752, 7, 46],
      [79, 734, -4, 42],
      [112, 750, 10, 46],
      [146, 740, -7, 44],
    ];
    return group(
      "strips",
      { x: X(-6), y: 718, w: 170 * PATCH_SCALE, h: 92 },
      ends.flatMap(([x, y, lean, w]) => {
        const c = X(x);
        const h = w / 2;
        return [
          path(
            "M" +
              num(c - h) +
              " " +
              num(y + lean) +
              " L" +
              num(c - h * 0.2) +
              " " +
              num(y - 5) +
              " L" +
              num(c + h) +
              " " +
              num(y - lean) +
              " L" +
              num(c + h - lean) +
              " 830 L" +
              num(c - h - lean) +
              " 830 Z",
            solid(B.deadS, B.night, 9),
          ),
          path(
            "M" + num(c) + " " + num(y + 26) + " L" + num(c - lean / 2) + " 830",
            stroke(B.dead, 6),
          ),
        ];
      }),
    );
  };

  // ---- cloth: the tarp, and the old sack over the mat of boughs and moss
  const body = (d: string): string => path(close(d), solid(B.fogS, B.night, 12));
  const fold = (d: string): string => path(close(d), stroke(B.deep, 9));
  const crease = (d: string): string => path(close(d), stroke(B.mistS, 8));
  const shine = (d: string): string => path(close(d), { fill: B.mist });
  /** The seam of the sack: a line with cross stitches. */
  const seam = (points: readonly Point[]): string => {
    const line = points.map(([x, y], i) => (i ? "L" : "M") + num(X(x)) + " " + num(Y(y))).join(" ");
    const cross = points
      .slice(0, -1)
      .flatMap(([x, y], i) => {
        const [x2, y2] = points[i + 1] as Point;
        const l = Math.hypot(x2 - x, y2 - y);
        const n = Math.max(1, Math.round(l / 9));
        const [nx, ny] = [(-(y2 - y) / l) * 3.4, ((x2 - x) / l) * 3.4];
        return Array.from({ length: n }, (_, k) => {
          const t = (k + 0.5) / n;
          const [cx, cy] = [x + (x2 - x) * t, y + (y2 - y) * t];
          return (
            "M" +
            num(X(cx - nx)) +
            " " +
            num(Y(cy - ny)) +
            " L" +
            num(X(cx + nx)) +
            " " +
            num(Y(cy + ny))
          );
        });
      })
      .join(" ");
    return path(line + " " + cross, stroke(B.deep, 7));
  };
  /** A bough end that sticks out: a dull twig with dark needles. deg: 0 right, 90 down. */
  type Tuft = readonly [x: number, y: number, deg: number, length: number];
  const boughs = (tufts: readonly Tuft[]): string[] => {
    const twig: string[] = [];
    const needles: string[] = [];
    for (const [x, y, deg, length] of tufts) {
      const a = (deg * Math.PI) / 180;
      const p = (along: number, turn: number, out: number): string =>
        num(X(x + Math.cos(a) * along + Math.cos(a + turn) * out)) +
        " " +
        num(Y(y + Math.sin(a) * along + Math.sin(a + turn) * out));
      twig.push("M" + p(0, 0, 0) + " L" + p(length, 0, 0));
      for (let k = 0.3; k < 1; k += 0.24) {
        const out = 8.5 - k * 3;
        needles.push(
          "M" +
            p(length * k, 0.75, out) +
            " L" +
            p(length * k, 0, 0) +
            " L" +
            p(length * k, -0.75, out),
        );
      }
    }
    return [
      path(needles.join(" ") + " " + twig.join(" "), stroke(B.night, 15)),
      path(needles.join(" "), stroke(B.pine, 8)),
      path(twig.join(" "), stroke(B.wood, 6)),
    ];
  };
  const moss = (at: readonly Point[]): string[] =>
    at.map(([x, y]) =>
      path(
        close(
          "M" +
            (x - 7) +
            " " +
            y +
            " C" +
            (x - 9) +
            " " +
            (y - 6) +
            " " +
            (x - 2) +
            " " +
            (y - 7) +
            " " +
            x +
            " " +
            (y - 4) +
            " C" +
            (x + 3) +
            " " +
            (y - 8) +
            " " +
            (x + 10) +
            " " +
            (y - 4) +
            " " +
            (x + 7) +
            " " +
            y +
            " C" +
            (x + 9) +
            " " +
            (y + 5) +
            " " +
            (x + 2) +
            " " +
            (y + 7) +
            " " +
            x +
            " " +
            (y + 4) +
            " C" +
            (x - 4) +
            " " +
            (y + 8) +
            " " +
            (x - 10) +
            " " +
            (y + 4) +
            " " +
            (x - 7) +
            " " +
            y +
            " Z",
        ),
        solid(B.lichen, B.lichenS, 6),
      ),
    );

  const TOP = "M-14 -9 C 20 -11 50 -8 82 -9.5 C 115 -8 150 -10.5 178 -9 ";
  const FLAT =
    TOP +
    "C 179.5 15 177 42 178.5 66 C 150 67.5 115 65 82 66.5 C 50 65.5 15 67.5 -14 66 " +
    "C -15.5 42 -13 15 -14 -9 Z";
  const HALF =
    TOP +
    "C 183 15 184 36 182 58 C 164 60 150 40 124 37 C 104 34 88 42 68 38 C 44 33 18 58 -18 58 " +
    "C -20 36 -19 15 -14 -9 Z";
  const BILLOW =
    TOP +
    "C 187 6 189 26 188 43 C 170 45 158 22 126 17 C 104 13 66 13 42 17 C 8 22 -4 46 -24 43 " +
    "C -25 26 -23 6 -14 -9 Z";
  /** The dark underside of the lifted cloth, behind its lower edge. */
  const UNDER =
    "M188 43 C 166 50 150 34 122 27 C 100 22 68 22 46 27 C 16 34 -2 50 -24 43 C -6 40 8 12 42 10 " +
    "C 66 6 104 6 126 10 C 160 14 170 40 188 43 Z";

  const cloth = (m: Material, state: "flat" | "half" | "billow"): string => {
    const box: Box = { x: X(-46), y: Y(-24), w: 258 * PATCH_SCALE, h: 112 * PATCH_SCALE };
    const kids: string[] = [];
    if (state === "flat") {
      if (m === "sack")
        kids.push(
          ...boughs([
            [4, 64, 160, 20],
            [40, 64, 25, 17],
            [92, 64, 155, 17],
            [128, 64, 20, 19],
            [166, 62, 28, 20],
            [-10, 46, 115, 15],
            [174, 40, 62, 16],
            [174, -2, -40, 14],
            [-10, -2, 215, 14],
          ]),
          ...moss([
            [70, 67],
            [150, 67],
            [-13, 18],
          ]),
        );
      kids.push(body(FLAT));
      if (m === "tarp")
        kids.push(crease("M50 14 L50 58"), crease("M114 14 L114 58"), crease("M-6 58 L170 58"));
      else
        kids.push(
          seam([
            [82, 14],
            [83, 63],
          ]),
          crease("M22 40 C 32 36 40 38 48 42"),
          crease("M118 44 C 130 39 140 42 150 46"),
        );
    } else if (state === "half") {
      if (m === "sack")
        kids.push(
          ...boughs([
            [2, 50, 120, 18],
            [36, 38, 100, 17],
            [70, 32, 80, 17],
            [102, 30, 100, 17],
            [134, 36, 75, 17],
            [168, 50, 60, 18],
          ]),
          ...moss([
            [54, 40],
            [120, 39],
          ]),
        );
      kids.push(body(HALF));
      if (m === "tarp")
        kids.push(crease("M50 14 C 46 20 44 26 44 33"), crease("M114 14 C 118 20 120 26 120 32"));
      else
        kids.push(
          seam([
            [82, 13],
            [84, 36],
          ]),
        );
    } else {
      kids.push(path(close(UNDER), solid(B.deep, B.night, 10)));
      if (m === "sack")
        kids.push(
          ...boughs([
            [-11, 40, 98, 19],
            [14, 30, 108, 21],
            [42, 20, 118, 20],
            [70, 18, 84, 21],
            [98, 18, 98, 21],
            [126, 20, 62, 20],
            [152, 30, 74, 21],
            [175, 40, 82, 19],
          ]),
          ...moss([
            [28, 29],
            [84, 23],
            [140, 29],
          ]),
        );
      kids.push(
        body(BILLOW),
        shine(
          "M-16 24 C -14 8 4 4 24 5 C 60 3 104 3 140 5 C 164 4 178 10 182 24 C 160 12 140 9 118 9 " +
            "C 92 7 66 7 46 10 C 20 12 4 20 -16 24 Z",
        ),
      );
      if (m === "sack")
        kids.push(
          seam([
            [82, -7],
            [84, 14],
          ]),
        );
    }
    return group(m + "_" + state, box, kids);
  };

  // ---- the wind that rushes in under the lifted cloth
  const gust = (): string => {
    const lines = close(
      "M48 38 C 44 56 32 70 10 72 C -2 73 -6 62 2 59 C 9 57 11 65 6 67 " +
        "M116 38 C 120 56 132 70 154 72 C 166 73 170 62 162 59 C 155 57 153 65 158 67 " +
        "M82 36 C 78 52 88 62 82 78",
    );
    const flake = (x: number, y: number, r: number): string =>
      [0, 60, 120]
        .map((deg) => {
          const [dx, dy] = [
            Math.cos((deg * Math.PI) / 180) * r,
            Math.sin((deg * Math.PI) / 180) * r,
          ];
          return (
            "M" +
            num(X(x) - dx) +
            " " +
            num(Y(y) - dy) +
            " L" +
            num(X(x) + dx) +
            " " +
            num(Y(y) + dy)
          );
        })
        .join(" ");
    const flakes = [
      flake(56, 70, 15),
      flake(106, 72, 14),
      flake(26, 80, 12),
      flake(140, 82, 13),
    ].join(" ");
    return group("gust", { x: X(-30), y: Y(28), w: 224 * PATCH_SCALE, h: 62 * PATCH_SCALE }, [
      path(lines, stroke(B.night, 20)),
      path(flakes, stroke(B.night, 13)),
      path(lines, stroke(B.frost, 10)),
      path(flakes, stroke(B.frost, 6)),
    ]);
  };

  // ---- spots, marks, nails, hammer and hit signs; all but the spots are drawn round 0 0
  const small: Box = { x: -120, y: -120, w: 240, h: 240 };
  const signs = (): string[] => {
    const cross = SPOTS.map(([x, y]) => {
      const [cx, cy] = [X(x), Y(y)];
      return (
        "M" +
        num(cx - 11) +
        " " +
        num(cy - 11) +
        " l22 22 M" +
        num(cx + 11) +
        " " +
        num(cy - 11) +
        " l-22 22"
      );
    }).join(" ");
    const corner = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
      .map(([a, b]) => {
        const [sx, sy] = [a as number, b as number];
        return (
          "M" +
          sx * 45 +
          " " +
          sy * 20 +
          " L" +
          sx * 45 +
          " " +
          sy * 45 +
          " L" +
          sx * 20 +
          " " +
          sy * 45
        );
      })
      .join(" ");
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      return (
        "M" +
        num(Math.cos(a) * 44) +
        " " +
        num(Math.sin(a) * 44) +
        " L" +
        num(Math.cos(a) * 80) +
        " " +
        num(Math.sin(a) * 80)
      );
    }).join(" ");
    const burst = Array.from({ length: 18 }, (_, i) => {
      const a = (i * Math.PI) / 9 + 0.2;
      const r = i % 2 ? 44 : [76, 90, 78, 94, 74, 88, 70, 76, 72][i / 2];
      return num(Math.cos(a) * (r ?? 90)) + " " + num(Math.sin(a) * (r ?? 90));
    });
    const shaft = "M0 6 L-2 -18 C -2 -34 8 -38 22 -34 L34 -30";
    const cap = "M43 -46 L34 -12";
    return [
      group("spots", { x: X(-12), y: Y(-10), w: 188 * PATCH_SCALE, h: 48 * PATCH_SCALE }, [
        path(cross, stroke(B.night, 17)),
        path(cross, stroke(B.frost, 8)),
      ]),
      group("mark_lit", small, [
        path(corner, stroke(B.night, 23)),
        path(corner, stroke(B.frost, 12)),
      ]),
      group("mark_flat", small, [
        circle(0, 0, 46, stroke(B.night, 27)),
        circle(0, 0, 46, stroke(B.frost, 15)),
        circle(0, 0, 20, solid(B.frost, B.night, 8)),
      ]),
      group("hit_clean", small, [path(rays, stroke(B.night, 24)), path(rays, stroke(B.frost, 13))]),
      group("hit_bent", small, [
        path("M" + burst.join(" L") + " Z", solid(B.night, B.night, 24)),
        path("M" + burst.join(" L") + " Z", solid(B.deep, B.frost, 9)),
      ]),
      group("nail_clean", small, [
        circle(0, 0, 24, solid(B.ash, B.night, 9)),
        path("M-9 -7 C -6 -11 0 -13 6 -11", stroke(B.frost, 6)),
        path("M-8 9 C -2 13 6 12 11 5", stroke(B.fogS, 5)),
      ]),
      group("nail_bent", small, [
        circle(0, 0, 27, { fill: B.fogS }),
        circle(0, 4, 17, { fill: B.night }),
        path(shaft, stroke(B.night, 27)),
        path(cap, stroke(B.night, 30)),
        path(shaft, stroke(B.ash, 11)),
        path(cap, stroke(B.ash, 14)),
      ]),
    ];
  };
  /** The hammer comes from the middle of the patch: drawn from the right, mirrored for the last
   * three spots. Its left face lies on the nail when it is down. */
  const hammer = (id: string, dx: number, dy: number, deg: number): string =>
    group(id, { x: -60, y: -140, w: 300, h: 330 }, [
      g(
        {
          transform:
            "translate(" + num(dx) + " " + num(dy) + ") rotate(" + num(deg) + " 50 112) scale(0.8)",
        },
        [
          path("M62 10 C 60 60 64 100 62 146", stroke(B.night, 38)),
          path("M62 10 C 60 60 64 100 62 146", stroke(B.wood, 21)),
          path("M62 108 L62 146", stroke(B.rust, 21)),
          path(
            "M14 -25 L36 -25 L36 -19 L86 -19 C 104 -19 118 -26 128 -40 C 130 -12 112 17 86 19 " +
              "L36 19 L36 25 L14 25 Z",
            solid(B.storm, B.night, 10),
          ),
          path("M44 -7 L92 -7", stroke(B.mist, 7)),
        ],
      ),
    ]);

  // ---- the end pictures: version C of #89
  const finals = (m: Material): string[] => {
    const FINAL: Box = { x: X(-40), y: 400, w: 246 * PATCH_SCALE, h: 400 };
    const only = (kids: string[]): string[] => (m === "sack" ? kids : []);
    return [
      group(m + "_final_good", FINAL, [
        ...only(
          boughs([
            [-6, -2, 195, 17],
            [168, 6, -15, 18],
            [168, 50, 25, 17],
            [-6, 42, 165, 18],
            [36, 60, 65, 16],
            [134, 60, 115, 16],
          ]),
        ),
        ...only(
          moss([
            [-13, 10],
            [94, 67],
          ]),
        ),
        body("M-8 -8 L168 -8 L168 60 L-8 60 Z"),
        ...only([
          seam([
            [38, 2],
            [38, 50],
          ]),
        ]),
        ...plank(-4, 56, 164, -4, 12),
        ...plank(-12, -7, 173, -7, 12),
        ...plank(-12, 59, 173, 59, 12),
        ...plank(-6, -13, -6, 65, 12),
        ...plank(166, -13, 166, 65, 12),
        head(-6, -7),
        head(166, -7),
        head(-6, 59),
        head(166, 59),
      ]),
      group(m + "_final_fair", FINAL, [
        ...only(
          boughs([
            [28, 54, 130, 18],
            [66, 58, 125, 18],
            [152, 60, 40, 18],
            [162, 12, -5, 18],
            [-4, 30, 180, 17],
          ]),
        ),
        ...only(
          moss([
            [86, 73],
            [168, 36],
          ]),
        ),
        body(
          "M-8 -6 C 30 -11 60 -3 90 -9 C 120 -5 140 -10 168 -6 C 162 14 168 30 166 48 " +
            "C 158 60 146 76 112 76 C 78 76 72 58 46 57 C 26 56 10 58 -8 53 C -4 34 -10 14 -8 -6 Z",
        ),
        ...only([
          seam([
            [74, 2],
            [78, 28],
            [82, 48],
          ]),
        ]),
        fold("M66 54 C 76 64 90 68 104 68"),
        fold("M126 50 C 126 60 122 66 116 70"),
        ...plank(8, -13, -3, 64, 13),
        ...plank(40, -8, 56, 80, 13),
        ...plank(103, -13, 90, 54, 13),
        ...plank(134, -9, 157, 68, 13),
        head(6.5, -3),
        head(42, 2),
        head(101, -3),
        head(137, 1),
      ]),
      group(m + "_final_poor", FINAL, [
        ...only(
          boughs([
            [104, 6, 62, 19],
            [90, 26, 48, 19],
            [80, 44, 40, 19],
            [68, 62, 45, 17],
            [14, 66, 120, 16],
            [-4, 34, 178, 17],
          ]),
        ),
        ...only(
          moss([
            [92, 36],
            [30, 74],
          ]),
        ),
        body("M-8 2 L116 -8 C 112 14 91 24 82 46 C 76 66 68 80 50 79.5 C 28 78 10 66 -8 62 Z"),
        fold("M22 8 C 32 28 38 46 46 64"),
        fold("M62 6 C 64 26 58 42 54 60"),
        path(close("M114 -8 L126 6 L108 14 Z"), solid(B.mist, B.night, 10)),
        ...only([
          seam([
            [84, 8],
            [76, 24],
            [70, 40],
          ]),
        ]),
        ...plank(-11, 1, 122, -8, 12),
        ...plank(-6, 0, -4, 58, 11),
        head(-5, 1),
        head(112, -7.4),
        path(
          close("M50 77 C 59 82 58 89.5 50 89.5 C 42 89.5 41 82 50 77 Z"),
          solid(B.frost, B.night, 8),
        ),
      ]),
    ];
  };

  const materials: Material[] = ["tarp", "sack"];
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">\n' +
    "  <!-- patch_wall: the close view of the patch minigame. Don't Give Up, issue 165. Made\n" +
    "       in-house by the AI team with tools/art/patch-wall.ts: edit there and run again.\n" +
    "       The groups are in the order they are painted. -->\n" +
    [
      ...wall(),
      strips(),
      gust(),
      ...materials.flatMap((m) => [cloth(m, "flat"), cloth(m, "half"), cloth(m, "billow")]),
      ...materials.flatMap(finals),
      ...signs(),
      hammer("hammer_up", 8, 34, 30),
      hammer("hammer_down", 14, 0, 0),
    ]
      .join("\n")
      .replace(/^/gmu, "  ") +
    "\n</svg>\n"
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error("usage: npx tsx tools/art/patch-wall.ts <out.svg>");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, patchWall());
  console.log(out);
}
