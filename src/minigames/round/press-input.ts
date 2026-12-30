// Pointer, keys and clicks of a round turned into one press at a time (#21).

export interface PressInputOptions {
  /** The host element: Space and Enter are heard here. */
  readonly keys: HTMLElement;
  /** The play area: the picture and the button. */
  readonly area: readonly HTMLElement[];
  readonly button: HTMLButtonElement;
  readonly signal: AbortSignal;
  now(): number;
  onPress(now: number): void;
  onRelease(now: number): void;
}

/** A click this soon after a pointer or key press belongs to that press. */
const OWN_CLICK_MS = 350;

type Held = { pointer: number } | { key: string };

export function attachPressInput(o: PressInputOptions): { cancel(): void } {
  let held: Held | undefined;
  let endedAt = -Infinity;
  const offs: (() => void)[] = [];

  function on(el: HTMLElement, type: string, handler: (e: Event) => void): void {
    el.addEventListener(type, handler);
    offs.push(() => el.removeEventListener(type, handler));
  }

  function press(what: Held): void {
    if (held) return;
    held = what;
    o.onPress(o.now());
  }

  function release(): void {
    held = undefined;
    endedAt = o.now();
    o.onRelease(endedAt);
  }

  const playKey = (e: KeyboardEvent): boolean => e.key === " " || e.key === "Enter";

  for (const el of o.area) {
    on(el, "pointerdown", (event) => {
      const e = event as PointerEvent;
      if (e.button !== 0 || !e.isPrimary) return;
      // No selection, no drag, and the focus stays on the round area.
      e.preventDefault();
      if (held) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is gone already; its release still arrives.
      }
      press({ pointer: e.pointerId });
    });
    const up = (event: Event): void => {
      if (held && "pointer" in held && held.pointer === (event as PointerEvent).pointerId) {
        release();
      }
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) on(el, type, up);
    on(el, "contextmenu", (e) => e.preventDefault());
  }

  on(o.keys, "keydown", (event) => {
    const e = event as KeyboardEvent;
    if (!playKey(e)) return;
    // No page scroll and no click of the focused button.
    e.preventDefault();
    if (!e.repeat) press({ key: e.key });
  });
  on(o.keys, "keyup", (event) => {
    const e = event as KeyboardEvent;
    if (!playKey(e)) return;
    e.preventDefault();
    if (held && "key" in held && held.key === e.key) release();
  });
  on(o.keys, "focusout", (event) => {
    const next = (event as FocusEvent).relatedTarget as Node | null;
    if (held && "key" in held && !(next && o.keys.contains(next))) release();
  });

  // A screen reader or a switch clicks with no press: that is a press of no length.
  on(o.button, "click", () => {
    if (held) return;
    const at = o.now();
    if (at - endedAt < OWN_CLICK_MS) return;
    o.onPress(at);
    o.onRelease(at);
  });

  function cancel(): void {
    if (!held) return;
    held = undefined;
    endedAt = o.now();
  }

  o.signal.addEventListener("abort", () => {
    held = undefined;
    for (const off of offs.splice(0)) off();
  });

  return { cancel };
}
