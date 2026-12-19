/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { FILES, planApi, shown, TRIO, type CastId } from "./helpers/figure-api";

// #107 AC 2 and 4: the paint order of figurePlan ("the lower feet last, then tag order"). The
// scenes here belong to this test (the real table is replaced), so a retune of the real feet lines
// changes nothing here. Real scenes are checked without order in the other plan tests.

vi.mock("../src/game/figure-placement", async () => {
  const actual: any = await vi.importActual("../src/game/figure-placement");
  const lili = actual.FIGURE_BOXES.lili;
  const at = (y: number): { x: number; y: number; scale: number } => ({ x: 800, y, scale: 0.8 });
  return {
    ...actual,
    FIGURE_BOXES: { ...actual.FIGURE_BOXES, lili_tag: lili },
    PLACEMENTS: {
      same_feet: { mira: at(770), lili: at(770), dani: at(770) },
      other_feet: { mira: at(750), lili: at(770), dani: at(760) },
      tag_feet: { mira: at(755), lili: at(770), dani: at(765), lili_tag: at(740) },
    },
  };
});

const permutations = <T>(xs: readonly T[]): T[][] =>
  xs.length <= 1
    ? [[...xs]]
    : xs.flatMap((x, i) =>
        permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
      );

const ORDERS = permutations<CastId>(TRIO);

describe("AC 2: the paint order of the plan (mocked scenes)", () => {
  it("there are six tag orders of the trio to try", () => {
    expect(ORDERS).toHaveLength(6);
    expect(new Set(ORDERS.map((o) => o.join())).size).toBe(6);
  });

  it("different feet lines: the lower feet are painted last, whatever the tag order", async () => {
    const { figurePlan } = await planApi();
    for (const order of ORDERS) {
      const plan = figurePlan("other_feet", shown(order), FILES);
      expect(
        plan.map((p) => p.entry),
        order.join(),
      ).toEqual(["mira", "dani", "lili"]);
    }
  });

  it("the same feet line: the tag order is the paint order, for all six orders", async () => {
    const { figurePlan } = await planApi();
    for (const order of ORDERS) {
      const plan = figurePlan("same_feet", shown(order), FILES);
      expect(
        plan.map((p) => p.entry),
        order.join(),
      ).toEqual(order);
    }
  });

  it("a pose sorts by its own feet line, and without its file Lili sorts by hers", async () => {
    const { figurePlan } = await planApi();
    const withTag = new Set<CastId>([...FILES, "lili_tag"]);
    for (const order of permutations<CastId>(["mira", "lili_tag", "dani"])) {
      const plan = figurePlan("tag_feet", shown(order), withTag);
      expect(
        plan.map((p) => p.entry),
        order.join(),
      ).toEqual(["lili_tag", "mira", "dani"]);
      const without = figurePlan("tag_feet", shown(order), FILES);
      expect(
        without.map((p) => p.entry),
        order.join(),
      ).toEqual(["mira", "dani", "lili"]);
    }
  });
});
