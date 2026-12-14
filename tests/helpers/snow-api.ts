// Shared helpers for the #100 tests (extra effects switch, falling snow). The new modules are
// loaded lazily by path (as tests/helpers/intro-api.ts does for #19): a missing module fails the
// test that needs it with a clear message, and typecheck stays green before the code exists. The
// types mirror the technical plan of issue #100 (comment "Technical plan", sections 1A to 1E).
import { mod } from "./intro-api";

export interface Flake {
  x: number;
  y: number;
  size: number;
  alpha: number;
}
export interface SnowFieldApi {
  readonly flakes: readonly Flake[];
  readonly over: boolean;
  step(dtMs: number, w: number, h: number, limit: number): void;
  fadeOut(dtMs: number): void;
}
export interface SnowValues {
  SNOW_MAX_FLAKES: number;
  SNOW_BEAT5_MAX: number;
  SNOW_MAX_SIZE_PX: number;
  SNOW_COLOUR: number | string;
  SNOW_OUT_MS: number;
}
export interface SnowModule {
  SnowField: new (deps: { rand: () => number }) => SnowFieldApi;
  snowLimit(frame: unknown): number;
}
export const loadSnow = (): Promise<SnowModule> =>
  mod<SnowModule>("src/game/snow.ts", ["SnowField", "snowLimit"]);
export const loadValues = (): Promise<SnowValues> =>
  mod<SnowValues>("src/game/snow-values.ts", [
    "SNOW_MAX_FLAKES",
    "SNOW_BEAT5_MAX",
    "SNOW_MAX_SIZE_PX",
    "SNOW_COLOUR",
    "SNOW_OUT_MS",
  ]);

/** A seeded random source in [0, 1). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An IntroFrame as the player makes it: the motion refs say which beat the frame comes from. */
export function frameOf(
  beat: 1 | 2 | 3 | 4 | 5,
  fromBeat: 1 | 2 | 3 | 4 | 5,
  mix: number,
): unknown {
  return {
    beat,
    stills: [{ beat, alpha: 1 }],
    white: 0,
    motion: { from: { beat: fromBeat, t: 0 }, to: { beat, t: 0 }, mix },
  };
}
