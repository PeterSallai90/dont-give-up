import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AIM,
  BACKGROUNDS,
  BUNDLES,
  SCENE_IDS,
  bundleOf,
  checkAims,
  choiceGrid,
  choiceLayout,
  contrastOnWhite,
  coveredShare,
  formatHash,
  meetsTextContrast,
  parseHash,
  pickSample,
  stats,
  type AimInput,
  type LabState,
  type Variant,
} from "../src/dev/variants-model";

// #132 step 1: the pure logic of the variants page (src/dev/variants-model.ts, no DOM, no Pixi).
// The API the developer builds (names and shapes are the tester's reading of the technical plan):
//   Variant { box: "today"|"low"; button: "below"|"beside"; bg: 100|90|80|75|70|50;
//             choices: "stacked"|"side" }
//   LabState { variant: Variant; scene: SceneId; lang: "en"|"hu" }
//   BACKGROUNDS: { value, pickable, hardToRead }[] in the order 100, 90, 80, 75, 70, 50
//   BUNDLES: { id: "A"|"B"|"C"|"D"; variant: Variant; recommended: boolean }[]
//   bundleOf(variant): the id of the bundle with exactly that combination, or undefined
//   parseHash(text) / formatHash(state): the address, with or without a leading "#"
//   pickSample(data, scene, lang): { text: string; choices: string[] } (more fields allowed)
//     where data is the parsed src/dev/variants-data.json
//   stats(numbers): { median, p90, max }; median of an even count is the mean of the two middle
//     values, p90 is the nearest rank (the ceil(0.9 n)-th smallest value)
//   coveredShare(face, box): share (0 to 1) of the face rectangle that lies inside the box
//     rectangle; rectangles are { x, y, w, h } in screen px; opacity plays no part
//   contrastOnWhite(bg, "text" | "frame"): ratio of the story text (or the box frame) against
//     the box colour at bg percent laid over pure white
//   meetsTextContrast(bg): the text ratio is at least 4.5
//   checkAims(input): pass or fail per aim item (see AimInput below)
//   choiceGrid(count) and choiceLayout(lineCounts): the side-by-side rule

const root = resolve(__dirname, "..");
const data: unknown = JSON.parse(readFileSync(resolve(root, "src/dev/variants-data.json"), "utf8"));

const B: Variant = { box: "low", button: "beside", bg: 90, choices: "side", faces: "same" };

describe("#132 AC 6: the five switches and the five named bundles", () => {
  it("the background switch runs 100, 90, 80, 75, 70, 50 in that order", () => {
    expect(BACKGROUNDS.map((b) => b.value)).toEqual([100, 90, 80, 75, 70, 50]);
  });
  it("only 100, 90, 80 and 75 can be picked; 70 and 50 are marked too hard to read", () => {
    expect(BACKGROUNDS.filter((b) => b.pickable).map((b) => b.value)).toEqual([100, 90, 80, 75]);
    for (const b of BACKGROUNDS) expect(b.hardToRead, String(b.value)).toBe(!b.pickable);
    expect(BACKGROUNDS.filter((b) => b.hardToRead).map((b) => b.value)).toEqual([70, 50]);
  });
  it("A is today's box, solid, choices side by side", () => {
    expect(BUNDLES.find((b) => b.id === "A")?.variant).toEqual({
      box: "today",
      button: "below",
      bg: 100,
      choices: "side",
      faces: "same",
    });
  });
  it("B is the low box, Continue beside the text, 90 %, side by side", () => {
    expect(BUNDLES.find((b) => b.id === "B")?.variant).toEqual(B);
  });
  it("C is B at 80 %, D is B at 75 % (not 70)", () => {
    expect(BUNDLES.find((b) => b.id === "C")?.variant).toEqual({ ...B, bg: 80 });
    expect(BUNDLES.find((b) => b.id === "D")?.variant).toEqual({ ...B, bg: 75 });
  });
  it("there are exactly five bundles A to E and only E is recommended (BA decision 2026-12-17)", () => {
    expect(BUNDLES.map((b) => b.id)).toEqual(["A", "B", "C", "D", "E"]);
    expect(BUNDLES.filter((b) => b.recommended).map((b) => b.id)).toEqual(["E"]);
  });
  it("no bundle uses a background that fails the text contrast", () => {
    for (const b of BUNDLES) {
      expect(BACKGROUNDS.find((x) => x.value === b.variant.bg)?.pickable, b.id).toBe(true);
      expect(meetsTextContrast(b.variant.bg), b.id).toBe(true);
    }
  });
  it("bundleOf finds a bundle by its combination and nothing for a changed switch", () => {
    for (const b of BUNDLES) expect(bundleOf(b.variant)).toBe(b.id);
    expect(bundleOf({ ...B, bg: 70 })).toBeUndefined();
    expect(bundleOf({ ...B, choices: "stacked" })).toBeUndefined();
  });
});

