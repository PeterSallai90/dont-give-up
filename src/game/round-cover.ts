/**
 * Whether a round covers the figures (#107 AC 7): on when the minigame host is visible on a trigger
 * screen, and on until the screen is no longer a trigger screen, so nothing flashes when the player
 * taps Retry. Without a registered minigame the host never shows and the figures stay.
 * `was` is the value this function gave last time.
 */
export function roundCover(was: boolean, hostVisible: boolean, screenKind: string): boolean {
  if (screenKind !== "trigger") return false;
  return hostVisible || was;
}
