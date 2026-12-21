import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { isCastId } from "../src/game/cast-tag";
import { PLACEMENTS } from "../src/game/figure-placement";
import { figurePlan, type FigureSpec } from "../src/game/figure-plan";
import { coverFit } from "../src/game/scene-fit";
import {
  BACKGROUNDS,
  BUNDLES,
  FACE_BOXES,
  GLASS_FADE_MS,
  GLASS_FROM,
  GLASS_OVERRIDES,
  SCENE_IDS,
  bundleOf,
  codeOf,
  coveredShare,
  faceBoxes,
  faceCover,
  formatHash,
  glassFadeMs,
  headBoxes,
  parseHash,
  pickSample,
  wantsGlass,
  type LabState,
  type Lang,
  type Rect,
  type Sample,
  type SceneId,
  type Variant,
} from "../src/dev/variants-model";

// #132 bundle E, "50 % where the box covers a face" (architect's addendum, issuecomment-7821822274;
// BA decision issuecomment-7821862664). The API the developer builds in src/dev/variants-model.ts
// (names and shapes are the tester's reading of the addendum; the game copy of the build issue in
// src/game/box-glass.ts has the same names):
//   Variant gets a fifth field faces: "same" | "glass"
//   BUNDLES gets { id: "E", variant: { box: "low", button: "beside", bg: 90, choices: "side",
//     faces: "glass" }, recommended: true }; B is no longer recommended
//   formatHash writes "faces=glass" after choices only for glass;
//     parseHash: missing or wrong = same
//   GLASS_FROM = 0.2
//   FACE_BOXES: Record<figure file, Record<person, Rect>> in sheet px (same shape as heads)
//   GLASS_OVERRIDES:
//     Partial<Record<story scene, { line?: "solid"|"glass"; menu?: "solid"|"glass" }>>,
//     an empty object at the start (a plain mutable const, the tests set a row and remove it)
//   faceBoxes(figures: FigureSpec[]): { who: string; box: Rect }[]  (board px, as headBoxes)
//   faceCover({ figures, view, box }): { who: string; share: number }[]  (screen px, 0 to 1)
//   wantsGlass({ scene, figures, kind: "line" | "menu", view: {w, h}, box: Rect }): boolean
//   GLASS_FADE_MS = 200; glassFadeMs(reducedMotion: boolean): number (200, or 0 for a cut)

const root = resolve(__dirname, "..");
const data = JSON.parse(readFileSync(resolve(root, "src/dev/variants-data.json"), "utf8"));
const files = new Set(Object.keys(data.heads).filter(isCastId));

const E: Variant = {
  box: "low",
  button: "beside",
  bg: 90,
  choices: "side",
  faces: "glass",
};
const B: Variant = { ...E, faces: "same" };

const SIZES = [
  { w: 640, h: 360 },
  { w: 667, h: 375 },
  { w: 800, h: 360 },
  { w: 844, h: 390 },
  { w: 800, h: 300 },
] as const;

/**
 * The box of bundle B as measured on the real page (built with DGU_DEV_STUB=1, variants.html, the
 * .story-screen__box rect, EN and HU alike, at all five window sizes): 68.4 px for any story line,
 * 94 px for a menu of two, and for a menu of five 197.2 px on the 640 and 667 px wide windows and
 * 152.4 px on the 720 px wide box of the wider ones. Full width, 8 px from the edges.
 */
function boxOf(id: SceneId, view: { w: number; h: number }): Rect {
  const menu = id === "menu2" ? 94 : id === "menu5" ? (view.w <= 667 ? 197.2 : 152.4) : 0;
  const hh = menu || 68.4;
  const w = Math.min(720, view.w - 16);
  return { x: (view.w - w) / 2, y: view.h - 8 - hh, w, h: hh };
}
const kindOf = (id: SceneId): "line" | "menu" =>
  id === "menu2" || id === "menu5" ? "menu" : "line";

function plan(id: SceneId, lang: Lang): { s: Sample; figures: FigureSpec[] } {
  const s = pickSample(data, id, lang);
  return { s, figures: figurePlan(s.scene, { cast: s.cast, look: "worn" } as never, files) };
}