describe("#132 AC 3: contrast against pure white, calculated", () => {
  const text: [number, number][] = [
    [100, 10.56],
    [90, 7.73],
    [80, 5.65],
    [75, 4.85],
    [70, 4.18],
    [50, 2.43],
  ];
  const frame: [number, number][] = [
    [100, 4.21],
    [90, 3.08],
    [80, 2.25],
    [75, 1.93],
    [70, 1.67],
    [50, 1.03],
  ];
  for (const [bg, want] of text)
    it("text at " + bg + " % is " + want, () => {
      expect(Math.abs(contrastOnWhite(bg, "text") - want)).toBeLessThan(0.006);
    });
  for (const [bg, want] of frame)
    it("frame at " + bg + " % is " + want, () => {
      expect(Math.abs(contrastOnWhite(bg, "frame") - want)).toBeLessThan(0.006);
    });
  it("a value under 4.5 : 1 fails, from 4.5 up passes", () => {
    expect(text.filter(([bg]) => meetsTextContrast(bg)).map(([bg]) => bg)).toEqual([
      100, 90, 80, 75,
    ]);
    expect(meetsTextContrast(70)).toBe(false);
    expect(meetsTextContrast(50)).toBe(false);
  });
  it("the contrast falls as the box gets more see-through", () => {
    let last = Infinity;
    for (const [bg] of text) {
      const c = contrastOnWhite(bg, "text");
      expect(c).toBeLessThan(last);
      last = c;
    }
  });
});

