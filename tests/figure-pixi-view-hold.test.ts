/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it } from "vitest";
import { createPixiView } from "../src/game/pixi-view";
import { shown } from "./helpers/figure-api";

// #108 AC 1 and 4 on the PixiView (technical plan sections 2 and 3): holdFigures passes the hold to
// the figure display; restored() makes the next picture and its figures cuts, once.

function rig() {
  const calls: any[][] = [];
  const display = {
    want: (...a: any[]) => {
      calls.push(["display.want", ...a]);
      return Promise.resolve();
    },
    preload: () => Promise.resolve(),
    reset: () => undefined,
    showsOwn: () => Promise.resolve(true),
    keepPrevious: () => undefined,
  };
  const figures = {
    want: (...a: any[]) => calls.push(["figures.want", ...a]),
    cover: (on: boolean) => calls.push(["figures.cover", on]),
    reset: () => calls.push(["figures.reset"]),
    hold: (on: boolean) => calls.push(["figures.hold", on]),
  };
  const view: any = createPixiView<any>({
    app: { stage: { visible: true }, render() {} },
    display: display as any,
    figures: figures as any,
    createIntroStage: () => {
      throw new Error("no intro in this rig");
    },
  });
  const of = (name: string) => calls.filter((c) => c[0] === name);
  return { view, calls, of };
}

describe("AC 1: holdFigures", () => {
  it("passes the hold and the release on", () => {
    const r = rig();
    r.view.holdFigures(true);
    r.view.holdFigures(false);
    expect(r.of("figures.hold").map((c) => c[1])).toEqual([true, false]);
  });

  it("is safe without a figure display", () => {
    const view: any = createPixiView<any>({
      app: { stage: { visible: true }, render() {} },
      display: {
        want: () => Promise.resolve(),
        preload: () => Promise.resolve(),
        reset: () => undefined,
        showsOwn: () => Promise.resolve(true),
        keepPrevious: () => undefined,
      } as any,
      createIntroStage: () => {
        throw new Error("no intro");
      },
    });
    expect(() => view.holdFigures(true)).not.toThrow();
  });
});

describe("AC 4: restored() makes the next picture and its figures cuts", () => {
  it("the next want cuts backdrop (fadeMs 0) and figures, the one after does not", () => {
    const r = rig();
    r.view.restored();
    const cast = shown(["mira", "lili", "dani"]);
    r.view.want("cabin", "en", cast);
    r.view.want("wood_path", "en", cast);
    const [first, second] = r.of("display.want");
    expect(first?.[3]).toMatchObject({ fadeMs: 0 });
    expect(second?.[3]?.fadeMs ?? undefined).toBeUndefined();
    const [f1, f2] = r.of("figures.want");
    expect(f1?.[4]).toBe(true);
    expect(f2?.[4] ?? false).toBe(false);
  });

  it("without restored() nothing is cut", () => {
    const r = rig();
    r.view.want("cabin", "en", shown(["mira"]));
    expect(r.of("display.want")[0]?.[3]?.fadeMs ?? undefined).toBeUndefined();
    expect(r.of("figures.want")[0]?.[4] ?? false).toBe(false);
  });
});
