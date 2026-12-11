import { describe, expect, it } from "vitest";
import {
  BEATS,
  GUARD_MS,
  INTO,
  LANGS,
  LINES_TEXT,
  READING,
  rig,
  type Beat,
  type Rig,
} from "./helpers/intro-api";

// Issue #19 AC 2 to 5, 7, 8 (player side), 11. Pure state machine in Node on a fake clock: no real
// waits, no DOM, no Pixi.
const near = (ms: number, want: number, tol = 60): void => {
  expect(ms, `took ${ms} ms, wanted about ${want}`).toBeGreaterThanOrEqual(0);
  expect(Math.abs(ms - want)).toBeLessThanOrEqual(tol);
};
const onBeat = (r: Rig, n: Beat) => (): boolean =>
  r.p.state.phase === "beat" && r.p.state.beat === n;
/** Plays on until beat n is on and its line is visible. */
function toBeat(r: Rig, n: Beat): void {
  expect(r.until(onBeat(r, n))).toBeGreaterThanOrEqual(0);
}
const leaves = (r: Rig, n: Beat) => (): boolean => !onBeat(r, n)();

describe("AC 2: order, reading time and the 45 s ceiling", () => {
  for (const lang of LANGS) {
    it(`${lang}: each beat goes on by itself after its reading time, counted from the line`, async () => {
      const r = await rig({ lang });
      for (const n of BEATS) {
        expect(r.p.state.beat).toBe(n);
        expect(r.p.state.line).toBe(LINES_TEXT[n - 1]);
        expect(r.p.state.lineVisible).toBe(true);
        near(r.until(leaves(r, n)), READING[lang][n - 1] as number);
        if (n < 5) {
          expect(r.p.state.phase).toBe("transition");
          const into = r.until(onBeat(r, (n + 1) as Beat));
          near(into, INTO[(n + 1) as Beat]);
        }
      }
      // Picture 5 stays after the intro (D44): the last beat goes straight to done, no fade out.
      expect(r.p.state.phase).toBe("done");
      expect(r.p.state.line).toBe(LINES_TEXT[4]);
      expect(r.p.state.lineVisible).toBe(true);
      expect(r.states.some((s) => (s.phase as string) === "out")).toBe(false);
      expect(r.ends).toEqual(["played"]);
    });

    it(`${lang}: with no input the whole intro, transitions included, takes at most 45 s`, async () => {
      const r = await rig({ lang });
      const total = r.until(() => r.p.state.phase === "done", 60_000);
      const reading = READING[lang].reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThanOrEqual(reading);
      expect(total).toBeLessThanOrEqual(45_000);
      // without the 0.5 s fade out: reading plus the four transitions (2.4 s), at most 44.4 s
      expect(total).toBeLessThanOrEqual(reading + 2400 + 100);
      expect(r.ends).toEqual(["played"]);
    });
  }

  it("the line text changes exactly once per beat and never goes back (one announcement each)", async () => {
    const r = await rig();
    r.until(() => r.p.state.phase === "done");
    const seen: string[] = [];
    for (const s of r.states) if (seen[seen.length - 1] !== s.line) seen.push(s.line);
    expect(seen).toEqual(LINES_TEXT);
  });

  it("the old line is only hidden during a transition and the new one shows at its end", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    expect(r.p.state.phase).toBe("transition");
    expect(r.p.state.beat).toBe(2);
    expect(r.p.state.lineVisible).toBe(false);
    expect(r.p.state.line).toBe(LINES_TEXT[0]);
    toBeat(r, 2);
    expect(r.p.state.line).toBe(LINES_TEXT[1]);
    expect(r.p.state.lineVisible).toBe(true);
  });

  it("a tap goes on earlier and the next beat then has its full reading time", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    near(r.until(leaves(r, 2)), 8000);
  });
});

