import { describe, expect, it } from "vitest";
import { checkStory, formatReport } from "../tools/story-check";

describe("checkStory on the real story", () => {
  it("returns no problems for both languages within the default limit", () => {
    const report = checkStory();
    expect(report.problems).toEqual([]);
    expect(report.stats.map((s) => s.lang).sort()).toEqual(["en", "hu"]);
    for (const s of report.stats) expect(s.partial).toBe(false);
  }, 60_000);
});

describe("AC 6: formatReport", () => {
  const many = (n: number): string[] => Array.from({ length: n }, (_, i) => `[en] problem ${i}`);

  it("prints at most 20 problems and then 'and N more'", () => {
    const out = formatReport(many(25));
    expect(out).toHaveLength(21);
    expect(out[20]).toBe("and 5 more");
  });

  it("prints all problems when there are 20 or fewer", () => {
    expect(formatReport(many(20))).toEqual(many(20));
    expect(formatReport(many(3))).toEqual(many(3));
  });
});

describe("#74 AC 13: the look reach of the real story", () => {
  it("reports the reach per language: round 1 is 8 to 13, all rounds 7 to 15", () => {
    const report = checkStory() as unknown as { lookReach?: string[]; problems: string[] };
    expect(report.problems).toEqual([]);
    const lines = report.lookReach ?? [];
    for (const lang of ["en", "hu"]) {
      const mine = lines.filter((l) => l.startsWith(`[${lang}] look reach:`));
      expect(mine.length, lang).toBeGreaterThan(0);
      const ranges = mine.map((l) => /round (\d+).*score (\d+) to (\d+)/u.exec(l));
      expect(
        ranges.every((m) => m !== null),
        lang,
      ).toBe(true);
      const nums = ranges.map((m) => ({
        round: Number(m?.[1]),
        lo: Number(m?.[2]),
        hi: Number(m?.[3]),
      }));
      const first = nums.find((n) => n.round === 1);
      expect(first, `${lang} round 1`).toMatchObject({ lo: 8, hi: 13 });
      expect(Math.min(...nums.map((n) => n.lo)), lang).toBe(7);
      expect(Math.max(...nums.map((n) => n.hi)), lang).toBe(15);
    }
  }, 60_000);
});
