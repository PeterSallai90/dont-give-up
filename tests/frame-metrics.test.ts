import { describe, expect, it } from "vitest";
import { mod } from "./helpers/intro-api";

// Issue #100 AC 8, the pure part: rAF intervals to numbers and the verdict of the 5 + 5 + 5 runs.
// ASSUMPTION (the plan names only "rAF intervals to { frames, median, over25Share }, plus the
// AC 8 verdict" for tools/art/frame-metrics.ts), the names and shapes used here:
//   intervalsInWindow(timestampsMs, startMs, endMs): number[]
//        gaps of consecutive frames in the window
//   summarise(intervalsMs): { frames, median, over25Share }     over25Share is a fraction, 0 to 1
//   judge({ base, on, off }: each Summary[]): { status: "pass" | "fail" | "setup",
//        on: { ok: boolean }[], off: { ok: boolean }[] }
// Limits: median at most 17.5 ms; share of intervals over 25 ms at most 5 percent and at most
// 2 percentage points above the worst base run. A base run that misses the first two limits is
// a setup problem (run again once), not a snow miss.
interface Summary {
  frames: number;
  median: number;
  over25Share: number;
}
interface Verdict {
  status: "pass" | "fail" | "setup";
  on: { ok: boolean }[];
  off: { ok: boolean }[];
}
interface Api {
  intervalsInWindow(ts: number[], startMs: number, endMs: number): number[];
  summarise(intervals: number[]): Summary;
  judge(runs: { base: Summary[]; on: Summary[]; off: Summary[] }): Verdict;
}
const load = (): Promise<Api> =>
  mod<Api>("tools/art/frame-metrics.ts", ["intervalsInWindow", "summarise", "judge"]);
const run = (median: number, share: number, frames = 2000): Summary => ({
  frames,
  median,
  over25Share: share,
});
const five = (s: Summary): Summary[] => [s, s, s, s, s];

describe("AC 8: the window is defined by time, the frame count is derived", () => {
  it("counts the frames between the start and the end of the window, not a constant", async () => {
    const { intervalsInWindow } = await load();
    const at60 = Array.from({ length: 4000 }, (_, i) => 100 + i * (1000 / 60));
    const a = intervalsInWindow(at60, 1000, 1000 + 32_500);
    expect(a.length).toBeGreaterThan(1900);
    expect(a.length).toBeLessThan(2000);
    for (const g of a) expect(g).toBeCloseTo(1000 / 60, 5);
    const b = intervalsInWindow(at60, 1000, 1000 + 10_000);
    expect(b.length).toBeGreaterThan(590);
    expect(b.length).toBeLessThan(610);
  });

  it("a slower display gives fewer frames in the same time", async () => {
    const { intervalsInWindow } = await load();
    const at30 = Array.from({ length: 2000 }, (_, i) => i * (1000 / 30));
    expect(intervalsInWindow(at30, 0, 10_000).length).toBeLessThan(310);
  });

  it("frames outside the window are not counted", async () => {
    const { intervalsInWindow } = await load();
    const ts = [0, 16, 32, 48, 64, 80, 96, 112];
    expect(intervalsInWindow(ts, 30, 100)).toEqual([16, 16, 16, 16]);
  });
});

describe("AC 8: median and the share of long frames", () => {
  it("median of an odd and of an even count", async () => {
    const { summarise } = await load();
    expect(summarise([16, 17, 40]).median).toBe(17);
    expect(summarise([16, 18, 20, 40]).median).toBe(19);
  });

  it("the share counts intervals longer than 25 ms (25 itself is not long)", async () => {
    const { summarise } = await load();
    const s = summarise([...Array(18).fill(16.7), 25, 25.1]);
    expect(s.frames).toBe(20);
    expect(s.over25Share).toBeCloseTo(1 / 20, 10);
  });

  it("an empty run does not divide by zero", async () => {
    const { summarise } = await load();
    const s = summarise([]);
    expect(s.frames).toBe(0);
    expect(Number.isNaN(s.median) || s.median === 0).toBe(true);
    expect(Number.isNaN(s.over25Share)).toBe(false);
  });
});

