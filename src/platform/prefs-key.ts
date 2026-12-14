/**
 * The key of the device preferences (ADR 0008 point 1): one record per base path, like the save
 * key, so a pull request preview never changes the value a player sees on develop.
 */
export function prefsKey(documentUrl: string): string {
  return `dontgiveup.prefs.1:${new URL("./", documentUrl).pathname}`;
}
