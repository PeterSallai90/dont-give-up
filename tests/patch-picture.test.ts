// #165 AC 7, 11 and 14 and the technical plan, section 4: what shows when in the patch round,
// without a canvas or a DOM. Contract (src/minigames/patch/picture.ts): patchPicture(round, motion)
// and finalPicture(band, material); the layer ids are those of helpers/patch-view.ts.
import { describe, expect, it } from "vitest";
import { PATCH_HAMMER_MIRRORED_FROM } from "../src/minigames/patch/art-values";
import { createPatchRound, type PatchRound } from "../src/minigames/patch/round";
import type { Material } from "../src/minigames/patch/values";
import { CASES, flatFrom, MATERIALS, stepToPhase, values } from "./helpers/patch-bots";
import {
  NAIL_SPOTS,
  paintOrder,
  pictureApi,
  spot,
  WALL_IDS,
  type GameMode,
  type LayerState,
} from "./helpers/patch-view";

type Shown = Map<string, LayerState>;

function visible(states: readonly LayerState[], material: Material): Shown {
  const known = paintOrder(material);
  for (const s of states) expect(known, "layer id").toContain(s.id);
  return new Map(states.filter((s) => s.visible && s.opacity > 0).map((s) => [s.id, s]));
}

async function show(round: PatchRound, motion = true): Promise<Shown> {
  const { patchPicture } = await pictureApi();
  return visible(patchPicture(round, motion), round.material);
}

const cloths = (s: Shown, m: Material): string[] =>
  ["flat", "half", "billow"].filter((x) => s.has(m + "_" + x));
const some = (s: Shown, prefix: string): string[] =>
  [...s.keys()].filter((id) => id.startsWith(prefix)).sort();
const mirrored = (i: number): number => (i >= PATCH_HAMMER_MIRRORED_FROM ? -1 : 1);

function at(s: Shown, id: string, i: number): void {
  const layer = s.get(id);
  expect(layer, id + " shown").toBeDefined();
  expect(layer?.x, id + " x").toBeCloseTo(spot(i).x, 3);
  expect(layer?.y, id + " y").toBeCloseTo(spot(i).y, 3);
}

/** Strikes the next nail, while flat or while billowing. */
function strike(round: PatchRound, clean: boolean): number {
  const v = values(round.mode, round.material);
  const count = round.nails.length;
  stepToPhase(round, clean ? flatFrom(v) : 1);
  round.press();
  expect(round.nails).toHaveLength(count + 1);
  return count;
}

describe("#165 AC 3 and 7: before the start", () => {
  it.each(CASES)("%s %s: flat material, six marked spots, none lit", async (mode, material) => {
    for (const motion of [true, false]) {
      const s = await show(createPatchRound(mode, material), motion);
      expect([...s.keys()].sort()).toEqual(
        [...WALL_IDS, "strips", material + "_flat", "spots"].sort(),
      );
    }
  });
});

describe("#165 AC 7: the material billows and falls flat in a steady cycle", () => {
  it.each(CASES)(
    "%s %s: half, billow, half, then flat exactly in the flat window",
    async (mode, material) => {
      const v = values(mode, material);
      const round = createPatchRound(mode, material);
      const seen: string[] = [];
      for (let tick = 1; tick < v.cycleTicks; tick++) {
        round.step();
        const s = await show(round);
        const shapes = cloths(s, material);
        expect(shapes, "one shape at phase " + tick).toHaveLength(1);
        expect(shapes[0] === "flat", "phase " + tick).toBe(round.flat);
        const other = material === "tarp" ? "sack" : "tarp";
        expect(some(s, other + "_")).toEqual([]);
        if (!round.flat) seen.push(shapes[0] as string);
      }
      const runs = seen.filter((x, i) => x !== seen[i - 1]);
      expect(runs).toEqual(["half", "billow", "half"]);
      const first = seen.indexOf("billow");
      const last = seen.lastIndexOf("billow");
      expect(first, "rise").toBeLessThanOrEqual(15);
      expect(seen.length - 1 - last, "fall").toBeLessThanOrEqual(15);
      expect(last - first + 1).toBeGreaterThan(Math.max(first, seen.length - 1 - last));
    },
  );
  it.each(CASES)(
    "%s %s: the wind shows with the billow, never when flat",
    async (mode, material) => {
      const v = values(mode, material);
      const round = createPatchRound(mode, material);
      for (let tick = 1; tick < v.cycleTicks * 2; tick++) {
        round.step();
        const s = await show(round);
        if (s.has(material + "_billow")) expect(s.has("gust"), "tick " + tick).toBe(true);
        if (round.flat) expect(s.has("gust"), "tick " + tick).toBe(false);
      }
    },
  );
});

describe("#165 AC 11: the lit spot is marked by shape and flat closes the mark", () => {
  it.each(CASES)("%s %s: all six spots", async (mode, material) => {
    const v = values(mode, material);
    const round = createPatchRound(mode, material);
    for (const i of NAIL_SPOTS) {
      stepToPhase(round, 20);
      expect(round.lit).toBe(i);
      for (const motion of [true, false]) {
        const s = await show(round, motion);
        at(s, "mark_lit", i);
        expect(s.has("mark_flat")).toBe(false);
        expect(s.has("spots")).toBe(true);
        expect(s.has("strips")).toBe(true);
      }
      stepToPhase(round, flatFrom(v));
      for (const motion of [true, false]) {
        const s = await show(round, motion);
        at(s, "mark_flat", i);
        expect(s.has("mark_lit")).toBe(false);
      }
      round.press();
    }
  });
});

