/* eslint-disable @typescript-eslint/explicit-function-return-type */
// A FigureDisplay (#107) on fake dependencies: the loads, the clock, the task yield and the draw
// are the test's. Fades are driven by clock.run(ms); nothing here uses a timer.
import {
  displayApi,
  micro,
  type CastId,
  type DrawnFigure,
  type FigureDisplayLike,
  type FigureSpec,
  FILES,
} from "./figure-api";

export interface Art {
  n: number;
  spec: FigureSpec;
}
export interface Frame {
  figures: { art: Art; spec: FigureSpec; alpha: number }[];
}

export interface RigOptions {
  reduced?: boolean;
  files?: ReadonlySet<CastId>;
  /** Loads of these files fail (a rejected promise). */
  fail?: CastId[];
  /** Every load waits until land() is called. */
  hold?: boolean;
  /** nextTask() waits until task() is called. */
  gated?: boolean;
}

export async function figureRig(opts: RigOptions = {}) {
  const { FigureDisplay, FIGURE_FADE_MS } = await displayApi();
  const loads: FigureSpec[] = [];
  const created: Art[] = [];
  const released: Art[] = [];
  const frames: Frame[] = [];
  const violations: string[] = [];
  /** The files each onShown call reported (#108), in order. */
  const shownLog: CastId[][] = [];
  const fail = new Set<CastId>(opts.fail ?? []);
  let hold = opts.hold ?? false;
  const waiting: { art: Art; go(): void }[] = [];
  const tasks: (() => void)[] = [];
  let taskCalls = 0;
  const releasedSet = new Set<Art>();

  const clock = {
    running: false,
    starts: 0,
    stops: 0,
    tick: undefined as undefined | ((dt: number) => void),
    start(tick: (dt: number) => void) {
      clock.running = true;
      clock.starts++;
      clock.tick = tick;
    },
    stop() {
      if (clock.running) clock.stops++;
      clock.running = false;
      clock.tick = undefined;
    },
    /** Frames of 16 ms until ms of fade time have passed (the first frame has dt 0). */
    run(ms: number, dt = 16) {
      clock.tick?.(0);
      for (let t = 0; t < ms && clock.running; t += dt) clock.tick?.(dt);
    },
  };

  const deps = {
    files: opts.files ?? FILES,
    load(spec: FigureSpec): Promise<Art> {
      loads.push(spec);
      if (fail.has(spec.file)) return Promise.reject(new Error("no " + spec.file));
      const art: Art = { n: created.length + 1, spec };
      created.push(art);
      if (!hold) return Promise.resolve(art);
      return new Promise<Art>((resolve) => waiting.push({ art, go: () => resolve(art) }));
    },
    release(art: Art): void {
      if (releasedSet.has(art)) violations.push("released twice: " + art.n);
      releasedSet.add(art);
      released.push(art);
      const last = frames[frames.length - 1];
      if (last?.figures.some((f) => f.art === art && f.alpha > 0))
        violations.push("released while visible: " + art.n);
    },
    draw(figures: readonly DrawnFigure<Art>[]): void {
      const copy = figures.map((f) => ({ art: f.art, spec: f.spec, alpha: f.alpha }));
      for (const f of copy) {
        if (releasedSet.has(f.art)) violations.push("drawn after release: " + f.art.n);
        if (f.alpha < 0 || f.alpha > 1) violations.push("alpha out of range: " + f.alpha);
      }
      const arts = copy.map((f) => f.art);
      if (new Set(arts).size !== arts.length) violations.push("one art drawn twice");
      frames.push({ figures: copy });
    },
    clock,
    onShown(specs: readonly FigureSpec[]): void {
      shownLog.push(specs.map((s) => s.file));
    },
    nextTask(): Promise<void> {
      taskCalls++;
      if (!opts.gated) return Promise.resolve();
      return new Promise<void>((resolve) => tasks.push(resolve));
    },
    reducedMotion: () => opts.reduced ?? false,
  };
  const d: FigureDisplayLike = new FigureDisplay<Art>(deps);

  return {
    d,
    FADE: FIGURE_FADE_MS,
    loads,
    created,
    released,
    frames,
    violations,
    shownLog,
    clock,
    fail,
    get taskCalls() {
      return taskCalls;
    },
    setHold(on: boolean) {
      hold = on;
    },
    /** Lets every held load land (and the ones that start after them), then settles. */
    async land(): Promise<void> {
      for (let i = 0; i < 20; i++) {
        await micro();
        const now = waiting.splice(0);
        if (now.length === 0) return;
        for (const w of now) w.go();
      }
    },
    pendingLoads: () => waiting.length,
    /** Lets one gated nextTask() go. */
    async task(): Promise<void> {
      await micro();
      tasks.shift()?.();
      await micro();
    },
    tasksWaiting: () => tasks.length,
    last: (): Frame["figures"] => frames[frames.length - 1]?.figures ?? [],
    /** Arts with alpha above 0 in the last frame, in paint order. */
    visible: (): Art[] =>
      (frames[frames.length - 1]?.figures ?? []).filter((f) => f.alpha > 0).map((f) => f.art),
    alphaOf(art: Art): number | undefined {
      return frames[frames.length - 1]?.figures.find((f) => f.art === art)?.alpha;
    },
    /** The alpha of an art in every frame from index from (frames without it are skipped). */
    series(art: Art, from = 0): number[] {
      return frames
        .slice(from)
        .flatMap((f) => f.figures.filter((x) => x.art === art).map((x) => x.alpha));
    },
    own: (v: boolean): Promise<boolean> => Promise.resolve(v),
    /** Reset, let late loads land, and check that every art made was released exactly once. */
    async drain(): Promise<void> {
      d.reset();
      await micro();
      for (let i = 0; i < 6; i++) {
        waiting.splice(0).forEach((w) => w.go());
        await micro();
      }
    },
  };
}
