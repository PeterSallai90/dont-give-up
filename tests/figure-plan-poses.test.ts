/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { FILES, inCastOrder, planApi, shown, TRIO, type CastId } from "./helpers/figure-api";

// #107 AC 4 with pose files: the placement data gets extra rows here (a pose of Lili and the
// huddle), the way the pose children (#109 to #113) will add them. The real data has none yet.

vi.mock("../src/game/figure-placement", async () => {
  const actual: any = await vi.importActual("../src/game/figure-placement");
  const lili = actual.FIGURE_BOXES.lili;
  return {
    ...actual,
    FIGURE_BOXES: { ...actual.FIGURE_BOXES, lili_tag: lili, family_huddle: lili },
    PLACEMENTS: {
      ...actual.PLACEMENTS,
      cabin: {
        ...actual.PLACEMENTS.cabin,
        lili_tag: { x: 730, y: 790, scale: 0.85 },
        family_huddle: { x: 820, y: 780, scale: 0.8 },
      },
    },
  };
});

const WITH_POSES = new Set<CastId>([...FILES, "lili_tag", "family_huddle"]);

describe("AC 4: a pose with a file and a placement is drawn itself", () => {
  it("lili_tag takes the place of Lili (order: figure-plan-order.test.ts)", async () => {
    const { figurePlan } = await planApi();
    const plan = inCastOrder(figurePlan("cabin", shown(["lili_tag", "dani", "mira"]), WITH_POSES));
    expect(plan.map((p) => [p.entry, p.file])).toEqual([
      ["mira", "mira"],
      ["dani", "dani"],
      ["lili_tag", "lili_tag"],
    ]);
    expect(plan[2]?.place).toEqual({ x: 730, y: 790, scale: 0.85 });
  });

  it("the huddle is one figure and the standing trio is not drawn beside it", async () => {
    const { figurePlan } = await planApi();
    const plan = figurePlan("cabin", shown(["family_huddle"], "gaunt"), WITH_POSES);
    expect(plan.map((p) => [p.entry, p.file, p.look])).toEqual([
      ["family_huddle", "family_huddle", "gaunt"],
    ]);
  });
});

describe("AC 4: a pose that cannot be drawn gives the standing figures of its characters", () => {
  it("mira lili_tag dani with a failed lili_tag shows Mira, a standing Lili and Dani", async () => {
    const { figurePlan } = await planApi();
    const without = new Set<CastId>(WITH_POSES);
    without.delete("lili_tag");
    const plan = inCastOrder(
      figurePlan("cabin", shown(["mira", "lili_tag", "dani"], "mended"), without),
    );
    expect(plan.map((p) => [p.entry, p.file, p.look])).toEqual([
      ["mira", "mira", "mended"],
      ["lili", "lili", "mended"],
      ["dani", "dani", "mended"],
    ]);
  });

  it("a pose with a file but no placement in this scene falls back there only", async () => {
    const { figurePlan } = await planApi();
    // wood_path has no row for lili_tag in the mocked data
    const plan = inCastOrder(
      figurePlan("wood_path", shown(["mira", "lili_tag", "dani"]), WITH_POSES),
    );
    expect(plan.map((p) => p.file)).toEqual(["mira", "lili", "dani"]);
    expect(
      inCastOrder(figurePlan("cabin", shown(["mira", "lili_tag", "dani"]), WITH_POSES)).map(
        (p) => p.file,
      ),
    ).toEqual(["mira", "dani", "lili_tag"]);
  });

  it("the huddle without a file shows the trio, the same trio as with a failed file", async () => {
    const { figurePlan } = await planApi();
    const without = new Set<CastId>(FILES);
    const plan = figurePlan("cabin", shown(["family_huddle"]), without);
    expect(inCastOrder(plan).map((p) => p.file)).toEqual([...TRIO]);
  });

  it("Patch beside a pose is still skipped", async () => {
    const { figurePlan } = await planApi();
    const plan = figurePlan("cabin", shown(["family_huddle", "dog_sleep"]), WITH_POSES);
    expect(plan.map((p) => p.entry)).toEqual(["family_huddle"]);
  });
});
