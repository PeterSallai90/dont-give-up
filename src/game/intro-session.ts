import type { Language } from "../i18n";
import { IntroPlayer, type Beat, type IntroFrame, type IntroState } from "./intro-player";
import { IntroStills } from "./intro-stills";
import { READING_MS, TRANSITION_MS } from "./intro-timing";
import type { StillHandover } from "./opening-still";
import { guard } from "./picture-guard";
import { SnowField, snowLimit, type SnowView } from "./snow";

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
  /** The snow layer (#100): between the backdrop and the stills; made once, ended by end(). */
  snow?(): SnowView;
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
  /** The stored "Extra effects" value at the start; snow needs motion too (reduced motion wins). */
  effects?: boolean;
  /** Random source of the snow; Math.random when missing. */
  snowRand?: () => number;
  startPaused: boolean;
  now(): number;
  /** Resolves when the pictures are ready; may never resolve or reject: the intro runs on. */
  pictures: Promise<IntroPictures<T>>;
  clock: FrameClock;
  onChange(state: IntroState): void;
  /**
   * Called once when the intro was played or skipped, before done settles, never after destroy():
   * picture 5 and the pictures go to their new owner (D44), who ends them. If it throws, the
   * session lets go of the art and ends the pictures itself.
   */
  handOver(h: StillHandover<T>): void;
}

export interface IntroSession {
  /** Settles when the intro has ended, was skipped or was destroyed. */
  readonly done: Promise<void>;
  interrupt(): void;
  destroy(): void;
  advance(repeat?: boolean): void;
  togglePause(): void;
  skip(): void;
  /** The switch changed (applies when the settings panel closed; the intro is paused until then). */
  setEffects(on: boolean): void;
}

/** The screen the snow falls on when its view cannot say. */
const DEFAULT_SCREEN = { width: 360, height: 640 };

const BACKDROP_FIRST = "wood_road";
const BACKDROP_END = "cart_camp";

/**
 * Wires the player, the stills, the backdrops, the clock and the view (#19). Pictures are an
 * output: every failure of Pixi, a file or a draw goes to the console and the intro runs on.
 */
