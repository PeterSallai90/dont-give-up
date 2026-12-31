// The patch round (#165): what it gives the shared round body (round/round-module.ts). The rules are
// round.ts, what shows when is in picture.ts.
import type { Look } from "../../game/character-look";
import type { FrameClock } from "../../game/intro-session";
import { t } from "../../i18n";
import { createFrameClock } from "../../ui/frame-clock";
import { lookOf } from "../round/layers";
import { createRoundModule, type RoundKind } from "../round/round-module";
import type { MinigameModule } from "../types";
import { loadArt, type ArtLayer } from "./art";
import { finalPicture, patchPicture } from "./picture";
import { createPatchRound, type PatchRound } from "./round";
import { materialOf, PATCH_RULES, type Material } from "./values";
import { createPatchView } from "./view";

export interface PatchDeps {
  /** Ms. */
  now(): number;
  clock: FrameClock;
  loadArt(look: Look, material: Material, signal: AbortSignal): Promise<readonly ArtLayer[]>;
  reducedMotion(): boolean;
}

export function createPatchModule(deps: PatchDeps): MinigameModule {
  const kind: RoundKind<PatchRound> = {
    startPressPlays: false,
    toggle: false,
    text: () => ({ hint: t("minigame.patch.hint"), action: t("minigame.patch.action") }),
    result: (band) => t(`minigame.patch.result.${band}`),
    loadArt: (input, signal) =>
      deps.loadArt(lookOf(input.params), materialOf(input.params), signal),
    createGame: (mode, input) => createPatchRound(mode, materialOf(input.params)),
    createView: createPatchView,
    picture: patchPicture,
    finalPicture: (game) => finalPicture(game.band, game.material),
    progress: (game) =>
      `${t("minigame.patch.progress")} ${game.nails.length} / ${PATCH_RULES.nails}`,
  };
  return createRoundModule(kind, deps);
}

export const patchModule: MinigameModule = createPatchModule({
  now: () => performance.now(),
  clock: createFrameClock(),
  loadArt,
  reducedMotion: () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
});
