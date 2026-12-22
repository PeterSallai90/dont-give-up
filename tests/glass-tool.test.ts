import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as metrics from "../tools/art/frame-metrics";
import { mod } from "./helpers/intro-api";

// #150 AC 6, 12, 14: the gate tool in tools/art, one source of the rule, and the docs. Text checks
// only; the browser run is the tester's (the tools are not part of npm run check).
//
// #150 AC 6 and 16, the names the developer provides:
// tools/art/glass-rows.ts (pure) also exports
//   GATE_RATIOS: the seven gated device pixel ratios, ascending
//   GATE_WINDOWS: the six windows "WxH" of a full run
//   and Snapshot["head"] gains windows: string[], ratios: number[], kept: number (the meaning is
//   in tests/glass-snapshot.test.ts).
// tools/art/paint-verdict.ts (pure, new; the limits are imported from ./frame-metrics) exports
//   TASK_LIMIT_MS = 50
//   PAINT_SETUP = { window: "800x300", lang: "hu", ratios: [2.625, 3.5], throttle: 4, runs: 5,
//                   lineChanges: 20 }
//   type PaintRun = RunSummary & { longestTaskMs: number }   (0 when there was no long task)
//   judgePaint({ old: PaintRun[], new: PaintRun[] }): { status: "pass" | "fail" | "invalid",
//        old: { ok: boolean }[], new: { ok: boolean }[] }
//        one set: the runs of one ratio, so "the worst old-edge run" is that of the same ratio.
//        fail: a task of 50 ms or more in any run, or (with a valid set) a new-edge run over a
//        limit. invalid: an old-edge run misses the median or the 5 % share. Fewer than
//        PAINT_SETUP.runs runs of an edge, or a run with no frames, is never a pass.
//   paintOutcome(first, second?): "pass" | "fail" | "rerun" | "ba"   (first, second: the status
//        of judgePaint) invalid once: "rerun"; invalid twice: "ba". Exit code 0 on "pass" only.
// tools/art/glass-paint.ts (new) is the browser run; the old edge (20 hard plus 2 soft) is set
// there only. Command: npx tsx tools/art/glass-paint.ts

const root = resolve(__dirname, "..");
const read = (f: string): string => readFileSync(resolve(root, f), "utf8");
const list = (dir: string): string[] =>
  readdirSync(resolve(root, dir), { recursive: true, encoding: "utf8" })
    .map((f) => dir + "/" + f.replace(/\\/gu, "/"))
    .filter((f) => f.endsWith(".ts"));

const GATE = [
  "tools/art/glass-contrast.ts",
  "tools/art/glass-page.ts",
  "tools/art/glass-page.html",
  "tools/art/glass-rows.ts",
  "tools/art/letter-contrast.ts",
  "tools/art/paint-verdict.ts",
  "tools/art/glass-paint.ts",
];

const RATIOS = [2, 2.25, 2.5, 2.625, 2.75, 3, 3.5];
const WINDOWS = ["640x360", "667x375", "800x300", "800x360", "844x390", "844x340"];

interface Run {
  frames: number;
  median: number;
  over25Share: number;
  longestTaskMs: number;
}
type Status = "pass" | "fail" | "invalid";
interface Verdict {
  status: Status;
  old: { ok: boolean }[];
  new: { ok: boolean }[];
}
interface Paint {
  TASK_LIMIT_MS: number;
  PAINT_SETUP: Record<string, unknown>;
  judgePaint(set: { old: Run[]; new: Run[] }): Verdict;
  paintOutcome(first: Status, second?: Status): "pass" | "fail" | "rerun" | "ba";
}
const paint = (): Promise<Paint> =>
  mod<Paint>("tools/art/paint-verdict.ts", [
    "TASK_LIMIT_MS",
    "PAINT_SETUP",
    "judgePaint",
    "paintOutcome",
  ]);

const { MEDIAN_LIMIT_MS, SHARE_LIMIT, SHARE_ABOVE_BASE } = metrics;
const run = (over: Partial<Run> = {}): Run => ({
  frames: 300,
  median: 16.7,
  over25Share: 0.01,
  longestTaskMs: 0,
  ...over,
});
const five = (over: Partial<Run> = {}): Run[] => Array.from({ length: 5 }, () => run(over));
/** Five good runs with one that differs. */
const one = (over: Partial<Run>): Run[] => [...five().slice(1), run(over)];
const oks = (v: { ok: boolean }[]): boolean[] => v.map((x) => x.ok);

