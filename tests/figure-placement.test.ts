import { describe, expect, it } from "vitest";
import { coverFit } from "../src/game/scene-fit";
import { placementApi, type CastId } from "./helpers/figure-api";
import {
  BOXES,
  CORE,
  cropHoldsCore,
  figureRect,
  FOCAL,
  BOX_EXCEPTIONS,
  GROUND,
  isBoxException,
  limitsOf,
  LIMITS,
  overlaps,
  partBoxes,
  rightLimit,
  ROWS,
  SCREENS,
} from "./helpers/figure-geometry";

// #107 AC 8, after the owner's answer Q1 a (D56) and the numbers of the plan addendum: the
// placements in src/game/figure-placement.ts follow the box rule on all six screens, from the
// data. The look and the closeness are the owner's judgment on the previews.

describe("AC 8: the data", () => {
  it("has the six scenes of the first table with their entries (more rows may come)", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const [scene, entries] of Object.entries(ROWS)) {
      for (const entry of entries) {
        const p = PLACEMENTS[scene]?.[entry];
        expect(p, `${scene} ${entry}`).toBeDefined();
        expect(Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.scale)).toBe(
          true,
        );
        expect(p?.scale ?? 0).toBeGreaterThan(0);
        expect(p?.scale ?? 9).toBeLessThanOrEqual(1.2);
      }
    }
  });

  it("every scene with figures has a row only for entries that have a figure box", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    for (const [scene, rows] of Object.entries(PLACEMENTS)) {
      for (const entry of Object.keys(rows)) {
        expect(FIGURE_BOXES[entry as CastId], `${scene} ${entry}`).toBeDefined();
      }
    }
  });

  it("the figure boxes of the standing figures are the measured ones", async () => {
    const { FIGURE_BOXES } = await placementApi();
    expect(FIGURE_BOXES.mira).toEqual(BOXES.mira);
    expect(FIGURE_BOXES.lili).toEqual(BOXES.lili);
    expect(FIGURE_BOXES.dani).toEqual(BOXES.dani);
  });
});