describe("AC 2: input rules (guard, repeat, one beat per input)", () => {
  it("input is ignored for 250 ms after the line is visible, then works", async () => {
    const r = await rig();
    r.p.advance();
    expect(r.p.state.phase).toBe("beat");
    r.wait(GUARD_MS - 20);
    r.p.advance();
    expect(r.p.state.phase).toBe("beat");
    r.wait(40);
    r.p.advance();
    expect(r.p.state.phase).toBe("transition");
  });

  it("the guard runs again from the moment the next line is fully visible", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.wait(100);
    r.p.advance();
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2 });
    r.wait(GUARD_MS);
    r.p.advance();
    expect(r.p.state.phase).toBe("transition");
  });

  it("a held key (repeat) never moves a beat, a fresh press does", async () => {
    const r = await rig();
    r.pastGuard();
    for (let i = 0; i < 5; i++) {
      r.p.advance(true);
      r.wait(30);
    }
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1 });
    r.p.advance(false);
    expect(r.p.state.phase).toBe("transition");
  });

  it("one input moves at most one beat: taps during a transition do nothing", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    r.p.advance();
    r.wait(100);
    r.p.advance();
    toBeat(r, 2);
    expect(r.p.state.beat).toBe(2);
    r.p.advance();
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2 });
  });

  it("beat 2: a tap starts the white, taps during the white do nothing, line 3 has its full time", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.pastGuard();
    const before = r.frames.length;
    r.p.advance();
    expect(r.p.state).toMatchObject({ phase: "transition", beat: 3, lineVisible: false });
    for (let i = 0; i < 10; i++) {
      r.wait(60);
      r.p.advance();
      expect(r.p.state.beat).toBe(3);
    }
    toBeat(r, 3);
    expect(r.p.state.line).toBe(LINES_TEXT[2]);
    const whites = r.frames.slice(before).map((f) => f.white);
    expect(Math.max(...whites)).toBe(1);
    expect(whites[whites.length - 1]).toBe(0);
    near(r.until(leaves(r, 3)), 7000);
  });

  it("the white takes about 0.9 s and is one white only (no flicker)", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.pastGuard();
    r.frames.length = 0;
    r.p.advance();
    toBeat(r, 3);
    const w = r.frames.map((f) => f.white);
    const first = w.findIndex((x) => x > 0);
    const last = w.length - 1 - [...w].reverse().findIndex((x) => x > 0);
    expect(first).toBeGreaterThanOrEqual(0);
    near((last - first) * 10, 900, 120);
    let rises = 0;
    for (let i = 1; i < w.length; i++)
      if ((w[i] as number) > (w[i - 1] as number) && w[i - 1] === 0) rises++;
    expect(rises).toBe(1);
  });

  it("the timer also takes beat 2 into the white by itself", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.frames.length = 0;
    near(r.until(leaves(r, 2)), 8000);
    toBeat(r, 3);
    expect(Math.max(...r.frames.map((f) => f.white))).toBe(1);
  });

  it("the last beat ends the intro with a tap (played) and ignores a second tap", async () => {
    const r = await rig();
    for (const n of [1, 2, 3, 4] as Beat[]) {
      toBeat(r, n);
      r.pastGuard();
      r.p.advance();
    }
    toBeat(r, 5);
    r.pastGuard();
    r.p.advance();
    expect(r.p.state.phase).toBe("done");
    expect(r.p.state.lineVisible).toBe(true);
    expect(r.ends).toEqual(["played"]);
    r.p.advance();
    r.until(() => r.p.state.phase === "done");
    expect(r.ends).toEqual(["played"]);
  });
});

