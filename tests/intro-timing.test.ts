import { describe, expect, it } from "vitest";
import { inkIntroLines, LANGS, mod, rig, type Lang } from "./helpers/intro-api";

// Issue #19 AC 2: the timing module is consistent with the story lines and with the player.
// The exact per-beat times are checked through the player (tests/intro-player.test.ts), so these
// tests tie the module to behaviour and to the ink text, not to a second copy of its constants.
interface TimingApi {
  READING_MS: Record<Lang, readonly number[]>;
  TRANSITION_MS: Record<string, number>;
  LATE_STILL_MS: number;
  MAX_TICK_MS: number;
  introTotalMs(lang: Lang): number;
}
const api = (): Promise<TimingApi> =>
  mod<TimingApi>("src/game/intro-timing.ts", [
    "READING_MS",
    "TRANSITION_MS",
    "LATE_STILL_MS",
    "MAX_TICK_MS",
    "introTotalMs",
  ]);

describe("AC 2: the intro timeline numbers", () => {
  for (const lang of LANGS) {
    it(`${lang}: introTotalMs is the reading times plus every transition and stays within 45 s`, async () => {
      const { READING_MS, TRANSITION_MS, introTotalMs } = await api();
      expect(READING_MS[lang]).toHaveLength(5);
      const sum =
        READING_MS[lang].reduce((a, b) => a + b, 0) +
        Object.values(TRANSITION_MS).reduce((a, b) => a + b, 0);
      expect(introTotalMs(lang)).toBe(sum);
      expect(introTotalMs(lang)).toBeLessThanOrEqual(45_000);
    });

    it(`${lang}: the reading time of each beat suits its line (6 to 12 characters per second)`, async () => {
      const { READING_MS } = await api();
      const lines = inkIntroLines(lang);
      lines.forEach((l, i) => {
        const cps = l.text.length / ((READING_MS[lang][i] as number) / 1000);
        expect(cps, `beat ${i + 1}: ${l.text.length} characters`).toBeGreaterThanOrEqual(6);
        expect(cps, `beat ${i + 1}`).toBeLessThanOrEqual(12);
      });
    });

    it(`${lang}: a run with no input takes the module's total, not more, and ends played`, async () => {
      const { introTotalMs } = await api();
      const r = await rig({ lang });
      const took = r.until(() => r.p.state.phase === "done", 60_000);
      expect(took).toBeGreaterThan(0);
      expect(took).toBeLessThanOrEqual(introTotalMs(lang) + 60);
      expect(r.ends).toEqual(["played"]);
    });
  }

  it("D44: no fade out after beat 5; the leave of picture 5 is 0.5 s; a run takes at most 44.4 s", async () => {
    const { TRANSITION_MS, introTotalMs } = await api();
    const timing = await mod<{ STILL_LEAVE_MS: number }>("src/game/intro-timing.ts", [
      "STILL_LEAVE_MS",
    ]);
    expect("out" in TRANSITION_MS).toBe(false);
    expect(timing.STILL_LEAVE_MS).toBe(500);
    for (const lang of LANGS) expect(introTotalMs(lang)).toBe(44_400);
  });

  it("no single transition is longer than 0.9 s", async () => {
    const { TRANSITION_MS } = await api();
    for (const [k, v] of Object.entries(TRANSITION_MS)) expect(v, k).toBeLessThanOrEqual(900);
  });

  it("a tick never counts more than MAX_TICK_MS: one huge tick moves at most that far", async () => {
    const { MAX_TICK_MS } = await api();
    const r = await rig();
    const n = Math.ceil(8000 / MAX_TICK_MS);
    for (let i = 0; i < n - 2; i++) r.p.tick(1_000_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1 });
  });

  it("a late still fades in over LATE_STILL_MS", async () => {
    const { LATE_STILL_MS } = await api();
    const r = await rig();
    r.wait(2000);
    r.p.stillReady(1);
    r.wait(LATE_STILL_MS / 2);
    const mid = r.p.frame.stills.find((s) => s.beat === 1)?.alpha ?? -1;
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    r.wait(LATE_STILL_MS);
    expect(r.p.frame.stills.find((s) => s.beat === 1)?.alpha).toBe(1);
  });
});
