import { describe, expect, it } from "vitest";
import { exploreStories } from "../tools/story-explorer";
import type { RoundStart } from "../tools/story-explorer";
import { M1_FIRST_ROUND_LOOK, checkLookReach } from "../tools/look-reach";
import { LOOK_THRESHOLDS } from "../src/game/character-look";
import { compileSource } from "../tools/ink";

// #74 AC 19: the story check guards the reach of the three looks.

const start = (
  round: number,
  score: number,
  lang = "en",
  id = "fire",
  trail: string[] = [],
): RoundStart => ({
  lang,
  round,
  id,
  score,
  trail,
});

/** A passing set: round 1 scores 8 to 13, over all paths 7 to 15. */
const GOOD = (lang = "en"): RoundStart[] => [
  start(1, 8, lang),
  start(1, 13, lang),
  start(2, 7, lang, "patch", ["fire:poor"]),
  start(2, 15, lang, "patch", ["fire:good"]),
];

describe("AC 19: checkLookReach (pure)", () => {
  it("the one M1 constant is worn and the thresholds are the ones of the Rule", () => {
    expect(M1_FIRST_ROUND_LOOK).toBe("worn");
    expect(LOOK_THRESHOLDS).toEqual({ gauntMax: 7, mendedMin: 14 });
  });

  it("passes a set where round 1 is worn and gaunt and mended are both reachable", () => {
    expect(checkLookReach(GOOD()).problems).toEqual([]);
  });

  it("fails when a round 1 start is not worn, with the score, the look and the retune advice", () => {
    const r = checkLookReach([...GOOD(), start(1, 14, "en", "fire", ["x"])]);
    expect(r.problems.length).toBeGreaterThan(0);
    const text = r.problems.join("\n");
    expect(text).toContain("14");
    expect(text).toContain("mended");
    expect(text).toContain("retune LOOK_THRESHOLDS and re-run the reach table");
  });

  it("fails when round 1 is gaunt too", () => {
    const r = checkLookReach([...GOOD(), start(1, 7)]);
    expect(r.problems.join("\n")).toContain("retune LOOK_THRESHOLDS and re-run the reach table");
  });

  it("fails when the lowest round start is above 7 (gaunt unreachable)", () => {
    const set = GOOD()
      .filter((s) => s.score !== 7)
      .concat(start(2, 8, "en", "patch"));
    const r = checkLookReach(set);
    expect(r.problems.length).toBe(1);
    expect(r.problems[0]).toContain("gaunt");
    expect(r.problems[0]).toContain("retune LOOK_THRESHOLDS and re-run the reach table");
  });

  it("fails when the highest round start is below 14 (mended unreachable)", () => {
    const set = GOOD()
      .filter((s) => s.score !== 15)
      .concat(start(2, 13, "en", "patch"));
    const r = checkLookReach(set);
    expect(r.problems.length).toBe(1);
    expect(r.problems[0]).toContain("mended");
    expect(r.problems[0]).toContain("retune LOOK_THRESHOLDS and re-run the reach table");
  });

  it("checks each language on its own", () => {
    const hu = GOOD("hu").filter((s) => s.score !== 15);
    const r = checkLookReach([...GOOD("en"), ...hu]);
    expect(r.problems.length).toBeGreaterThan(0);
    expect(r.problems.every((p) => p.includes("[hu]"))).toBe(true);
  });

  it("summary has a line per language and round with lowest, highest, ids and looks", () => {
    const { summary } = checkLookReach([...GOOD("en"), ...GOOD("hu")]);
    expect(
      summary.some(
        (l) =>
          l.startsWith("[en] look reach: round 1") && l.includes("8 to 13") && l.includes("worn"),
      ),
    ).toBe(true);
    expect(summary.some((l) => l.startsWith("[hu] look reach: round 1"))).toBe(true);
    expect(
      summary.some((l) => l.includes("round 2") && l.includes("7 to 15") && l.includes("patch")),
    ).toBe(true);
  });

  it("an empty set gives no problem (a story without the variables)", () => {
    expect(checkLookReach([]).problems).toEqual([]);
  });
});

const FIXTURE = (warmth: number): string => `
VAR warmth = ${warmth}
VAR hope = 2
VAR trust = 5
VAR mg_fire = ""
-> lodge
=== lodge ===
The lodge is cold.
She holds the match. # minigame: fire
{mg_fire == "good": The fire roars.}
{mg_fire == "fair": The fire holds.}
{mg_fire == "poor": The fire sputters.}
-> END
`;

function explore(source: string, lang = "en"): RoundStart[] {
  const { story, errors } = compileSource(source);
  if (!story) throw new Error(errors.join("; "));
  return exploreStories([{ lang, story }], { maxPaths: 300 }).roundStarts;
}

describe("AC 19: the explorer records round starts", () => {
  it("records the score, the round and the id at the first trigger", () => {
    const starts = explore(FIXTURE(3));
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ lang: "en", round: 1, id: "fire", score: 10, trail: [] });
  });

  it("a fixture whose first round is above the worn range fails the check end to end", () => {
    const r = checkLookReach(explore(FIXTURE(7)));
    expect(r.problems.length).toBeGreaterThan(0);
    expect(r.problems.join("\n")).toContain("retune LOOK_THRESHOLDS and re-run the reach table");
  });

  it("a story without warmth, hope and trust records no round starts", () => {
    const src = FIXTURE(3).replace(/VAR (warmth|hope|trust) = \d\n/gu, "");
    expect(explore(src)).toEqual([]);
  });
});
