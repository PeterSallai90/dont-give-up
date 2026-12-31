// Generator for the close view of the fire minigame (#21): the open stove of the cabin seen close,
// the wood in three catch states, three flames, the two marks, draught, smoke, breath signs, the
// three end pictures and the soot for Mira's face. Run from the repository root:
//   npx tsx tools/art/fire-stove.ts            writes src/assets/minigames/fire_stove.svg
//   npx tsx tools/art/fire-stove.ts <out.svg>  writes another file
// Every group is a direct child of the root with its own data-box and its own defs, so the game can
// cut it out as one picture. Mira is not drawn here: she is src/assets/characters/mira.svg.
// Colours: the bleak set; warm colours only in the fire groups. Board 1200 x 800; the round
// puts the middle of the safe box in the middle of the picture and the foot of the board at its
// foot (placeBoard in src/minigames/round/layout.ts). The numbers it shares with the game are in
// src/minigames/fire/art-values.ts.
// The picture shows either just the width of the safe box and more above it (tall), or just its
// height and more on both sides (wide). So the room is three pictures: `stove` goes up, `wall_left`
// and `wall_right` go sideways and are only as high as the safe box.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FIRE_BOARD, FIRE_SAFE } from "../../src/minigames/fire/art-values";
import { darkerShade, PALETTE } from "./lib";
import { BLEAK_SET } from "./palette";

const need = (hex: string | undefined, name: string): string => {
  if (!hex) throw new Error("no such colour: " + name);
  return hex;
};
const bleak = (name: string): string => need(BLEAK_SET[name], name);
const warm = (name: string): string => need(PALETTE[name], name);
const B = {
  night: bleak("night_slate"),
  nightS: darkerShade(bleak("night_slate")),
  deep: bleak("deep_slate"),
  deepS: darkerShade(bleak("deep_slate")),
  shadowS: darkerShade(bleak("shadow_blue")),
  storm: bleak("storm_grey"),
  stormS: darkerShade(bleak("storm_grey")),
  mist: bleak("mist_blue"),
  mistS: darkerShade(bleak("mist_blue")),
  fog: bleak("fog"),
  ash: bleak("ash"),
  frost: bleak("frost"),
  dead: bleak("dead_wood"),
  deadS: darkerShade(bleak("dead_wood")),
  wood: bleak("weathered_wood"),
  woodS: darkerShade(bleak("weathered_wood")),
  rust: bleak("rust"),
  rustS: darkerShade(bleak("rust")),
} as const;
const F = {
  light: warm("warmLight"),
  fire: warm("fire"),
  fireS: darkerShade(warm("fire")),
  brick: warm("brick"),
  brickS: darkerShade(warm("brick")),
} as const;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The opening of the door and its ring. */
const DOOR = { x: 770, y: 612, r: 160, ring: 22 } as const;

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
const ellipse = (cx: number, cy: number, rx: number, ry: number, a: Attrs): string =>
  tag("ellipse", { cx, cy, rx, ry, ...a });
const rect = (x: number, y: number, width: number, height: number, a: Attrs): string =>
  tag("rect", { x, y, width, height, ...a });
const g = (a: Attrs, kids: string[]): string =>
  "<g" + at(a) + ">\n" + kids.map((k) => k.replace(/^/gmu, "  ")).join("\n") + "\n</g>";
const group = (id: string, b: Box, kids: string[]): string =>
  g({ id, "data-box": [b.x, b.y, b.w, b.h].join(" ") }, kids);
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
const disc = (x: number, y: number, r: number): string =>
  `M${num(x - r)} ${num(y)} a${num(r)} ${num(r)} 0 0 1 ${num(2 * r)} 0 ` +
  `a${num(r)} ${num(r)} 0 0 1 ${num(-2 * r)} 0 Z`;
