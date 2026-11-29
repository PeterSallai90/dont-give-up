import { isGameMode } from "../game/mode";
import { isBand, type Band } from "../story/bands";
import type {
  GameMode,
  MinigameId,
  MinigameInput,
  MinigameRegistry,
  MinigameResult,
  MinigameModule,
  ModeSource,
} from "./types";

export const START_TIMEOUT_MS = 10_000;

export type SessionState = "running" | "result" | "done";
export type SessionAction = "retry" | "continue";

export interface SessionOptions {
  id: MinigameId;
  input: MinigameInput;
  registry: MinigameRegistry;
  modeSource: ModeSource;
  /** The element the module draws in (made by the view). */
  host: HTMLElement;
  complete(band: Band): void;
  onChange?(session: MinigameSession): void;
}

export interface MinigameSession {
  readonly state: SessionState;
  readonly shownBand: Band | undefined;
  readonly offeredActions: readonly SessionAction[];
  /** True once the current round called ready. */
  readonly ready: boolean;
  act(action: SessionAction): boolean;
  /** Ends the session without calling complete or onChange; safe in any state. */
  abandon(): void;
  /** true while the settings panel is open; forwarded to the module's setPaused. */
  setPaused(paused: boolean): void;
}

type FailReason = "no-module" | "ready-timeout" | "throw" | "bad-band" | "bad-mode";

export function createSession(options: SessionOptions): MinigameSession {
  const { id, input, registry, modeSource, host, complete, onChange } = options;
  let token = 0;
  let failures = 0;
  let state: SessionState = "running";
  let shownBand: Band | undefined;
  let offeredActions: readonly SessionAction[] = [];
  let startMode: GameMode | undefined;
  let readyCalled = false;
  let paused = false;
  let roundModule: MinigameModule | undefined;
  let roundCtl: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // ready, abandon and setPaused are defined below as non-enumerable members.
  const session = {
    get state() {
      return state;
    },
    get shownBand() {
      return shownBand;
    },
    get offeredActions() {
      return offeredActions;
    },
    act(action: SessionAction) {
      if (state !== "result") return false;
      if (action === "continue") {
        finish(shownBand as Band);
        return true;
      }
      if (action === "retry" && offeredActions.includes("retry")) {
        startRound();
        return true;
      }
      return false;
    },
  };
  Object.defineProperties(session, {
    ready: {
      get: () => readyCalled,
    },
    abandon: {
      value: (): void => {
        token += 1;
        state = "done";
        offeredActions = [];
        clearTimer();
        roundModule = undefined;
        roundCtl?.abort();
      },
    },
    setPaused: {
      value: (next: boolean): void => {
        paused = next;
        if (state === "running" && roundModule) forwardPause(roundModule, next);
      },
    },
  });

  function clearTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function forwardPause(module: MinigameModule, value: boolean): void {
    try {
      module.setPaused?.(value);
    } catch (e) {
      console.warn("minigame setPaused failed", { id, error: e });
    }
  }

  function changed(): void {
    onChange?.(session as unknown as MinigameSession);
  }

  function isCurrent(t: number): boolean {
    return t === token && state === "running";
  }

  let started = false;

  function startRound(): void {
    token += 1;
    const t = token;
    state = "running";
    offeredActions = [];
    readyCalled = false;
    clearTimer();
    roundCtl?.abort();
    roundModule = undefined;
    const ctl = new AbortController();
    roundCtl = ctl;
    if (started) changed();
    started = true;
    let module: ReturnType<typeof registry.get>;
    if (startMode === undefined) {
      let read: unknown;
      try {
        read = modeSource.getMode();
      } catch {
        fail(t, "bad-mode");
        return;
      }
      if (!isGameMode(read)) {
        fail(t, "bad-mode");
        return;
      }
      startMode = read;
    }
    const mode = startMode;
    try {
      module = registry.get(id);
    } catch {
      fail(t, "throw");
      return;
    }
    if (!module) {
      fail(t, "no-module");
      return;
    }
    timer = setTimeout(() => {
      fail(t, "ready-timeout");
    }, START_TIMEOUT_MS);
    const ready = (): void => {
      if (!isCurrent(t) || readyCalled) return;
      readyCalled = true;
      clearTimer();
      changed();
    };
    let promise: Promise<MinigameResult>;
    try {
      promise = Promise.resolve(
        module.play(input, mode, ready, { element: host, signal: ctl.signal }),
      );
    } catch {
      fail(t, "throw");
      return;
    }
    roundModule = module;
    if (paused) forwardPause(module, true);
    promise.then(
      (result) => {
        onResult(t, result);
      },
      () => {
        fail(t, "throw");
      },
    );
  }

  function onResult(t: number, result: unknown): void {
    if (!isCurrent(t)) return;
    const band = (result as { band?: unknown } | null | undefined)?.band;
    if (!isBand(band)) {
      fail(t, "bad-band");
      return;
    }
    clearTimer();
    failures = 0;
    shownBand = band;
    state = "result";
    offeredActions = startMode === "easy" ? ["retry", "continue"] : ["continue"];
    changed();
  }

  function fail(t: number, reason: FailReason): void {
    if (!isCurrent(t)) return;
    clearTimer();
    token += 1;
    roundCtl?.abort();
    roundModule = undefined;
    console.warn("minigame round failed", { id, reason });
    failures += 1;
    if (failures < 2) {
      queueMicrotask(startRound);
    } else {
      finish(shownBand ?? "fair");
    }
  }

  function finish(band: Band): void {
    state = "done";
    offeredActions = [];
    token += 1;
    clearTimer();
    try {
      complete(band);
    } finally {
      changed();
    }
  }

  startRound();
  return session as unknown as MinigameSession;
}
