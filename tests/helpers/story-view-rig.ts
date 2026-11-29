import { vi } from "vitest";
import {
  CONTINUE_GUARD_MS,
  StoryViewModel,
  type StoryFlow,
  type StoryViewState,
  type TriggerHandler,
} from "../../src/game/story-view";
import type { Band } from "../../src/story/bands";
import type { StoryStep } from "../../src/story/runner";

export interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
}

export function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets every pending promise continuation run (no timers involved). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

export const line = (text: string, ...tags: string[]): StoryStep["lines"][number] => ({
  text,
  tags,
});

export function step(
  texts: (string | StoryStep["lines"][number])[],
  extra: Partial<Omit<StoryStep, "lines">> = {},
): StoryStep {
  return {
    lines: texts.map((t) => (typeof t === "string" ? line(t) : t)),
    choices: [],
    ended: false,
    ...extra,
  };
}

export const withChoices = (texts: string[], options: string[], firstIndex = 0): StoryStep =>
  step(texts, { choices: options.map((text, i) => ({ index: firstIndex + i, text })) });

export const trigger = (texts: string[], id = "fire"): StoryStep =>
  step(texts, { minigame: id, checkpoint: "{}" });

export const ended = (texts: string[]): StoryStep => step(texts, { ended: true });

/** The continue step after a post-pick save reload (#35 contract note). */
export const continueShape = (): StoryStep => step([]);

type Call = "next" | "accept" | "choose";

/** A fake StoryFlow: every call is logged; it answers from a script or waits for the test. */
export class FakeFlow implements StoryFlow {
  scene: string | undefined = undefined;
  readonly calls: string[] = [];
  /** Answers handed out at once, in order. When empty, the call waits for answer(). */
  readonly script: (StoryStep | Error)[] = [];
  readonly waiting: { kind: Call; d: Deferred<StoryStep | undefined> }[] = [];
  /** Set to make choose() throw synchronously (the runner rejects the pick). */
  chooseThrows: Error | null = null;
  chooseHeld = false;

  count(kind: Call): number {
    return this.calls.filter((c) => c.startsWith(kind)).length;
  }

  private answerNow(): StoryStep | Error | undefined {
    return this.script.shift();
  }

  next = (): Promise<StoryStep> => {
    this.calls.push("next");
    return this.respond("next") as Promise<StoryStep>;
  };

  accept = (band: Band): Promise<StoryStep> => {
    this.calls.push(`accept:${band}`);
    return this.respond("accept") as Promise<StoryStep>;
  };

  choose = (index: number): Promise<void> => {
    this.calls.push(`choose:${index}`);
    if (this.chooseThrows) throw this.chooseThrows;
    if (!this.chooseHeld) return Promise.resolve();
    const d = deferred<StoryStep | undefined>();
    this.waiting.push({ kind: "choose", d });
    return d.promise.then(() => undefined);
  };

  private respond(kind: Call): Promise<StoryStep | undefined> {
    const now = this.answerNow();
    if (now instanceof Error) return Promise.reject(now);
    if (now) return Promise.resolve(now);
    const d = deferred<StoryStep | undefined>();
    this.waiting.push({ kind, d });
    return d.promise;
  }

  /** Answers the oldest waiting call of a kind. */
  async answer(kind: Call, value?: StoryStep | Error): Promise<void> {
    const i = this.waiting.findIndex((w) => w.kind === kind);
    if (i < 0) throw new Error(`no waiting ${kind} call`);
    const [w] = this.waiting.splice(i, 1);
    if (value instanceof Error) w?.d.reject(value);
    else w?.d.resolve(value);
    await flush();
  }
}

export interface ViewRig {
  flow: FakeFlow;
  vm: StoryViewModel;
  states: StoryViewState[];
  errors: unknown[];
  handled: { id: string; resumed: boolean; accept(band: Band): void; aborted(): boolean }[];
  clock: { t: number };
  /** Moves the injected clock past the input guard. */
  pastGuard(): void;
  /** continue() after the guard, then flush. */
  go(): Promise<void>;
  pick(index: number): Promise<void>;
}

export function viewRig(opts: { onTrigger?: TriggerHandler; flow?: FakeFlow } = {}): ViewRig {
  const flow = opts.flow ?? new FakeFlow();
  const states: StoryViewState[] = [];
  const errors: unknown[] = [];
  const clock = { t: 10_000 };
  const handled: ViewRig["handled"] = [];
  const base: TriggerHandler | undefined = opts.onTrigger;
  const vm = new StoryViewModel({
    onChange: (s) => states.push(s),
    now: () => clock.t,
    logError: (e) => errors.push(e),
    ...(base
      ? {
          onTrigger: (ctx) => {
            handled.push({
              id: ctx.id,
              resumed: ctx.resumed,
              accept: (b) => ctx.accept(b),
              aborted: () => ctx.signal.aborted,
            });
            base(ctx);
          },
        }
      : {}),
  });
  const pastGuard = (): void => {
    clock.t += CONTINUE_GUARD_MS + 1;
  };
  return {
    flow,
    vm,
    states,
    errors,
    handled,
    clock,
    pastGuard,
    async go() {
      pastGuard();
      vm.continue();
      await flush();
    },
    async pick(index) {
      pastGuard();
      vm.pick(index);
      await flush();
    },
  };
}

export const hasScreenText = (s: StoryViewState): string | undefined =>
  s.screen.kind === "line" || s.screen.kind === "choice" || s.screen.kind === "trigger"
    ? s.screen.text
    : undefined;

export { vi };