describe("AC 3: Pause and Resume", () => {
  it("Pause stops the timer; Resume continues with the time that was left", async () => {
    const r = await rig();
    r.wait(3000);
    r.p.togglePause();
    expect(r.p.state.paused).toBe(true);
    r.wait(30_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1, paused: true });
    r.p.togglePause();
    expect(r.p.state.paused).toBe(false);
    r.wait(4900);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1 });
    r.wait(200);
    expect(r.p.state.phase).toBe("transition");
  });

  it("needsFrames is false while paused on a beat and true while running", async () => {
    const r = await rig();
    expect(r.p.needsFrames).toBe(true);
    r.p.togglePause();
    expect(r.p.needsFrames).toBe(false);
    r.p.togglePause();
    expect(r.p.needsFrames).toBe(true);
  });

  it("(a) a tap while paused plays the transition, then the next line is visible at once and paused", async () => {
    const r = await rig();
    r.p.togglePause();
    r.pastGuard();
    r.p.advance();
    expect(r.p.state.phase).toBe("transition");
    expect(r.p.needsFrames).toBe(true);
    toBeat(r, 2);
    expect(r.p.state).toMatchObject({ paused: true, lineVisible: true, line: LINES_TEXT[1] });
    r.wait(30_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2, paused: true });
    r.p.togglePause();
    r.wait(7900);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2 });
    r.wait(200);
    expect(r.p.state.phase).toBe("transition");
  });

  it("(c) a tap on paused beat 2 gives the white and then beat 3, paused", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.p.togglePause();
    r.pastGuard();
    r.frames.length = 0;
    r.p.advance();
    toBeat(r, 3);
    expect(Math.max(...r.frames.map((f) => f.white))).toBe(1);
    expect(r.p.state).toMatchObject({ paused: true, line: LINES_TEXT[2], lineVisible: true });
    r.wait(30_000);
    expect(r.p.state.beat).toBe(3);
  });

  it("(d) a tap on the paused last beat ends the intro as played", async () => {
    const r = await rig();
    for (const n of [1, 2, 3, 4] as Beat[]) {
      toBeat(r, n);
      r.pastGuard();
      r.p.advance();
    }
    toBeat(r, 5);
    r.p.togglePause();
    r.pastGuard();
    r.p.advance();
    r.until(() => r.p.state.phase === "done");
    expect(r.ends).toEqual(["played"]);
  });

  it("Pause during a running transition: it finishes, then the new beat holds paused", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    r.wait(100);
    r.p.togglePause();
    expect(r.p.state.paused).toBe(true);
    expect(r.p.state.phase).toBe("transition");
    toBeat(r, 2);
    expect(r.p.state.paused).toBe(true);
    r.wait(30_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2 });
    r.p.togglePause();
    near(r.until(leaves(r, 2)), 8000);
  });

  it("paused time does not count towards the 45 s", async () => {
    const r = await rig();
    r.wait(2000);
    r.p.togglePause();
    r.wait(120_000);
    r.p.togglePause();
    const rest = r.until(() => r.p.state.phase === "done", 60_000);
    expect(rest + 2000).toBeLessThanOrEqual(45_000);
    expect(r.ends).toEqual(["played"]);
  });
});

describe("AC 4: interruptions", () => {
  it("interrupt on a beat pauses it at the same frame; nothing runs afterwards", async () => {
    const r = await rig();
    r.wait(2000);
    r.p.interrupt();
    expect(r.p.state.paused).toBe(true);
    r.wait(60_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1, paused: true });
    r.p.togglePause();
    r.wait(5900);
    expect(r.p.state.phase).toBe("beat");
    r.wait(200);
    expect(r.p.state.phase).toBe("transition");
  });

  it("interrupt in a transition jumps to its end: new line visible, paused, nothing missed", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    r.wait(50);
    r.p.interrupt();
    expect(r.p.state).toMatchObject({
      phase: "beat",
      beat: 2,
      paused: true,
      lineVisible: true,
      line: LINES_TEXT[1],
    });
    expect(r.p.needsFrames).toBe(false);
    r.p.togglePause();
    r.wait(7900);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 2 });
  });

  it("interrupt in the white (beat 2 to 3) lands on beat 3, paused, white cleared", async () => {
    const r = await rig();
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    r.pastGuard();
    r.p.advance();
    r.wait(300);
    r.p.interrupt();
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 3, paused: true, line: LINES_TEXT[2] });
    expect(r.p.frame.white).toBe(0);
  });

  it("interrupt in the transition 4 to 5 jumps to the beat-5 rest frame", async () => {
    const r = await rig();
    for (const n of [1, 2, 3] as Beat[]) {
      toBeat(r, n);
      r.pastGuard();
      r.p.advance();
    }
    toBeat(r, 4);
    r.pastGuard();
    r.p.advance();
    r.wait(100);
    r.p.interrupt();
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 5, paused: true, line: LINES_TEXT[4] });
    expect(r.p.frame.white).toBe(0);
  });

  it("interrupt jumps a late still's fade to its end", async () => {
    const r = await rig();
    r.p.stillReady(1);
    r.wait(50);
    r.p.interrupt();
    const f = r.p.frame.stills.find((s) => s.beat === 1);
    expect(f?.alpha).toBe(1);
  });

  it("start paused (tab hidden or panel open when the step arrives): no time runs", async () => {
    const r = await rig({ startPaused: true });
    expect(r.p.state).toMatchObject({ paused: true, beat: 1, line: LINES_TEXT[0] });
    r.wait(60_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1 });
    expect(r.p.needsFrames).toBe(false);
  });

  it("one long hitch (sleep, lock) never counts more than 250 ms: no beat is skipped", async () => {
    const r = await rig();
    r.p.tick(60_000);
    r.p.tick(60_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1 });
    for (let i = 0; i < 40; i++) r.p.tick(60_000);
    expect(r.p.state.beat).toBeLessThanOrEqual(2);
    expect(r.ends).toEqual([]);
  });

  it("destroy: no callback, state change or end after it", async () => {
    const r = await rig();
    r.wait(500);
    r.p.destroy();
    const states = r.states.length;
    r.wait(60_000);
    r.p.advance();
    r.p.skip();
    expect(r.states.length).toBe(states);
    expect(r.ends).toEqual([]);
    expect(r.p.needsFrames).toBe(false);
  });
});

