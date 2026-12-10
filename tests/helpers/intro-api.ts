/* eslint-disable @typescript-eslint/no-explicit-any */
// Shared helpers for the #19 intro-player tests. The modules do not exist yet (tests first), so they
// are loaded lazily by path (the way tests/helpers/intro.ts loads the #66 tools): a missing module
// fails the test that needs it with a clear message, not the whole run, and typecheck stays green.
// The types below mirror the technical plan (issue #19, sections 2, 3 and 5). When the modules land,
// the developer may switch these to real imports.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Lang = "en" | "hu";
export const LANGS: readonly Lang[] = ["en", "hu"];
export type Beat = 1 | 2 | 3 | 4 | 5;
export const BEATS: readonly Beat[] = [1, 2, 3, 4, 5];

/** The numbers fixed by the issue (AC 2, Narrative section): reading time per beat, in ms. */
export const READING: Record<Lang, readonly number[]> = {
  en: [8000, 8000, 7000, 9500, 9000],
  hu: [8000, 8500, 7000, 9500, 8500],
};
/** Transitions into beat 2, 3, 4, 5, and the fade out after beat 5, in ms. */
export const INTO: Record<Beat, number> = { 1: 0, 2: 300, 3: 900, 4: 400, 5: 800 };
export const OUT_MS = 500;
export const GUARD_MS = 250;

export interface IntroState {
  readonly beat: Beat;
  readonly phase: "beat" | "transition" | "out" | "done";
  readonly line: string;
  readonly lineVisible: boolean;
  readonly paused: boolean;
  readonly canPause: boolean;
  readonly stillShown: boolean;
}
export interface IntroFrame {
  readonly beat: Beat;
  readonly stills: readonly { beat: Beat; alpha: number }[];
  readonly white: number;
  readonly motion: { from: unknown; to: unknown; mix: number };
}
export interface PlayerApi {
  readonly state: IntroState;
  readonly frame: IntroFrame;
  readonly needsFrames: boolean;
  start(): void;
  tick(dtMs: number): void;
  advance(repeat?: boolean): void;
  togglePause(): void;
  skip(): void;
  interrupt(): void;
  stillReady(beat: Beat): void;
  destroy(): void;
}

export const rel = (p: string): string => fileURLToPath(new URL("../../" + p, import.meta.url));

/** Imports src/... by path; throws a clear error when the file or an export is missing. */
export async function mod<T>(path: string, names: string[]): Promise<T> {
  if (!existsSync(rel(path))) throw new Error(`${path} does not exist yet (#19: tests first)`);
  const m = (await import(/* @vite-ignore */ rel(path))) as Record<string, unknown>;
  for (const n of names) if (m[n] === undefined) throw new Error(`${path} does not export ${n}`);
  return m as unknown as T;
}

export const LINES_TEXT = ["line one", "line two", "line three", "line four", "line five"];

/** The five lines of knot intro, read from story/<lang>/main.ink (no tags, trimmed). */
export function inkIntroLines(lang: Lang): { text: string; raw: string }[] {
  const src = readFileSync(rel(`story/${lang}/main.ink`), "utf8").replace(/\r\n/gu, "\n");
  const from = src.indexOf("=== intro ===");
  const to = src.indexOf("-> cart", from);
  return src
    .slice(from, to)
    .split("\n")
    .slice(1)
    .filter((l) => l.trim() !== "" && !l.trim().startsWith("//"))
    .map((raw) => ({ raw, text: raw.replace(/\s*#.*$/u, "").trim() }));
}

export interface Rig {
  p: PlayerApi;
  clock: { t: number };
  states: IntroState[];
  ends: ("played" | "skipped")[];
  /** Advances the injected clock and ticks the player in 10 ms steps. */
  wait(ms: number): void;
  /** Waits until pred holds; returns the ms it took, or -1 when maxMs passed first. */
  until(pred: () => boolean, maxMs?: number): number;
  /** Waits past the 250 ms input guard. */
  pastGuard(): void;
  /** Frames seen while waiting, for white and still checks. */
  frames: IntroFrame[];
}

export async function rig(
  opts: { lang?: Lang; motion?: boolean; startPaused?: boolean; started?: boolean } = {},
): Promise<Rig> {
  const { IntroPlayer } = await mod<{ IntroPlayer: new (deps: any) => PlayerApi }>(
    "src/game/intro-player.ts",
    ["IntroPlayer"],
  );
  const clock = { t: 1000 };
  const states: IntroState[] = [];
  const ends: ("played" | "skipped")[] = [];
  const frames: IntroFrame[] = [];
  const p = new IntroPlayer({
    lines: LINES_TEXT,
    readingMs: READING[opts.lang ?? "en"],
    motion: opts.motion ?? true,
    startPaused: opts.startPaused ?? false,
    now: () => clock.t,
    onChange: (s: IntroState) => states.push(s),
    onEnd: (how: "played" | "skipped") => ends.push(how),
  });
  const r: Rig = {
    p,
    clock,
    states,
    ends,
    frames,
    wait(ms) {
      for (let left = ms; left > 0; left -= 10) {
        const d = Math.min(10, left);
        clock.t += d;
        p.tick(d);
        frames.push(p.frame);
      }
    },
    until(pred, maxMs = 60_000) {
      for (let t = 0; t <= maxMs; t += 10) {
        if (pred()) return t;
        r.wait(10);
      }
      return -1;
    },
    pastGuard() {
      r.wait(GUARD_MS + 10);
    },
  };
  if (opts.started !== false) p.start();
  return r;
}