const glow = (id: string, x: number, y: number, r: number, power: number): string[] => [
  `<defs><radialGradient${at({ id, cx: x, cy: y, r, gradientUnits: "userSpaceOnUse" })}>` +
    tag("stop", { offset: "0", "stop-color": F.light, "stop-opacity": String(power) }) +
    tag("stop", { offset: "0.6", "stop-color": F.fire, "stop-opacity": String(power * 0.6) }) +
    tag("stop", { offset: "1", "stop-color": F.fire, "stop-opacity": "0" }) +
    "</radialGradient></defs>",
  circle(x, y, r, { fill: `url(#${id})` }),
];

// ---- the stove: the cabin of tools/art/places.ts, seen close round its door
/** How much larger than in the cabin, where the opening has radius 46 and its middle at 622 644. */
const CLOSE = DOOR.r / 46;
const cx = (x: number): number => (x - 622) * CLOSE + DOOR.x;
const cy = (y: number): number => (y - 644) * CLOSE + DOOR.y;
/** Absolute path data of the cabin, moved to the close view. */
const closer = (d: string): string =>
  d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/gu, (_, x: string, y: string) =>
    [cx(Number(x)), cy(Number(y))].map(num).join(" "),
  );

/** What a piece of the room hangs over its neighbour and over the edge of the safe box. */
const LAP = 10;
/** The width of plain wall at each side of the safe box: enough for a picture 9.7 times as wide
 * as high. */
const SIDE = 1590;
const LOW = { y: FIRE_SAFE.y - LAP, h: FIRE_SAFE.h + 2 * LAP };
const RIGHT = FIRE_SAFE.x + FIRE_SAFE.w;
const STOVE: Box = {
  x: FIRE_SAFE.x - LAP,
  y: -420,
  w: FIRE_SAFE.w + 2 * LAP,
  h: 420 + FIRE_BOARD.h + LAP,
};
const WALL_LEFT: Box = { x: FIRE_SAFE.x - SIDE, w: SIDE + LAP, ...LOW };
const WALL_RIGHT: Box = { x: RIGHT - LAP, w: SIDE + LAP, ...LOW };

/** The planks of the lodge wall inside one piece; the lines run on from piece to piece. */
function planks(b: Box): string[] {
  const x2 = b.x + b.w;
  const lines: string[] = [];
  for (let y = -340, i = 0; y < 800; y += 152, i++) {
    if (y > b.y - 5) lines.push(`M${b.x - 10} ${y} L${x2 + 10} ${y}`);
    const knot = -900 + ((i * 710) % 2900);
    if (y + 70 > b.y - 5 && knot < x2 + 5 && knot + 190 > b.x - 5) {
      lines.push(`M${knot} ${y + 70} L${knot + 190} ${y + 70}`);
    }
  }
  return [rect(b.x, b.y, b.w, b.h, { fill: B.dead }), path(lines.join(" "), stroke(B.deadS, 9))];
}

/** The door the draught comes from, right of Mira; only wide pictures show it. */
function wallRight(): string {
  const boards = [1514, 1642, 1770].map((x) => `M${x} -420 L${x} 800`).join(" ");
  return group("wall_right", WALL_RIGHT, [
    ...planks(WALL_RIGHT),
    rect(1330, -500, 620, 1400, solid(B.deadS, B.night, 10)),
    rect(1384, -480, 512, 1360, solid(B.woodS, B.deadS, 10)),
    path(
      "M1384 -420 L1896 -420 L1896 210 C1850 240 1860 300 1800 330 C1750 350 1770 420 1700 440 " +
        "C1650 452 1660 520 1600 530 C1540 540 1550 620 1490 640 C1450 650 1440 690 1384 690 Z",
      solid(B.rust, B.rustS, 8),
    ),
    path(boards, stroke(B.deadS, 9)),
    path("M1400 612 L1880 612", stroke(B.deep, 46)),
  ]);
}

