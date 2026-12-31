// The fire round (#21): loads its pictures, mounts the shared round parts and runs the rules of
// round.ts on a frame clock. What shows when is in picture.ts.
import type { Look } from "../../game/character-look";
import type { FrameClock } from "../../game/intro-session";
import { t } from "../../i18n";
import { createFrameClock } from "../../ui/frame-clock";
import { lookOf } from "../round/layers";
import { attachPressInput } from "../round/press-input";
import { createRoundClock } from "../round/round-clock";
import { mountRoundFrame } from "../round/round-frame";
import type { MinigameHost, MinigameModule, MinigameResult, GameMode } from "../types";
import { loadArt, type ArtLayer } from "./art";
import { finalPicture, firePicture } from "./picture";
import { createFireRound } from "./round";
import { createFireView } from "./view";

export interface FireDeps {
  /** Ms. */
  now(): number;
  clock: FrameClock;
  /** A new one for every round. */
  seed(): number;
  loadArt(look: Look, signal: AbortSignal): Promise<readonly ArtLayer[]>;
  reducedMotion(): boolean;
}

export function createFireModule(deps: FireDeps): MinigameModule {
  let paused = false;
  /** Passes a pause on to the round on screen. */
  let apply: ((on: boolean) => void) | undefined;

  function run(
    mode: GameMode,
    ready: () => void,
    host: MinigameHost,
    art: readonly ArtLayer[],
  ): Promise<MinigameResult> {
    const { signal } = host;
    const frame = mountRoundFrame(host, {
      hint: t("minigame.fire.hint"),
      action: t("minigame.fire.action"),
    });
    const view = createFireView(frame.picture, art);
    const game = createFireRound(mode, deps.seed());
    const clock = createRoundClock(game, deps.now(), { startPressPlays: true });
    let over = false;

    return new Promise((resolve, reject) => {
      function fail(error: unknown): void {
        over = true;
        deps.clock.stop();
        reject(error instanceof Error ? error : new Error(String(error)));
      }

      function draw(): void {
        if (over) return;
        view.show(firePicture(game, !deps.reducedMotion()));
        frame.setPressed(game.blow.breath === "blow");
        if (!game.done) return;
        over = true;
        deps.clock.stop();
        const band = game.band;
        view.show(finalPicture(band));
        frame.setPressed(false);
        frame.showResult(t(`minigame.fire.result.${band}`));
        resolve({ band });
      }

      const input = attachPressInput({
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
        if (on) input.cancel();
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
      const art = await deps.loadArt(lookOf(input.params), host.signal);
      host.signal.throwIfAborted();
      return run(mode, ready, host, art);
    },
    setPaused(on) {
      paused = on;
      apply?.(on);
    },
  };
}

export const fireModule: MinigameModule = createFireModule({
  now: () => performance.now(),
  clock: createFrameClock(),
  seed: () => Math.floor(Math.random() * 2 ** 32),
  loadArt,
  reducedMotion: () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
});
