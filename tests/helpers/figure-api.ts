/* eslint-disable @typescript-eslint/no-explicit-any */
// The API of #107 as the tests use it (technical plan, ADR 0009). The new modules are loaded by
// path (tests/helpers/intro-api.ts): a missing module fails the test that needs it, typecheck stays
// green, and the types below mirror the plan.
import type { StoryLine } from "../../src/story/advance";
import type { CastId } from "../../src/game/cast-tag";
import type { Look } from "../../src/game/character-look";
import { mod } from "./intro-api";

export type { CastId, Look };

export type VarLine = StoryLine & { vars?: Readonly<Record<string, unknown>> };
export interface Placement {
  x: number;
  y: number;
  scale: number;
  flip?: boolean;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ShownCast {
  readonly cast: readonly CastId[];
  readonly look: Look;
}
export interface HeldCast extends ShownCast {
  readonly scene: string | undefined;
}
export interface FigureSpec {
  entry: CastId;
  file: CastId;
  look: Look;
  place: Placement;
}
export interface DrawnFigure<T> {
  art: T;
  spec: FigureSpec;
  alpha: number;
}
export interface FrameClockLike {
  start(tick: (dtMs: number) => void): void;
  stop(): void;
}
export interface FigureDeps<T> {
  files: ReadonlySet<CastId>;
  load(spec: FigureSpec): Promise<T>;
  release(art: T): void;
  draw(figures: readonly DrawnFigure<T>[]): void;
  clock: FrameClockLike;
  nextTask(): Promise<void>;
  reducedMotion(): boolean;
  /** #108: the figures that stay or join, when that list changes. */
  onShown?(specs: readonly FigureSpec[]): void;
}
export interface FigureDisplayLike {
  /** cut (#108): the figures join at once, with no fade (a restored game). */
  want(
    scene: string | undefined,
    shown: ShownCast | undefined,
    own: Promise<boolean>,
    cut?: boolean,
  ): void;
  cover(on: boolean): void;
  reset(): void;
  /** #108: while held, figures load but do not show; releasing brings them in with the fade. */
  hold(on: boolean): void;
}

export interface CastLookApi {
  LOOK_VARS: readonly string[];
  lineLook(line: VarLine): Look;
  heldForLines(lines: readonly VarLine[], carry: HeldCast): { held: HeldCast[]; end: HeldCast };
}
export const castLookApi = (): Promise<CastLookApi> =>
  mod<CastLookApi>("src/game/cast-look.ts", ["LOOK_VARS", "lineLook", "heldForLines"]);

export interface PlanApi {
  standIns(entry: CastId): readonly CastId[];
  figurePlan(
    scene: string | undefined,
    shown: ShownCast | undefined,
    files: ReadonlySet<CastId>,
  ): FigureSpec[];
}
export const planApi = (): Promise<PlanApi> =>
  mod<PlanApi>("src/game/figure-plan.ts", ["standIns", "figurePlan"]);

export interface PlacementApi {
  PLACEMENTS: Readonly<Record<string, Partial<Record<CastId, Placement>>>>;
  FIGURE_BOXES: Partial<Record<CastId, Box>>;
}
export const placementApi = (): Promise<PlacementApi> =>
  mod<PlacementApi>("src/game/figure-placement.ts", ["PLACEMENTS", "FIGURE_BOXES"]);

export interface DisplayApi {
  FigureDisplay: new <T>(deps: FigureDeps<T>) => FigureDisplayLike;
  FIGURE_FADE_MS: number;
}
export const displayApi = (): Promise<DisplayApi> =>
  mod<DisplayApi>("src/game/figure-display.ts", ["FigureDisplay", "FIGURE_FADE_MS"]);

export interface FigureLayerLike<T> {
  /** Shows exactly these figures (sprites made, moved or removed); the layer loads nothing. */
  draw(figures: readonly DrawnFigure<T>[]): void;
  /** The art has left for good: its sprite goes first, then its texture is destroyed. */
  release(art: T): void;
}
export const layerApi = (): Promise<{
  createFigureLayer(app: any): FigureLayerLike<any>;
}> => mod("src/render/figure-layer.ts", ["createFigureLayer"]);

export const roundCoverApi = (): Promise<{
  roundCover(was: boolean, hostVisible: boolean, screen: string): boolean;
}> => mod("src/game/round-cover.ts", ["roundCover"]);

// ---- small builders ----

export const EMPTY: HeldCast = { cast: [], look: "worn", scene: undefined };
/** The standing files and the dog: the character files of src/assets/characters (not carter). */
export const FILES: ReadonlySet<CastId> = new Set<CastId>(["mira", "lili", "dani", "dog"]);
export const TRIO: readonly CastId[] = ["mira", "lili", "dani"];

/** The look inputs of each look (sum 3, 10 and 14; the thresholds are 7 and 14). */
export const VARS: Record<Look, Record<string, number>> = {
  gaunt: { warmth: 1, hope: 1, trust: 1 },
  worn: { warmth: 3, hope: 2, trust: 5 },
  mended: { warmth: 6, hope: 2, trust: 6 },
};

export const ln = (text: string, tags: string[] = [], look?: Look): VarLine => ({
  text,
  tags,
  ...(look ? { vars: VARS[look] } : {}),
});
export const castTag = (...ids: string[]): string => "cast: " + ids.join(" ");
export const shown = (cast: readonly CastId[], look: Look = "worn"): ShownCast => ({
  cast,
  look,
});

/** Plan entries in the cast order (mira, lili, dani, then the rest by name): for real scenes,
 * whose feet lines are tuned by eye, so a test of what is drawn does not depend on them. */
export function inCastOrder<T extends { entry: string }>(plan: readonly T[]): T[] {
  const rank = (e: string): number => TRIO.indexOf(e as CastId) + 1 || 99;
  return [...plan].sort((a, b) => rank(a.entry) - rank(b.entry) || a.entry.localeCompare(b.entry));
}

export const PATCH: readonly string[] = ["dog", "dog_sleep"];
export const withoutPatch = (cast: readonly string[]): string[] =>
  cast.filter((c) => !PATCH.includes(c));

/** Lets every promise chain finish; no timer, so it is fast. For fakes that load by promise. */
export async function micro(): Promise<void> {
  for (let i = 0; i < 200; i++) await Promise.resolve();
}

export async function settle(hops = 12): Promise<void> {
  for (let i = 0; i < hops; i++) await new Promise((r) => setTimeout(r, 0));
}