/** The woodbox with its log ends, left of the stove. */
function wallLeft(): string {
  const logEnd = (x: number, y: number): string[] => [
    circle(x, y, 62, solid(B.fog, B.woodS, 14)),
    circle(x, y, 28, stroke(B.woodS, 9)),
  ];
  return group("wall_left", WALL_LEFT, [
    ...planks(WALL_LEFT),
    rect(-540, -420, 170, 1220, solid(B.deadS, B.night, 9)),
    ...logEnd(108, 520),
    ...logEnd(256, 530),
    rect(-44, 566, 488, 260, { ...solid(B.dead, B.nightS, 10), rx: 20 }),
    path("M-16 652 L416 652 M-16 760 L416 760", stroke(B.deadS, 9)),
  ]);
}

function stove(): string {
  const brick: string[] = [];
  for (let row = 0, y = -270; y < 800; y += 104, row++) {
    brick.push(`M506 ${y} L1090 ${y}`);
    for (let x = 506 + (row % 2 ? 73 : 146); x < 1090; x += 146) brick.push(`M${x} ${y} l0 104`);
  }
  const hinge = [-84, 84].map((dy) => `M${DOOR.x - 236} ${DOOR.y + dy} l60 0`).join(" ");
  const leafX = cx(622 - 65);
  return group("stove", STOVE, [
    ...planks(STOVE),
    rect(506, -270, 584, 1100, solid(B.storm, B.stormS, 10)),
    path(brick.join(" "), stroke(B.stormS, 8)),
    rect(742, -420, 105, 600, solid(B.deep, B.nightS, 10)),
    path(
      closer(
        "M590 512 C566 540 562 610 568 660 C572 690 584 708 600 712 L660 712 " +
          "C676 708 688 690 692 660 C698 610 694 540 670 512 Z",
      ),
      solid(B.deep, B.nightS, 10),
    ),
    rect(603, 90, 390, 76, { ...solid(B.deep, B.nightS, 10), rx: 18 }),
    path(closer("M682 540 C690 580 690 640 682 684"), stroke(B.storm, 10)),
    path("M828 -400 L828 80", stroke(B.storm, 9)),
    path(hinge, stroke(B.nightS, 34)),
    path(hinge, stroke(B.storm, 20)),
    circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, { fill: B.nightS }),
    circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, stroke(B.nightS, DOOR.ring + 12)),
    circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, stroke(B.storm, DOOR.ring)),
    ellipse(leafX, DOOR.y, 33, 178, solid(B.nightS, B.nightS, 12)),
    ellipse(leafX, DOOR.y, 30, 174, solid(B.shadowS, B.storm, 14)),
    ellipse(leafX + 3, DOOR.y, 11, 118, stroke(B.deepS, 9)),
  ]);
}

// ---- wood: three round log ends in the bowl of the opening; one, then all three catch
type LogEnd = [x: number, y: number];
const LOGS: LogEnd[] = [
  [700, 714],
  [840, 714],
  [770, 733],
];
const dryEnd = ([x, y]: LogEnd): string[] => [
  circle(x, y, 32, solid(B.ash, B.woodS, 10)),
  circle(x, y, 18, stroke(B.woodS, 5)),
  circle(x, y, 6, { fill: B.woodS }),
];
/** A burning end: black rim, and a glowing star of cracks where the dry one has rings. */
const litEnd = ([x, y]: LogEnd): string[] => {
  const star = Array.from({ length: 14 }, (_, i) => {
    const a = (i * Math.PI) / 7 - Math.PI / 2;
    const r = i % 2 ? 10 : 27;
    return num(x + r * Math.cos(a)) + " " + num(y + r * Math.sin(a));
  });
  return [
    circle(x, y, 32, solid(F.brickS, B.nightS, 11)),
    path("M" + star.join(" L") + " Z", { fill: F.fire }),
    circle(x, y, 8, { fill: F.light }),
  ];
};
/** A small tongue of fire on a log end; m mirrors it. */
const tongue = (x: number, y: number, k: number, m: 1 | -1): string => {
  const p = (dx: number, dy: number): string => num(x + dx * k * m) + " " + num(y + dy * k);
  const d =
    `M${p(-16, 8)} C${p(-34, -10)} ${p(-26, -34)} ${p(-14, -44)} C${p(-14, -34)} ${p(-8, -30)} ` +
    `${p(-4, -28)} C${p(0, -46)} ${p(-6, -58)} ${p(-12, -70)} C${p(16, -58)} ${p(26, -28)} ` +
    `${p(16, 8)} Z`;
  return path(d, solid(F.light, F.fireS, 6));
};
const WOOD: Box = { x: 600, y: 580, w: 340, h: 200 };
const wood = (): string[] => [
  group("wood_dry", WOOD, LOGS.flatMap(dryEnd)),
  group("wood_fair", WOOD, [
    tongue(682, 688, 0.95, 1),
    ...[LOGS[1], LOGS[2]].flatMap((l) => (l ? dryEnd(l) : [])),
    ...litEnd(LOGS[0] as LogEnd),
  ]),
  group("wood_good", WOOD, [
    tongue(676, 692, 1.05, 1),
    tongue(864, 692, 1.05, -1),
    tongue(724, 704, 0.7, 1),
    tongue(816, 704, 0.7, -1),
    ...LOGS.flatMap(litEnd),
  ]),
];