describe("#150 AC 6: the gate tool survives the deletion", () => {
  it("has its files in tools/art, none of which reads src/dev", () => {
    for (const f of GATE) {
      expect(existsSync(resolve(root, f)), f).toBe(true);
      expect(read(f), f).not.toMatch(/src\/dev\/|\.\.\/dev\//u);
    }
  });
  it("has the modes of the plan and exits with 1 on a miss", () => {
    const tool = read("tools/art/glass-contrast.ts");
    for (const flag of ["--write", "--boxes-only", "--windows", "--shots", "--fault"])
      expect(tool, flag).toContain(flag.slice(2));
    expect(tool).toMatch(/process\.exit(Code)?\s*(=|\()[^;]*(1|main|code)/u);
    expect(tool).toMatch(/letter-contrast/u);
    expect(tool).toMatch(/box-glass/u);
    expect(tool).toContain("glass-snapshot.json");
  });
  it("measures the real story screen", () => {
    expect(read("tools/art/glass-page.ts")).toMatch(/mountStoryScreen/u);
  });
  it("the snapshot is not reformatted by prettier", () => {
    expect(read(".prettierignore")).toContain("tools/art/glass-snapshot.json");
  });
});

describe("#150 AC 6: the ratios and windows of the gate", () => {
  const rows = (): Promise<{ GATE_RATIOS: number[]; GATE_WINDOWS: string[] }> =>
    mod("tools/art/glass-rows.ts", ["GATE_RATIOS", "GATE_WINDOWS"]);
  it("gates 2, 2.25, 2.5, 2.625, 2.75, 3 and 3.5, and ratio 1 is gone", async () => {
    expect([...(await rows()).GATE_RATIOS]).toEqual(RATIOS);
  });
  it("a full run has the six windows", async () => {
    expect([...(await rows()).GATE_WINDOWS].sort()).toEqual([...WINDOWS].sort());
  });
  it("the tool measures these lists and writes the head that proves a full run", () => {
    const tool = read("tools/art/glass-contrast.ts");
    for (const name of ["GATE_RATIOS", "GATE_WINDOWS", "ratios", "kept"])
      expect(tool, name).toContain(name);
    expect(tool).not.toMatch(/DPRS\s*=\s*\[\s*1\b/u);
    expect(tool).not.toMatch(/ratio 1, information/u);
  });
});

describe("#150 AC 16: the paint measurement and its command", () => {
  it("runs 800 x 300 HU, ratios 2.625 and 3.5, CPU 4, 5 runs of 20 line changes", async () => {
    const { PAINT_SETUP, TASK_LIMIT_MS } = await paint();
    expect(PAINT_SETUP).toEqual({
      window: "800x300",
      lang: "hu",
      ratios: [2.625, 3.5],
      throttle: 4,
      runs: 5,
      lineChanges: 20,
    });
    expect(TASK_LIMIT_MS).toBe(50);
  });
  it("the tool uses the verdict, throttles the CPU, keeps the fade and can fail", () => {
    const tool = read("tools/art/glass-paint.ts");
    for (const name of ["judgePaint", "paintOutcome", "PAINT_SETUP", "setCPUThrottlingRate"])
      expect(tool, name).toContain(name);
    expect(tool).not.toMatch(/prefers-reduced-motion["'],\s*value:\s*["']reduce/u);
    expect(tool).toMatch(/process\.exit(Code)?\s*(=|\()/u);
  });
  it("the limits come from frame-metrics.ts, not from a copy", () => {
    const src = read("tools/art/paint-verdict.ts");
    expect(src).toMatch(/from\s+["']\.\/frame-metrics["']/u);
    expect(src).not.toMatch(/\b17\.5\b|\b0\.05\b|\b0\.02\b/u);
  });
  it("the command is in tools/art/README.md next to the gate's", () => {
    const readme = read("tools/art/README.md");
    expect(readme).toContain("npx tsx tools/art/glass-contrast.ts");
    expect(readme).toContain("npx tsx tools/art/glass-paint.ts");
  });
});

describe("#150 AC 16 (a): no task of 50 ms or more, with either edge", () => {
  it("five good runs of each edge pass", async () => {
    const v = (await paint()).judgePaint({ old: five(), new: five() });
    expect(v.status).toBe("pass");
    expect(oks(v.old)).toEqual([true, true, true, true, true]);
    expect(oks(v.new)).toEqual([true, true, true, true, true]);
  });
  it("49.9 ms passes; 50 ms in one new-edge run fails", async () => {
    const { judgePaint } = await paint();
    expect(judgePaint({ old: five(), new: one({ longestTaskMs: 49.9 }) }).status).toBe("pass");
    const v = judgePaint({ old: five(), new: one({ longestTaskMs: 50 }) });
    expect(v.status).toBe("fail");
    expect(oks(v.new)).toEqual([true, true, true, true, false]);
  });
  it("50 ms in an old-edge run fails too", async () => {
    const v = (await paint()).judgePaint({ old: one({ longestTaskMs: 50 }), new: five() });
    expect(v.status).toBe("fail");
    expect(v.old[4]?.ok).toBe(false);
  });
});

describe("#150 AC 16 (b): the frame limits of every new-edge run", () => {
  const status = async (next: Run[], old: Run[] = five()): Promise<Status> =>
    (await paint()).judgePaint({ old, new: next }).status;
  it("median 17.5 ms passes, more fails", async () => {
    expect(await status(one({ median: MEDIAN_LIMIT_MS }))).toBe("pass");
    expect(await status(one({ median: MEDIAN_LIMIT_MS + 0.1 }))).toBe("fail");
  });
  it("5 % long intervals pass, more fails, also next to an old edge at 5 %", async () => {
    const old = five({ over25Share: SHARE_LIMIT });
    expect(await status(one({ over25Share: SHARE_LIMIT }), old)).toBe("pass");
    expect(await status(one({ over25Share: SHARE_LIMIT + 0.001 }), old)).toBe("fail");
  });
  it("2 points above the worst old-edge run passes, more fails", async () => {
    const old = one({ over25Share: 0.02 });
    expect(await status(one({ over25Share: 0.02 + SHARE_ABOVE_BASE }), old)).toBe("pass");
    expect(await status(one({ over25Share: 0.021 + SHARE_ABOVE_BASE }), old)).toBe("fail");
  });
});

describe("#150 AC 16: an old edge over its limits makes the set invalid", () => {
  it("an old-edge median or share over the limit is invalid, not a fail or a pass", async () => {
    const { judgePaint } = await paint();
    for (const bad of [{ median: MEDIAN_LIMIT_MS + 0.1 }, { over25Share: SHARE_LIMIT + 0.001 }]) {
      const v = judgePaint({ old: one(bad), new: five() });
      expect(v.status, JSON.stringify(bad)).toBe("invalid");
      expect(v.old[4]?.ok).toBe(false);
    }
  });
  it("is run again once; a second miss goes to the BA", async () => {
    const { paintOutcome } = await paint();
    expect(paintOutcome("invalid")).toBe("rerun");
    expect(paintOutcome("invalid", "invalid")).toBe("ba");
    expect(paintOutcome("invalid", "pass")).toBe("pass");
    expect(paintOutcome("invalid", "fail")).toBe("fail");
    expect(paintOutcome("pass")).toBe("pass");
    expect(paintOutcome("fail")).toBe("fail");
  });
  it("too few runs or a run without frames is never a pass", async () => {
    const { judgePaint } = await paint();
    const none = { frames: 0, median: 0, over25Share: 0 };
    for (const set of [
      { old: five(), new: [] },
      { old: [], new: five() },
      { old: five(), new: five().slice(1) },
      { old: five(), new: one(none) },
      { old: one(none), new: five() },
    ])
      expect(judgePaint(set).status).not.toBe("pass");
  });
});

describe("#150: one rule for game, tools and tests", () => {
  it("GLASS_FROM is defined in src/game/box-glass.ts and nowhere else", () => {
    const defs = [...list("src"), ...list("tools")].filter((f) =>
      /GLASS_FROM\s*(:[^=]*)?=(?!=)/u.test(read(f)),
    );
    expect(defs).toEqual(["src/game/box-glass.ts"]);
  });
  it("the rule module is pure: no ui, render or dev imports, no DOM", () => {
    const src = read("src/game/box-glass.ts");
    expect(src).not.toMatch(/from\s+["'][./]*\/(ui|render|dev)\//u);
    expect(src).not.toMatch(/\b(document|window)\./u);
    expect(src).not.toContain("backdrop-filter");
  });
  it("main.ts hands the figure files to the story screen", () => {
    expect(read("src/main.ts")).toMatch(/mountStoryScreen\([^;]*FIGURE_FILES\s*,?\s*\)/u);
  });
});

describe("#150 AC 14: docs", () => {
  it("art-style states the glass gate, the fallback, the command and who re-runs it", () => {
    const art = read("docs/art-style.md");
    for (const part of ["5.5", "4.5", "solid", "#75", "#76", "#89", "glass-contrast.ts"])
      expect(art, part).toContain(part);
  });
  it("art-style states the 34-layer edge and the seven gated ratios", () => {
    const art = read("docs/art-style.md").replace(/\s+/gu, " ");
    expect(art).toMatch(/\b34[ -](layer|shadow)/u);
    expect(art).toMatch(/2, 2\.25, 2\.5, 2\.625, 2\.75, 3,? (and )?3\.5/u);
  });
  it("decisions has the letter edge row, and D61 says it was amended", () => {
    const rows = read("docs/decisions.md").split("\n");
    const edge = rows.find((l) => /^\| D\d+ /u.test(l) && l.includes("7945662337"));
    expect(edge).toBeDefined();
    for (const part of ["32 hard", "D61"]) expect(edge, part).toContain(part);
    const d61 = rows.find((l) => l.startsWith("| D61 "));
    expect(d61).toMatch(/amended 2026-12-22 \(D\d+, #150\)/u);
  });
  it("decisions has a row for Patch as a face, amending D56 and D61", () => {
    const row = read("docs/decisions.md")
      .split("\n")
      .find((l) => /^\| D\d+ /u.test(l) && l.includes("7920590453"));
    expect(row).toBeDefined();
    for (const part of ["Patch", "D56", "D61"]) expect(row, part).toContain(part);
  });
});