describe("#132: the address round trip", () => {
  const values = {
    box: ["today", "low"],
    button: ["below", "beside"],
    bg: [100, 90, 80, 75, 70, 50],
    choices: ["stacked", "side"],
    faces: ["same", "glass"],
  } as const;
  it("every combination, scene and language survives format then parse", () => {
    let n = 0;
    for (const box of values.box)
      for (const button of values.button)
        for (const bg of values.bg)
          for (const choices of values.choices)
            for (const faces of values.faces)
              for (const lang of ["en", "hu"] as const) {
                const scene = SCENE_IDS[n++ % SCENE_IDS.length];
                const state = {
                  variant: { box, button, bg, choices, faces },
                  scene,
                  lang,
                } as LabState;
                expect(parseHash(formatHash(state))).toEqual(state);
              }
    expect(n).toBe(192);
  });
  it("every scene survives the round trip", () => {
    for (const scene of SCENE_IDS) {
      const state: LabState = { variant: B, scene, lang: "hu" };
      expect(parseHash(formatHash(state))).toEqual(state);
    }
  });
  it("the address is the one of the plan, with or without the leading #", () => {
    const state: LabState = { variant: B, scene: "arrival", lang: "hu" };
    const text = formatHash(state).replace(/^#/u, "");
    expect(text).toBe("box=low&button=beside&bg=90&choices=side&scene=arrival&lang=hu");
    expect(parseHash("#" + text)).toEqual(state);
    expect(parseHash(text)).toEqual(state);
  });
  it("an empty or broken address falls back to bundle B at the arrival", () => {
    const fallback = parseHash("");
    expect(fallback.variant).toEqual(B);
    expect(fallback.scene).toBe("arrival");
    for (const bad of ["#", "#%%%", "#box=huge&button=x&bg=42&choices=?&scene=nowhere", "#=&&="])
      expect(parseHash(bad), bad).toEqual(fallback);
  });
  it("a half broken address still gives only valid values", () => {
    const s = parseHash("#box=low&bg=42&scene=nowhere&lang=de");
    expect(["today", "low"]).toContain(s.variant.box);
    expect(BACKGROUNDS.map((b) => b.value)).toContain(s.variant.bg);
    expect(SCENE_IDS).toContain(s.scene);
    expect(["en", "hu"]).toContain(s.lang);
  });
});

describe("#132: every scene finds a real line in both languages", () => {
  for (const id of [
    "arrival",
    "longest_cabin",
    "menu2",
    "menu5",
    "loft",
    "gate",
    "cart",
    "huddle_night",
    "huddle_cart",
    "clearing",
    "footpath",
    "hu_longest_line",
  ])
    it("scene id " + id + " exists", () => expect(SCENE_IDS).toContain(id));
  it("pickSample gives a non-empty line for every scene id, EN and HU", () => {
    for (const lang of ["en", "hu"] as const)
      for (const scene of SCENE_IDS) {
        const s = pickSample(data as never, scene, lang);
        expect(s.text.trim(), scene + " " + lang).not.toBe("");
        expect(Array.isArray(s.choices), scene + " " + lang).toBe(true);
      }
  });
  it("the arrival is the first cabin line with the trio, a line without a menu", () => {
    const en = pickSample(data as never, "arrival", "en");
    expect(en.text).toContain("Inside there is dust, a cold stove");
    expect(en.choices).toEqual([]);
    const hu = pickSample(data as never, "arrival", "hu");
    expect(hu.text).toContain("Bent por, hideg kályha");
    expect(hu.choices).toEqual([]);
  });
  it("menu2 is the stove or wall menu, in both languages", () => {
    expect(pickSample(data as never, "menu2", "en").choices).toEqual([
      "Light the stove",
      "Patch the hole in the wall",
    ]);
    expect(pickSample(data as never, "menu2", "hu").choices).toEqual([
      "A kályha begyújtása",
      "A fal befoltozása",
    ]);
  });
  it("menu5 has five options, and the Hungarian one is the same menu", () => {
    const en = pickSample(data as never, "menu5", "en");
    const hu = pickSample(data as never, "menu5", "hu");
    expect(en.choices).toHaveLength(5);
    expect(hu.choices).toHaveLength(5);
    expect(hu.choices).not.toEqual(en.choices);
  });
  it("the Hungarian longest line has no menu and is longer than the arrival line", () => {
    const s = pickSample(data as never, "hu_longest_line", "hu");
    expect(s.choices).toEqual([]);
    expect(s.text.length).toBeGreaterThan(pickSample(data as never, "arrival", "hu").text.length);
  });
});

describe("#132 AC 1: median, 90th percentile and maximum", () => {
  it("an odd count has the middle value as median", () => {
    expect(stats([5, 1, 3])).toEqual({ median: 3, p90: 5, max: 5 });
  });
  it("an even count has the mean of the two middle values", () => {
    expect(stats([4, 1, 3, 2]).median).toBe(2.5);
  });
  it("p90 is the nearest rank: 10 values give the 9th, 11 values the 10th", () => {
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(stats(ten).p90).toBe(9);
    expect(stats([...ten, 11]).p90).toBe(10);
    expect(stats(ten).max).toBe(10);
  });
  it("one value is its own median, p90 and max", () => {
    expect(stats([68])).toEqual({ median: 68, p90: 68, max: 68 });
  });
  it("the order of the input does not matter and the input is not changed", () => {
    const a = [9, 1, 5, 7, 3];
    expect(stats(a)).toEqual(stats([1, 3, 5, 7, 9]));
    expect(a).toEqual([9, 1, 5, 7, 3]);
  });
  it("an empty list is refused, not answered with NaN", () => {
    expect(() => stats([])).toThrow();
  });
});

describe("#132 AC 2: a face under the box counts as covered", () => {
  const box = { x: 8, y: 200, w: 624, h: 152 };
  it("a face above the box is not covered", () => {
    expect(coveredShare({ x: 100, y: 100, w: 40, h: 50 }, box)).toBe(0);
  });
  it("a face that only touches the top edge is not covered", () => {
    expect(coveredShare({ x: 100, y: 150, w: 40, h: 50 }, box)).toBe(0);
  });
  it("a face whose last pixel row is inside the box is covered by that share", () => {
    expect(coveredShare({ x: 100, y: 160, w: 40, h: 50 }, box)).toBeCloseTo(0.2, 6);
  });
  it("a face fully inside the box is covered whole", () => {
    expect(coveredShare({ x: 100, y: 220, w: 40, h: 50 }, box)).toBe(1);
  });
  it("a face beside the box (outside its width) is not covered", () => {
    expect(coveredShare({ x: 640, y: 250, w: 40, h: 50 }, box)).toBe(0);
  });
  it("a face half outside the box width is covered by the part inside", () => {
    expect(coveredShare({ x: 618, y: 250, w: 28, h: 40 }, box)).toBeCloseTo(0.5, 6);
  });
  it("there is no opacity parameter: the answer is the same whatever the background", () => {
    expect(coveredShare.length).toBe(2);
  });
});

describe("#132 AC 5: aims 1 to 4, pass or fail with the number", () => {
  // AimInput (one bundle on one screen): the screen size, the box width, the box heights in px
  // of the story lines without a menu (median, longest, longest Hungarian), of the menu of 2
  // options (no Continue) and of 5 options, the covered share of each face at the arrival (0 to
  // 1, optional), the smallest text size and the smallest target in px, and the focal groups
  // (reported only).
  const base: AimInput = {
    screen: { w: 640, h: 360 },
    boxWidth: 624,
    medianBox: 68,
    longestBox: 68,
    huLongestBox: 90,
    menu2Box: 115,
    menu5Box: 194,
    faces: { mira: 0, lili: 0, dani: 0 },
    minTextPx: 16,
    minTargetPx: { w: 44, h: 44 },
    focal: { wall_hole: 0.4 },
  };
  it("the constants are the BA numbers", () => {
    expect(AIM).toMatchObject({
      medianAreaShare: 0.25,
      longestAreaShare: 0.33,
      menu2MaxPx: 159,
      menu5MaxShare: 0.6,
      minTextPx: 16,
      minTargetPx: 44,
      huMaxShare: 0.4,
    });
  });
  it("bundle B's measured numbers pass every aim item", () => {
    const r = checkAims(base);
    expect(r.medianArea.pass).toBe(true);
    expect(r.longestArea.pass).toBe(true);
    expect(r.faces?.pass).toBe(true);
    expect(r.menu2.pass).toBe(true);
    expect(r.menu5.pass).toBe(true);
    expect(r.text.pass).toBe(true);
    expect(r.targets.pass).toBe(true);
    expect(r.huMarked).toBe(false);
  });
  it("the result carries the number next to each verdict", () => {
    const r = checkAims(base);
    expect(r.medianArea.value).toBeCloseTo((68 * 624) / (640 * 360), 6);
    expect(r.longestArea.value).toBeCloseTo((68 * 624) / (640 * 360), 6);
    expect(r.menu2.value).toBe(115);
    expect(r.menu5.value).toBeCloseTo(194 / 360, 6);
  });
  it("aim 1: the median line passes at 25 % of the area and fails above", () => {
    expect(checkAims({ ...base, medianBox: 92 }).medianArea.pass).toBe(true);
    expect(checkAims({ ...base, medianBox: 93 }).medianArea.pass).toBe(false);
  });
  it("aim 1: the longest line passes at 33 % of the area and fails above", () => {
    expect(checkAims({ ...base, longestBox: 121 }).longestArea.pass).toBe(true);
    expect(checkAims({ ...base, longestBox: 122 }).longestArea.pass).toBe(false);
  });
  it("aim 1: today's box (134 and 158 px) fails on 640 x 360", () => {
    const r = checkAims({ ...base, medianBox: 134, longestBox: 158 });
    expect(r.medianArea.pass).toBe(false);
    expect(r.longestArea.pass).toBe(false);
  });
  it("aim 1 uses the box width: on 800 x 360 the same height is a smaller share", () => {
    const wide = { ...base, screen: { w: 800, h: 360 }, boxWidth: 720 };
    expect(checkAims({ ...wide, longestBox: 132 }).longestArea.pass).toBe(true);
    expect(checkAims({ ...wide, longestBox: 133 }).longestArea.pass).toBe(false);
  });
  it("aim 2: any covered part of one face fails, whatever the other two", () => {
    expect(checkAims({ ...base, faces: { mira: 0, lili: 0, dani: 0.01 } }).faces?.pass).toBe(false);
    expect(checkAims({ ...base, faces: { mira: 0.5, lili: 0, dani: 0 } }).faces?.pass).toBe(false);
  });
  it("aim 2 is not judged where there are no faces to look at", () => {
    const noFaces: AimInput = { ...base };
    delete noFaces.faces;
    const r = checkAims(noFaces);
    expect(r.faces === undefined || r.faces.pass === undefined).toBe(true);
  });
  it("aim 3: the 2-option menu may be as high as today's longest box (159 px), not more", () => {
    expect(checkAims({ ...base, menu2Box: 159 }).menu2.pass).toBe(true);
    expect(checkAims({ ...base, menu2Box: 160 }).menu2.pass).toBe(false);
  });
  it("aim 3: the 5-option menu covers at most 60 % of the height", () => {
    expect(checkAims({ ...base, menu5Box: 216 }).menu5.pass).toBe(true);
    expect(checkAims({ ...base, menu5Box: 217 }).menu5.pass).toBe(false);
  });
  it("aim 3 for today's menus: 197 px (2 options) and 296 px (5) both fail", () => {
    const r = checkAims({ ...base, menu2Box: 197, menu5Box: 296 });
    expect(r.menu2.pass).toBe(false);
    expect(r.menu5.pass).toBe(false);
  });
  it("aim 4: text under 16 px fails; a target under 44 px in either direction fails", () => {
    expect(checkAims({ ...base, minTextPx: 15.9 }).text.pass).toBe(false);
    expect(checkAims({ ...base, minTargetPx: { w: 43, h: 44 } }).targets.pass).toBe(false);
    expect(checkAims({ ...base, minTargetPx: { w: 44, h: 43 } }).targets.pass).toBe(false);
  });
  it("AC 4: a Hungarian maximum over 40 % of the height is marked, 40 % is not", () => {
    expect(checkAims({ ...base, huLongestBox: 144 }).huMarked).toBe(false);
    expect(checkAims({ ...base, huLongestBox: 145 }).huMarked).toBe(true);
  });
  it("aim 5 (focal groups) is reported without a verdict", () => {
    const r = checkAims(base);
    expect(r.focal).toEqual({ wall_hole: 0.4 });
    expect(JSON.stringify(r.focal)).not.toMatch(/pass/u);
  });
});

describe("#132 (owner idea 4): choices side by side where they fit", () => {
  it("1 option takes the full width", () => {
    expect(choiceGrid(1)).toEqual({ columns: 1, rows: 1 });
  });
  it("2 options in 2 columns, 3 in 3, 4 in 2 x 2, 5 in 3 + 2 with the same cell size", () => {
    expect(choiceGrid(2)).toEqual({ columns: 2, rows: 1 });
    expect(choiceGrid(3)).toEqual({ columns: 3, rows: 1 });
    expect(choiceGrid(4)).toEqual({ columns: 2, rows: 2 });
    expect(choiceGrid(5)).toEqual({ columns: 3, rows: 2 });
  });
  it("every label at most two lines: side by side with the grid of the count", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const lines = Array.from({ length: n }, (_, i) => 1 + (i % 2));
      expect(choiceLayout(lines)).toEqual({ mode: "side", columns: choiceGrid(n).columns });
    }
  });
  it("one label of three lines stacks the whole menu, not only that option", () => {
    expect(choiceLayout([1, 3])).toEqual({ mode: "stacked", columns: 1 });
    expect(choiceLayout([1, 1, 2, 1, 3])).toEqual({ mode: "stacked", columns: 1 });
    expect(choiceLayout([3, 3, 3, 3])).toEqual({ mode: "stacked", columns: 1 });
  });
  it("exactly two lines still fits", () => {
    expect(choiceLayout([2, 2])).toEqual({ mode: "side", columns: 2 });
  });
  it("no options and more than five options stack", () => {
    expect(choiceLayout([])).toEqual({ mode: "stacked", columns: 1 });
    expect(choiceLayout([1, 1, 1, 1, 1, 1])).toEqual({ mode: "stacked", columns: 1 });
  });
});