// ---- flames: three shapes, each with its tip at the strength of FIRE_FLAME_DRAWN_AT
const flameShape = (body: string, heart: string): string[] => [
  path(body, solid(F.fire, F.fireS, 9)),
  path(heart, { fill: F.light }),
];
const flames = (): string[] => [
  group("flame_low", { x: 660, y: 640, w: 220, h: 90 }, [
    ...flameShape(
      "M690 722 C664 706 680 680 706 688 C712 668 730 664 742 674 C746 660 758 652 780 650 " +
        "C776 660 786 666 796 674 C808 664 828 668 834 688 C860 680 876 706 850 722 Z",
      "M716 722 C706 708 720 696 738 704 C746 684 762 680 772 676 C776 690 790 688 800 704 " +
        "C820 696 834 708 824 722 Z",
    ),
  ]),
  group("flame_right", { x: 600, y: 500, w: 340, h: 310 }, [
    ...glow("flame_right_glow", 770, 660, 150, 0.45),
    ...flameShape(
      "M704 722 C668 702 664 662 690 628 C694 646 702 654 714 658 C704 616 756 598 756 551 " +
        "C802 578 822 616 812 654 C824 650 832 640 834 626 C866 656 868 702 836 722 Z",
      "M730 722 C710 706 712 684 728 664 C734 676 742 680 750 682 C744 654 770 640 768 604 " +
        "C796 630 800 656 792 682 C802 680 808 674 812 666 C826 688 824 708 810 722 Z",
    ),
  ]),
  group("flame_high", { x: 540, y: 400, w: 440, h: 400 }, [
    ...glow("flame_high_glow", 770, 600, 200, 0.6),
    ...flameShape(
      "M700 722 C640 706 618 656 634 606 C602 602 590 568 604 528 C618 560 646 568 668 588 " +
        "C660 548 692 524 672 474 C712 494 730 526 734 562 C742 526 782 508 768 464 " +
        "C816 490 828 532 818 570 C842 554 858 524 846 484 C890 516 896 568 876 604 " +
        "C898 598 918 576 916 542 C950 600 926 694 846 722 Z",
      "M716 722 C676 704 664 666 676 634 C688 646 700 650 712 652 C704 618 716 600 714 566 " +
        "C738 586 746 614 748 640 C758 612 782 590 780 550 C806 580 808 616 800 646 " +
        "C824 636 838 616 840 586 C868 634 866 698 824 722 Z",
    ),
    path("M630 470 C612 454 618 438 636 420 C654 440 654 460 630 470 Z", solid(F.fire, F.fireS, 7)),
    path("M908 494 C890 478 896 460 914 444 C932 464 930 486 908 494 Z", solid(F.fire, F.fireS, 7)),
  ]),
];