describe("#165 AC 14: the hammer is its own piece and strikes the lit spot", () => {
  it.each(CASES)("%s %s: raised at the lit spot, mirrored from spot 3", async (mode, material) => {
    const round = createPatchRound(mode, material);
    for (const i of NAIL_SPOTS) {
      stepToPhase(round, 1);
      const s = await show(round, false);
      at(s, "hammer_up", i);
      expect(s.get("hammer_up")?.scaleX, "spot " + i).toBe(mirrored(i));
      expect(s.has("hammer_down")).toBe(false);
      round.press();
    }
  });
  it.each([true, false])("strike, clean %s: hammer down, its sign and the nail", async (clean) => {
    const kind = clean ? "clean" : "bent";
    const other = clean ? "bent" : "clean";
    for (const [mode, material] of CASES) {
      const round = createPatchRound(mode, material);
      for (const i of NAIL_SPOTS) {
        expect(strike(round, clean)).toBe(i);
        for (let ago = 0; ago <= 6; ago++) {
          const s = await show(round, false);
          at(s, "hammer_down", i);
          expect(s.get("hammer_down")?.scaleX).toBe(mirrored(i));
          at(s, "hit_" + kind, i);
          at(s, "struck_" + kind, i);
          for (const id of [
            "hammer_up",
            "hit_" + other,
            "struck_" + other,
            "mark_lit",
            "mark_flat",
          ])
            expect(s.has(id), id + " ago " + ago).toBe(false);
          round.step();
          if (round.done) break;
        }
      }
    }
  });
  it.each(CASES)("%s %s: the signs go, the nail stays", async (mode, material) => {
    const round = createPatchRound(mode, material);
    strike(round, false);
    for (let i = 0; i < 60; i++) round.step();
    expect(round.lit).toBeUndefined();
    const s = await show(round, false);
    at(s, "nail_bent_0", 0);
    for (const id of ["hammer_down", "hit_bent", "struck_bent"]) expect(s.has(id), id).toBe(false);
  });
});

describe("#165: every settled nail stays at its spot, straight or bent", () => {
  it.each(CASES)("%s %s: struck and timed-out nails", async (mode: GameMode, material) => {
    const v = values(mode, material);
    const round = createPatchRound(mode, material);
    strike(round, true);
    strike(round, false);
    // The third nail is left alone until it counts as bent.
    for (let i = 0; i < v.cycleTicks * 8 && round.nails.length < 3; i++) round.step();
    expect(round.nails).toEqual(["clean", "bent", "bent"]);
    const timedOut = await show(round, false);
    at(timedOut, "nail_bent_2", 2);
    expect(timedOut.has("hit_bent")).toBe(false);
    expect(timedOut.has("hammer_down")).toBe(false);
    strike(round, true);
    for (let i = 0; i < 16; i++) round.step();
    const s = await show(round, false);
    at(s, "nail_clean_0", 0);
    at(s, "nail_bent_1", 1);
    at(s, "nail_bent_2", 2);
    expect(some(s, "nail_").filter((id) => !id.endsWith("_3"))).toEqual([
      "nail_bent_1",
      "nail_bent_2",
      "nail_clean_0",
    ]);
  });
});

describe("#165 AC 11: reduced motion keeps the shapes and drops shake, squash and snow", () => {
  it.each(CASES)("%s %s: a whole round", async (mode, material) => {
    const round = createPatchRound(mode, material);
    round.step();
    for (let tick = 0; !round.done && tick < 5000; tick++, round.step()) {
      if (
        round.lit !== undefined &&
        round.phase === (round.lit % 2 ? 3 : values(mode, material).cycleTicks - 5)
      )
        round.press();
      const still = await show(round, false);
      const moving = await show(round, true);
      expect(still.has("gust")).toBe(false);
      expect([...still.keys()].sort()).toEqual(
        [...moving.keys()].filter((id) => id !== "gust").sort(),
      );
      for (const [id, layer] of still) {
        expect(layer.opacity, id).toBe(1);
        expect(layer.scaleY, id).toBe(1);
        const spotOfLayer = NAIL_SPOTS.find((i) => layer.x === spot(i).x) ?? 0;
        expect(layer.scaleX, id).toBe(id.startsWith("hammer_") ? mirrored(spotOfLayer) : 1);
        const fixed = layer.x === 0 && layer.y === 0;
        const onSpot = NAIL_SPOTS.some((i) => layer.x === spot(i).x && layer.y === spot(i).y);
        expect(fixed || onSpot, id + " stands still at tick " + tick).toBe(true);
      }
    }
    expect(round.done).toBe(true);
  });
});

describe("#165 AC 13: the final picture of the band and material", () => {
  it.each(
    MATERIALS.flatMap((m) => (["good", "fair", "poor"] as const).map((b) => [m, b] as const)),
  )("%s %s: the end picture, the wall and Mira only", async (material, band) => {
    const { finalPicture } = await pictureApi();
    const s = visible(finalPicture(band, material), material);
    expect([...s.keys()].sort()).toEqual([...WALL_IDS, material + "_final_" + band, "mira"].sort());
    for (const layer of s.values())
      expect([layer.x, layer.y, layer.scaleX, layer.scaleY, layer.opacity]).toEqual([
        0, 0, 1, 1, 1,
      ]);
  });
});
