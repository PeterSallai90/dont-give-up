// The fire round (#21): what it gives the shared round body (round/round-module.ts). The rules are
// round.ts, what shows when is in picture.ts.
import type { Look } from "../../game/character-look";
import type { FrameClock } from "../../game/intro-session";
import { t } from "../../i18n";
import { createFrameClock } from "../../ui/frame-clock";
import { lookOf } from "../round/layers";
import { createRoundModule, type RoundKind } from "../round/round-module";
import type { MinigameModule } from "../types";
import { loadArt, type ArtLayer } from "./art";
import { finalPicture, firePicture } from "./picture";
import { createFireRound, type FireRound } from "./round";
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
  const kind: RoundKind<FireRound> = {
    startPressPlays: true,
    toggle: true,
    text: () => ({ hint: t("minigame.fire.hint"), action: t("minigame.fire.action") }),
    result: (band) => t(`minigame.fire.result.${band}`),
    loadArt: (input, signal) => deps.loadArt(lookOf(input.params), signal),
    createGame: (mode) => createFireRound(mode, deps.seed()),
    createView: createFireView,
    picture: firePicture,
    finalPicture: (game) => finalPicture(game.band),
    pressed: (game) => game.blow.breath === "blow",
  };
  return createRoundModule(kind, deps);
}

export const fireModule: MinigameModule = createFireModule({
  now: () => performance.now(),
  clock: createFrameClock(),
  seed: () => Math.floor(Math.random() * 2 ** 32),
  loadArt,
  reducedMotion: () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
});
