import type { Band } from "../story/bands";
import type { StringKey } from "../i18n";
import type { StoryStep } from "../story/runner";
import type { SaveFlow } from "./save-flow";
import type { Look } from "./character-look";
import { heldForLines, NO_CAST, shownCast, type HeldCast, type ShownCast } from "./cast-look";
import { HOPE_BANDS, type HopeBand } from "./hope-band";
import type { SceneResults } from "./scene-results";
import { scenesForShownLines, type ShownLine } from "./scene-tag";
import { hintKey } from "./tutorial-hint";

/** What the view-model needs from SaveFlow; tests pass a fake. */
export type StoryFlow = Pick<SaveFlow, "next" | "choose" | "accept" | "scene"> & {
  /** The saved cast of a loaded game (#108); a flow without it starts with nobody. */
  readonly held?: HeldCast | undefined;
  /** The hope band of the story now (#76); a flow without it has no world light. */
  readonly band?: string | undefined;
  /** The minigame results of the story now (#89); a flow without it shows none. */
  readonly results?: SceneResults | undefined;
  /** Is the trunk home now (#165); a flow without it gives none. */
  readonly trunk?: boolean | undefined;
};

export type StoryScreen =
  | { kind: "blank" }
  | { kind: "line"; text: string }
  | { kind: "choice"; text?: string; options: readonly { index: number; text: string }[] }
  | { kind: "trigger"; id: string; text?: string }
  | { kind: "end" };

export interface StoryViewState {
  readonly screen: StoryScreen;
  /** A next, choose or accept is pending: every story control is disabled. */
  readonly busy: boolean;
  readonly scene: string | undefined;
  /** Who stands in the picture, in which look (#107); absent when nobody does. */
  readonly figures?: ShownCast;
  /** The hope band of the step on show (#76): read once per step, for every line of it. */
  readonly band?: HopeBand;
  /** The minigame results the picture shows (#89), read with the band. */
  readonly results?: SceneResults;
  readonly focus: "continue" | "first-option" | "lines" | "gear" | "card";
  /** The tutorial card of the line on show; present only while it is open (#17). */
  readonly card?: { readonly key: StringKey };
  /** +1 per new screen; the view moves focus only when it changes. */
  readonly seq: number;
}

export interface TriggerContext {
  /** The look of the held cast, as the figures show it (#21). */
  readonly look: Look;
  /** The story's `trunk` when the trigger runs (#165); undefined when it cannot be read. */
  readonly trunk?: boolean | undefined;
  readonly id: string;
  readonly step: StoryStep;
  /** True when the step came from a reload (onGameReady), not from play. */
  readonly resumed: boolean;
  /** Aborted on detach or on a new attach. */
  readonly signal: AbortSignal;
  /** Calls flow.accept(band) once; later calls and calls after abort are ignored. */
  accept(band: Band): void;
  /**
   * Calls flow.accept(band) and shows the next step. Resolves true when it did; false when it
   * failed (error to logError, the trigger screen stays, a further call with the same band is
   * allowed), when a call is pending, after success, after accept() or after abort.
   */
  submit(band: Band): Promise<boolean>;
}
export type TriggerHandler = (ctx: TriggerContext) => void;
/** The default seam handler (D26): no minigame is shown, the band is "fair". */
export const silentFair = (ctx: Omit<TriggerContext, "submit">): void => ctx.accept("fair");

function isDead(step: StoryStep): boolean {
  return (
    step.lines.every((l) => l.text === "") &&
    step.choices.length === 0 &&
    !step.ended &&
    step.minigame === undefined
  );
}

/** Input closer than this to the start of a screen is ignored (double tap). Never a timer. */
export const CONTINUE_GUARD_MS = 250;

export interface StoryViewDeps {
  onChange(state: StoryViewState): void;
  onTrigger?: TriggerHandler;
  now?: () => number;
  logError?: (e: unknown) => void;
}

interface Current {
  step: StoryStep;
  lines: ShownLine[];
  /** The scene of the choice, trigger and end screen. */
  end: string | undefined;
  /** The cast of each shown line, and of the choice, trigger and end screen. */
  figures: (ShownCast | null)[];
  endFigures: ShownCast | null;
  i: number;
  resumed: boolean;
}

/** The story view logic: lines, choices, trigger seam, end. No DOM, no Pixi, no timers. */
export class StoryViewModel {
  private readonly deps: StoryViewDeps;
  private flow: StoryFlow | undefined;
  private epoch = 0;
  private controller = new AbortController();
  private cur: Current | undefined;
  private pickTaken = false;
  private shownAt = 0;
  private fallback: StoryScreen = { kind: "blank" };
  /** The cast held at the end of the last step (ADR 0009); a reload starts from the saved one. */
  private carry: HeldCast = NO_CAST;
  private s: StoryViewState = {
    screen: { kind: "blank" },
    busy: false,
    scene: undefined,
    focus: "lines",
    seq: 0,
  };

  constructor(deps: StoryViewDeps) {
    this.deps = deps;
  }

