// Retry and Continue are armed late (#21): from 0.8 s after the result, and only for a press that
// began after that. A press that was down when the round ended must not choose for the player.

export interface ResultGate {
  /** The result shows now. */
  show(): void;
  /** No result any more: disarmed. */
  reset(): void;
  readonly armed: boolean;
  /** Asked at a click: does it count? */
  accepts(): boolean;
  /** Called when armed changes by itself; returns the stop function. */
  onChange(cb: () => void): () => void;
}

export interface ResultGateDeps {
  now(): number;
  /** Calls fn after ms; returns the cancel function. */
  later(fn: () => void, ms: number): () => void;
  /** Sees every pointer and key press: the window. */
  readonly target: Pick<EventTarget, "addEventListener">;
}

const ARM_MS = 800;
/** A click this soon after a press that does not count belongs to that press. */
const OWN_CLICK_MS = 350;

export function createResultGate({ now, later, target }: ResultGateDeps): ResultGate {
  const listeners = new Set<() => void>();
  /** The presses that are down, and whether each began armed. */
  const down = new Map<string, boolean>();
  let armed = false;
  let timeUp = false;
  let cancel: (() => void) | undefined;
  let refusedAt = -Infinity;

  function arm(): void {
    if (armed || !timeUp || down.size > 0) return;
    armed = true;
    for (const cb of listeners) cb();
  }

  function begin(id: string): void {
    if (down.has(id)) return;
    down.set(id, armed);
    if (armed) refusedAt = -Infinity;
  }

  function end(id: string): void {
    const good = down.get(id);
    if (good === undefined) return;
    down.delete(id);
    if (!good) refusedAt = now();
    arm();
  }

  const listen = (type: string, handler: (e: Event) => void, capture = true): void =>
    target.addEventListener(type, handler, capture);
  const pointer = (e: Event): string => "pointer " + (e as PointerEvent).pointerId;
  const key = (e: Event): string | undefined => {
    const k = (e as KeyboardEvent).key;
    return k === " " || k === "Enter" ? "key " + k : undefined;
  };
  listen("pointerdown", (e) => begin(pointer(e)));
  listen("pointerup", (e) => end(pointer(e)));
  listen("pointercancel", (e) => end(pointer(e)));
  listen("keydown", (e) => {
    const id = key(e);
    const k = e as KeyboardEvent;
    // macOS sends no keyup for Enter while Cmd is held: a key pressed with a modifier never counts.
    if (id && !k.repeat && !k.metaKey && !k.ctrlKey && !k.altKey) begin(id);
  });
  listen("keyup", (e) => {
    const id = key(e);
    if (id) end(id);
  });
  // A window that loses the focus may never hear the release.
  listen(
    "blur",
    () => {
      for (const id of [...down.keys()]) end(id);
    },
    false,
  );

  function reset(): void {
    cancel?.();
    cancel = undefined;
    armed = false;
    timeUp = false;
  }

  return {
    get armed() {
      return armed;
    },
    show() {
      reset();
      cancel = later(() => {
        timeUp = true;
        arm();
      }, ARM_MS);
    },
    reset,
    accepts: () => armed && now() - refusedAt >= OWN_CLICK_MS,
    onChange(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}
