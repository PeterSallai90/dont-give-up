import { createSession, type MinigameSession, type SessionAction } from "../minigames/session";
import type { MinigameRegistry, ModeSource } from "../minigames/types";
import type { Band } from "../story/bands";
import type { TriggerContext, TriggerHandler } from "./story-view";

export type HandoffPhase = "idle" | "waiting" | "playing" | "result" | "held";

/** What can pause a round: the settings panel, a hidden page, a window without the focus. */
export type PauseSource = "panel" | "hidden" | "blur";

export interface HandoffState {
  /** waiting: round started, host hidden; playing: ready; result: band and buttons; held: accept failed. */
  readonly phase: HandoffPhase;
  readonly hostVisible: boolean;
  readonly actions: readonly SessionAction[];
  /** A submit is pending. */
  readonly busy: boolean;
  readonly paused: boolean;
  /** +1 per round: the view clears the host element. */
  readonly round: number;
  readonly focus: "host" | "gear" | "keep";
  /** +1 when focus must move. */
  readonly seq: number;
}

export interface HandoffDeps {
  registry: MinigameRegistry;
  modeSource: ModeSource;
  /** The element the view created (a stub object in Node). */
  host(): HTMLElement;
  onChange(state: HandoffState): void;
  logError?(e: unknown): void;
}

const IDLE: HandoffState = {
  phase: "idle",
  hostVisible: false,
  actions: [],
  busy: false,
  paused: false,
  round: 0,
  focus: "keep",
  seq: 0,
};

/**
 * Connects the trigger seam of the story view to a minigame session (ADR 0005). Logic only: no
 * DOM, no timers. The mode is read by the session alone; the band is held here until accept lands.
 */
export class MinigameHandoff {
  private s: HandoffState = IDLE;
  private token = 0;
  private session: MinigameSession | undefined;
  private ctx: TriggerContext | undefined;
  private band: Band | undefined;
  private readonly pausedBy = new Set<PauseSource>();

  constructor(private readonly deps: HandoffDeps) {}

  readonly onTrigger: TriggerHandler = (ctx) => {
    this.drop();
    const tk = ++this.token;
    this.ctx = ctx;
    this.band = undefined;
    this.set({
      phase: "waiting",
      hostVisible: false,
      actions: [],
      busy: false,
      round: this.s.round + 1,
    });
    ctx.signal.addEventListener("abort", () => {
      if (tk !== this.token) return;
      this.drop();
      this.token += 1;
      this.ctx = undefined;
      this.set({
        phase: "idle",
        hostVisible: false,
        actions: [],
        busy: false,
        round: this.s.round + 1,
      });
    });
    if (ctx.signal.aborted) return;
    this.session = createSession({
      id: ctx.id,
      // Built once per session, so Try again gets the same.
      input: {
        id: ctx.id,
        params: { look: ctx.look, ...(ctx.trunk !== undefined ? { trunk: ctx.trunk } : {}) },
      },
      registry: this.deps.registry,
      modeSource: this.deps.modeSource,
      host: this.deps.host(),
      complete: (band) => {
        if (tk === this.token) this.submit(tk, band);
      },
      onChange: (session) => {
        if (tk === this.token) this.fromSession(session);
      },
    });
    if (this.pausedBy.size > 0) this.session.setPaused(true);
  };

  get state(): HandoffState {
    return this.s;
  }

  act(action: SessionAction): void {
    if (this.s.paused || this.s.busy) return;
    if (this.s.phase === "held" && action === "continue" && this.band !== undefined) {
      this.submit(this.token, this.band);
    } else if (this.s.phase === "result") {
      this.session?.act(action);
    }
  }

  /** The settings panel. */
  setPaused(paused: boolean): void {
    this.setPauseSource("panel", paused);
  }

  /** The round is paused while any source is on; state.paused is the panel alone. */
  setPauseSource(source: PauseSource, on: boolean): void {
    const was = this.pausedBy.size > 0;
    if (on) this.pausedBy.add(source);
    else this.pausedBy.delete(source);
    const is = this.pausedBy.size > 0;
    if (is !== was) this.session?.setPaused(is);
    if (source === "panel") this.set({ paused: on });
  }

  private drop(): void {
    this.session?.abandon();
    this.session = undefined;
  }

  private fromSession(session: MinigameSession): void {
    const prev = this.s;
    if (session.state === "running") {
      if (session.ready) {
        this.set({
          phase: "playing",
          hostVisible: true,
          actions: [],
          focus: "host",
          seq: prev.seq + 1,
        });
      } else {
        this.set({
          phase: "waiting",
          hostVisible: false,
          actions: [],
          round: prev.round + 1,
          ...(prev.phase === "result" ? { focus: "gear" as const, seq: prev.seq + 1 } : {}),
        });
      }
    } else if (session.state === "result") {
      this.band = session.shownBand;
      this.set({ phase: "result", hostVisible: true, actions: session.offeredActions });
    }
  }

  private submit(tk: number, band: Band): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.band = band;
    this.set({ busy: true });
    ctx.submit(band).then(
      (ok) => {
        if (tk !== this.token) return;
        if (ok) {
          this.drop();
          this.ctx = undefined;
          this.set({
            phase: "idle",
            hostVisible: false,
            actions: [],
            busy: false,
            round: this.s.round + 1,
          });
        } else {
          this.set({
            phase: "held",
            actions: ["continue"],
            busy: false,
            focus: "host",
            seq: this.s.seq + 1,
          });
        }
      },
      (e: unknown) => {
        if (tk !== this.token) return;
        (this.deps.logError ?? ((x: unknown) => console.error(x)))(e);
        this.set({
          phase: "held",
          actions: ["continue"],
          busy: false,
          focus: "host",
          seq: this.s.seq + 1,
        });
      },
    );
  }

  private set(patch: Partial<HandoffState>): void {
    this.s = { ...this.s, ...patch };
    this.deps.onChange(this.s);
  }
}
