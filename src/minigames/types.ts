import type { Band } from "../story/bands";

export const GAME_MODES = ["easy", "normal"] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** The id from "# minigame: <id>", as StoryStep.minigame gives it. */
export type MinigameId = string;

export interface MinigameInput {
  readonly id: MinigameId;
  readonly params: Readonly<Record<string, string | number | boolean>>;
}

/** M1: the band only. */
export interface MinigameResult {
  readonly band: Band;
}

export interface MinigameHost {
  /** Created by the view; the module draws only inside it. */
  readonly element: HTMLElement;
  /** Aborts when the session leaves this round (retry, failed round, abandon). Not when the band is shown. */
  readonly signal: AbortSignal;
}

export interface MinigameModule {
  play(
    input: MinigameInput,
    mode: GameMode,
    ready: () => void,
    host: MinigameHost,
  ): Promise<MinigameResult>;
  /** Optional. true while the settings panel, a hidden page or a lost focus pauses the round. */
  setPaused?(paused: boolean): void;
}

export interface MinigameRegistry {
  get(id: MinigameId): MinigameModule | undefined;
}

export interface ModeSource {
  getMode(): GameMode;
}
