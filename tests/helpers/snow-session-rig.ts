/* eslint-disable @typescript-eslint/no-explicit-any,
   @typescript-eslint/explicit-function-return-type */
// A rig for the intro session with snow (#100, plan section 1D): fake pictures that count their
// snow views, a fake clock and a fake time, as in tests/intro-session.test.ts. The session is
// loaded by path. ASSUMPTION (plan): startIntro deps get effects: boolean and snowRand;
// IntroPictures gets snow(): SnowView = { set(flakes, alpha), render(), end() }; the session gets
// setEffects(on).
import { LINES_TEXT, mod, READING, type IntroState } from "./intro-api";
import { seeded, type Flake } from "./snow-api";
import { flush } from "./story-view-rig";

export interface Session {
  readonly done: Promise<void>;
  interrupt(): void;
  destroy(): void;
  advance(repeat?: boolean): void;
  togglePause(): void;
  skip(): void;
  setEffects(on: boolean): void;
}
export interface FakeSnowView {
  flakes: Flake[];
  alpha: number;
  sets: number;
  renders: number;
  ends: number;
}
export interface RigOptions {
  snowThrows?: boolean;
  setThrows?: boolean;
  renderThrows?: boolean;
  /** The backdrop(cart_camp) promise settles only when releaseCart() is called. */
  holdCart?: boolean;
}

export const FULL = READING.en.reduce((a, b) => a + b, 0) + 3400 + 1000;

export function rig(opts: RigOptions = {}) {
  const calls: string[] = [];
  const views: FakeSnowView[] = [];
  const frames: any[] = [];
  const states: IntroState[] = [];
  const handovers: any[] = [];
  let tick: ((dt: number) => void) | undefined;
  let starts = 0;
  let releaseCart: () => void = () => undefined;
  const t = { now: 1000 };
  const pictures = {
    backdrop: (id: string) => {
      calls.push("backdrop:" + id);
      if (opts.holdCart && id === "cart_camp") {
        return new Promise<void>((resolve) => (releaseCart = resolve));
      }
      return Promise.resolve();
    },
    preload: () => Promise.resolve(),
    loadStill: (b: number) => Promise.resolve({ still: b }),
    releaseStill: () => undefined,
    draw: (frame: any) => {
      calls.push("draw");
      frames.push(frame);
    },
    settle: () => calls.push("settle"),
    end: () => calls.push("end"),
    snow: () => {
      calls.push("snow()");
      if (opts.snowThrows) throw new Error("snow layer failed");
      const view: FakeSnowView = { flakes: [], alpha: 1, sets: 0, renders: 0, ends: 0 };
      views.push(view);
      return {
        set(flakes: readonly Flake[], alpha: number) {
          calls.push("set");
          if (opts.setThrows) throw new Error("snow set failed");
          view.sets++;
          view.flakes = flakes.map((f) => ({ ...f }));
          view.alpha = alpha;
        },
        render() {
          calls.push("render");
          if (opts.renderThrows) throw new Error("snow render failed");
          view.renders++;
        },
        end() {
          calls.push("snow.end");
          view.ends++;
          view.flakes = [];
        },
      };
    },
  };
  const clock = {
    start: (f: (dt: number) => void) => {
      starts++;
      tick = f;
    },
    stop: () => {
      tick = undefined;
    },
  };
  const api = {
    calls,
    views,
    frames,
    states,
    handovers,
    t,
    pictures,
    clock,
    running: () => tick !== undefined,
    starts: () => starts,
    releaseCart: () => releaseCart(),
    /** The flakes of the snow views that are still alive. */
    live: (): Flake[] => views.filter((v) => v.ends === 0).flatMap((v) => v.flakes),
    totalSets: (): number => views.reduce((n, v) => n + v.sets, 0),
    /** One 16 ms tick, as the real clock would give it. */
    async step(n = 1): Promise<void> {
      for (let i = 0; i < n; i++) {
        t.now += 16;
        tick?.(16);
        await flush();
      }
    },
    async run(ms: number): Promise<void> {
      for (let left = ms; left > 0; left -= 16) await api.step();
      await flush();
    },
    /** Ticks until a drawn frame satisfies the test, at most limitMs. */
    async until(test: (f: any) => boolean, limitMs = 90_000): Promise<void> {
      for (let left = limitMs; left > 0; left -= 16) {
        const f = frames.at(-1);
        if (f && test(f)) return;
        await api.step();
      }
      throw new Error("the intro never reached the wanted frame");
    },
  };
  return api;
}
export type Rig = ReturnType<typeof rig>;

export async function begin(
  r: Rig,
  extra: Record<string, unknown> = {},
  seed = 7,
): Promise<Session> {
  const { startIntro } = await mod<{ startIntro(deps: unknown): Session }>(
    "src/game/intro-session.ts",
    ["startIntro"],
  );
  return startIntro({
    lines: LINES_TEXT,
    lang: "en",
    motion: true,
    effects: true,
    snowRand: seeded(seed),
    startPaused: false,
    now: () => r.t.now,
    pictures: Promise.resolve(r.pictures),
    clock: r.clock,
    onChange: (s: IntroState) => r.states.push(s),
    handOver: (h: unknown) => r.handovers.push(h),
    ...extra,
  });
}
