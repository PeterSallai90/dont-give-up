// The pure logic of the variants page (#132 step 1): the switches and bundles, the address, the
// numbers and their pass or fail. No DOM, no Pixi: it runs in Node (tests/variants-model.test.ts).
import type { CastId } from "../game/cast-tag";
import { isCastId } from "../game/cast-tag";
import { figurePlan, type FigureSpec } from "../game/figure-plan";
import type { Placement } from "../game/figure-placement";
import { coverFit } from "../game/scene-fit";
import type { Look } from "../game/character-look";

export type BoxSize = "today" | "low";
export type ButtonPlace = "below" | "beside";
export type Background = 100 | 90 | 80 | 75 | 70 | 50;
export type ChoiceLayout = "stacked" | "side";
/** "glass": the box is 50 % see-through where it covers a face (bundle E); "same": it never is. */
export type FaceRule = "same" | "glass";
export type Lang = "en" | "hu";

/** The five switches of the page. */
export interface Variant {
  box: BoxSize;
  button: ButtonPlace;
  bg: Background;
  choices: ChoiceLayout;
  faces: FaceRule;
}

export const SCENE_IDS = [
  "arrival",
  "longest_cabin",
  "menu2",
  "menu5",
  "loft",
  "gate",
  "cart",
  "huddle_night",
  "huddle_cart",
  "clearing",
  "footpath",
  "hu_longest_line",
] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export interface LabState {
  variant: Variant;
  scene: SceneId;
  lang: Lang;
}

export const BACKGROUNDS: readonly { value: Background; pickable: boolean; hardToRead: boolean }[] =
  [
    { value: 100, pickable: true, hardToRead: false },
    { value: 90, pickable: true, hardToRead: false },
    { value: 80, pickable: true, hardToRead: false },
    { value: 75, pickable: true, hardToRead: false },
    // Kept for the trial only: under 4.5 : 1, never a pick (BA decision on #132).
    { value: 70, pickable: false, hardToRead: true },
    { value: 50, pickable: false, hardToRead: true },
  ];

export type BundleId = "A" | "B" | "C" | "D" | "E";

const LOW: Variant = { box: "low", button: "beside", bg: 90, choices: "side", faces: "same" };

export const BUNDLES: readonly { id: BundleId; variant: Variant; recommended: boolean }[] = [
  {
    id: "A",
    variant: { box: "today", button: "below", bg: 100, choices: "side", faces: "same" },
    recommended: false,
  },
  { id: "B", variant: LOW, recommended: false },
  { id: "C", variant: { ...LOW, bg: 80 }, recommended: false },
  { id: "D", variant: { ...LOW, bg: 75 }, recommended: false },
  // B, and 50 % where the box covers a face (BA decision 2026-12-17); recommended instead of B.
  { id: "E", variant: { ...LOW, faces: "glass" }, recommended: true },
];

const same = (a: Variant, b: Variant): boolean =>
  a.box === b.box &&
  a.button === b.button &&
  a.bg === b.bg &&
  a.choices === b.choices &&
  a.faces === b.faces;

/** The bundle with exactly this combination, if there is one. */
export function bundleOf(variant: Variant): BundleId | undefined {
  return BUNDLES.find((b) => same(b.variant, variant))?.id;
}

/** A short name to say in a chat: the bundle letter, or the values in a row (glass only if on). */
export function codeOf(variant: Variant): string {
  return (
    bundleOf(variant) ??
    [
      variant.box,
      variant.button,
      variant.bg,
      variant.choices,
      ...(variant.faces === "glass" ? ["glass"] : []),
    ].join("-")
  );
}

// ---- the address ------------------------------------------------------------------------------

export const DEFAULT_STATE: LabState = {
  variant: LOW,
  scene: "arrival",
  lang: "en",
};

const one = <T extends string | number>(
  raw: string | null,
  allowed: readonly T[],
  fallback: T,
): T => allowed.find((a) => String(a) === raw) ?? fallback;