// ---- marks: two iron bars across the opening, drawn at y 0; the code sets the height
const bar = (id: string, end: (x: number) => string): string => {
  const line = `M${DOOR.x - 190} 0 L${DOOR.x + 190} 0`;
  const ends = end(DOOR.x - 190) + " " + end(DOOR.x + 190);
  return group(id, { x: 545, y: -40, w: 450, h: 80 }, [
    path(line, stroke(B.nightS, 20)),
    path(ends, solid(B.nightS, B.nightS, 16)),
    path(line, stroke(B.frost, 9)),
    path(ends, { fill: B.frost }),
  ]);
};
/** Lower mark: round knobs. Upper mark: points that look down at it. */
const marks = (): string[] => [
  bar("mark_low", (x) => disc(x, 0, 19)),
  bar("mark_high", (x) => `M${x - 25} -20 L${x + 25} -20 L${x} 25 Z`),
];

// ---- smoke: separate fat puffs, never a string of beads
type Puff = [x: number, y: number, r: number];
const cloud = (puffs: Puff[], edge = 16): string[] => {
  const whole = puffs.map((p) => disc(...p)).join(" ");
  const lit = puffs.map(([x, y, r]) => disc(x - r * 0.12, y - r * 0.16, r * 0.7)).join(" ");
  return [
    path(whole, solid(B.mist, B.nightS, edge)),
    path(whole, { fill: B.mist }),
    path(lit, { fill: B.fog }),
  ];
};
const SMOKE: Puff[][] = [
  [
    [704, 446, 24],
    [672, 432, 27],
    [644, 450, 20],
  ],
  [
    [494, 452, 34],
    [450, 442, 36],
    [408, 466, 30],
    [454, 480, 30],
  ],
  [
    [310, 476, 42],
    [252, 456, 46],
    [188, 468, 44],
    [148, 500, 32],
    [246, 504, 42],
  ],
];
const smoke = (): string[] =>
  SMOKE.map((puffs, i) => {
    const x = Math.min(...puffs.map((p) => p[0] - p[2])) - 12;
    const y = Math.min(...puffs.map((p) => p[1] - p[2])) - 12;
    const w = Math.max(...puffs.map((p) => p[0] + p[2])) + 12 - x;
    const h = Math.max(...puffs.map((p) => p[1] + p[2])) + 12 - y;
    return group("smoke_" + (i + 1), { x, y, w, h }, cloud(puffs));
  });

// ---- draught and breath: long lines with a curl against round puffs, never the same shape
function signs(): string[] {
  const wind =
    "M1390 690 C1260 700 1110 668 1010 698 C968 712 948 684 968 670 C984 660 998 674 990 686 " +
    "M1390 734 C1260 750 1040 716 900 740 C850 734 852 686 886 684 C912 684 914 712 894 716 " +
    "M1390 778 C1260 764 1010 796 850 780 C810 778 780 776 750 784";
  const flake = (x: number, y: number, r: number): string =>
    [0, 60, 120]
      .map((deg) => {
        const [dx, dy] = [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];
        return `M${num(x - dx)} ${num(y - dy)} L${num(x + dx)} ${num(y + dy)}`;
      })
      .join(" ");
  const flakes = [
    flake(1060, 722, 15),
    flake(1156, 712, 13),
    flake(960, 766, 13),
    flake(1290, 716, 14),
  ].join(" ");
  const puff = (d: string): string[] => [
    path(d, solid(B.frost, B.mistS, 14)),
    path(d, { fill: B.frost }),
  ];
  const drop = (x: number, y: number, k: number): string =>
    path(
      `M${x} ${y} c${num(4 * k)} ${num(14 * k)} ${num(15 * k)} ${num(20 * k)} ` +
        `${num(15 * k)} ${num(33 * k)} a${num(15 * k)} ${num(15 * k)} 0 0 1 ${num(-30 * k)} 0 ` +
        `c0 ${num(-13 * k)} ${num(11 * k)} ${num(-19 * k)} ${num(15 * k)} ${num(-33 * k)} Z`,
      solid(B.frost, B.nightS, 7),
    );
  return [
    group("draught", { x: 740, y: 650, w: 660, h: 150 }, [
      path(wind, stroke(B.nightS, 20)),
      path(flakes, stroke(B.nightS, 12)),
      path(wind, stroke(B.frost, 10)),
      path(flakes, stroke(B.frost, 5)),
    ]),
    group("breath_blow", { x: 835, y: 610, w: 250, h: 115 }, [
      ...puff(disc(1064, 634, 10)),
      ...puff([disc(1022, 646, 18), disc(1004, 642, 14)].join(" ")),
      ...puff(
        [disc(944, 668, 32), disc(908, 656, 28), disc(902, 688, 27), disc(870, 674, 24)].join(" "),
      ),
    ]),
    group("breath_catch", { x: 975, y: 400, w: 130, h: 180 }, [
      drop(1012, 484, 1.75),
      drop(1056, 408, 1.45),
    ]),
  ];
}

