import type { Language } from "../i18n";
import type { Band } from "../story/bands";
import { StoryRunner, type StoryStep } from "../story/runner";
import { heldForLines, LOOK_VARS, NO_CAST, shownCast, type HeldCast } from "./cast-look";
import { hopeBand, type HopeBand } from "./hope-band";
import type { GameMode } from "./mode";
import { sceneResults, type SceneResults } from "./scene-results";
import { lastScene } from "./scene-tag";
import type { SaveStore } from "./save-store";

export interface SaveFlowDeps {
  store: SaveStore;
  loadStory(lang: Language): Promise<string | object>;
}

/** The longest the flow waits for one store operation before it goes on. */
export const STORAGE_WAIT_MS = 1000;

export type Boot = { kind: "resume"; flow: SaveFlow; step: StoryStep } | { kind: "start" };

export class SaveFlow {
  private currentMode: GameMode;
  private currentScene: string | undefined;
  private heldCast: HeldCast;
  private pendingId: string | undefined;
  private finished = false;
  private pickInFlight: Promise<void> | null = null;
  private tail: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly deps: SaveFlowDeps,
    private readonly runner: StoryRunner,
    readonly language: Language,
    mode: GameMode,
    scene: string | undefined,
    held?: HeldCast,
  ) {
    this.currentMode = mode;
    this.currentScene = scene;
    this.heldCast = held ?? NO_CAST;
  }

  static async boot(deps: SaveFlowDeps): Promise<Boot> {
    try {
      const save = await deps.store.read();
      if (!save) return { kind: "start" };
      const pending = save.header.pending;
      const { language, game_mode: mode, scene, figures } = save.header;
      const story = await deps.loadStory(language);
      // Probe on a throwaway runner: a state that loads but cannot continue is no save.
      const probe = new StoryRunner(story);
      let afterPick = false;
      if (pending === undefined) {
        afterPick = restorePendingless(probe, save.ink).afterPick;
        if (!afterPick) probe.choose(0);
      } else {
        probe.restore(save.ink, pending);
        probe.completeMinigame("poor");
      }
      probe.next();
      const runner = new StoryRunner(story, { lineVars: LOOK_VARS });
      const step =
        pending === undefined
          ? restorePendingless(runner, save.ink).step
          : runner.restore(save.ink, pending);
      const flow = new SaveFlow(deps, runner, language, mode, scene, {
        cast: figures?.cast ?? [],
        look: figures?.look ?? NO_CAST.look,
        scene,
      });
      flow.pendingId = pending;
      if (afterPick) flow.pickInFlight = Promise.resolve();
      return { kind: "resume", flow, step };
    } catch {
      return { kind: "start" };
    }
  }

  static async newGame(deps: SaveFlowDeps, language: Language, mode: GameMode): Promise<SaveFlow> {
    await deps.store.clear();
    const story = await deps.loadStory(language);
    return new SaveFlow(
      deps,
      new StoryRunner(story, { lineVars: LOOK_VARS }),
      language,
      mode,
      undefined,
    );
  }

  get mode(): GameMode {
    return this.currentMode;
  }

  get scene(): string | undefined {
    return this.currentScene;
  }

  /** The band of the story's `hope` now (#76): read from the ink state, never saved. */
  get band(): HopeBand {
    return hopeBand(this.runner.getVariable("hope"));
  }

  /** The minigame results the pictures show now (#89): read from the ink state, never saved. */
  get results(): SceneResults | undefined {
    return sceneResults((name) => this.runner.getVariable(name));
  }

  /**
   * Is the trunk home (#165): read from the ink state, never saved. undefined when the story
   * cannot say; the round then takes its default.
   */
  get trunk(): boolean | undefined {
    try {
      const value = this.runner.getVariable("trunk");
      return typeof value === "boolean" ? value : undefined;
    } catch {
      return undefined;
    }
  }

  /** The cast held at the stop the game is at (#108); a loaded game's view starts from it. */
  get held(): HeldCast {
    return this.heldCast;
  }

  async setMode(mode: GameMode): Promise<void> {
    this.currentMode = mode;
    await this.serial(async () => {
      await this.deps.store.setMode(mode);
    });
  }

  async next(): Promise<StoryStep> {
    if (this.pickInFlight) await this.pickInFlight;
    try {
      const step = this.runner.next();
      await this.afterStep(step);
      return step;
    } finally {
      this.pickInFlight = null;
    }
  }

  /** Picks an option and stores the post-pick save; a second pick before next() is ignored. */
  choose(index: number): Promise<void> {
    if (this.pickInFlight) return this.pickInFlight;
    this.runner.choose(index);
    this.pendingId = undefined;
    const ink = this.runner.snapshot();
    this.pickInFlight = this.write(ink, { keepOnFail: true });
    return this.pickInFlight;
  }

  async accept(band: Band): Promise<StoryStep> {
    this.runner.completeMinigame(band);
    this.pendingId = undefined;
    const step = this.runner.next();
    await this.afterStep(step);
    return step;
  }

  /** Writes the current ink state (at a stop, or right after a pick). */
  async saveNow(): Promise<void> {
    if (this.finished) return;
    await this.write(this.runner.snapshot(), { keepOnFail: this.pickInFlight !== null });
  }

  /** Runs store operations one at a time, in call order; a failure does not block the next. */
  private serial(op: () => Promise<void>): Promise<void> {
    const run = this.tail.then(op);
    this.tail = run.catch(() => undefined);
    // The caller waits for the operation or the bound, whichever comes first.
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, STORAGE_WAIT_MS);
      run.then(
        () => {
          clearTimeout(timer);
          resolve();
        },
        (e: unknown) => {
          clearTimeout(timer);
          reject(e);
        },
      );
    });
  }

  private async afterStep(step: StoryStep): Promise<void> {
    this.currentScene = lastScene(step.lines) ?? this.currentScene;
    this.heldCast = heldForLines(step.lines, this.heldCast).end;
    if (step.minigame !== undefined && step.checkpoint !== undefined) {
      this.pendingId = step.minigame;
      await this.write(step.checkpoint);
    } else if (step.choices.length > 0) {
      this.pendingId = undefined;
      await this.write(this.runner.snapshot());
    } else if (step.ended) {
      this.finished = true;
      await this.serial(() => this.deps.store.clear()).catch(() => undefined);
    }
  }

  private write(ink: string, opts?: { keepOnFail?: boolean }): Promise<void> {
    if (this.finished) return Promise.resolve();
    const figures = shownCast(this.heldCast);
    const save = {
      language: this.language,
      game_mode: this.currentMode,
      ...(this.currentScene !== undefined ? { scene: this.currentScene } : {}),
      ...(figures ? { figures } : {}),
      ...(this.pendingId !== undefined ? { pending: this.pendingId } : {}),
      ink,
    };
    return this.serial(() => this.deps.store.write(save, opts));
  }
}

/** A pending-less state is a choice save or a post-pick save; anything else throws. */
function restorePendingless(
  runner: StoryRunner,
  ink: string,
): { step: StoryStep; afterPick: boolean } {
  try {
    return { step: runner.restoreChoice(ink), afterPick: false };
  } catch {
    return { step: runner.restoreAfterPick(ink), afterPick: true };
  }
}
