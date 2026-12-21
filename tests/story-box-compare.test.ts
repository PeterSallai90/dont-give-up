import { describe, expect, it } from "vitest";
import { compareToBaseline, type Baseline, type BoxRow } from "../tools/art/story-box-compare";

// #139 AC 9, 14, 15: the comparison of a tool run with the committed baseline, on small made-up
// rows. Not worse than today on a sideways or fallback window ("not-worse"), equal on upright and
// large windows ("equal"). A row without a baseline row, or another font (probe), fails.
// API (the tester's reading of the plan): compareToBaseline({ now, baseline, probe, mode }) gives
// { ok, problems } where mode maps a window id to "not-worse" or "equal".

const row = (over: Partial<BoxRow> = {}): BoxRow => ({
  hash: "a1b2c3d4",
  lang: "en",
  window: "640x360",
  boxTop: 220,
  boxHeight: 134,
  stageHeight: 220,
  cover: { mira: 0.5, lili: 0, dani: 0.1 },
  ...over,
});
const base = (rows: BoxRow[]): Baseline => ({
  head: { version: "0.0.6", commit: "abcdef0", browser: "test", probe: 120.5 },
  rows,
});
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const run = (now: BoxRow[], was: BoxRow[], mode: "not-worse" | "equal" = "not-worse") =>
  compareToBaseline({ now, baseline: base(was), probe: 120.5, mode: () => mode });

describe("#139 AC 14: not worse than today (a)(b)(c)(d)", () => {
  it("the same rows pass", () => {
    expect(run([row()], [row()])).toEqual({ ok: true, problems: [] });
  });
  it("(a) a box one pixel higher fails, a lower one passes", () => {
    expect(run([row({ boxHeight: 135 })], [row()]).ok).toBe(false);
    expect(run([row({ boxHeight: 68 })], [row()]).ok).toBe(true);
  });
  it("(b) a menu one pixel higher fails, a lower one passes", () => {
    const was = row({ menuHeight: 197 });
    expect(run([row({ menuHeight: 198 })], [was]).ok).toBe(false);
    expect(run([row({ menuHeight: 116 })], [was]).ok).toBe(true);
  });
  it("(c) a stage one pixel lower fails, a higher one passes", () => {
    expect(run([row({ stageHeight: 219 })], [row()]).ok).toBe(false);
    expect(run([row({ stageHeight: 290 })], [row()]).ok).toBe(true);
  });
  it("(d) a face covered more than before fails, covered less passes", () => {
    expect(run([row({ cover: { mira: 0.51, lili: 0, dani: 0.1 } })], [row()]).ok).toBe(false);
    expect(run([row({ cover: { mira: 0, lili: 0, dani: 0 } })], [row()]).ok).toBe(true);
  });
  it("a problem names the window, language and the measure that got worse", () => {
    const r = run([row({ boxHeight: 140, lang: "hu" })], [row({ lang: "hu" })]);
    expect(r.problems.join("\n")).toMatch(/640x360/u);
    expect(r.problems.join("\n")).toMatch(/hu/u);
    expect(r.problems.join("\n")).toMatch(/boxHeight/u);
  });
  it("rows of another language or window are not mixed up", () => {
    const en = row();
    const hu = row({ lang: "hu", boxHeight: 200 });
    expect(run([en, hu], [en, hu]).ok).toBe(true);
    expect(run([row({ boxHeight: 200 })], [en, hu]).ok).toBe(false);
  });
});

describe("#139 AC 9: equal on upright and large windows", () => {
  const up = { window: "360x640" };
  it("the same numbers pass", () => {
    expect(run([row(up)], [row(up)], "equal").ok).toBe(true);
  });
  it("a box that got lower fails too, so does any other change", () => {
    expect(run([row({ ...up, boxHeight: 133 })], [row(up)], "equal").ok).toBe(false);
    expect(run([row({ ...up, stageHeight: 221 })], [row(up)], "equal").ok).toBe(false);
    expect(run([row({ ...up, boxTop: 219 })], [row(up)], "equal").ok).toBe(false);
  });
  it("the mode is chosen by window", () => {
    const r = compareToBaseline({
      now: [row({ window: "360x640", boxHeight: 100 }), row({ boxHeight: 100 })],
      baseline: base([row({ window: "360x640" }), row()]),
      probe: 120.5,
      mode: (w: string) => (w === "360x640" ? "equal" : "not-worse"),
    });
    expect(r.ok).toBe(false);
    expect(r.problems.length).toBe(1);
    expect(r.problems[0]).toMatch(/360x640/u);
  });
});

describe("#139 AC 14, 15: no result passes by default", () => {
  it("a row that the baseline does not have fails", () => {
    const r = run([row(), row({ hash: "ffffffff" })], [row()]);
    expect(r.ok).toBe(false);
    expect(r.problems.join("\n")).toMatch(/ffffffff/u);
  });
  it("a baseline row that the run did not measure fails", () => {
    expect(run([row()], [row(), row({ hash: "99999999" })]).ok).toBe(false);
  });
  it("no rows at all fail", () => {
    expect(run([], [row()]).ok).toBe(false);
    expect(run([], []).ok).toBe(false);
  });
  it("another probe (another font) refuses the comparison, even with equal rows", () => {
    const r = compareToBaseline({
      now: [row()],
      baseline: base([row()]),
      probe: 131.2,
      mode: () => "not-worse",
    });
    expect(r.ok).toBe(false);
    expect(r.problems.join("\n")).toMatch(/probe/u);
  });
  it("a missing number (NaN) is a failure, not a pass", () => {
    expect(run([row({ boxHeight: Number.NaN })], [row()]).ok).toBe(false);
  });
});