/** The state of an address (with or without the leading #); a wrong part falls back to bundle B. */
export function parseHash(text: string): LabState {
  const p = new URLSearchParams(text.replace(/^#/u, ""));
  const d = DEFAULT_STATE;
  return {
    variant: {
      box: one(p.get("box"), ["today", "low"] as const, d.variant.box),
      button: one(p.get("button"), ["below", "beside"] as const, d.variant.button),
      bg: one(
        p.get("bg"),
        BACKGROUNDS.map((b) => b.value),
        d.variant.bg,
      ),
      choices: one(p.get("choices"), ["stacked", "side"] as const, d.variant.choices),
      faces: one(p.get("faces"), ["same", "glass"] as const, d.variant.faces),
    },
    scene: one(p.get("scene"), SCENE_IDS, d.scene),
    lang: one(p.get("lang"), ["en", "hu"] as const, d.lang),
  };
}

/** The address of a state, without the #; faces=glass is written only when it is on. */
export function formatHash(s: LabState): string {
  const v = s.variant;
  return (
    `box=${v.box}&button=${v.button}&bg=${v.bg}&choices=${v.choices}` +
    (v.faces === "glass" ? "&faces=glass" : "") +
    `&scene=${s.scene}&lang=${s.lang}`
  );
}

// ---- the numbers ------------------------------------------------------------------------------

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

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The share (0 to 1) of the face that lies inside the box; opacity plays no part (BA decision). */
export function coveredShare(face: Rect, box: Rect): number {
  const w = Math.min(face.x + face.w, box.x + box.w) - Math.max(face.x, box.x);
  const h = Math.min(face.y + face.h, box.y + box.h) - Math.max(face.y, box.y);
  if (w <= 0 || h <= 0 || face.w * face.h <= 0) return 0;
  return (w * h) / (face.w * face.h);
}

// Palette of the box (src/ui/theme.css): surface deep slate, text frost, frame mist blue.
const SURFACE: readonly [number, number, number] = [0x2e, 0x36, 0x42];
const TEXT: readonly [number, number, number] = [0xec, 0xef, 0xf1];
const FRAME: readonly [number, number, number] = [0x8d, 0x99, 0xa7];

function luminance(c: readonly number[]): number {
  const [r, g, b] = c.map((x) => {
    const v = x / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: readonly number[], b: readonly number[]): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * The contrast of the story text, or of the frame, against the box colour at bg percent laid over
 * pure white. White is the upper bound of any pixel behind the box (snow, figure, light), so this
 * is the worst case for light text (BA decision on #132).
 */
export function contrastOnWhite(bg: number, what: "text" | "frame" | "ring"): number {
  const a = bg / 100;
  const box = SURFACE.map((c) => c * a + 255 * (1 - a));
  return ratio(what === "text" ? TEXT : what === "frame" ? FRAME : RING, box);
}

// The focus ring (blue, with its own dark edge) and a button (night slate ink on an ash fill).
const RING: readonly [number, number, number] = [0x4d, 0x9d, 0xe0];
const RING_EDGE: readonly [number, number, number] = [0x1d, 0x22, 0x2b];
const BUTTON_FILL: readonly [number, number, number] = [0xd6, 0xdb, 0xdf];

/** The focus ring against its own dark edge (the ring stays visible whatever is behind it). */
export const ringEdgeContrast = (): number => ratio(RING, RING_EDGE);

/** The text of a button against its opaque fill; the background switch does not touch it. */
export const buttonTextContrast = (): number => ratio(RING_EDGE, BUTTON_FILL);

/** The dark edge of the story letters in bundle E (night slate, as the button outlines). */
const EDGE: readonly [number, number, number] = RING_EDGE;

/** The story text against the dark edge around it: what sits right next to every letter in E. */
export const edgeTextContrast = (): number => ratio(TEXT, EDGE);

export const TEXT_CONTRAST_MIN = 4.5;
export const FRAME_CONTRAST_MIN = 3;

export function meetsTextContrast(bg: number): boolean {
  return contrastOnWhite(bg, "text") >= TEXT_CONTRAST_MIN;
}

const overlap = (a: Rect, b: Rect): Rect | undefined => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : undefined;
};

/**
 * The share (0 to 1) of an object that you can see: the part inside the window (the picture is
 * cropped to fill it) and outside the box. The whole object is the denominator, so an object
 * that is half off screen shows at most 50 %.
 */
export function visibleShare(object: Rect, window: Rect, box: Rect): number {
  const whole = object.w * object.h;
  if (whole <= 0) return 0;
  const shown = overlap(object, window);
  if (!shown) return 0;
  const under = overlap(shown, box);
  return (shown.w * shown.h - (under ? under.w * under.h : 0)) / whole;
}

/**
 * Pass or fail of the faces in one scene: only the arrival scene has the aim (no face covered);
 * in any other scene the share is information and has no verdict.
 */
export function faceVerdict(scene: SceneId, covered: number): boolean | undefined {
  return scene === "arrival" ? covered === 0 : undefined;
}

/** The aims of the issue (BA numbers). */
export const AIM = {
  medianAreaShare: 0.25,
  longestAreaShare: 0.33,
  menu2MaxPx: 159,
  menu5MaxShare: 0.6,
  minTextPx: 16,
  minTargetPx: 44,
  huMaxShare: 0.4,
} as const;

/** One bundle on one screen, as the page measures it. */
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
  /** The longest Hungarian line is over 40 % of the height: marked, not failed (AC 4). */
  huMarked: boolean;
  focal: Record<string, number>;
}

/** Aims 1 to 4 as pass or fail with the number next to each; aim 5 is only passed on. */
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

// ---- choices side by side ---------------------------------------------------------------------

/** The grid of the side-by-side menu: 2 in 2, 3 in 3, 4 as 2 x 2, 5 as 3 + 2 (equal cells). */
export function choiceGrid(count: number): { columns: number; rows: number } {
  const columns = count <= 1 ? 1 : count === 2 || count === 4 ? 2 : 3;
  return { columns, rows: Math.ceil(Math.max(count, 1) / columns) };
}

/** Side by side when there are 1 to 5 options and every label has at most 2 lines; else stacked. */
export function choiceLayout(lineCounts: readonly number[]): {
  mode: "side" | "stacked";
  columns: number;
} {
  const n = lineCounts.length;
  if (n < 1 || n > 5 || lineCounts.some((l) => l > 2)) return { mode: "stacked", columns: 1 };
  return { mode: "side", columns: choiceGrid(n).columns };
}

// ---- the story lines the page shows -----------------------------------------------------------

/** One screen of the story over a family cast (tools/art/story-box.ts castScreens). */
export interface DataScreen {
  scene: string;
  /** The cast entries, for example "mira lili_tag dani". */
  cast: string;
  lang: Lang;
  text: string;
  options?: string[];
}

/** src/dev/variants-data.json: the screens, and the head boxes of the figure files (sheet px). */
export interface VariantsData {
  screens: DataScreen[];
  heads: Record<string, Record<string, Rect>>;
}

export interface Sample {
  text: string;
  choices: string[];
  scene: string;
  cast: CastId[];
}

const hasTrio = (s: DataScreen): boolean => {
  const c = s.cast.split(" ");
  return (
    c.includes("mira") && c.some((x) => x === "lili" || x === "lili_tag") && c.includes("dani")
  );
};
const noMenu = (s: DataScreen): boolean => s.options === undefined;
const longest = (list: DataScreen[]): DataScreen | undefined =>
  list.reduce<DataScreen | undefined>(
    (best, s) => (best === undefined || s.text.length > best.text.length ? s : best),
    undefined,
  );

function find(data: VariantsData, id: SceneId, lang: Lang): DataScreen | undefined {
  const all = data.screens.filter((s) => s.lang === lang);
  const huddle = (s: DataScreen): boolean => s.cast.split(" ").includes("family_huddle");
  switch (id) {
    case "arrival":
      return all.find((s) => s.scene === "cabin" && hasTrio(s) && noMenu(s));
    case "longest_cabin":
      return longest(all.filter((s) => s.scene === "cabin" && noMenu(s)));
    case "menu2":
      return all.find((s) => s.scene === "cabin" && s.options?.length === 2);
    case "menu5":
      return all.find((s) => s.options?.length === 5);
    case "loft":
      return longest(all.filter((s) => s.scene === "cabin_loft" && noMenu(s)));
    case "gate":
      return longest(all.filter((s) => s.scene === "manor_gate" && noMenu(s)));
    case "cart":
      return longest(all.filter((s) => s.scene === "cart_camp" && hasTrio(s) && noMenu(s)));
    case "huddle_night":
      return all.find((s) => s.scene === "cabin" && huddle(s) && noMenu(s));
    case "huddle_cart":
      return all.find((s) => s.scene === "cart_camp" && huddle(s) && noMenu(s));
    case "clearing":
      return longest(all.filter((s) => s.scene === "wood_clearing" && noMenu(s)));
    case "footpath":
      return longest(all.filter((s) => s.scene === "wood_path" && noMenu(s)));
    case "hu_longest_line":
      return longest(all.filter(noMenu));
  }
}

/** The sample of one story screen of the data. */
export function sampleOf(s: DataScreen): Sample {
  return {
    text: s.text,
    choices: s.options ?? [],
    scene: s.scene,
    cast: s.cast.split(" ").filter(isCastId),
  };
}

/** The real story screen a scene of the page shows, in one language. */
export function pickSample(data: VariantsData, id: SceneId, lang: Lang): Sample {
  const s = find(data, id, lang);
  if (!s) throw new Error("no story screen for " + id + " in " + lang);
  return sampleOf(s);
}

/** Every story line without a menu, or every menu, in one language (the numbers of the page). */
export function screensOf(data: VariantsData, lang: Lang): DataScreen[] {
  return data.screens.filter((s) => s.lang === lang);
}

/** The head boxes of a sample, in board px, as the game places the figures (figurePlan). */
export function headBoxes(
  data: VariantsData,
  sample: Pick<Sample, "scene" | "cast">,
  look: Look = "worn",
): { who: string; box: Rect }[] {
  const files = new Set(Object.keys(data.heads).filter(isCastId));
  const plan = figurePlan(sample.scene, { cast: sample.cast, look }, files);
  return plan.flatMap((spec) =>
    Object.entries(data.heads[spec.file] ?? {}).map(([who, h]) => ({
      who,
      box: boardBox(spec.place, h),
    })),
  );
}

/** A box of a figure sheet (sheet px) in board px, as the game places the figure. */
function boardBox(p: Placement, h: Rect): Rect {
  const s = p.scale;
  // The sheet point (800, 800) is the middle of the feet; a flip mirrors around x.
  const x0 = p.x + (h.x - 800) * s;
  const x1 = p.x + (h.x + h.w - 800) * s;
  return p.flip
    ? { x: 2 * p.x - x1, y: p.y + (h.y - 800) * s, w: x1 - x0, h: h.h * s }
    : { x: x0, y: p.y + (h.y - 800) * s, w: x1 - x0, h: h.h * s };
}

// ---- see-through where the box covers a face (bundle E) -----------------------------------------

/** The box goes to 50 % when it covers at least this share of one face (the mouth is reached). */
export const GLASS_FROM = 0.2;
/** The fade of the game's box when it changes, and the cut with reduced motion (the page cuts). */
export const GLASS_FADE_MS = 200;

export function glassFadeMs(reducedMotion: boolean): number {
  return reducedMotion ? 0 : GLASS_FADE_MS;
}

/**
 * The face of each person and figure file, brow to chin (sheet px, 1600 x 1200), read from the
 * art. Hair, hats and braids are not in it, so they can never switch the box (architect's
 * addendum on #132). A new pose needs a row here: a test fails without one. A pose from behind
 * has an empty row.
 */
export const FACE_BOXES: Readonly<Record<string, Readonly<Record<string, Rect>>>> = {
  mira: { mira: { x: 750, y: 397, w: 100, h: 92 } },
  lili: { lili: { x: 760, y: 448, w: 80, h: 68 } },
  dani: { dani: { x: 755, y: 580, w: 90, h: 62 } },
  family_huddle: {
    mira: { x: 750, y: 505, w: 102, h: 90 },
    lili: { x: 680, y: 630, w: 63, h: 41 },
    dani: { x: 845, y: 657, w: 100, h: 41 },
  },
  family_walk: {},
  mira_basket: { mira: { x: 750, y: 397, w: 100, h: 92 } },
  // The face of standing Lili, moved and turned by 8 degrees as in the drawing.
  lili_reading: { lili: { x: 776, y: 545, w: 89, h: 79 } },
  // The same margin around eyes, brows and mouth as standing Lili; the head is turned by 5 degrees.
  lili_tag: { lili: { x: 762, y: 440, w: 81, h: 75 } },
  // Patch's face, from the eye patch to the chin. #139 decides whether it counts for the box.
  dog: { dog: { x: 706, y: 555, w: 106, h: 91 } },
  dog_sleep: { dog: { x: 666, y: 695, w: 100, h: 100 } },
};

/** One row per story scene, only where the rule is not right for a picture; empty at the start. */
export type GlassOverride = { line?: "solid" | "glass"; menu?: "solid" | "glass" };
export const GLASS_OVERRIDES: Partial<Record<string, GlassOverride>> = {};

/** The faces of a figure plan, in board px (as headBoxes places the heads). */
export function faceBoxes(figures: readonly FigureSpec[]): { who: string; box: Rect }[] {
  return figures.flatMap((spec) =>
    Object.entries(FACE_BOXES[spec.file] ?? {}).map(([who, f]) => ({
      who,
      box: boardBox(spec.place, f),
    })),
  );
}

/** The share (0 to 1) of each face that the box covers, in screen px, for a window size */
export function faceCover(a: {
  figures: readonly FigureSpec[];
  view: { w: number; h: number };
  box: Rect;
}): { who: string; share: number }[] {
  const f = coverFit(a.view.w, a.view.h);
  return faceBoxes(a.figures).map(({ who, box }) => ({
    who,
    share: coveredShare(
      {
        x: f.x + box.x * f.scale,
        y: f.y + box.y * f.scale,
        w: box.w * f.scale,
        h: box.h * f.scale,
      },
      a.box,
    ),
  }));
}

/** A sideways window of the phone range (the game's media query: landscape, up to 480 px high). */
export const isSideways = (view: { w: number; h: number }): boolean =>
  view.w >= view.h && view.h <= 480;

/**
 * Whether the box of this story screen is see-through: the sideways window only, a row of
 * GLASS_OVERRIDES wins (solid or glass, any other word is ignored), else when the box covers at
 * least GLASS_FROM of one face. The decision reads the real box rectangle and the planned figures.
 */
export function wantsGlass(a: {
  scene: string;
  figures: readonly FigureSpec[];
  kind: "line" | "menu";
  view: { w: number; h: number };
  box: Rect;
}): boolean {
  if (!isSideways(a.view)) return false;
  const row = Object.hasOwn(GLASS_OVERRIDES, a.scene) ? GLASS_OVERRIDES[a.scene] : undefined;
  const forced = row?.[a.kind];
  if (forced === "glass") return true;
  if (forced === "solid") return false;
  return faceCover(a).some((c) => c.share >= GLASS_FROM);
}

/**
 * The share (0 to 1) of a face under the box that is behind clear glass: not behind a line of
 * text or a button. Information only (aim 2 counts a face under the box as covered). Sampled on a
 * grid of about 1 px.
 */
export function clearShare(face: Rect, box: Rect, blocked: readonly Rect[]): number {
  const nx = Math.max(1, Math.round(face.w));
  const ny = Math.max(1, Math.round(face.h));
  let covered = 0;
  let clear = 0;
  const inside = (r: Rect, x: number, y: number): boolean =>
    x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = face.x + ((i + 0.5) * face.w) / nx;
      const y = face.y + ((j + 0.5) * face.h) / ny;
      if (!inside(box, x, y)) continue;
      covered++;
      if (!blocked.some((b) => inside(b, x, y))) clear++;
    }
  return covered === 0 ? 0 : clear / (nx * ny);
}

/** One size the page's buttons can take (the row, the column, the small button). */
export interface Block {
  w: number;
  h: number;
}

/** Where a block sits on the window (px from the top left) and which size was used. */
export interface Placed {
  x: number;
  y: number;
  size: number;
}

/**
 * Finds a spot for the page's own buttons where they cover none of the obstacles (the story box,
 * the faces, the focal objects), as near to the top left corner as possible. The sizes are tried in
 * order (the row first, then the column); undefined means no spot: the buttons hide themselves.
 * Edges that only touch do not overlap; the margin keeps a small gap around every obstacle.
 */
export function placeControls(
  win: { w: number; h: number },
  sizes: readonly Block[],
  obstacles: readonly Rect[],
  inset = 8,
  step = 4,
  margin = 2,
): Placed | undefined {
  const grown = obstacles.map((o) => ({
    x: o.x - margin,
    y: o.y - margin,
    w: o.w + 2 * margin,
    h: o.h + 2 * margin,
  }));
  for (let size = 0; size < sizes.length; size++) {
    const s = sizes[size] as Block;
    const maxX = win.w - inset - s.w;
    const maxY = win.h - inset - s.h;
    if (maxX < inset || maxY < inset) continue;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let x = inset; x < maxX; x += step) xs.push(x);
    xs.push(maxX);
    for (let y = inset; y < maxY; y += step) ys.push(y);
    ys.push(maxY);
    const spots: { x: number; y: number }[] = [];
    for (const y of ys) for (const x of xs) spots.push({ x, y });
    spots.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));
    for (const p of spots) {
      const r = { x: p.x, y: p.y, w: s.w, h: s.h };
      if (!grown.some((o) => overlap(r, o))) return { x: p.x, y: p.y, size };
    }
  }
  return undefined;
}

/**
 * Whether the page has no button on screen and no panel open, so a tap on the picture or a key
 * must give the way back (#132 round 3). A picture taken by the tool hides the buttons on purpose
 * (quiet) and gets no way back.
 */
export function needsWayBack(s: {
  strip: boolean;
  show: boolean;
  panel: boolean;
  quiet: boolean;
}): boolean {
  return !s.strip && !s.show && !s.panel && !s.quiet;
}

/** Whether a tap at this point is on the story box (with margin), where it belongs to the game. */
export function onStoryBox(p: { x: number; y: number }, box: Rect, margin = 4): boolean {
  return (
    p.x >= box.x - margin &&
    p.x <= box.x + box.w + margin &&
    p.y >= box.y - margin &&
    p.y <= box.y + box.h + margin
  );
}
