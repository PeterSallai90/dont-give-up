import { describe, expect, it } from "vitest";
import type { CastId } from "../src/game/cast-tag";
import { figurePlan, type FigureSpec } from "../src/game/figure-plan";
import { PLACEMENTS } from "../src/game/figure-placement";
import { coverFit } from "../src/game/scene-fit";
import type { Rect } from "../src/game/face-cover";
import { GLASS_FROM, GLASS_OVERRIDES, wantsGlass } from "../src/game/box-glass";
import { storyScreens } from "../tools/art/story-box";

// #150 AC 1, 2, 4, 5: the see-through rule, src/game/box-glass.ts (pure).
//   GLASS_FROM = 0.2
//   GLASS_OVERRIDES: Partial<Record<scene, { line?: "solid"|"glass"; menu?: "solid"|"glass" }>>
//   wantsGlass({ scene, figures, kind: "line"|"menu", view: {w,h}, box }, overrides?): boolean
// The faces below are literal numbers (sheet px) and the screen geometry is worked out here, so
// no test asks the module under test where a face is.

type Person = "mira" | "lili" | "dani" | "dog";
const FACES: readonly { scene: string; file: CastId; who: Person; face: Rect }[] = [
  { scene: "cabin", file: "mira", who: "mira", face: { x: 750, y: 397, w: 100, h: 92 } },
  { scene: "cabin", file: "lili", who: "lili", face: { x: 760, y: 448, w: 80, h: 68 } },
  { scene: "cabin", file: "dani", who: "dani", face: { x: 755, y: 580, w: 90, h: 62 } },
  // Patch: sitting at the cart, sleeping in the cabin nights (owner answer Q1 b).
  { scene: "cart_camp", file: "dog", who: "dog", face: { x: 706, y: 555, w: 106, h: 91 } },
  { scene: "cabin", file: "dog_sleep", who: "dog", face: { x: 666, y: 695, w: 100, h: 100 } },
];

const FILES: ReadonlySet<CastId> = new Set<CastId>([
  "mira",
  "lili",
  "dani",
  "dog",
  "dog_sleep",
  "family_huddle",
]);
const VIEW = { w: 800, h: 300 };
const plan = (scene: string, cast: CastId[]): FigureSpec[] =>
  figurePlan(scene, { cast, look: "worn" }, FILES);

function onScreen(scene: string, file: CastId, face: Rect, view = VIEW): Rect {
  const p = PLACEMENTS[scene]?.[file];
  if (!p) throw new Error("no placement " + scene + " " + file);
  const f = coverFit(view.w, view.h);
  const x0 = p.x + (face.x - 800) * p.scale;
  const x1 = p.x + (face.x + face.w - 800) * p.scale;
  return {
    x: f.x + (p.flip ? 2 * p.x - x1 : x0) * f.scale,
    y: f.y + (p.y + (face.y - 800) * p.scale) * f.scale,
    w: (x1 - x0) * f.scale,
    h: face.h * p.scale * f.scale,
  };
}

/** A box over the whole width that covers the lowest `share` of the face. */
const fromBelow = (face: Rect, share: number): Rect => ({
  x: 0,
  y: face.y + face.h - share * face.h,
  w: VIEW.w,
  h: 600,
});

describe("#150 AC 1, 2: 20 % of one face, at 19 % the box stays 90 %", () => {
  it("the threshold is 0.2", () => {
    expect(GLASS_FROM).toBe(0.2);
  });
  for (const c of FACES)
    describe(c.file + " in " + c.scene, () => {
      const ask = (share: number): boolean =>
        wantsGlass({
          scene: c.scene,
          figures: plan(c.scene, [c.file]),
          kind: "line",
          view: VIEW,
          box: fromBelow(onScreen(c.scene, c.file, c.face), share),
        });
      it("19 % covered: 90 %", () => expect(ask(0.19)).toBe(false));
      // 1e-9 above, so that rounding of the screen geometry does not decide the boundary.
      it("20 % covered: 50 %", () => expect(ask(0.2 + 1e-9)).toBe(true));
      it("21 % and fully covered: 50 %", () => {
        expect(ask(0.21)).toBe(true);
        expect(ask(1)).toBe(true);
      });
      it("not covered: 90 %", () => expect(ask(0)).toBe(false));
    });

  it("AC 2: the same screen is 90 % without the sleeping Patch and 50 % with him", () => {
    // The line box of #139 at 800 x 300 (720 x 68.4 px, 8 px above the bottom edge).
    const box = { x: 40, y: 223.6, w: 720, h: 68.4 };
    const ask = (cast: CastId[]): boolean =>
      wantsGlass({
        scene: "cabin",
        figures: plan("cabin", cast),
        kind: "line",
        view: VIEW,
        box,
      });
    expect(ask(["family_huddle"])).toBe(false);
    expect(ask(["family_huddle", "dog_sleep"])).toBe(true);
  });
  it("it is a pure function of its input", () => {
    const face = onScreen("cabin", "dani", { x: 755, y: 580, w: 90, h: 62 });
    const a = {
      scene: "cabin",
      figures: plan("cabin", ["dani"]),
      kind: "menu" as const,
      view: VIEW,
      box: fromBelow(face, 0.5),
    };
    expect(wantsGlass(a)).toBe(true);
    expect(wantsGlass(a)).toBe(true);
  });
});