/** A face of the plan in screen px, worked out here and not by the module under test. */
function faceOnScreen(
  figures: ReturnType<typeof plan>["figures"],
  who: string,
  view: { w: number; h: number },
): Rect {
  const f = coverFit(view.w, view.h);
  for (const spec of figures) {
    const b = (FACE_BOXES as Record<string, Record<string, Rect>>)[spec.file]?.[who];
    if (!b) continue;
    const p = spec.place;
    const x0 = p.x + (b.x - 800) * p.scale;
    const x1 = p.x + (b.x + b.w - 800) * p.scale;
    const x = p.flip ? 2 * p.x - x1 : x0;
    const y = p.y + (b.y - 800) * p.scale;
    return {
      x: f.x + x * f.scale,
      y: f.y + y * f.scale,
      w: (x1 - x0) * f.scale,
      h: b.h * p.scale * f.scale,
    };
  }
  throw new Error("no face " + who);
}

describe("#132 bundle E: the five switches and the five bundles", () => {
  it("E is the low box, Continue beside the text, 90 %, glass on covered faces", () => {
    expect(BUNDLES.find((b) => b.id === "E")?.variant).toEqual(E);
  });
  it("E is the recommended bundle, B is not, and the others do not change", () => {
    expect(BUNDLES.filter((b) => b.recommended).map((b) => b.id)).toEqual(["E"]);
    expect(BUNDLES.find((b) => b.id === "B")?.variant).toEqual(B);
    expect(BUNDLES.find((b) => b.id === "C")?.variant).toEqual({ ...B, bg: 80 });
    expect(BUNDLES.find((b) => b.id === "D")?.variant).toEqual({ ...B, bg: 75 });
  });
  it("only E has the faces switch on", () => {
    expect(BUNDLES.filter((b) => b.variant.faces === "glass").map((b) => b.id)).toEqual(["E"]);
  });
  it("bundleOf tells E from B by the faces switch only", () => {
    expect(bundleOf(E)).toBe("E");
    expect(bundleOf(B)).toBe("B");
    expect(bundleOf({ ...E, bg: 80 })).toBeUndefined();
    expect(codeOf(E)).toBe("E");
    expect(codeOf({ ...E, bg: 80 })).toContain("glass");
  });
  it("plain 50 % and 70 % are still marked too hard to read, not pickable, in no bundle", () => {
    for (const bg of [70, 50]) {
      const b = BACKGROUNDS.find((x) => x.value === bg);
      expect(b?.hardToRead, String(bg)).toBe(true);
      expect(b?.pickable, String(bg)).toBe(false);
    }
    for (const b of BUNDLES) expect([100, 90, 80, 75], b.id).toContain(b.variant.bg);
  });
});

describe("#132 bundle E: the address", () => {
  const state: LabState = { variant: E, scene: "menu5", lang: "hu" };
  it("glass is written as faces=glass after choices", () => {
    expect(formatHash(state)).toBe(
      "box=low&button=beside&bg=90&choices=side&faces=glass&scene=menu5&lang=hu",
    );
  });
  it("same is not written, so an address of bundle B stays what it was before E", () => {
    expect(formatHash({ ...state, variant: B })).toBe(
      "box=low&button=beside&bg=90&choices=side&scene=menu5&lang=hu",
    );
  });
  it("faces=glass round-trips, with or without the leading #", () => {
    const text = formatHash(state);
    expect(parseHash(text)).toEqual(state);
    expect(parseHash("#" + text)).toEqual(state);
  });
  it("old links without the part still work and mean same", () => {
    const old = "#box=today&button=below&bg=100&choices=side&scene=arrival&lang=en";
    const s = parseHash(old);
    expect(s.variant).toEqual({
      box: "today",
      button: "below",
      bg: 100,
      choices: "side",
      faces: "same",
    });
    expect(s.scene).toBe("arrival");
  });
  it("faces=same is accepted; a wrong value falls back to same", () => {
    expect(parseHash("#faces=same").variant.faces).toBe("same");
    for (const bad of ["#faces=on", "#faces=50", "#faces=", "#faces=GLASS", "#faces=glass,same"])
      expect(parseHash(bad).variant.faces, bad).toBe("same");
  });
  it("an empty address is still bundle B (the default does not move to E)", () => {
    expect(parseHash("").variant).toEqual(B);
  });
});