// ---- the end pictures
const ember = (x: number, y: number, r: number): string[] => [
  path(
    `M${num(x - r)} ${num(y + r * 0.7)} C${num(x - r * 1.05)} ${num(y - r * 0.5)} ` +
      `${num(x - r * 0.3)} ${num(y - r)} ${num(x + r * 0.2)} ${num(y - r * 0.9)} ` +
      `C${num(x + r * 1.1)} ${num(y - r * 0.6)} ${num(x + r)} ${num(y + r * 0.3)} ` +
      `${num(x + r * 0.9)} ${num(y + r * 0.7)} Z`,
    solid(F.brickS, B.nightS, 7),
  ),
  ellipse(x, y - r * 0.2, r * 0.6, r * 0.34, { fill: F.brick }),
  ellipse(x + r * 0.1, y - r * 0.3, r * 0.2, r * 0.12, { fill: F.fire }),
];
/** One log on its side with a pale sawn end, as in the cabin. */
const log = (): string[] => [
  path("M700 722 L836 722", stroke(B.deadS, 48)),
  path("M700 722 L836 722", stroke(B.wood, 32)),
  path("M704 716 L780 716", stroke(B.woodS, 5)),
  circle(836, 722, 13, { fill: B.ash }),
  circle(836, 722, 5, { fill: B.woodS }),
];
function finals(): string[] {
  // Soot blown out of the door: ragged, over the upper right of the ring and past it.
  const soot = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI * (1.06 + (i / 12) * 1.02);
    const [r, far] = i % 2 ? [42, 2] : [48, 16];
    const reach = DOOR.r + DOOR.ring + far;
    return disc(DOOR.x + Math.cos(a) * reach, DOOR.y + Math.sin(a) * reach, r);
  });
  return [
    group("final_poor", { x: 160, y: 240, w: 860, h: 560 }, [
      circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, solid(B.nightS, B.storm, DOOR.ring)),
      path(soot.join(" "), { fill: B.nightS, "fill-opacity": "0.82" }),
      path(
        "M650 716 C690 690 730 684 770 684 C812 684 852 692 890 716 C860 752 820 770 770 770 " +
          "C720 770 680 752 650 716 Z",
        solid(B.storm, B.stormS, 8),
      ),
      ...ember(716, 706, 30),
      ...ember(776, 692, 37),
      ...ember(832, 708, 28),
      ...cloud([
        [820, 516, 42],
        [764, 548, 54],
        [764, 472, 46],
        [682, 540, 66],
        [690, 462, 58],
        [592, 506, 74],
        [486, 506, 78],
        [376, 484, 76],
        [280, 512, 56],
        [218, 540, 36],
        [430, 420, 70],
        [540, 410, 74],
        [640, 408, 56],
        [560, 322, 62],
        [470, 340, 56],
      ]),
    ]),
    group("final_fair", { x: 610, y: 535, w: 320, h: 225 }, [
      ...glow("final_fair_glow", 770, 660, 96, 0.4),
      ...log(),
      ...flameShape(
        "M738 702 C704 678 712 632 744 608 C770 586 774 570 754 550 C802 554 826 584 818 616 " +
          "C846 642 842 684 808 702 Z",
        "M752 700 C732 682 740 656 760 642 C776 630 782 620 774 606 C798 618 800 640 796 654 " +
          "C812 668 810 690 794 700 Z",
      ),
    ]),
    group("final_good", { x: 500, y: 315, w: 540, h: 495 }, [
      ...glow("final_good_glow", 770, 580, 262, 0.8),
      circle(DOOR.x, DOOR.y, DOOR.r + DOOR.ring / 2, solid(F.brickS, B.storm, DOOR.ring)),
      ...flameShape(
        "M712 744 C656 726 630 682 638 634 C608 596 612 516 646 440 C654 474 670 498 692 510 " +
          "C684 464 726 444 736 404 C784 426 810 466 808 506 C832 494 850 468 850 430 " +
          "C900 478 932 562 902 632 C910 684 884 726 828 744 Z",
        "M724 742 C684 722 672 690 682 660 C660 632 658 600 666 566 C680 590 696 602 716 608 " +
          "C708 570 744 548 742 498 C784 528 798 572 788 610 C812 600 828 582 834 554 " +
          "C864 594 872 634 852 664 C860 694 846 724 816 742 Z",
      ),
      path("M700 748 L840 748", stroke(B.nightS, 44)),
      path("M700 748 L840 748", stroke(F.brickS, 26)),
      path("M706 744 l22 10 l18 -14 l24 14 l22 -12 l26 10", stroke(F.fire, 7)),
    ]),
  ];
}

