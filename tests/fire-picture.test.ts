// #21 AC 10, 21, 22, 25, 26: what shows when in the fire round, without a canvas or a DOM.
// Contract (src/minigames/fire/picture.ts): firePicture(round, motion) reads round.mode (new on
// FireRound), round.flame and round.blow.breath; finalPicture(band). A layer counts as shown when
// visible and opacity > 0; a layer that is left out is not shown. See helpers/fire-view.ts.
import { describe, expect, it } from "vitest";
import { FIRE_FLAME_DRAWN_AT, FIRE_FLAME_Y } from "../src/minigames/fire/art-values";
import type { Breath } from "../src/minigames/fire/blow";
import { FIRE_VALUES } from "../src/minigames/fire/values";
import { BANDS } from "../src/story/bands";
import { pictureApi, type GameMode, type LayerState, type PictureApi } from "./helpers/fire-view";
import { MODES } from "./helpers/fire-bots";

interface Look {
  mode?: GameMode;
  strength?: number;
  caught?: 0 | 1 | 2;
  breath?: Breath;
  draught?: { shown: number; total: number };
  tick?: number;
}

/** A round that stands in one state. */
function round(o: Look = {}): unknown {
  const tick = o.tick ?? 600;
  return {
    mode: o.mode ?? "normal",
    flame: {
      tick,
      strength: o.strength ?? 57,
      inBand: 0,
      caught: o.caught ?? 0,
      draught: o.draught,
    },
    blow: { way: "tap", breath: o.breath ?? "rest" },
    band: "poor",
    done: false,
  };
}

const flameY = (s: number): number =>
  FIRE_FLAME_Y.at0 - ((FIRE_FLAME_Y.at0 - FIRE_FLAME_Y.at100) * s) / 100;
/** The top of the middle log end of wood_dry; a flame below it is hidden behind the wood. */
const LOG_TOP = 696;
/** The least a glow shows above the log. */
const MIN_ABOVE_LOG = 6;

const shown = (layers: readonly LayerState[]): string[] =>
  layers.filter((l) => l.visible && l.opacity > 0).map((l) => l.id);
const layer = (layers: readonly LayerState[], id: string): LayerState => {
  const l = layers.find((x) => x.id === id);
  if (!l) throw new Error("no layer " + id);
  return l;
};
const flameIds = (ids: string[]): string[] => ids.filter((id) => id.startsWith("flame_"));
/** The tip of the flame on show, in board units. */
function tip(layers: readonly LayerState[]): number {
  const id = flameIds(shown(layers))[0] as keyof typeof FIRE_FLAME_DRAWN_AT;
  const l = layer(layers, id);
  const drawn = flameY(FIRE_FLAME_DRAWN_AT[id]);
  return FIRE_FLAME_Y.at0 + l.y - (FIRE_FLAME_Y.at0 - drawn) * l.scaleY;
}

const api = (): Promise<PictureApi> => pictureApi();

describe.each([true, false])("#21 AC 2 and 10: the room and the marks (motion %s)", (motion) => {
  it.each(MODES)("%s: wall, stove and both marks at the values of the mode", async (mode) => {
    const layers = (await api()).firePicture(round({ mode }), motion);
    const ids = shown(layers);
    for (const id of ["wall_left", "wall_right", "stove", "mark_low", "mark_high"])
      expect(ids).toContain(id);
    for (const id of ["final_poor", "final_fair", "final_good", "soot_face"])
      expect(ids).not.toContain(id);
    const { lo, hi } = FIRE_VALUES[mode];
    expect(layer(layers, "mark_low").y).toBeCloseTo(flameY(lo), 5);
    expect(layer(layers, "mark_high").y).toBeCloseTo(flameY(hi), 5);
  });
});

describe.each([true, false])("#21 AC 10: the flame (motion %s)", (motion) => {
  it.each(MODES)("%s: the shape says under, between or over the marks", async (mode) => {
    const { firePicture } = await api();
    const { lo, hi } = FIRE_VALUES[mode];
    for (const [strength, id] of [
      [0, "flame_low"],
      [lo - 0.01, "flame_low"],
      [lo, "flame_right"],
      [hi, "flame_right"],
      [hi + 0.01, "flame_high"],
      [100, "flame_high"],
    ] as const) {
      expect(
        flameIds(shown(firePicture(round({ mode, strength }), motion))),
        String(strength),
      ).toEqual([id]);
    }
  });
  it.each(MODES)("%s: the tip is exactly at its strength, also at the marks", async (mode) => {
    const { firePicture } = await api();
    for (const s of [20, 35, 45, 57, 70, 75, 88, 100])
      expect(tip(firePicture(round({ mode, strength: s }), motion)), String(s)).toBeCloseTo(
        flameY(s),
        1,
      );
  });
  it.each(MODES)("%s: a small flame stays visible above the wood", async (mode) => {
    const { firePicture } = await api();
    let before = Number.POSITIVE_INFINITY;
    for (let s = 0; s <= 100; s++) {
      const layers = firePicture(round({ mode, strength: s }), motion);
      expect(flameIds(shown(layers)), String(s)).toHaveLength(1);
      const y = tip(layers);
      expect(y, String(s)).toBeLessThanOrEqual(LOG_TOP - MIN_ABOVE_LOG);
      // The tip never goes down as the strength rises.
      expect(y, String(s)).toBeLessThanOrEqual(before + 1e-6);
      before = y;
    }
    // A glow is not larger than the flame the round starts with.
    expect(tip(firePicture(round({ mode, strength: 0 }), motion))).toBeGreaterThanOrEqual(
      flameY(20) - 1e-6,
    );
  });
});