  get state(): StoryViewState {
    return this.s;
  }

  attach(flow: StoryFlow, step?: StoryStep): void {
    this.reset();
    this.flow = flow;
    // A reload starts from the cast of the save (#108); a new game from nobody.
    this.carry = flow.held ?? NO_CAST;
    const saved = shownCast(this.carry);
    if (saved) this.s = { ...this.s, figures: saved };
    // A resumed game has the restored band and results before the first picture (#76 AC 10).
    this.readPictureState();
    if (!step) {
      this.callNext({ kind: "blank" });
    } else if (step.minigame !== undefined) {
      this.s = { ...this.s, scene: flow.scene };
      this.showStep({ ...step, lines: [] }, true);
    } else if (step.choices.length > 0) {
      this.s = { ...this.s, scene: flow.scene };
      this.showStep(step, false);
    } else if (step.lines.length === 0 && !step.ended) {
      this.s = { ...this.s, scene: flow.scene };
      this.callNext({ kind: "blank" });
    } else {
      this.s = { ...this.s, scene: flow.scene };
      this.showStep(step, false);
    }
  }

  detach(): void {
    this.reset();
  }

  continue(): void {
    const cur = this.cur;
    if (!cur || this.s.busy || this.s.card || this.s.screen.kind !== "line" || this.inGuard())
      return;
    if (cur.i < cur.lines.length - 1) {
      cur.i++;
      this.present();
      return;
    }
    this.finish(this.s.screen);
  }

  pick(index: number): void {
    const flow = this.flow;
    if (!flow || this.s.busy || this.s.card || this.s.screen.kind !== "choice" || this.inGuard())
      return;
    const choice = this.s.screen;
    const ep = this.epoch;
    this.s = { ...this.s, busy: true, focus: "lines", seq: this.s.seq + 1 };
    this.emit();
    const restore = (): void => this.restore(choice);
    if (this.pickTaken) {
      this.callNext(choice);
      return;
    }
    let done: Promise<void>;
    try {
      done = Promise.resolve(flow.choose(index));
    } catch (e) {
      this.fail(e, restore);
      return;
    }
    done.then(
      () => {
        if (ep !== this.epoch) return;
        this.pickTaken = true;
        this.callNext(choice);
      },
      (e: unknown) => {
        if (ep === this.epoch) this.fail(e, restore);
      },
    );
  }

  /** Closes the tutorial card (Got it, Escape). Ignored in the guard, on a repeat, when busy. */
  closeCard(repeat = false): void {
    const { card, busy, screen } = this.s;
    if (!card || repeat || busy || this.inGuard()) return;
    this.shownAt = (this.deps.now ?? Date.now)();
    this.s = {
      screen,
      busy,
      scene: this.s.scene,
      ...(this.s.figures ? { figures: this.s.figures } : {}),
      ...(this.s.band ? { band: this.s.band } : {}),
      ...(this.s.results ? { results: this.s.results } : {}),
      focus: this.focusFor(screen),
      seq: this.s.seq + 1,
    };
    this.emit();
  }

  /** What the story says about the picture: the hope band and the minigame results. */
  private readPictureState(): void {
    const band = this.flow?.band;
    if (band && Object.hasOwn(HOPE_BANDS, band)) this.s = { ...this.s, band: band as HopeBand };
    const results = this.flow?.results;
    if (results) this.s = { ...this.s, results };
  }

  private inGuard(): boolean {
    return (this.deps.now ?? Date.now)() - this.shownAt < CONTINUE_GUARD_MS;
  }

  private reset(): void {
    this.epoch++;
    this.controller.abort();
    this.controller = new AbortController();
    this.flow = undefined;
    this.cur = undefined;
    this.pickTaken = false;
    this.fallback = { kind: "blank" };
    this.carry = NO_CAST;
    this.s = {
      screen: { kind: "blank" },
      busy: false,
      scene: undefined,
      focus: "lines",
      seq: this.s.seq + 1,
    };
    this.emit();
  }

  private emit(): void {
    this.deps.onChange(this.s);
  }

  private fail(e: unknown, restore: () => void): void {
    (this.deps.logError ?? ((x: unknown) => console.error(x)))(e);
    restore();
  }

  /** Brings back the screen before a failed call, enabled. */
  private restore(screen: StoryScreen): void {
    this.setScreen(screen, false);
  }

  private focusFor(screen: StoryScreen): StoryViewState["focus"] {
    if (screen.kind === "line") return "continue";
    if (screen.kind === "choice") return "first-option";
    if (screen.kind === "trigger") return "gear";
    return "lines";
  }

  /** scene: the display scene of this screen; without it the scene on show stays. */
  private setScreen(
    screen: StoryScreen,
    busy: boolean,
    card?: StringKey,
    scene: string | undefined = this.s.scene,
    figures: ShownCast | null = this.s.figures ?? null,
  ): void {
    this.shownAt = (this.deps.now ?? Date.now)();
    this.s = {
      screen,
      busy,
      scene,
      ...(figures ? { figures } : {}),
      ...(this.s.band ? { band: this.s.band } : {}),
      ...(this.s.results ? { results: this.s.results } : {}),
      focus: card ? "card" : this.focusFor(screen),
      seq: this.s.seq + 1,
      ...(card ? { card: { key: card } } : {}),
    };
    this.emit();
  }