describe("AC 8: the verdict", () => {
  it("passes when snow-On and snow-Off meet the limits against a base with a non-zero share", async () => {
    const { judge } = await load();
    const v = judge({
      base: five(run(16.7, 0.03)),
      on: five(run(16.8, 0.045)),
      off: five(run(16.7, 0.03)),
    });
    expect(v.status).toBe("pass");
    expect(v.on.every((x) => x.ok)).toBe(true);
    expect(v.off.every((x) => x.ok)).toBe(true);
  });

  it("the median limit is 17.5 ms: 17.5 passes, 17.6 fails", async () => {
    const { judge } = await load();
    const base = five(run(16.7, 0.01));
    expect(judge({ base, on: five(run(17.5, 0.01)), off: five(run(16.7, 0.01)) }).status).toBe(
      "pass",
    );
    expect(judge({ base, on: five(run(17.6, 0.01)), off: five(run(16.7, 0.01)) }).status).toBe(
      "fail",
    );
  });

  it("the share limit is 5 percent", async () => {
    const { judge } = await load();
    const base = five(run(16.7, 0.04));
    expect(judge({ base, on: five(run(16.7, 0.05)), off: five(run(16.7, 0.04)) }).status).toBe(
      "pass",
    );
    expect(judge({ base, on: five(run(16.7, 0.051)), off: five(run(16.7, 0.04)) }).status).toBe(
      "fail",
    );
  });

  it("the share must also stay within 2 points of the worst base run", async () => {
    const { judge } = await load();
    const base = [
      run(16.7, 0.005),
      run(16.7, 0.01),
      run(16.7, 0.008),
      run(16.7, 0.01),
      run(16.7, 0.0),
    ];
    expect(judge({ base, on: five(run(16.7, 0.03)), off: five(run(16.7, 0.01)) }).status).toBe(
      "pass",
    );
    expect(judge({ base, on: five(run(16.7, 0.031)), off: five(run(16.7, 0.01)) }).status).toBe(
      "fail",
    );
  });

  it("one bad run of five fails it and is named", async () => {
    const { judge } = await load();
    const on = [run(16.8, 0.01), run(16.8, 0.01), run(18, 0.01), run(16.8, 0.01), run(16.8, 0.01)];
    const v = judge({ base: five(run(16.7, 0.01)), on, off: five(run(16.7, 0.01)) });
    expect(v.status).toBe("fail");
    expect(v.on.map((x) => x.ok)).toEqual([true, true, false, true, true]);
    expect(v.off.every((x) => x.ok)).toBe(true);
  });

  it("the snow-Off runs are held to the same three limits and can fail alone", async () => {
    const { judge } = await load();
    const v = judge({
      base: five(run(16.7, 0.01)),
      on: five(run(16.7, 0.01)),
      off: [run(16.7, 0.01), run(16.7, 0.01), run(16.7, 0.01), run(16.7, 0.06), run(16.7, 0.01)],
    });
    expect(v.status).toBe("fail");
    expect(v.on.every((x) => x.ok)).toBe(true);
    expect(v.off.map((x) => x.ok)).toEqual([true, true, true, false, true]);
  });

  it("a base run that misses the budget is a setup problem, not a snow miss", async () => {
    const { judge } = await load();
    expect(
      judge({ base: five(run(33.3, 0.4)), on: five(run(33.4, 0.4)), off: five(run(33.3, 0.4)) })
        .status,
    ).toBe("setup");
    const base = [
      run(16.7, 0.01),
      run(16.7, 0.01),
      run(16.7, 0.07),
      run(16.7, 0.01),
      run(16.7, 0.01),
    ];
    expect(judge({ base, on: five(run(16.7, 0.01)), off: five(run(16.7, 0.01)) }).status).toBe(
      "setup",
    );
  });
});
