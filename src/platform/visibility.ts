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
