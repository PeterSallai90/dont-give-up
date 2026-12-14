// The pure part of the intro frame-time measurement (#100 AC 8): requestAnimationFrame
// timestamps to intervals, a run to numbers, and the verdict of the base, snow-On and snow-Off runs.
// The measuring itself is tools/art/intro-frames.ts. A CPU-side proxy: it cannot see GPU fill.

/** One frame this long or longer than this counts as a clearly missed frame. */
export const LONG_FRAME_MS = 25;
/** The median interval limit: one 60 Hz frame (16.7 ms) plus 0.8 ms of timer jitter. */
export const MEDIAN_LIMIT_MS = 17.5;
/** The most long frames in one run. */
export const SHARE_LIMIT = 0.05;
/** The most a run may be worse than the worst base run, in share points (0.02 = 2 points). */
export const SHARE_ABOVE_BASE = 0.02;
const EPS = 1e-9;

export interface RunSummary {
  frames: number;
  median: number;
  over25Share: number;
}

export interface RunVerdict {
  ok: boolean;
}

export interface Verdict {
  /** setup: a base run missed the budget, so the set is invalid and is run again once. */
  status: "pass" | "fail" | "setup";
  on: RunVerdict[];
  off: RunVerdict[];
}

/** The gaps between consecutive frames that both lie inside the window; the count is derived. */
export function intervalsInWindow(
  timestampsMs: readonly number[],
  startMs: number,
  endMs: number,
): number[] {
  const inside = timestampsMs.filter((t) => t >= startMs && t <= endMs);
  const gaps: number[] = [];
  for (let i = 1; i < inside.length; i++) gaps.push((inside[i] ?? 0) - (inside[i - 1] ?? 0));
  return gaps;
}

export function summarise(intervalsMs: readonly number[]): RunSummary {
  const n = intervalsMs.length;
  if (n === 0) return { frames: 0, median: 0, over25Share: 0 };
  const sorted = [...intervalsMs].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median = n % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  const long = intervalsMs.filter((g) => g > LONG_FRAME_MS).length;
  return { frames: n, median, over25Share: long / n };
}

const meetsBudget = (r: RunSummary): boolean =>
  r.median <= MEDIAN_LIMIT_MS + EPS && r.over25Share <= SHARE_LIMIT + EPS;

/**
 * Snow-On and snow-Off runs each meet the same three limits: median, share, and share within 2
 * points of the worst base run. A base run that misses the first two is a setup problem.
 */
export function judge(runs: { base: RunSummary[]; on: RunSummary[]; off: RunSummary[] }): Verdict {
  const worstBase = Math.max(0, ...runs.base.map((r) => r.over25Share));
  const check = (r: RunSummary): RunVerdict => ({
    ok: meetsBudget(r) && r.over25Share <= worstBase + SHARE_ABOVE_BASE + EPS,
  });
  const on = runs.on.map(check);
  const off = runs.off.map(check);
  if (!runs.base.every(meetsBudget)) return { status: "setup", on, off };
  const pass = [...on, ...off].every((v) => v.ok);
  return { status: pass ? "pass" : "fail", on, off };
}