describe("AC 5 and AC 11: skip works at every moment", () => {
  const moments: [string, (r: Rig) => void][] = [
    ["the first frame", () => undefined],
    ["on a beat", (r) => r.wait(3000)],
    [
      "in a transition",
      (r) => {
        r.pastGuard();
        r.p.advance();
        r.wait(100);
      },
    ],
    [
      "in the white",
      (r) => {
        r.pastGuard();
        r.p.advance();
        toBeat(r, 2);
        r.pastGuard();
        r.p.advance();
        r.wait(300);
      },
    ],
    ["while paused", (r) => r.p.togglePause()],
    [
      "in the fade to the last beat",
      (r) => {
        for (const n of [1, 2, 3] as Beat[]) {
          toBeat(r, n);
          r.pastGuard();
          r.p.advance();
        }
        toBeat(r, 4);
        r.pastGuard();
        r.p.advance();
        r.wait(100);
      },
    ],
    [
      "on the last beat",
      (r) => {
        for (const n of [1, 2, 3, 4] as Beat[]) {
          toBeat(r, n);
          r.pastGuard();
          r.p.advance();
        }
        toBeat(r, 5);
        r.wait(1000);
      },
    ],
  ];
  for (const [name, setup] of moments) {
    it(`skip ${name} ends the intro at once, once`, async () => {
      const r = await rig();
      setup(r);
      const lineBefore = r.p.state.line;
      r.p.skip();
      expect(r.p.state.line).toBe(lineBefore);
      expect(r.p.state.phase).toBe("done");
      expect(r.ends).toEqual(["skipped"]);
      expect(r.p.needsFrames).toBe(false);
      r.p.skip();
      r.p.advance();
      r.wait(5000);
      expect(r.ends).toEqual(["skipped"]);
      expect(r.p.frame.white).toBe(0);
      expect(r.p.frame.stills.every((s) => s.alpha === 0)).toBe(true);
    });
  }

  it("skip is never ignored by the guard", async () => {
    const r = await rig();
    r.p.skip();
    expect(r.ends).toEqual(["skipped"]);
  });
});