describe("AC 8: the box rule on the six screens", () => {
  it(
    "the core lies inside the visible crop of " +
      "every screen, so the core check is the crop check",
    async () => {
      await placementApi();
      for (const s of SCREENS) expect(cropHoldsCore(s.w, s.h), s.name).toBe(true);
    },
  );

  it("wood_clearing right edge 1108: inside five crops, 360 x 800 ends at 1070", async () => {
    await placementApi();
    const edge = (w: number, h: number): number => {
      const v = coverFit(w, h).visible;
      return v.x + v.w;
    };
    for (const s of SCREENS) {
      if (s.name === "360x800") expect(edge(s.w, s.h)).toBeCloseTo(1070, 6);
      else expect(edge(s.w, s.h), s.name).toBeGreaterThanOrEqual(1108 - 1e-6);
    }
  });

  it("point 1: every figure box lies inside the core (1108 right: wood_clearing)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const bad: string[] = [];
    for (const [scene, rows] of Object.entries(PLACEMENTS)) {
      for (const [entry, p] of Object.entries(rows)) {
        const r = figureRect(FIGURE_BOXES[entry as CastId] as never, p);
        if (r.x0 < CORE.left || r.x1 > rightLimit(scene) || r.y0 < CORE.top || r.y1 > CORE.bottom)
          bad.push(`${scene} ${entry} ${JSON.stringify(r)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it(
    "point 2: on the four screens that are not a " +
      "sideways phone the whole figure is above the box",
    async () => {
      const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
      const bad: string[] = [];
      for (const [scene, rows] of Object.entries(PLACEMENTS)) {
        for (const [entry, p] of Object.entries(rows)) {
          const limit = limitsOf(scene, entry);
          expect(limit, scene + " " + entry).toBeDefined();
          const r = figureRect(FIGURE_BOXES[entry as CastId] as never, p);
          if (r.y1 > (limit?.bottom ?? 0)) bad.push(`${scene} ${entry} bottom ${r.y1}`);
        }
      }
      expect(bad).toEqual([]);
    },
  );

  it("point 3: on the two sideways phones the top of every figure is above the box", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const bad: string[] = [];
    for (const [scene, rows] of Object.entries(PLACEMENTS)) {
      for (const [entry, p] of Object.entries(rows)) {
        const limit = limitsOf(scene, entry);
        if (limit && limit.top === undefined) continue; // fully hidden there is allowed (D56)
        const r = figureRect(FIGURE_BOXES[entry as CastId] as never, p);
        if (!(r.y0 < (limit?.top ?? 0))) bad.push(`${scene} ${entry} top ${r.y0}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it(
    "point 4: no figure box touches a focal box " + "of its scene (touching edges are allowed)",
    async () => {
      const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
      const bad: string[] = [];
      for (const [scene, rows] of Object.entries(PLACEMENTS)) {
        for (const [entry, p] of Object.entries(rows)) {
          // The listed exception is checked per part rectangle (#111): the one rectangle of the
          // whole figure holds empty space under the basket. Every other entry: one rectangle.
          const rects = isBoxException(scene, entry)
            ? partBoxes(entry).map((part) => figureRect(part.box, p))
            : [figureRect(FIGURE_BOXES[entry as CastId] as never, p)];
          for (const r of rects)
            (FOCAL[scene] ?? []).forEach((f, i) => {
              if (overlaps(r, f)) bad.push(`${scene} ${entry} over focal ${i}`);
            });
        }
      }
      expect(bad).toEqual([]);
    },
  );

  it("point 4 exception: the list is exactly mira_basket, and it is needed", async () => {
    expect(BOX_EXCEPTIONS).toEqual([{ scene: "wood_clearing", entry: "mira_basket" }]);
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    for (const { scene, entry } of BOX_EXCEPTIONS) {
      const p = PLACEMENTS[scene]?.[entry];
      expect(p, `${scene} ${entry} row`).toBeDefined();
      const whole = figureRect(FIGURE_BOXES[entry] as never, p as never);
      const hit = (FOCAL[scene] ?? []).some((f) => overlaps(whole, f));
      expect(
        hit,
        "the one rectangle must overlap a focal box, or the exception is not needed",
      ).toBe(true);
    }
  });

  it("point 4 exception: every part rectangle of the listed entry is measured and counted", () => {
    const parts = partBoxes("mira_basket");
    const ids = new Set(parts.map((x) => x.id));
    for (const id of ["basket", "body", "head", "arm_right", "arm_left", "leg_right", "leg_left"])
      expect(ids.has(id), id).toBe(true);
    for (const look of ["gaunt", "worn", "mended"])
      expect(parts.filter((x) => x.look === look).length, look).toBeGreaterThanOrEqual(7);
  });

  it("point 6: the feet of every figure stand on or below the ground line", async () => {
    const { PLACEMENTS } = await placementApi();
    const bad: string[] = [];
    for (const [scene, rows] of Object.entries(PLACEMENTS)) {
      const ground = GROUND[scene];
      if (ground === undefined) {
        bad.push(`${scene} has placements but no ground line`);
        continue;
      }
      for (const [entry, p] of Object.entries(rows)) {
        if (p.y < ground) bad.push(`${scene} ${entry} y ${p.y} is above the ground line ${ground}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("point 6 can fail: the old rows cart_camp y 780 and wood_clearing y 731", () => {
    expect(780).toBeLessThan(GROUND.cart_camp ?? 0);
    expect(731).toBeLessThan(GROUND.wood_clearing ?? 0);
    expect(Object.keys(GROUND).sort()).toEqual(Object.keys(ROWS).sort());
  });

  it(
    "the checks can fail: a figure moved onto the " +
      "hole of the cabin or down to the floor is caught",
    async () => {
      const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
      const mira = PLACEMENTS.cabin?.mira;
      expect(mira).toBeDefined();
      const box = FIGURE_BOXES.mira as never;
      const onHole = figureRect(box, { x: 520, y: 400, scale: 0.85 });
      expect(overlaps(onHole, (FOCAL.cabin ?? [])[0] as never)).toBe(true);
      expect(figureRect(box, { x: 860, y: 900, scale: 0.85 }).y1).toBeGreaterThan(
        LIMITS.cabin?.bottom ?? 0,
      );
      const at = figureRect(box, mira as never);
      expect(overlaps(at, (FOCAL.cabin ?? [])[0] as never)).toBe(false);
    },
  );
});
