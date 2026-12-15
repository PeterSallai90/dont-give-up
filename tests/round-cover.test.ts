import { describe, expect, it } from "vitest";
import { roundCoverApi } from "./helpers/figure-api";

// #107 AC 7: when the figures are covered by a round (src/game/round-cover.ts). The value is on
// when the minigame host becomes visible on a trigger screen, and stays on until the screen is no
// longer a trigger screen, so nothing flashes when the player taps Retry. Without a registered
// minigame the host never shows, so the figures simply stay.
// roundCover(was, hostVisible, screenKind): was is the value it gave last time.

describe("AC 7: roundCover", () => {
  it("is on when the host is visible on a trigger screen", async () => {
    const { roundCover } = await roundCoverApi();
    expect(roundCover(false, true, "trigger")).toBe(true);
    expect(roundCover(true, true, "trigger")).toBe(true);
  });

  it(
    "stays on while the screen is a trigger " + "screen, also with the host hidden (Retry)",
    async () => {
      const { roundCover } = await roundCoverApi();
      expect(roundCover(true, false, "trigger")).toBe(true);
    },
  );

  it("is off on a trigger screen whose host never showed (no minigame is registered)", async () => {
    const { roundCover } = await roundCoverApi();
    expect(roundCover(false, false, "trigger")).toBe(false);
  });

  it("goes off as soon as the screen is no longer a trigger screen", async () => {
    const { roundCover } = await roundCoverApi();
    for (const screen of ["line", "choice", "end", "blank"]) {
      expect(roundCover(true, false, screen), screen).toBe(false);
      expect(roundCover(true, true, screen), screen + " with the host still visible").toBe(false);
      expect(roundCover(false, false, screen), screen).toBe(false);
    }
  });

  it("a whole round: line, trigger, host shows, retry, story continues", async () => {
    const { roundCover } = await roundCoverApi();
    const seq: [boolean, string][] = [
      [false, "line"],
      [false, "trigger"],
      [true, "trigger"],
      [false, "trigger"],
      [true, "trigger"],
      [false, "trigger"],
      [false, "line"],
    ];
    let on = false;
    const out = seq.map(([host, screen]) => (on = roundCover(on, host, screen)));
    expect(out).toEqual([false, false, true, true, true, true, false]);
  });
});
