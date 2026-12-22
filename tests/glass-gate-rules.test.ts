import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compareRows, GATE_WINDOWS, type Contrast, type Row } from "../tools/art/glass-rows";
import { mod } from "./helpers/intro-api";

// #150 AC 6: the comparisons and the run rules of the gate (code review round 1).
//
// The names the developer provides in tools/art/glass-rows.ts (pure); glass-contrast.ts calls them:
//   notMeasured(rows, contrast, ratios, looks): string[]
//     one message per see-through (bg 50) row, ratio and look with no contrast value of the same
//     scene, kind, window, lang, dog, look and ratio. A message names all seven, the dog as
//     "dog <dog>" and the ratio as "ratio <n>". The tool calls it in check mode and with --write
//     (outside both write branches), and not with --boxes-only.
//   runLabel({ windows?, boxesOnly, commit }): string
//     windows is the --windows list, undefined without the flag. Without --windows and
//     --boxes-only: contains "full gate"; else "diagnostic, not the gate". Both name the commit.
//   flagConflict({ write, fault }): string | undefined
//     a message (naming --fault and --write) when both are given: the tool refuses the run.
//   resizeScreenMiss(found, override): string | undefined
//     found: a screen for the 2-frame resize check was found; override: the "solid" | "glass" |
//     undefined of GLASS_OVERRIDES for that screen. A miss when none was found, unless "solid".

interface Api {
  notMeasured(
    rows: readonly Row[],
    contrast: readonly Contrast[],
    ratios: readonly number[],
    looks: readonly string[],
  ): string[];
  runLabel(run: { windows?: readonly string[]; boxesOnly: boolean; commit: string }): string;
  flagConflict(flags: { write: boolean; fault: boolean }): string | undefined;
  resizeScreenMiss(found: boolean, override: "solid" | "glass" | undefined): string | undefined;
}
const api = <K extends keyof Api>(name: K): Promise<Pick<Api, K>> =>
  mod<Pick<Api, K>>("tools/art/glass-rows.ts", [name]);

const row = (over: Partial<Row> = {}): Row => ({
  scene: "cabin",
  cast: "mira lili",
  kind: "menu",
  options: 4,
  lang: "hu",
  window: "800x300",
  dog: "none",
  box: [100, 148, 600, 152],
  screens: 3,
  cover: { mira: 0.5 },
  bg: 50,
  ...over,
});

const moved = (dx: number): Row => row({ box: [100 + dx, 148, 600, 152] });

describe("#150 AC 6: the run compares its rows with the snapshot", () => {
  it("equal rows are no miss", () => {
    expect(compareRows([row()], [row()])).toEqual([]);
  });
  it("a new 50 % row is a miss that says the rule fires", () => {
    const out = compareRows([row()], []);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^the rule fires on a row not in the file: .*cabin/u);
  });
  it("a new 90 % row is a miss too", () => {
    const out = compareRows([row({ bg: 90 })], []);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^new: /u);
  });
  it("a changed state is a miss with both values", () => {
    const out = compareRows([row({ bg: 90 })], [row()]);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("90 %, the file says 50 %");
  });
  it("a changed screen count is a miss with both values", () => {
    const out = compareRows([row({ screens: 4 })], [row()]);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("4 screens, the file says 3");
  });
  it("a box 0.5 px off is the same row", () => {
    expect(compareRows([moved(0.5)], [row()])).toEqual([]);
  });
  it("a box 0.6 px off is a miss, from both sides", () => {
    const out = compareRows([moved(0.6)], [row()]);
    expect(out).toHaveLength(2);
    expect(out[0]).toContain("not in the file");
    expect(out[1]).toMatch(/^in the file only: /u);
  });
  it("a row only in the file is a miss", () => {
    const out = compareRows([], [row()]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^in the file only: .*cabin/u);
  });
});

const RATIOS = [2, 2.625];
const LOOKS = ["gaunt", "worn"];
const value = (over: Partial<Contrast> = {}): Contrast => ({
  scene: "cabin",
  kind: "menu",
  window: "800x300",
  lang: "hu",
  dog: "none",
  look: "gaunt",
  ratio: 2,
  lowest: 7,
  single: 6,
  ...over,
});
const full = (over: Partial<Contrast> = {}): Contrast[] =>
  RATIOS.flatMap((ratio) => LOOKS.map((look) => value({ ratio, look, ...over })));