  private callNext(before: StoryScreen): void {
    const flow = this.flow;
    if (!flow) return;
    this.run(() => flow.next(), before);
  }

  private run(make: () => Promise<StoryStep>, before: StoryScreen): void {
    const ep = this.epoch;
    this.s = { ...this.s, busy: true };
    this.emit();
    let p: Promise<StoryStep>;
    try {
      p = make();
    } catch (e) {
      this.fail(e, () => this.restore(before));
      return;
    }
    p.then(
      (step) => {
        if (ep !== this.epoch) return;
        if (isDead(step)) {
          this.fail(new Error("the story returned an empty step"), () => this.restore(before));
          return;
        }
        this.showStep(step, false);
      },
      (e: unknown) => {
        if (ep === this.epoch) this.fail(e, () => this.restore(before));
      },
    );
  }

  private showStep(shown: StoryStep, resumed: boolean): void {
    let step = shown;
    if (step.minigame !== undefined && step.choices.length > 0) {
      console.warn("invalid story: minigame step with options");
      step = { ...step, choices: [] };
    }
    this.pickTaken = false;
    this.readPictureState();
    const { shown: lines, end } = scenesForShownLines(step.lines, this.s.scene);
    const { held, end: heldEnd } = heldForLines(step.lines, this.carry);
    this.carry = heldEnd;
    const figures = step.lines.flatMap((l, i) => (l.text === "" ? [] : [shownCast(held[i])]));
    this.cur = { step, lines, end, figures, endFigures: shownCast(heldEnd), i: 0, resumed };
    this.present();
  }

  private present(): void {
    const cur = this.cur;
    if (!cur) return;
    const { step, lines, i, end, figures, endFigures } = cur;
    const last = i >= lines.length - 1;
    const text = lines[i]?.text;
    const card = hintKey(lines[i]?.tags ?? []);
    if (text !== undefined && !(last && step.choices.length > 0)) {
      this.setScreen({ kind: "line", text }, false, card, lines[i]?.scene, figures[i]);
      return;
    }
    if (step.choices.length > 0) {
      const options = step.choices.map((c) => ({ index: c.index, text: c.text }));
      this.setScreen(
        text === undefined ? { kind: "choice", options } : { kind: "choice", text, options },
        false,
        text === undefined ? undefined : card,
        end,
        endFigures,
      );
      return;
    }
    this.finish({ kind: "blank" });
  }

  /** After the last line (or with no lines): the end, the trigger seam, or the next step. */
  private finish(from: StoryScreen): void {
    const cur = this.cur;
    if (!cur) return;
    const { step } = cur;
    if (step.ended) {
      this.setScreen({ kind: "end" }, false, undefined, cur.end, cur.endFigures);
    } else if (step.minigame !== undefined) {
      this.runTrigger(step, step.minigame, cur.resumed, from);
    } else {
      this.callNext(from);
    }
  }

  private runTrigger(step: StoryStep, id: string, resumed: boolean, from: StoryScreen): void {
    const ep = this.epoch;
    const flow = this.flow;
    if (!flow) return;
    this.fallback = from;
    this.setScreen(
      from.kind === "line" ? { kind: "trigger", id, text: from.text } : { kind: "trigger", id },
      false,
      undefined,
      this.cur?.end,
      this.cur?.endFigures,
    );
    let accepted = false;
    let pending = false;
    let failedBand: Band | undefined;
    const signal = this.controller.signal;
    const ctx: TriggerContext = {
      id,
      step,
      resumed,
      look: this.carry.look,
      trunk: flow.trunk,
      signal,
      accept: (band) => {
        if (accepted || ep !== this.epoch) return;
        accepted = true;
        this.run(() => flow.accept(band), this.fallback);
      },
      submit: async (band) => {
        if (accepted || pending || ep !== this.epoch) return false;
        if (failedBand !== undefined && band !== failedBand) return false;
        pending = true;
        this.s = { ...this.s, busy: true };
        this.emit();
        const failed = (e: unknown): false => {
          pending = false;
          if (ep !== this.epoch) return false;
          failedBand = band;
          (this.deps.logError ?? ((x: unknown) => console.error(x)))(e);
          this.s = { ...this.s, busy: false };
          this.emit();
          return false;
        };
        let next: StoryStep;
        try {
          next = await flow.accept(band);
        } catch (e) {
          return failed(e);
        }
        if (ep !== this.epoch) {
          pending = false;
          return false;
        }
        if (isDead(next)) return failed(new Error("the story returned an empty step"));
        pending = false;
        accepted = true;
        this.showStep(next, false);
        return true;
      },
    };
    (this.deps.onTrigger ?? silentFair)(ctx);
  }
}
