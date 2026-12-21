import { describe, expect, it } from "vitest";
import { BOX_LIMITS, CAST_BOX_LIMITS, type BoxLimits } from "../src/game/figure-rules";

// #139 AC 11 (last commit of the issue): the limits are re-measured for the lower box. A lower box
// only loosens a limit, so the new number is never lower than the old one, and on the two
// sideways screens it is higher. The old numbers are written here as they were on develop 0.0.6;
// upright and large screens do not change. The exact new numbers are the tester's second step
// (T2, from a tool run); the figures and placements do not move.
const OLD_SIDEWAYS: Record<string, Record<"640x360" | "800x360", number>> = {
  cabin: { "640x360": 612, "800x360": 610 },
  cart_camp: { "640x360": 612, "800x360": 610 },
  wood_path: { "640x360": 612, "800x360": 610 },
  wood_clearing: { "640x360": 612, "800x360": 610 },
  cabin_loft: { "640x360": 672, "800x360": 658 },
  manor_gate: { "640x360": 672, "800x360": 658 },
};
const OLD_HUDDLE = { "640x360": 612, "800x360": 658 };
const OLD_UPRIGHT: Record<string, Record<string, number>> = {
  cabin: { "360x640": 781, "360x800": 865, "1280x720": 831, "1600x720": 785 },
  cart_camp: { "360x640": 898, "360x800": 901, "1280x720": 898, "1600x720": 898 },
  wood_path: { "360x640": 826, "360x800": 901, "1280x720": 831, "1600x720": 785 },
  wood_clearing: { "360x640": 826, "360x800": 901, "1280x720": 831, "1600x720": 797 },
  cabin_loft: { "360x640": 871, "360x800": 937, "1280x720": 861, "1600x720": 809 },
  manor_gate: { "360x640": 871, "360x800": 937, "1280x720": 861, "1600x720": 809 },
};
const OLD_HUDDLE_UPRIGHT = { "360x640": 826, "360x800": 901, "1280x720": 861, "1600x720": 809 };
const SIDEWAYS = ["640x360", "800x360"] as const;

// The tool run on 4d43a23 (low box 68 px, tools/art/story-box.ts): the same limit in every scene.
const NEW = { "640x360": 839, "800x360": 791 } as const;

describe("#139 AC 11: BOX_LIMITS for the low box", () => {
  it("every sideways limit is the measured one: 839 at 640 x 360, 791 at 800 x 360", () => {
    for (const scene of Object.keys(OLD_SIDEWAYS))
      for (const w of SIDEWAYS) expect(BOX_LIMITS[scene]?.[w], scene + " " + w).toBe(NEW[w]);
  });
  it("every sideways limit is higher than before (the box is lower)", () => {
    for (const [scene, old] of Object.entries(OLD_SIDEWAYS))
      for (const w of SIDEWAYS)
        expect(BOX_LIMITS[scene]?.[w], scene + " " + w).toBeGreaterThan(old[w]);
  });
  it("no limit of any screen is lower than before", () => {
    for (const scene of Object.keys(OLD_SIDEWAYS)) {
      const now = BOX_LIMITS[scene] as BoxLimits;
      for (const [w, v] of Object.entries({ ...OLD_SIDEWAYS[scene], ...OLD_UPRIGHT[scene] }))
        expect(now[w as keyof BoxLimits], scene + " " + w).toBeGreaterThanOrEqual(v);
    }
  });
  it("upright and large screens did not change", () => {
    for (const [scene, old] of Object.entries(OLD_UPRIGHT))
      for (const [w, v] of Object.entries(old))
        expect(BOX_LIMITS[scene]?.[w as keyof BoxLimits], scene + " " + w).toBe(v);
  });
  it("no scene was added or dropped", () => {
    expect(Object.keys(BOX_LIMITS).sort()).toEqual(Object.keys(OLD_SIDEWAYS).sort());
  });
});

describe("#139 AC 11: CAST_BOX_LIMITS (the sleeping Patch in the cabin nights)", () => {
  const now = CAST_BOX_LIMITS["cabin"]?.["family_huddle"] as BoxLimits;
  it("the huddle row keeps its place and is higher on the two sideways screens", () => {
    expect(Object.keys(CAST_BOX_LIMITS)).toEqual(["cabin"]);
    expect(Object.keys(CAST_BOX_LIMITS["cabin"] ?? {})).toEqual(["family_huddle"]);
    for (const w of SIDEWAYS) expect(now[w], w).toBeGreaterThan(OLD_HUDDLE[w]);
  });
  it("the sideways limits are the measured ones, 839 and 791", () => {
    for (const w of SIDEWAYS) expect(now[w], w).toBe(NEW[w]);
  });
  it("upright and large screens did not change", () => {
    for (const [w, v] of Object.entries(OLD_HUDDLE_UPRIGHT))
      expect(now[w as keyof BoxLimits], w).toBe(v);
  });
});