describe("AC 8: pictures never hold the line or the timeline", () => {
  it("with no still ready at all, the five lines still run by time", async () => {
    const r = await rig();
    r.until(() => r.p.state.phase === "done");
    expect(r.ends).toEqual(["played"]);
    expect(r.p.state.stillShown).toBe(false);
  });

  it("a still that is ready fades in; the state says a still is shown", async () => {
    const r = await rig();
    r.p.stillReady(1);
    r.wait(700);
    expect(r.p.state.stillShown).toBe(true);
    const f = r.p.frame.stills.find((s) => s.beat === 1);
    expect(f?.alpha).toBe(1);
  });

  it("a still that lands late fades in over about 0.3 s, also while paused", async () => {
    const r = await rig();
    r.p.togglePause();
    r.p.stillReady(1);
    r.wait(100);
    const mid = r.p.frame.stills.find((s) => s.beat === 1)?.alpha ?? 0;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    r.wait(300);
    expect(r.p.frame.stills.find((s) => s.beat === 1)?.alpha).toBe(1);
  });

  it("a still that is ready only after its beat is never shown", async () => {
    const r = await rig();
    r.p.stillReady(2);
    toBeat(r, 3);
    r.p.stillReady(1);
    r.p.stillReady(2);
    r.wait(1000);
    expect(r.p.frame.stills.filter((s) => s.alpha > 0).map((s) => s.beat)).not.toContain(1);
    expect(r.p.frame.stills.filter((s) => s.alpha > 0).map((s) => s.beat)).not.toContain(2);
  });

  it("at most two stills are drawn at any moment and every value stays in range", async () => {
    const r = await rig();
    for (const n of BEATS) r.p.stillReady(n);
    r.until(() => r.p.state.phase === "done");
    for (const f of r.frames) {
      expect(f.stills.length).toBeLessThanOrEqual(2);
      expect(f.white).toBeGreaterThanOrEqual(0);
      expect(f.white).toBeLessThanOrEqual(1);
      for (const s of f.stills) {
        expect(s.alpha).toBeGreaterThanOrEqual(0);
        expect(s.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it("a still that is ready follows the transition: only the new one is left at its end", async () => {
    const r = await rig();
    for (const n of BEATS) r.p.stillReady(n);
    r.wait(700);
    r.pastGuard();
    r.p.advance();
    toBeat(r, 2);
    const live = r.p.frame.stills.filter((s) => s.alpha > 0);
    expect(live.map((s) => s.beat)).toEqual([2]);
    expect(live[0]?.alpha).toBe(1);
  });
});

describe("AC 7: reduced motion", () => {
  it("the motion reference is always at rest (t = Infinity), also after taps", async () => {
    const r = await rig({ motion: false });
    const rest = (): number[] => {
      const m = r.p.frame.motion as { from: { t: number }; to: { t: number } };
      return [m.from.t, m.to.t];
    };
    expect(rest()).toEqual([Infinity, Infinity]);
    r.pastGuard();
    r.p.advance();
    expect(rest()).toEqual([Infinity, Infinity]);
  });

  it("has no Pause, no timer and no motion; the line waits for the player", async () => {
    const r = await rig({ motion: false });
    expect(r.p.state.canPause).toBe(false);
    r.wait(120_000);
    expect(r.p.state).toMatchObject({ phase: "beat", beat: 1, paused: false });
    expect(r.p.needsFrames).toBe(false);
    r.p.togglePause();
    expect(r.p.state.paused).toBe(false);
  });

  it("a tap goes on at once, line and picture together, no white anywhere", async () => {
    const r = await rig({ motion: false });
    r.p.stillReady(1);
    r.p.stillReady(2);
    r.p.stillReady(3);
    r.pastGuard();
    r.p.advance();
    expect(r.p.state).toMatchObject({
      phase: "beat",
      beat: 2,
      line: LINES_TEXT[1],
      lineVisible: true,
    });
    r.pastGuard();
    r.p.advance();
    expect(r.p.state).toMatchObject({
      phase: "beat",
      beat: 3,
      line: LINES_TEXT[2],
      lineVisible: true,
    });
    expect(r.frames.every((f) => f.white === 0)).toBe(true);
    expect(r.p.frame.white).toBe(0);
  });

  it("the guard stays: a tap right after a new line is ignored", async () => {
    const r = await rig({ motion: false });
    r.pastGuard();
    r.p.advance();
    r.p.advance();
    expect(r.p.state.beat).toBe(2);
    r.wait(GUARD_MS + 10);
    r.p.advance(true);
    expect(r.p.state.beat).toBe(2);
  });

  it("interrupt does nothing, skip and the last tap still end it", async () => {
    const r = await rig({ motion: false });
    const before = JSON.stringify(r.p.state);
    r.p.interrupt();
    expect(JSON.stringify(r.p.state)).toBe(before);
    for (const n of [1, 2, 3, 4] as Beat[]) {
      expect(r.p.state.beat).toBe(n);
      r.pastGuard();
      r.p.advance();
    }
    r.pastGuard();
    r.p.advance();
    // a 0 ms fade: done and onEnd in the same call, no frame needed
    expect(r.p.state.phase).toBe("done");
    expect(r.ends).toEqual(["played"]);
  });

  it("skip works", async () => {
    const r = await rig({ motion: false });
    r.p.skip();
    expect(r.ends).toEqual(["skipped"]);
  });
});