describe("#150 AC 6: every see-through row is measured", () => {
  it("all looks and ratios measured: no miss", async () => {
    const { notMeasured } = await api("notMeasured");
    expect(notMeasured([row()], full(), RATIOS, LOOKS)).toEqual([]);
  });
  it("a 90 % row needs no value", async () => {
    const { notMeasured } = await api("notMeasured");
    expect(notMeasured([row({ bg: 90 })], [], RATIOS, LOOKS)).toEqual([]);
  });
  it("one missing look at one ratio is named", async () => {
    const { notMeasured } = await api("notMeasured");
    const values = full().filter((c) => !(c.look === "worn" && c.ratio === 2.625));
    const out = notMeasured([row()], values, RATIOS, LOOKS);
    expect(out).toHaveLength(1);
    for (const part of ["cabin", "menu", "800x300", "hu", "dog none", "worn", "ratio 2.625"])
      expect(out[0], part).toContain(part);
  });
  it.each<[string, Partial<Contrast>]>([
    ["scene", { scene: "cart_camp" }],
    ["kind", { kind: "line" }],
    ["window", { window: "640x360" }],
    ["language", { lang: "en" }],
    ["dog", { dog: "ours" }],
  ])("values of another %s do not count", async (_, other) => {
    const { notMeasured } = await api("notMeasured");
    expect(notMeasured([row()], full(other), RATIOS, LOOKS)).toHaveLength(4);
  });
  it("two boxes of one row name each missing value once", async () => {
    const { notMeasured } = await api("notMeasured");
    expect(notMeasured([row(), moved(20)], [], RATIOS, LOOKS)).toHaveLength(4);
  });
});

describe("#150 AC 6: the run says whether it is the gate", () => {
  it("a run without --windows and --boxes-only is the full gate, with the commit", async () => {
    const { runLabel } = await api("runLabel");
    const label = runLabel({ boxesOnly: false, commit: "abc1234" });
    expect(label).toContain("full gate");
    expect(label).toContain("abc1234");
    expect(label).not.toContain("diagnostic");
  });
  it.each([
    ["--boxes-only", { boxesOnly: true }],
    ["--windows", { boxesOnly: false, windows: ["800x300"] }],
    ["--windows with all six", { boxesOnly: false, windows: GATE_WINDOWS }],
  ])("%s is a diagnostic, with the commit", async (_, run) => {
    const { runLabel } = await api("runLabel");
    const label = runLabel({ ...run, commit: "abc1234" });
    expect(label).toContain("diagnostic, not the gate");
    expect(label).toContain("abc1234");
    expect(label).not.toContain("full gate");
  });
  it("--fault together with --write is refused", async () => {
    const { flagConflict } = await api("flagConflict");
    const message = flagConflict({ write: true, fault: true });
    expect(message).toContain("--fault");
    expect(message).toContain("--write");
    expect(flagConflict({ write: true, fault: false })).toBeUndefined();
    expect(flagConflict({ write: false, fault: true })).toBeUndefined();
    expect(flagConflict({ write: false, fault: false })).toBeUndefined();
  });
});

describe("#150 AC 6: the 2-frame resize check cannot be skipped silently", () => {
  it("no screen found is a miss", async () => {
    const { resizeScreenMiss } = await api("resizeScreenMiss");
    expect(resizeScreenMiss(false, undefined)).toMatch(/resize/u);
    expect(resizeScreenMiss(false, "glass")).toMatch(/resize/u);
  });
  it("a solid override is the only excuse; a found screen is no miss", async () => {
    const { resizeScreenMiss } = await api("resizeScreenMiss");
    expect(resizeScreenMiss(false, "solid")).toBeUndefined();
    expect(resizeScreenMiss(true, undefined)).toBeUndefined();
  });
});

/** The source without the blocks that start with the given `if` (braces counted). */
function without(src: string, start: RegExp): string {
  const found = start.exec(src);
  if (!found) return src;
  let depth = 0;
  for (let i = src.indexOf("{", found.index); i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}" && --depth === 0)
      return without(src.slice(0, found.index) + src.slice(i + 1), start);
  }
  return src;
}

describe("#150 AC 6: glass-contrast.ts uses these rules", () => {
  const tool = (): string =>
    readFileSync(resolve(__dirname, "../tools/art/glass-contrast.ts"), "utf8");
  it("checks for unmeasured rows in check mode and with --write", () => {
    const outside = without(tool(), /if \((!write\b|write\b)[^{]*\{/u);
    expect(outside).toMatch(/\bnotMeasured\(/u);
  });
  it.each(["runLabel", "flagConflict", "resizeScreenMiss"])("calls %s", (name) => {
    expect(tool()).toMatch(new RegExp("\\b" + name + "\\(", "u"));
  });
  it("loops over LIGHTS in the measurement, not only in the report", () => {
    expect(tool()).toMatch(/\bof\s+LIGHTS\b|\bLIGHTS\.(map|flatMap|forEach)\(/u);
  });
});
