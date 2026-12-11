import type { Language } from "../i18n";
import { IntroPlayer, type Beat, type IntroFrame, type IntroState } from "./intro-player";
import { IntroStills } from "./intro-stills";
import { READING_MS, TRANSITION_MS } from "./intro-timing";

/** What the intro needs to draw; the Pixi side implements it. Its promises settle, never reject. */
export interface IntroPictures<T> {
  backdrop(id: string, opts?: { fadeMs?: number; flatIfLate?: boolean }): Promise<void>;
  preload(id: string): Promise<void>;
  loadStill(beat: Beat): Promise<T>;
  releaseStill(art: T): void;
  draw(frame: IntroFrame, still: (beat: Beat) => T | undefined): void;
  /** A running backdrop fade jumps to its end. */
  settle(): void;
  /** Stills, white and board view are gone. */
  end(): void;
}

/** The frame clock: calls tick with the ms since the last frame while it runs. */
export interface FrameClock {
  start(tick: (dtMs: number) => void): void;
  stop(): void;
}

export interface IntroSessionDeps<T> {
  lines: readonly string[];
  lang: Language;
  /** False with reduced motion. */
  motion: boolean;
  startPaused: boolean;
  now(): number;
  /** Resolves when the pictures are ready; may never resolve or reject: the intro runs on. */
  pictures: Promise<IntroPictures<T>>;
  clock: FrameClock;
  onChange(state: IntroState): void;
}

export interface IntroSession {
  /** Settles when the intro has ended, was skipped or was destroyed. */
  readonly done: Promise<void>;
  interrupt(): void;
  destroy(): void;
  advance(repeat?: boolean): void;
  togglePause(): void;
  skip(): void;
}

const BACKDROP_FIRST = "wood_road";
const BACKDROP_END = "cart_camp";

/**
 * Wires the player, the stills, the backdrops, the clock and the view (#19). Pictures are an
 * output: every failure of Pixi, a file or a draw goes to the console and the intro runs on.
 */
export function startIntro<T>(deps: IntroSessionDeps<T>): IntroSession {
  let pics: IntroPictures<T> | undefined;
  let ended = false;
  let running = false;
  let cartAsked = false;
  let preloadAsked = false;
  let atBeat3 = false;
  let reachedBeat = 0;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  /** One picture call: a throw or a rejection goes to the console, never into the intro. */
  function guard(name: string, call: () => void | Promise<void>): Promise<void> {
    try {
      return Promise.resolve(call()).catch((e: unknown) => {
        console.warn("intro picture call failed: " + name, e);
      });
    } catch (e) {
      console.warn("intro picture call failed: " + name, e);
      return Promise.resolve();
    }
  }

  const picsLoaded: Promise<IntroPictures<T>> = deps.pictures;
  const stills = new IntroStills<T>({
    load: (beat) => picsLoaded.then((p) => p.loadStill(beat)),
    release: (art) => {
      const give = (p: IntroPictures<T>): void =>
        void guard("releaseStill", () => p.releaseStill(art));
      // Without pics (the intro ended before they came) go through the resolved pictures.
      if (pics) give(pics);
      else picsLoaded.then(give, () => undefined);
    },
    onReady: (beat) => {
      player.stillReady(beat);
      if (beat === 4 && atBeat3) preload();
      sync();
    },
    warn: (beat, e) => {
      console.warn("intro still " + String(beat) + " failed to load", e);
      if (beat === 4 && atBeat3) preload();
    },
  });

  function preload(): void {
    if (preloadAsked || !pics) return;
    preloadAsked = true;
    const p = pics;
    void guard("preload", () => p.preload(BACKDROP_END));
  }

  function onBeatOn(beat: Beat): void {
    if (beat <= reachedBeat) return;
    reachedBeat = beat;
    if (beat > 1) stills.leave((beat - 1) as Beat);
    if (beat > 1) stills.enter(beat);
    if (beat === 3) atBeat3 = true;
    if (beat >= 4) preload();
  }

  function onState(s: IntroState): void {
    if (s.beat === 5 && !cartAsked && s.phase !== "done") {
      cartAsked = true;
      const p = pics;
      if (p) {
        const fadeMs = deps.motion ? TRANSITION_MS.to5 : 0;
        void guard("backdrop", () => p.backdrop(BACKDROP_END, { fadeMs, flatIfLate: true }));
      }
    }
    if (s.phase === "beat") onBeatOn(s.beat);
    deps.onChange(s);
  }

  function finish(how: "played" | "skipped"): void {
    if (ended) return;
    ended = true;
    if (how === "skipped") {
      const p = pics;
      if (p) {
        void guard("backdrop", () => p.backdrop(BACKDROP_END, { fadeMs: 0, flatIfLate: true }));
        void guard("settle", () => p.settle());
      }
    }
    teardown();
  }

  const player = new IntroPlayer({
    lines: deps.lines,
    readingMs: READING_MS[deps.lang],
    motion: deps.motion,
    startPaused: deps.startPaused,
    now: deps.now,
    onChange: onState,
    onEnd: finish,
  });

  /** Clock, stills and pictures let go; whatever throws, done settles. */
  function teardown(): void {
    try {
      stop();
    } catch (e) {
      console.warn("intro clock failed to stop", e);
    }
    try {
      stills.destroy();
    } catch (e) {
      console.warn("intro stills failed to let go", e);
    }
    const p = pics;
    if (p) void guard("end", () => p.end());
    resolveDone();
  }

  function stop(): void {
    if (!running) return;
    running = false;
    deps.clock.stop();
  }

  function draw(): void {
    if (!pics || ended) return;
    try {
      pics.draw(player.frame, (b) => stills.get(b));
    } catch (e) {
      console.warn("intro picture failed to draw", e);
    }
  }

  function onTick(dtMs: number): void {
    player.tick(dtMs);
    sync();
  }

  /** Draws the frame and runs the clock only while the player has something to do. */
  function sync(): void {
    if (ended) return;
    draw();
    if (player.needsFrames) {
      if (!running) {
        running = true;
        deps.clock.start(onTick);
      }
    } else stop();
  }

  player.start();
  sync();

  picsLoaded.then(
    (p) => {
      if (ended) {
        // The intro was over before the pictures came: they never drew, but they must let go.
        void guard("end", () => p.end());
        return;
      }
      pics = p;
      void guard("backdrop", () =>
        p.backdrop(BACKDROP_FIRST, { fadeMs: TRANSITION_MS.opening, flatIfLate: true }),
      ).then(() => stills.enter(1));
      if (cartAsked) {
        void guard("backdrop", () => p.backdrop(BACKDROP_END, { fadeMs: 0, flatIfLate: true }));
      }
      draw();
    },
    (e: unknown) => console.warn("intro pictures are not available", e),
  );

  return {
    done,
    interrupt() {
      if (ended) return;
      player.interrupt();
      const p = pics;
      if (p) void guard("settle", () => p.settle());
      sync();
    },
    destroy() {
      if (ended) return;
      ended = true;
      try {
        player.destroy();
      } catch (e) {
        console.warn("intro player failed to stop", e);
      }
      teardown();
    },
    advance(repeat) {
      player.advance(repeat);
      sync();
    },
    togglePause() {
      player.togglePause();
      sync();
    },
    skip() {
      player.skip();
    },
  };
}
