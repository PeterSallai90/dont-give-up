// The comparison of a story-box run with the committed baseline (#139 AC 9, 14, 15). Pure: no
// browser, no files, so it is tested in Node (tests/story-box-compare.test.ts).

/** One screen of the story walk in one window and language. No story text is stored. */
export interface BoxRow {
  /** A short hash of (scene, cast, language, text, options). */
  hash: string;
  lang: string;
  /** The window as "640x360". */
  window: string;
  boxTop: number;
  boxHeight: number;
  /** The height of the stage above the box (minigame host, tutorial card). */
  stageHeight: number;
  /** Covered share (0 to 1) of every face of the picture, by person. */
  cover: Record<string, number>;
  /** The height of the box, on a screen with a menu only. */
  menuHeight?: number;
}

/** The numbers of develop before the layout change, and what they were measured with. */
export interface Baseline {
  head: { version: string; commit: string; browser: string; probe: number };
  rows: BoxRow[];
}

export type Mode = "not-worse" | "equal";

const EPS = 0.01;
/** A share is stored with four digits, a length with two. */
const eps = (what: string): number => (what.startsWith("cover") ? 1e-4 : EPS);
const key = (r: BoxRow): string => [r.window, r.lang, r.hash].join(" ");
const at = (r: BoxRow): string => r.window + " " + r.lang + " " + r.hash;

/** Every number of a row, by name, for the finite check. */
function numbers(r: BoxRow): [string, number | undefined][] {
  return [
    ["boxTop", r.boxTop],
    ["boxHeight", r.boxHeight],
    ["stageHeight", r.stageHeight],
    ["menuHeight", r.menuHeight],
    ...Object.entries(r.cover).map(([who, v]): [string, number] => ["cover." + who, v]),
  ];
}

function rowProblems(now: BoxRow, was: BoxRow, mode: Mode): string[] {
  const out: string[] = [];
  const bad = (what: string, a: number | undefined, b: number | undefined, why: string): void => {
    out.push(at(now) + ": " + what + " " + String(a) + " " + why + " " + String(b));
  };
  for (const [what, v] of numbers(now))
    if (v !== undefined && !Number.isFinite(v))
      out.push(at(now) + ": " + what + " is not a number");
  const higher = (what: string, a: number | undefined, b: number | undefined): void => {
    if (a === undefined && b === undefined) return;
    if (a === undefined || b === undefined) return bad(what, a, b, "differs from");
    if (!(a <= b + eps(what))) bad(what, a, b, "is above");
  };
  const lower = (what: string, a: number, b: number): void => {
    if (!(a >= b - eps(what))) bad(what, a, b, "is below");
  };
  if (mode === "equal") {
    const same = (what: string, a: number | undefined, b: number | undefined): void => {
      if (a === undefined && b === undefined) return;
      if (a === undefined || b === undefined || !(Math.abs(a - b) <= eps(what)))
        bad(what, a, b, "differs from");
    };
    same("boxTop", now.boxTop, was.boxTop);
    same("boxHeight", now.boxHeight, was.boxHeight);
    same("stageHeight", now.stageHeight, was.stageHeight);
    same("menuHeight", now.menuHeight, was.menuHeight);
    for (const who of new Set([...Object.keys(now.cover), ...Object.keys(was.cover)]))
      same("cover." + who, now.cover[who], was.cover[who]);
    return out;
  }
  higher("boxHeight", now.boxHeight, was.boxHeight);
  higher("menuHeight", now.menuHeight, was.menuHeight);
  lower("stageHeight", now.stageHeight, was.stageHeight);
  for (const who of Object.keys(now.cover)) {
    const b = was.cover[who];
    if (b === undefined) bad("cover." + who, now.cover[who], b, "has no baseline value, was");
    else higher("cover." + who, now.cover[who], b);
  }
  return out;
}

/**
 * Compares a run with the baseline: "not-worse" (a box, a menu and the covered faces not higher,
 * the stage not lower) or "equal" (every number the same), chosen per window. A row on one side
 * only, no rows at all, another font (probe) or a number that is not finite is a failure: no
 * result passes by default.
 */
export function compareToBaseline(a: {
  now: readonly BoxRow[];
  baseline: Baseline;
  probe: number;
  mode: (window: string) => Mode;
}): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (Math.abs(a.probe - a.baseline.head.probe) > EPS)
    problems.push(
      "probe: the text is " +
        a.probe +
        " px wide, the baseline was made with " +
        a.baseline.head.probe +
        " px (another font): no comparison",
    );
  if (a.now.length === 0 || a.baseline.rows.length === 0)
    problems.push(
      "no rows to compare (run " + a.now.length + ", baseline " + a.baseline.rows.length + ")",
    );
  const was = new Map(a.baseline.rows.map((r) => [key(r), r]));
  const seen = new Set<string>();
  if (problems.length === 0)
    for (const r of a.now) {
      const old = was.get(key(r));
      seen.add(key(r));
      if (!old) problems.push(at(r) + ": no row in the baseline");
      else problems.push(...rowProblems(r, old, a.mode(r.window)));
    }
  if (problems.length === 0)
    for (const r of a.baseline.rows)
      if (!seen.has(key(r))) problems.push(at(r) + ": in the baseline, not measured");
  return { ok: problems.length === 0, problems };
}
