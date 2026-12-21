// The aims of the story box on a sideways phone (#139 AC 1 to 3, D61) as pass or fail with the
// number next to each. Pure: tools/art/story-box.ts prints them and exits with 1 on a miss.

export interface Stats {
  median: number;
  p90: number;
  max: number;
}

/** Median (mean of the two middle values when even), p90 (nearest rank) and maximum. */
export function stats(numbers: readonly number[]): Stats {
  if (numbers.length === 0) throw new Error("stats of nothing");
  const v = [...numbers].sort((a, b) => a - b);
  const n = v.length;
  const mid = n >> 1;
  const median =
    n % 2 === 1 ? (v[mid] as number) : ((v[mid - 1] as number) + (v[mid] as number)) / 2;
  return { median, p90: v[Math.ceil(0.9 * n) - 1] as number, max: v[n - 1] as number };
}

/** The aims of the issue (BA numbers, D61). */
export const AIM = {
  medianAreaShare: 0.25,
  longestAreaShare: 0.33,
  menu2MaxPx: 159,
  menu5MaxShare: 0.6,
  minTextPx: 16,
  minTargetPx: 44,
  huMaxShare: 0.4,
} as const;

/** One window and language, as the tool measures it. */
export interface AimInput {
  screen: { w: number; h: number };
  boxWidth: number;
  /** Box heights in px: story lines without a menu (median, longest, longest Hungarian). */
  medianBox: number;
  longestBox: number;
  huLongestBox: number;
  /** The menus of 2 and of 5 options (no Continue). */
  menu2Box: number;
  menu5Box: number;
  /** Covered share of each face at the arrival, 0 to 1. */
  faces?: { mira: number; lili: number; dani: number };
  minTextPx: number;
  minTargetPx: { w: number; h: number };
  /** Share of each focal group that stays visible, reported only. */
  focal: Record<string, number>;
}

export interface Verdict {
  pass: boolean;
  value: number;
}

export interface AimResult {
  medianArea: Verdict;
  longestArea: Verdict;
  faces?: Verdict;
  menu2: Verdict;
  menu5: Verdict;
  text: Verdict;
  targets: Verdict;
  /** The longest Hungarian line is over 40 % of the height: marked, not failed (AC 6). */
  huMarked: boolean;
  focal: Record<string, number>;
}

/** Aims 1 to 3 as pass or fail with the number next to each; the rest is only passed on. */
export function checkAims(i: AimInput): AimResult {
  const area = i.screen.w * i.screen.h;
  const share = (h: number): number => (h * i.boxWidth) / area;
  const median = share(i.medianBox);
  const longest = share(i.longestBox);
  const menu5 = i.menu5Box / i.screen.h;
  const target = Math.min(i.minTargetPx.w, i.minTargetPx.h);
  const out: AimResult = {
    medianArea: { pass: median <= AIM.medianAreaShare, value: median },
    longestArea: { pass: longest <= AIM.longestAreaShare, value: longest },
    menu2: { pass: i.menu2Box <= AIM.menu2MaxPx, value: i.menu2Box },
    menu5: { pass: menu5 <= AIM.menu5MaxShare, value: menu5 },
    text: { pass: i.minTextPx >= AIM.minTextPx, value: i.minTextPx },
    targets: { pass: target >= AIM.minTargetPx, value: target },
    huMarked: i.huLongestBox / i.screen.h > AIM.huMaxShare,
    focal: i.focal,
  };
  if (i.faces) {
    const worst = Math.max(i.faces.mira, i.faces.lili, i.faces.dani);
    out.faces = { pass: worst === 0, value: worst };
  }
  return out;
}

/** One screen of the story walk (tools/art/story-box.ts storyScreens). */
export interface WalkScreen {
  scene: string;
  /** The cast entries, for example "mira lili_tag dani"; Patch's entry may be in it. */
  cast: string;
  lang: "en" | "hu";
  text: string;
  options?: string[];
}

/** Mira, Lili (standing or with the tag) and Dani together: the family at the cabin arrival. */
export const hasTrio = (s: Pick<WalkScreen, "cast">): boolean => {
  const c = s.cast.split(" ");
  return (
    c.includes("mira") && c.some((x) => x === "lili" || x === "lili_tag") && c.includes("dani")
  );
};

/** The first cabin line with the trio and no menu, in one language (AC 2). */
export function arrivalScreen<T extends WalkScreen>(
  screens: readonly T[],
  lang: "en" | "hu",
): T | undefined {
  return screens.find(
    (s) => s.lang === lang && s.scene === "cabin" && hasTrio(s) && s.options === undefined,
  );
}
