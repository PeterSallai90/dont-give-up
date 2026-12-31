// The body of a timed round (#21, #165): load the art, mount the shared frame, call ready, run the
// frame loop, pause, abort, result. A throw rejects, so the session can act (D26).
import type { FrameClock } from "../../game/intro-session";
import type { Band } from "../../story/bands";
import type {
  GameMode,
  MinigameHost,
  MinigameInput,
  MinigameModule,
  MinigameResult,
} from "../types";
import type { ArtLayer, BoardView, LayerState } from "./board-view";
import { attachPressInput } from "./press-input";
import { createRoundClock, type RoundGame } from "./round-clock";
import { mountRoundFrame } from "./round-frame";

/** What one kind of round brings to the shared body. */
export interface RoundKind<G extends RoundGame & { readonly band: Band }> {
  readonly startPressPlays: boolean;
  /** The action button is an on/off button (aria-pressed). */
  readonly toggle: boolean;
  text(): { hint: string; action: string };
  result(band: Band): string;
  loadArt(input: MinigameInput, signal: AbortSignal): Promise<readonly ArtLayer[]>;
  createGame(mode: GameMode, input: MinigameInput): G;
  createView(picture: HTMLElement, art: readonly ArtLayer[]): BoardView;
  picture(game: G, motion: boolean): readonly LayerState[];
  finalPicture(game: G): readonly LayerState[];
  /** The button is down now; toggle only. */
  pressed?(game: G): boolean;
  /** The label in the text row. */
  progress?(game: G): string;
}

export interface RoundDeps {
  /** Ms. */
  now(): number;
  clock: FrameClock;
  reducedMotion(): boolean;
}

export function createRoundModule<G extends RoundGame & { readonly band: Band }>(
  kind: RoundKind<G>,
  deps: RoundDeps,
): MinigameModule {
  let paused = false;
  /** Passes a pause on to the round on screen. */
  let apply: ((on: boolean) => void) | undefined;

  function run(
    input: MinigameInput,
    mode: GameMode,
    ready: () => void,
    host: MinigameHost,
    art: readonly ArtLayer[],
  ): Promise<MinigameResult> {
    const { signal } = host;
    const game = kind.createGame(mode, input);
    const progress = kind.progress?.(game);
    const frame = mountRoundFrame(host, {
      ...kind.text(),
      toggle: kind.toggle,
      ...(progress !== undefined ? { progress } : {}),
    });
    const view = kind.createView(frame.picture, art);
    const clock = createRoundClock(game, deps.now(), { startPressPlays: kind.startPressPlays });
    let over = false;

    return new Promise((resolve, reject) => {
      function fail(error: unknown): void {
        over = true;
        deps.clock.stop();
        reject(error instanceof Error ? error : new Error(String(error)));
      }

      function draw(): void {
        if (over) return;
        view.show(kind.picture(game, !deps.reducedMotion()));
        frame.setPressed(kind.pressed?.(game) ?? false);
        if (kind.progress) frame.setProgress(kind.progress(game));
        if (!game.done) return;
        over = true;
        deps.clock.stop();
        const band = game.band;
        view.show(kind.finalPicture(game));
        frame.setPressed(false);
        frame.showResult(kind.result(band));
        resolve({ band });
      }

      const press = attachPressInput({
        keys: host.element,
        area: [frame.picture, frame.button],
        button: frame.button,
        signal,
        now: () => deps.now(),
        onPress: (now) => {
          clock.press(now);
          draw();
        },
        onRelease: (now) => {
          clock.release(now);
          draw();
        },
      });

      signal.addEventListener("abort", () => {
        apply = undefined;
        fail(signal.reason);
      });
      apply = (on) => {
        if (on) press.cancel();
        clock.setPaused(on, deps.now());
        draw();
      };
      if (paused) apply(true);

      ready();
      frame.onSize((w, h) => view.resize(w, h));
      draw();
      if (over) return;
      deps.clock.start(() => {
        try {
          clock.advance(deps.now());
          draw();
        } catch (error) {
          fail(error);
        }
      });
    });
  }

  return {
    async play(input, mode, ready, host) {
      paused = false;
      apply = undefined;
      const art = await kind.loadArt(input, host.signal);
      host.signal.throwIfAborted();
      return run(input, mode, ready, host, art);
    },
    setPaused(on) {
      paused = on;
      apply?.(on);
    },
  };
}