describe("#132 bundle E: the face boxes (brow to chin, not heads)", () => {
  const table: Record<string, Record<string, Rect>> = {
    mira: { mira: { x: 750, y: 397, w: 100, h: 92 } },
    lili: { lili: { x: 760, y: 448, w: 80, h: 68 } },
    dani: { dani: { x: 755, y: 580, w: 90, h: 62 } },
    family_huddle: {
      mira: { x: 750, y: 505, w: 102, h: 90 },
      lili: { x: 680, y: 630, w: 63, h: 41 },
      dani: { x: 845, y: 657, w: 100, h: 41 },
    },
    // the sitting Patch, from the brow to the chin (#104)
    dog: { dog: { x: 706, y: 555, w: 106, h: 91 } },
    // from the eye patch to the chin of the sleeping Patch (#114)
    dog_sleep: { dog: { x: 666, y: 695, w: 100, h: 100 } },
    // the head of standing Mira (#111)
    mira_basket: { mira: { x: 750, y: 397, w: 100, h: 92 } },
    // the face of standing Lili, moved and turned by 8 degrees as drawn (#112)
    lili_reading: { lili: { x: 776, y: 545, w: 89, h: 79 } },
    // the face of standing Lili, head turned by 5 degrees as drawn: the same margin (#113)
    lili_tag: { lili: { x: 762, y: 440, w: 81, h: 75 } },
    // seen from behind: nobody shows a face, so the row is empty (#110)
    family_walk: {},
  };
  it("the table is the architect's (sheet px, read from the art)", () => {
    expect(FACE_BOXES).toEqual(table);
  });
  it("every face box lies inside the head box of the same person and file, and is smaller", () => {
    for (const [file, people] of Object.entries(FACE_BOXES as Record<string, Record<string, Rect>>))
      for (const [who, f] of Object.entries(people)) {
        const h = data.heads[file]?.[who] as Rect | undefined;
        expect(h, file + " " + who).toBeDefined();
        const head = h as Rect;
        expect(f.x, file + who).toBeGreaterThanOrEqual(head.x);
        expect(f.y, file + who).toBeGreaterThanOrEqual(head.y);
        expect(f.x + f.w, file + who).toBeLessThanOrEqual(head.x + head.w);
        expect(f.y + f.h, file + who).toBeLessThanOrEqual(head.y + head.h);
        expect(f.w * f.h, file + who).toBeLessThan(head.w * head.h);
      }
  });
  it("every placed figure file that has head boxes has a face box for each of its people", () => {
    const placed = new Set<string>();
    for (const scene of Object.values(PLACEMENTS))
      for (const f of Object.keys(scene)) placed.add(f);
    const withHeads = [...placed].filter((f) => data.heads[f]);
    expect(withHeads.length).toBeGreaterThanOrEqual(4);
    for (const f of withHeads)
      expect(
        Object.keys((FACE_BOXES as Record<string, Record<string, Rect>>)[f] ?? {}).sort(),
        "a new pose needs a face box: " + f,
      ).toEqual(Object.keys(data.heads[f]).sort());
  });
  it("every placed figure file is an own key of heads and FACE_BOXES (#110)", () => {
    const placed = new Set<string>();
    for (const scene of Object.values(PLACEMENTS))
      for (const f of Object.keys(scene)) placed.add(f);
    for (const f of placed) {
      expect(Object.hasOwn(data.heads, f), "heads: " + f).toBe(true);
      expect(Object.hasOwn(FACE_BOXES, f), "FACE_BOXES: " + f).toBe(true);
    }
  });
  it("a file with an empty face row has no eye or face group in its SVG", () => {
    const empty = Object.entries(FACE_BOXES as Record<string, Record<string, Rect>>)
      .filter(([, people]) => Object.keys(people).length === 0)
      .map(([f]) => f);
    expect(empty, "an empty row is for a pose from behind").toContain("family_walk");
    for (const f of empty) {
      const svg = readFileSync(resolve(root, "src/assets/characters", f + ".svg"), "utf8");
      const ids = [...svg.matchAll(/\bid="([^"]*)"/gu)].map((m) => String(m[1]));
      expect(
        ids.filter((id) => /eye|face/iu.test(id)),
        f,
      ).toEqual([]);
    }
  });
  it("on the board, in every scene and cast, each face is inside its head box", () => {
    let checked = 0;
    for (const lang of ["en", "hu"] as const)
      for (const id of SCENE_IDS) {
        const { s, figures } = plan(id, lang);
        const heads = headBoxes(data, s);
        for (const fb of faceBoxes(figures)) {
          const head = heads.find((h) => h.who === fb.who);
          expect(head, id + " " + fb.who).toBeDefined();
          const h = (head as { box: Rect }).box;
          const eps = 1e-6;
          expect(fb.box.x).toBeGreaterThanOrEqual(h.x - eps);
          expect(fb.box.y).toBeGreaterThanOrEqual(h.y - eps);
          expect(fb.box.x + fb.box.w).toBeLessThanOrEqual(h.x + h.w + eps);
          expect(fb.box.y + fb.box.h).toBeLessThanOrEqual(h.y + h.h + eps);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(20);
  });
  it("faceBoxes gives one face per person of the plan and nothing for no cast", () => {
    expect(faceBoxes([])).toEqual([]);
    const { figures } = plan("arrival", "en");
    expect(
      faceBoxes(figures)
        .map((f) => f.who)
        .sort(),
    ).toEqual(["dani", "lili", "mira"]);
    expect(
      faceBoxes(plan("huddle_cart", "en").figures)
        .map((f) => f.who)
        .sort(),
    ).toEqual(["dani", "lili", "mira"]);
  });
});

describe("#132 bundle E: the rule, 20 % of one face", () => {
  it("the threshold is 0.2", () => {
    expect(GLASS_FROM).toBe(0.2);
  });
  const view = { w: 640, h: 360 };
  const { figures } = plan("arrival", "en");
  let dani: Rect = { x: 0, y: 0, w: 0, h: 0 };
  beforeAll(() => {
    dani = faceOnScreen(figures, "dani", view);
  });
  /** A full-width box that covers the lowest share of Dani's face (a face under its top edge). */
  const coveringFromBelow = (share: number): Rect => ({
    x: 0,
    y: dani.y + dani.h - share * dani.h,
    w: view.w,
    h: view.h,
  });
  const ask = (box: Rect, extra: Partial<Parameters<typeof wantsGlass>[0]> = {}): boolean =>
    wantsGlass({ scene: "cabin", figures, kind: "line", view, box, ...extra });

  it("faceCover reports the share of Dani's face under the box (my own geometry agrees)", () => {
    const c = faceCover({ figures, view, box: coveringFromBelow(0.5) });
    const d = c.find((x) => x.who === "dani");
    expect(d?.share).toBeCloseTo(0.5, 3);
    expect(coveredShare(dani, coveringFromBelow(0.5))).toBeCloseTo(0.5, 3);
    expect(c.find((x) => x.who === "mira")?.share).toBe(0);
  });
  it("just below the threshold (19.9 %) the box stays solid", () => {
    expect(ask(coveringFromBelow(0.199))).toBe(false);
  });
  it("just above the threshold (20.1 %) the box goes see-through", () => {
    expect(ask(coveringFromBelow(0.201))).toBe(true);
  });
  it("a face fully covered, and a box that covers no face", () => {
    expect(ask(coveringFromBelow(1))).toBe(true);
    expect(ask({ x: 0, y: 300, w: 640, h: 60 })).toBe(false);
  });
  it("an edge that only touches the face does not count", () => {
    expect(ask({ x: 0, y: dani.y + dani.h, w: view.w, h: 100 })).toBe(false);
  });
  it("the box beside the face (outside its width) does not count", () => {
    const beside: Rect = { x: dani.x + dani.w + 1, y: dani.y, w: 100, h: dani.h };
    expect(ask(beside)).toBe(false);
  });
  it("hair and hat do not count: a box over the head above the face switches nothing", () => {
    const head = headBoxes(data, plan("arrival", "en").s).find((h) => h.who === "dani");
    const hb = (head as { box: Rect }).box;
    const f = coverFit(view.w, view.h);
    const headTop = f.y + hb.y * f.scale;
    // the part of the head above the brow: from the top of the head down to the top of the face
    const over: Rect = { x: 0, y: headTop - 1, w: view.w, h: dani.y - headTop + 1 };
    const headOnScreen: Rect = {
      x: f.x + hb.x * f.scale,
      y: headTop,
      w: hb.w * f.scale,
      h: hb.h * f.scale,
    };
    expect(coveredShare(headOnScreen, over)).toBeGreaterThan(0.2);
    expect(ask(over)).toBe(false);
  });
  it("the share of one face counts, not the sum of the faces", () => {
    // 15 % of Dani and nothing else: below 20 %, so the box stays solid, with any number of faces
    expect(figures.length).toBe(3);
    expect(ask(coveringFromBelow(0.15))).toBe(false);
  });
  it("no cast: never see-through, whatever the box", () => {
    expect(
      wantsGlass({
        scene: "cabin",
        figures: [],
        kind: "line",
        view,
        box: { x: 0, y: 0, w: 640, h: 360 },
      }),
    ).toBe(false);
  });
  it("the decision does not depend on the kind of screen: same box, same answer", () => {
    const box = coveringFromBelow(0.9);
    expect(ask(box, { kind: "menu" })).toBe(ask(box, { kind: "line" }));
  });
  it("it is a plain function of its input: asking twice gives the same answer", () => {
    const box = coveringFromBelow(0.4);
    expect(ask(box)).toBe(ask(box));
  });
  it("upright phones and big windows are off", () => {
    const box = { x: 0, y: 0, w: 360, h: 640 };
    expect(
      wantsGlass({ scene: "cabin", figures, kind: "line", view: { w: 360, h: 640 }, box }),
    ).toBe(false);
    expect(
      wantsGlass({
        scene: "cabin",
        figures,
        kind: "line",
        view: { w: 1280, h: 720 },
        box: { x: 0, y: 0, w: 1280, h: 720 },
      }),
    ).toBe(false);
    expect(
      wantsGlass({
        scene: "cabin",
        figures,
        kind: "line",
        view: { w: 800, h: 481 },
        box: { x: 0, y: 0, w: 800, h: 481 },
      }),
    ).toBe(false);
  });
  it("a window 480 px high, sideways, still counts as a sideways phone", () => {
    const v = { w: 800, h: 480 };
    expect(
      wantsGlass({
        scene: "cabin",
        figures,
        kind: "line",
        view: v,
        box: { x: 0, y: 0, w: 800, h: 480 },
      }),
    ).toBe(true);
  });
});

describe("#132 bundle E: the per-scene override, solid or glass only", () => {
  const view = { w: 640, h: 360 };
  const { figures } = plan("arrival", "en");
  const covered: Rect = { x: 0, y: 100, w: 640, h: 260 };
  const free: Rect = { x: 0, y: 340, w: 640, h: 20 };
  const ask = (scene: string, kind: "line" | "menu", box: Rect): boolean =>
    wantsGlass({ scene, figures, kind, view, box });
  const set = (rows: typeof GLASS_OVERRIDES): void => {
    const target = GLASS_OVERRIDES as Record<string, unknown>;
    for (const k of Object.keys(target)) Reflect.deleteProperty(target, k);
    Object.assign(target, rows);
  };
  const clear = (): void => set({});

  it("the table is empty at the start", () => {
    expect(GLASS_OVERRIDES).toEqual({});
  });
  it("without a row the rule decides", () => {
    clear();
    expect(ask("cabin", "line", covered)).toBe(true);
    expect(ask("cabin", "line", free)).toBe(false);
  });
  it("line: solid keeps the box solid where the rule would turn it see-through", () => {
    try {
      set({ cabin: { line: "solid" } });
      expect(ask("cabin", "line", covered)).toBe(false);
    } finally {
      clear();
    }
  });
  it("line: glass makes the box see-through where the rule would keep it solid", () => {
    try {
      set({ cabin: { line: "glass" } });
      expect(ask("cabin", "line", free)).toBe(true);
    } finally {
      clear();
    }
  });
  it("a line row does not touch the menu of the same scene, and a menu row not the line", () => {
    try {
      set({ cabin: { line: "solid" } });
      expect(ask("cabin", "menu", covered)).toBe(true);
      set({ cabin: { menu: "glass" } });
      expect(ask("cabin", "line", free)).toBe(false);
      expect(ask("cabin", "menu", free)).toBe(true);
      set({ cabin: { menu: "solid" } });
      expect(ask("cabin", "line", covered)).toBe(true);
      expect(ask("cabin", "menu", covered)).toBe(false);
    } finally {
      clear();
    }
  });
  it("a row for another scene changes nothing here", () => {
    try {
      set({ cabin_loft: { line: "solid", menu: "solid" } });
      expect(ask("cabin", "line", covered)).toBe(true);
      expect(ask("cabin", "menu", covered)).toBe(true);
    } finally {
      clear();
    }
  });
  it("a row with a free percentage or any other word is ignored, the answer is a boolean", () => {
    try {
      set({ cabin: { line: "50" as never, menu: "solid " as never } });
      expect(ask("cabin", "line", covered)).toBe(true);
      expect(ask("cabin", "line", free)).toBe(false);
      expect(ask("cabin", "menu", covered)).toBe(true);
      expect(typeof ask("cabin", "line", covered)).toBe("boolean");
    } finally {
      clear();
    }
  });
});

describe("#132 bundle E: which scenes switch at the five sizes, EN and HU", () => {
  // The table of the addendum (section 1). A scene not named stays at 90 % (bundle B).
  const glassAt: Record<string, string[]> = {
    menu5: ["640x360", "667x375", "800x300"],
    huddle_cart: ["800x300"],
  };
  for (const lang of ["en", "hu"] as const)
    for (const id of SCENE_IDS)
      for (const view of SIZES) {
        const key = view.w + "x" + view.h;
        const want = glassAt[id]?.includes(key) ?? false;
        it(lang + " " + id + " at " + key + ": " + (want ? "50 %" : "stays 90 %"), () => {
          const { s, figures } = plan(id, lang);
          const got = wantsGlass({
            scene: s.scene,
            figures,
            kind: kindOf(id),
            view,
            box: boxOf(id, view),
          });
          expect(got).toBe(want);
        });
      }
  it("at 800 x 300 the huddle covers Dani whole and Lili over a half, as the table says", () => {
    const view = { w: 800, h: 300 };
    const { figures } = plan("huddle_cart", "en");
    const c = faceCover({ figures, view, box: boxOf("huddle_cart", view) });
    expect(c.find((x) => x.who === "dani")?.share).toBeGreaterThan(0.95);
    const lili = c.find((x) => x.who === "lili")?.share ?? 0;
    expect(lili).toBeGreaterThan(0.4);
    expect(lili).toBeLessThan(0.8);
  });
  it("at 640 x 360 in the five-choice scene Dani's face is covered whole", () => {
    const view = { w: 640, h: 360 };
    const { figures } = plan("menu5", "en");
    const c = faceCover({ figures, view, box: boxOf("menu5", view) });
    expect(c.find((x) => x.who === "dani")?.share).toBeGreaterThan(0.95);
  });
});

describe("#132 bundle E: fade and cut", () => {
  it("the fade is 200 ms", () => {
    expect(GLASS_FADE_MS).toBe(200);
  });
  it("with reduced motion it is a cut (0 ms), without it 200 ms", () => {
    expect(glassFadeMs(false)).toBe(200);
    expect(glassFadeMs(true)).toBe(0);
  });
});