export function startIntro<T>(deps: IntroSessionDeps<T>): IntroSession {
  let pics: IntroPictures<T> | undefined;
  let ended = false;
  let handedOver = false;
  /** The load of still 5 failed: the new owner must not try a second time. */
  let failed5 = false;
  /** The alpha of still 5 in the last frame that was drawn. */
  let lastAlpha5 = 0;
  let running = false;
  let cartAsked = false;
  let preloadAsked = false;
  let atBeat3 = false;
  let reachedBeat = 0;
  let snowWanted = deps.motion && deps.effects === true;
  let snow: SnowView | undefined;
  let field: SnowField | undefined;
  /** The snow layer failed once: it is not built again. */
  let snowBroken = false;
  /** The intro is over and the snow fades out on the intro's clock. */
  let fading = false;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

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
      if (beat === 5) failed5 = true;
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

  function buildSnow(): void {
    const p = pics;
    if (snow || snowBroken || !snowWanted || !p?.snow || ended) return;
    try {
      snow = p.snow();
      field = new SnowField({ rand: deps.snowRand ?? Math.random });
    } catch (e) {
      console.warn("intro snow could not be built", e);
      snowBroken = true;
      snow = undefined;
      field = undefined;
    }
  }

  /** The view and the model go; during the fade-out this also stops the clock. */
  function endSnow(): void {
    const s = snow;
    snow = undefined;
    field = undefined;
    if (s) {
      try {
        s.end();
      } catch (e) {
        console.warn("intro snow failed to end", e);
      }
    }
    if (fading) {
      fading = false;
      stop();
    }
  }

  function snowFailed(e: unknown): void {
    console.warn("intro snow failed", e);
    snowBroken = true;
    endSnow();
  }

  function pushSnow(): void {
    if (!snow || !field) return;
    try {
      snow.set(field.flakes, field.alpha);
    } catch (e) {
      snowFailed(e);
    }
  }

  function renderSnow(): void {
    if (!snow) return;
    try {
      snow.render();
    } catch (e) {
      snowFailed(e);
    }
  }

  function stepSnow(dtMs: number): void {
    if (!snow || !field || player.state.paused) return;
    const size = snow.size?.() ?? DEFAULT_SCREEN;
    field.step(dtMs, size.width, size.height, snowLimit(player.frame));
  }

  /** The snow moves on the intro's clock only while the intro is not paused. */
  function snowRunning(): boolean {
    return snow !== undefined && !player.state.paused;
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
    teardown(how);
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

  /**
   * Clock, stills and pictures let go; whatever throws, done settles. After a play or a skip
   * picture 5 and the pictures go to their new owner instead of being ended here.
   */
  function teardown(how?: "played" | "skipped"): void {
    // A played intro lets the snow fade out on the clock that is already running (D44: picture
    // 5 stays, the snow does not); a skip or a destroy removes it at once.
    if (how === "played" && snow && field && running) fading = true;
    else endSnow();
    try {
      if (!fading) stop();
    } catch (e) {
      console.warn("intro clock failed to stop", e);
    }
    let taken: { art: T | undefined; load: Promise<T> | undefined } | undefined;
    try {
      if (how) taken = stills.take(5);
      stills.destroy();
    } catch (e) {
      console.warn("intro stills failed to let go", e);
    }
    if (how) {
      const given = taken ?? { art: undefined, load: undefined };
      if (failed5 && given.art === undefined && given.load === undefined) {
        // One attempt: the owner is told that it failed, so it does not decode the file again.
        const failure = Promise.reject<T>(new Error("intro still 5 failed to load"));
        failure.catch(() => undefined);
        given.load = failure;
      }
      hand(deps.handOver, how, given);
    } else {
      const p = pics;
      if (p) void guard("end", () => p.end());
    }
    resolveDone();
  }

  function hand(
    handOver: (h: StillHandover<T>) => void,
    how: "played" | "skipped",
    taken: { art: T | undefined; load: Promise<T> | undefined },
  ): void {
    try {
      handOver({
        pictures: picsLoaded,
        art: taken.art,
        load: taken.load,
        alpha: how === "skipped" ? 1 : lastAlpha5,
      });
      handedOver = true;
    } catch (e) {
      console.warn("intro hand-over failed", e);
      // Nobody owns picture 5 now: let go of it and of the pictures here.
      const give = (p: IntroPictures<T>, art: T): void =>
        void guard("releaseStill", () => p.releaseStill(art));
      picsLoaded.then(
        (p) => {
          if (taken.art !== undefined) give(p, taken.art);
          void taken.load?.then(
            (art) => give(p, art),
            () => undefined,
          );
          void guard("end", () => p.end());
        },
        () => undefined,
      );
      handedOver = true;
    }
  }

  function stop(): void {
    if (!running) return;
    running = false;
    deps.clock.stop();
  }

  function draw(): void {
    if (!pics || ended) return;
    pushSnow();
    try {
      const frame = player.frame;
      pics.draw(frame, (b) => stills.get(b));
      lastAlpha5 = frame.stills.find((s) => s.beat === 5)?.alpha ?? 0;
    } catch (e) {
      console.warn("intro picture failed to draw", e);
    }
    renderSnow();
  }

  function onTick(dtMs: number): void {
    if (fading) {
      field?.fadeOut(dtMs);
      pushSnow();
      renderSnow();
      if (field?.over ?? true) endSnow();
      return;
    }
    player.tick(dtMs);
    if (!ended) stepSnow(dtMs);
    sync();
  }

  /** Draws the frame and runs the clock only while the player has something to do. */
  function sync(): void {
    if (ended) return;
    draw();
    if (player.needsFrames || snowRunning()) {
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
        // The intro was over before the pictures came: they never drew. After a hand-over their
        // new owner has them; after destroy they must let go here.
        if (!handedOver) void guard("end", () => p.end());
        return;
      }
      pics = p;
      buildSnow();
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
      if (ended) {
        if (fading) endSnow();
        return;
      }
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
    setEffects(on) {
      if (ended) {
        if (!on && fading) endSnow();
        return;
      }
      snowWanted = on && deps.motion;
      if (snowWanted) buildSnow();
      else endSnow();
      sync();
    },
  };
}
