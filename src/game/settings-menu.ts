import type { GameMode } from "./mode";
import type { GameShell } from "./boot";

export type MenuView = "closed" | "panel" | "confirm";

export interface SettingsMenuDeps {
  shell: GameShell;
  onPanelOpen?(): void;
  onPanelClose?(): void;
  /** Called after every state change, so a view can redraw. */
  onChange?(): void;
  /** The "Extra effects" switch (#100); without it the panel has no such row. */
  effects?: {
    current(): boolean;
    set(on: boolean): void;
    /** The device asks for less motion: the switch keeps its value but nothing shows. */
    reduced(): boolean;
  };
}

/** State of the settings panel and its confirmation. No DOM. */
export class SettingsMenu {
  private current: "closed" | "panel" | "confirm" = "closed";

  constructor(private readonly deps: SettingsMenuDeps) {}

  get view(): MenuView {
    return this.current;
  }

  /** The settings button exists only while a game runs. */
  get available(): boolean {
    return this.deps.shell.hasGame;
  }

  get showNewGame(): boolean {
    return this.deps.shell.hasGame;
  }

  get mode(): GameMode | undefined {
    return this.deps.shell.modeSource.current();
  }

  /** The stored switch, or undefined when this build has none. */
  get effects(): boolean | undefined {
    return this.deps.effects?.current();
  }

  get effectsReduced(): boolean {
    return this.deps.effects?.reduced() ?? false;
  }

  open(): void {
    if (this.current !== "closed" || !this.available) return;
    this.current = "panel";
    this.deps.onPanelOpen?.();
    this.deps.onChange?.();
  }

  close(): void {
    if (this.current === "closed") return;
    this.current = "closed";
    this.deps.onPanelClose?.();
    this.deps.onChange?.();
  }

  setMode(mode: GameMode): void {
    void this.deps.shell.modeSource.change(mode);
    this.deps.onChange?.();
  }

  setEffects(on: boolean): void {
    if (!this.deps.effects) return;
    this.deps.effects.set(on);
    this.deps.onChange?.();
  }

  askNewGame(): void {
    if (this.current !== "panel" || !this.showNewGame) return;
    this.current = "confirm";
    this.deps.onChange?.();
  }

  keepPlaying(): void {
    this.close();
  }

  async confirmNewGame(): Promise<void> {
    this.close();
    await this.deps.shell.newGame();
    this.deps.onChange?.();
  }
}
