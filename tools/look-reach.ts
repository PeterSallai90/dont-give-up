import { LOOK_THRESHOLDS, type Look } from "../src/game/character-look";
import type { RoundStart } from "./story-explorer";

// #74 AC 19: the story check guards the reach of the three looks.

/** Round 1 must show this look in every language and on every path (M1). */
export const M1_FIRST_ROUND_LOOK: Look = "worn";

const ADVICE = "retune LOOK_THRESHOLDS and re-run the reach table";

type Thresholds = { readonly gauntMax: number; readonly mendedMin: number };

// Mirrors characterLook in src/game/character-look.ts.
function lookOf(score: number, t: Thresholds): Look {
  if (score <= t.gauntMax) return "gaunt";
  if (score >= t.mendedMin) return "mended";
  return "worn";
}

export function checkLookReach(
  starts: readonly RoundStart[],
  thresholds: Thresholds = LOOK_THRESHOLDS,
): { problems: string[]; summary: string[] } {
  const problems: string[] = [];
  const summary: string[] = [];
  const langs = [...new Set(starts.map((s) => s.lang))];
  for (const lang of langs) {
    const mine = starts.filter((s) => s.lang === lang);
    const rounds = [...new Set(mine.map((s) => s.round))].sort((a, b) => a - b);
    for (const round of rounds) {
      const inRound = mine.filter((s) => s.round === round);
      const scores = inRound.map((s) => s.score);
      const lo = Math.min(...scores);
      const hi = Math.max(...scores);
      const ids = [...new Set(inRound.map((s) => s.id))].sort();
      const a = lookOf(lo, thresholds);
      const b = lookOf(hi, thresholds);
      summary.push(
        `[${lang}] look reach: round ${round} (${ids.join(", ")}) score ${lo} to ${hi}: ${a === b ? a : `${a} to ${b}`}`,
      );
    }
    const first = mine.filter(
      (s) => s.round === 1 && lookOf(s.score, thresholds) !== M1_FIRST_ROUND_LOOK,
    );
    if (first.length > 0) {
      const f = first[0] as RoundStart;
      problems.push(
        `[${lang}] round 1 must be ${M1_FIRST_ROUND_LOOK}, but ${first.length} start(s) are not: score ${f.score} is ${lookOf(f.score, thresholds)} (first trail: ${f.trail.join(" > ") || "start"}); ${ADVICE}`,
      );
    }
    const lowest = Math.min(...mine.map((s) => s.score));
    const highest = Math.max(...mine.map((s) => s.score));
    if (lowest > thresholds.gauntMax) {
      problems.push(
        `[${lang}] gaunt is unreachable: the lowest round start scores ${lowest}, gaunt needs ${thresholds.gauntMax} or less; ${ADVICE}`,
      );
    }
    if (highest < thresholds.mendedMin) {
      problems.push(
        `[${lang}] mended is unreachable: the highest round start scores ${highest}, mended needs ${thresholds.mendedMin} or more; ${ADVICE}`,
      );
    }
  }
  return { problems, summary };
}