/**
 * Comic soot in the coordinates of mira.svg: three wiped smudges of different size, never a pair
 * (a pair reads as a moustache) and never a whole dark face. Eyes and mouth stay free.
 */
const sootFace = (): string => {
  const smudge = (dust: string, dark: string): string[] => [
    path(dust, { fill: B.nightS, "fill-opacity": "0.38" }),
    path(dark, { fill: B.nightS, "fill-opacity": "0.66" }),
  ];
  const wisp = (puffs: Puff[]): string[] => cloud(puffs, 6);
  return group("soot_face", { x: 730, y: 300, w: 140, h: 190 }, [
    ...smudge(
      "M748 436 C756 440 768 444 779 446 C789 449 788 461 780 465 C781 474 772 478 765 471 " +
        "C755 466 747 452 748 436 Z",
      "M751 444 C759 445 768 449 776 451 C783 454 781 460 774 461 C776 467 770 471 765 465 " +
        "C758 461 752 453 751 444 Z",
    ),
    ...smudge(
      "M797 449 C803 441 818 437 831 438 C837 440 836 447 829 448 C827 454 818 457 811 455 " +
        "C804 459 795 456 797 449 Z",
      "M801 449 C807 444 818 441 828 442 C831 444 829 446 824 446 C821 451 815 452 810 451 " +
        "C805 454 800 453 801 449 Z",
    ),
    ...smudge(
      "M812 472 C819 469 829 471 829 476 C825 482 815 484 809 482 C806 479 807 474 812 472 Z",
      "M814 475 C819 473 825 474 824 477 C820 480 814 481 811 479 C810 477 811 476 814 475 Z",
    ),
    // her hair still smokes a little
    ...wisp([
      [764, 360, 10],
      [774, 350, 11],
      [785, 358, 9],
    ]),
    ...wisp([
      [752, 330, 7],
      [761, 324, 9],
    ]),
  ]);
};

export function fireStove(): string {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">\n' +
    "  <!-- fire_stove: the close view of the fire minigame. Don't Give Up, issue #21. Made\n" +
    "       in-house by the AI team with tools/art/fire-stove.ts: edit there and run again.\n" +
    "       The groups are in the order they are painted; Mira stands between final_good and\n" +
    "       soot_face, which is drawn in the coordinates of mira.svg. -->\n" +
    [
      wallLeft(),
      wallRight(),
      stove(),
      ...flames(),
      ...wood(),
      ...marks(),
      ...smoke(),
      ...finals(),
      sootFace(),
      ...signs(),
    ]
      .join("\n")
      .replace(/^/gmu, "  ") +
    "\n</svg>\n"
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ?? "src/assets/minigames/fire_stove.svg";
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, fireStove());
  console.log(out);
}