describe("#21 AC 10: every state differs by layer, not only by colour", () => {
  it.each([true, false])("wood: three layers, one at a time (motion %s)", async (motion) => {
    const { firePicture } = await api();
    for (const [caught, id] of [
      [0, "wood_dry"],
      [1, "wood_fair"],
      [2, "wood_good"],
    ] as const) {
      const ids = shown(firePicture(round({ caught }), motion));
      expect(ids.filter((x) => x.startsWith("wood_"))).toEqual([id]);
    }
  });
  it.each([true, false])("smoke only over the upper mark (motion %s)", async (motion) => {
    const { firePicture } = await api();
    for (const mode of MODES) {
      const { lo, hi } = FIRE_VALUES[mode];
      for (const strength of [0, lo, hi]) {
        const ids = shown(firePicture(round({ mode, strength }), motion));
        expect(ids.filter((x) => x.startsWith("smoke_"))).toEqual([]);
      }
      const over = shown(firePicture(round({ mode, strength: hi + 5 }), motion));
      expect(over.filter((x) => x.startsWith("smoke_")).length).toBeGreaterThan(0);
    }
  });
  it.each([true, false])(
    "#21 AC 21: the draught sign while it warns (motion %s)",
    async (motion) => {
      const { firePicture } = await api();
      expect(shown(firePicture(round(), motion))).not.toContain("draught");
      for (const n of [1, 30, 60])
        expect(shown(firePicture(round({ draught: { shown: n, total: 60 } }), motion))).toContain(
          "draught",
        );
    },
  );
  it.each([true, false])(
    "#21 AC 25 and 26: which breath sign shows (motion %s)",
    async (motion) => {
      const { firePicture } = await api();
      const breaths = (breath: Breath): string[] =>
        shown(firePicture(round({ breath }), motion)).filter((x) => x.startsWith("breath_"));
      expect(breaths("rest")).toEqual([]);
      expect(breaths("blow")).toEqual(["breath_blow"]);
      expect(breaths("catch")).toEqual(["breath_catch"]);
      expect(breaths("draw")).not.toContain("breath_catch");
    },
  );
});

describe("#21 AC 10: with motion off nothing changes with time", () => {
  const states: [string, Look][] = [
    ["low", { strength: 24 }],
    ["right and blowing", { strength: 57, breath: "blow" }],
    ["too high with smoke", { strength: 88, caught: 2 }],
    ["draught", { draught: { shown: 1, total: 60 } }],
    ["catching her breath", { breath: "catch" }],
  ];
  it.each(states)("%s: the same picture at any time", async (_, state) => {
    const { firePicture } = await api();
    const first = firePicture(round({ ...state, tick: 200 }), false);
    for (let tick = 201; tick < 400; tick++) {
      const draught = state.draught && { shown: 1 + (tick % 60), total: 60 };
      const now = firePicture(round({ ...state, tick, ...(draught ? { draught } : {}) }), false);
      expect(now).toEqual(first);
    }
  });
  it("no squash or stretch of the flame, and the smoke is one still cloud", async () => {
    const { firePicture } = await api();
    for (const strength of [0, 24, 57, 88]) {
      const layers = firePicture(round({ strength }), false);
      const id = flameIds(shown(layers))[0] as string;
      expect(layer(layers, id).scaleX).toBe(1);
      expect(layer(layers, id).x).toBe(0);
    }
    const smoke = firePicture(round({ strength: 88 }), false);
    for (const id of ["smoke_1", "smoke_2", "smoke_3"]) {
      expect(shown(smoke)).toContain(id);
      const l = layer(smoke, id);
      expect([l.x, l.y, l.scaleX, l.scaleY]).toEqual([0, 0, 1, 1]);
    }
  });
});

describe("#21 AC 22 and AC 11: the end pictures", () => {
  it.each(BANDS)("%s: the room and its own end picture; soot only when poor", async (band) => {
    const ids = shown((await api()).finalPicture(band));
    const expected = ["wall_left", "wall_right", "stove", "final_" + band];
    if (band === "poor") expected.push("soot_face");
    // Mira is part of every picture and is not a state of the drawing.
    expect(ids.filter((id) => id !== "mira").sort()).toEqual(expected.sort());
  });
});
