import { describe, expect, it } from "vitest";
import { bandOf } from "../src/minigames/fire/flame";
import { createFireRound } from "../src/minigames/fire/round";
import { FIRE_VALUES } from "../src/minigames/fire/values";
import { createRoundClock } from "../src/minigames/round/round-clock";
import { seeded } from "../src/minigames/round/random";
import type { GameMode } from "../src/minigames/types";
import { MODES, playBot, playScript, type Player } from "./helpers/fire-bots";

describe("#21 AC 2: a round ends by itself with one band", () => {
  it("is done after exactly 1500 ticks (25 s), with no input", () => {
    for (const mode of MODES) {
      const round = createFireRound(mode, 1);
      for (let i = 0; i < 1499; i++) round.step();
      expect(round.done).toBe(false);
      round.step();
      expect(round.done).toBe(true);
      expect(round.band).toBe(bandOf(round.flame.inBand));
    }
  });
});

describe("#21 AC 16: no input, one short press or holding all round is poor", () => {
  const seeds = Array.from({ length: 50 }, (_, i) => i + 1);
  const cases: [string, { at: number; length: number }[]][] = [
    ["no input", []],
    ["one short press at the start", [{ at: 0, length: 5 }]],
    ["one short press of 29 ticks in the middle", [{ at: 600, length: 29 }]],
    ["one press of 0.5 s", [{ at: 0, length: 30 }]],
    ["held for the whole round", [{ at: 0, length: 9999 }]],
  ];
  it.each(cases)("%s: poor in both modes", (_name, presses) => {
    for (const mode of MODES) {
      for (const seed of seeds) {
        expect(playScript(mode, seed, presses).band, `${mode} seed ${seed}`).toBe("poor");
      }
    }
  });
});

describe("#21 AC 18: each band can be reached in both modes, in both ways", () => {
  // Fixed seeds; the bots differ only in how late they react (and so how often) and how they aim.
  const cases: [GameMode, Player, number, "poor" | "fair" | "good"][] = [
    ["easy", "holder", 0.25, "good"],
    ["easy", "holder", 1.8, "fair"],
    ["easy", "holder", 3, "poor"],
    ["easy", "waiting tapper", 0.25, "good"],
    ["easy", "waiting tapper", 1.8, "fair"],
    ["easy", "waiting tapper", 3, "poor"],
    ["normal", "holder", 0.25, "good"],
    ["normal", "holder", 0.8, "fair"],
    ["normal", "holder", 1.5, "poor"],
    ["normal", "waiting tapper", 0.25, "good"],
    ["normal", "waiting tapper", 0.8, "fair"],
    ["normal", "waiting tapper", 1.5, "poor"],
  ];
  it.each(cases)("%s, %s reacting in %d s: %s", (mode, player, delay, band) => {
    for (const seed of SEEDS) {
      const round = playBot(mode, seed, player, delay, FIRE_VALUES[mode]);
      expect(round.band, "seed " + seed).toBe(band);
      expect(round.blow.way).toBe(player === "holder" ? "hold" : "tap");
    }
  });
});

const SEEDS = [1, 2, 3];

describe("#21 AC 14: the same seed and input give the same result at any frame rate", () => {
  const TICK = 1000 / 60;
  /** Presses and releases at fixed times in ms, in the middle of a tick. */
  function events(seed: number): { at: number; down: boolean }[] {
    const u = seeded(seed);
    const out: { at: number; down: boolean }[] = [];
    let tick = 0;
    let down = true;
    while (tick < 1490) {
      out.push({ at: tick * TICK + TICK / 2, down });
      tick += down ? 10 + Math.floor(u() * 100) : 5 + Math.floor(u() * 60);
      down = !down;
    }
    return out;
  }
  function play(mode: GameMode, seed: number, frame: () => number): [number, number, string] {
    const round = createFireRound(mode, seed);
    const clock = createRoundClock(round, 0, { startPressPlays: true });
    const input = events(seed);
    let now = 0;
    let i = 0;
    while (clock.phase !== "done" && now < 40_000) {
      const next = now + frame();
      for (let e = input[i]; e && e.at <= next; e = input[++i]) {
        if (e.down) clock.press(e.at);
        else clock.release(e.at);
      }
      now = next;
      clock.advance(now);
    }
    return [round.flame.strength, round.flame.inBand, round.band];
  }
  it.each(MODES)("%s: 30, 60, 144 frames a second and uneven frames agree", (mode) => {
    for (let seed = 1; seed <= 5; seed++) {
      const base = play(mode, seed, () => 1000 / 60);
      expect(play(mode, seed, () => 1000 / 30)).toEqual(base);
      expect(play(mode, seed, () => 1000 / 144)).toEqual(base);
      const u = seeded(seed + 100);
      expect(play(mode, seed, () => 3 + u() * 200)).toEqual(base);
    }
  });
});