describe("#150 AC 1: sideways phones only", () => {
  const figures = plan("cabin", ["dani"]);
  const all = { x: 0, y: 0, w: 4000, h: 4000 };
  for (const view of [
    { w: 360, h: 640 },
    { w: 1280, h: 720 },
    { w: 800, h: 481 },
    { w: 568, h: 320 },
  ])
    it(view.w + " x " + view.h + " is never see-through, not even with a glass row", () => {
      const a = { scene: "cabin", figures, kind: "line" as const, view, box: all };
      expect(wantsGlass(a)).toBe(false);
      expect(wantsGlass(a, { cabin: { line: "glass" } })).toBe(false);
    });
  it("480 px high and 640 px wide still counts", () => {
    for (const view of [
      { w: 800, h: 480 },
      { w: 640, h: 360 },
    ])
      expect(wantsGlass({ scene: "cabin", figures, kind: "line", view, box: all })).toBe(true);
  });
});

describe("#150 AC 4, 5: no cast, overrides", () => {
  const all = { x: 0, y: 0, w: 800, h: 300 };
  const none = { x: 0, y: 299, w: 800, h: 1 };
  const figures = plan("cabin", ["dani"]);
  const base = { scene: "cabin", figures, kind: "line" as const, view: VIEW };

  it("no cast is never see-through, also not with a glass row", () => {
    const a = { ...base, figures: [], box: all };
    expect(wantsGlass(a)).toBe(false);
    expect(wantsGlass(a, { cabin: { line: "glass", menu: "glass" } })).toBe(false);
  });
  it("without a row the rule alone decides", () => {
    expect(wantsGlass({ ...base, box: all }, {})).toBe(true);
    expect(wantsGlass({ ...base, box: none }, {})).toBe(false);
  });
  it("a row wins over the rule, both ways", () => {
    expect(wantsGlass({ ...base, box: all }, { cabin: { line: "solid" } })).toBe(false);
    expect(wantsGlass({ ...base, box: none }, { cabin: { line: "glass" } })).toBe(true);
  });
  it("line and menu are separate", () => {
    const rows = { cabin: { line: "solid" as const } };
    expect(wantsGlass({ ...base, kind: "menu", box: all }, rows)).toBe(true);
    expect(wantsGlass({ ...base, box: all }, { cabin: { menu: "solid" } })).toBe(true);
    expect(wantsGlass({ ...base, kind: "menu", box: all }, { cabin: { menu: "solid" } })).toBe(
      false,
    );
  });
  it("a row of another scene, and any other word, changes nothing", () => {
    expect(wantsGlass({ ...base, box: all }, { cabin_loft: { line: "solid" } })).toBe(true);
    const odd = { cabin: { line: "50" as never } };
    expect(wantsGlass({ ...base, box: all }, odd)).toBe(true);
    expect(wantsGlass({ ...base, box: none }, odd)).toBe(false);
  });
});

// The walk is slow and the same for every table: build it once.
let cached: ReturnType<typeof storyScreens> | undefined;
/** What is wrong with a table of overrides, judged against the screens of the story walk. */
function rowProblems(rows: Record<string, unknown>): string[] {
  const screens = (cached ??= storyScreens());
  const out: string[] = [];
  for (const [scene, row] of Object.entries(rows)) {
    const mine = screens.filter((s) => s.scene === scene);
    if (mine.length === 0) out.push(scene + ": unknown scene id");
    for (const [kind, value] of Object.entries(row as Record<string, unknown>)) {
      if (kind !== "line" && kind !== "menu") out.push(scene + ": unknown key " + kind);
      else if (value !== "solid" && value !== "glass") out.push(scene + ": bad value " + value);
      else if (
        value === "glass" &&
        !mine.some((s) => s.cast !== "" && (s.options === undefined) === (kind === "line"))
      )
        out.push(scene + " " + kind + ": glass on a screen with no cast");
    }
  }
  return out;
}

describe("#150 AC 5: GLASS_OVERRIDES names real scenes and only solid or glass", () => {
  it("every row of the table is sound", () => {
    expect(rowProblems(GLASS_OVERRIDES)).toEqual([]);
  }, 120_000);
  it("the check itself fails on each kind of bad row (end line and intro are no scene ids)", () => {
    expect(rowProblems({ nowhere: { line: "solid" } })).toHaveLength(1);
    expect(rowProblems({ intro: { line: "glass" } })).not.toEqual([]);
    expect(rowProblems({ end: { line: "glass" } })).not.toEqual([]);
    expect(rowProblems({ wood_road: { line: "glass" } })).toHaveLength(1);
    expect(rowProblems({ cabin: { line: "80" } })).toHaveLength(1);
    expect(rowProblems({ cabin: { intro: "solid" } })).toHaveLength(1);
    expect(rowProblems({ cabin: { line: "glass", menu: "solid" } })).toEqual([]);
  }, 120_000);
});
