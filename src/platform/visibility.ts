/**
 * Calls cb when the page goes to the background (tab switch, screen lock). Returns the stop
 * function. The app's own pause event of the native shell joins here later.
 */
export function onHidden(cb: () => void): () => void {
  const handler = (): void => {
    if (document.hidden) cb();
  };
  document.addEventListener("visibilitychange", handler);
  return () => document.removeEventListener("visibilitychange", handler);
}

/**
 * Reports a hidden page (also one that is hidden already) and a window without the focus, for the
 * pause of a round (#21). Returns the stop function.
 */
export function watchAway(on: {
  onHidden(hidden: boolean): void;
  onBlur(blurred: boolean): void;
}): () => void {
  let blurred = false;
  const offs: (() => void)[] = [];
  const listen = (target: EventTarget, type: string, cb: () => void, capture = false): void => {
    target.addEventListener(type, cb, capture);
    offs.push(() => target.removeEventListener(type, cb, capture));
  };
  const setBlur = (value: boolean): void => {
    blurred = value;
    on.onBlur(value);
  };
  // A press on the window shows that it has the focus, also when the focus event was missed.
  const seen = (): void => {
    if (blurred) setBlur(false);
  };
  listen(document, "visibilitychange", () => on.onHidden(document.hidden));
  listen(window, "blur", () => setBlur(true));
  listen(window, "focus", () => setBlur(false));
  listen(window, "pointerdown", seen, true);
  listen(window, "keydown", seen, true);
  if (document.hidden) on.onHidden(true);
  return () => {
    for (const off of offs.splice(0)) off();
  };
}
