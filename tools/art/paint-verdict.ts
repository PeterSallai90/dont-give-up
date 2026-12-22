// The verdict of the paint time of the letter edge (#150 AC 16). Pure; the measuring itself is
// glass-paint.ts. The frame limits are those of frame-metrics.ts.
import { MEDIAN_LIMIT_MS, SHARE_ABOVE_BASE, SHARE_LIMIT, type RunSummary } from "./frame-metrics";

/** No run of either edge may have a task this long (D36, D64). */
export const TASK_LIMIT_MS = 50;

export const PAINT_SETUP = {
  window: "800x300",
  lang: "hu",
  ratios: [2.625, 3.5],
  throttle: 4,
  runs: 5,
  lineChanges: 20,
} as const;

const EPS = 1e-9;

export type PaintRun = RunSummary & { longestTaskMs: number };

export type PaintStatus = "pass" | "fail" | "invalid";

export interface PaintVerdict {
  status: PaintStatus;
  old: { ok: boolean }[];
  new: { ok: boolean }[];
}

const shortTasks = (r: PaintRun): boolean => r.longestTaskMs < TASK_LIMIT_MS;

const meetsFrames = (r: PaintRun): boolean =>
  r.frames > 0 && r.median <= MEDIAN_LIMIT_MS + EPS && r.over25Share <= SHARE_LIMIT + EPS;

/**
 * One set: the runs of one pixel ratio. fail: a long task in any run, or (with a valid set) a
 * new-edge run over a limit. invalid: the old edge itself misses a frame limit, or runs are
 * missing, so there is nothing to compare with.
 */
export function judgePaint(set: {
  old: readonly PaintRun[];
  new: readonly PaintRun[];
}): PaintVerdict {
  const worstOld = Math.max(0, ...set.old.map((r) => r.over25Share));
  const old = set.old.map((r) => ({ ok: shortTasks(r) && meetsFrames(r) }));
  const next = set.new.map((r) => ({
    ok: shortTasks(r) && meetsFrames(r) && r.over25Share <= worstOld + SHARE_ABOVE_BASE + EPS,
  }));
  const done = (status: PaintStatus): PaintVerdict => ({ status, old, new: next });
  if (![...set.old, ...set.new].every(shortTasks)) return done("fail");
  const complete = set.old.length >= PAINT_SETUP.runs && set.new.length >= PAINT_SETUP.runs;
  if (!complete || !set.old.every(meetsFrames)) return done("invalid");
  return done(next.every((v) => v.ok) ? "pass" : "fail");
}

/** An invalid set is run once more; a second miss goes to the BA. */
export function paintOutcome(
  first: PaintStatus,
  second?: PaintStatus,
): "pass" | "fail" | "rerun" | "ba" {
  if (first !== "invalid") return first;
  if (second === undefined) return "rerun";
  return second === "invalid" ? "ba" : second;
}
