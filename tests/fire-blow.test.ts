import { describe, expect, it } from "vitest";
import { createBlow, type Blow } from "../src/minigames/fire/blow";
import { createFlame } from "../src/minigames/fire/flame";
import { seeded } from "../src/minigames/round/random";
import { MODES } from "./helpers/fire-bots";

/** Steps n ticks and returns what each of them was. */
const run = (b: Blow, n: number): boolean[] => Array.from({ length: n }, () => b.step());
const all = (xs: boolean[], v: boolean): boolean => xs.every((x) => x === v);

/** A press of n ticks. */
function press(b: Blow, n: number): boolean[] {
  b.press();
  const out = run(b, n);
  b.release();
  return out;
}

/** A blow in the tap way, blowing. */
function tapOn(): Blow {
  const b = createBlow();
  press(b, 5);
  run(b, 40);
  return b;
}
/** A blow in the hold way (one long press), then rested long enough. */
function holdWay(): Blow {
  const b = createBlow();
  press(b, 60);
  run(b, 120);
  return b;
}

/** Expects the press that is made now to start blowing after exactly `delay` ticks. */
function startsAfter(b: Blow, delay: number): void {
  b.press();
  const ticks = run(b, delay + 1);
  expect(all(ticks.slice(0, delay), false), "no blowing before tick " + delay).toBe(true);
  expect(ticks[delay], "blowing at tick " + delay).toBe(true);
}

describe("#21: nothing blows without a press", () => {
  it("no way is chosen and Mira rests", () => {
    const b = createBlow();
    expect(all(run(b, 400), false)).toBe(true);
    expect(b.way).toBeUndefined();
    expect(b.breath).toBe("rest");
  });
  it("a start takes effect 0.15 s after the press, and she draws breath until then", () => {
    const b = createBlow();
    b.press();
    expect(b.breath).toBe("draw");
    expect(all(run(b, 8), false)).toBe(true);
    expect(b.breath).toBe("draw");
    expect(b.step()).toBe(false);
    expect(b.breath).toBe("blow");
    expect(b.step()).toBe(true);
  });
});

describe("#21 AC 24: the first press chooses the way, boundary at 0.5 s", () => {
  it("released after 29 ticks: the tap way, blowing stays on", () => {
    const b = createBlow();
    press(b, 29);
    expect(b.way).toBe("tap");
    expect(all(run(b, 300), true)).toBe(true);
    expect(b.breath).toBe("blow");
  });
  it("still down at 30 ticks: the hold way, resting after the release", () => {
    const b = createBlow();
    press(b, 30);
    expect(b.way).toBe("hold");
    expect(all(run(b, 100), false)).toBe(true);
  });
  it("the choice is not made before 30 ticks and is made while the press is still down", () => {
    const b = createBlow();
    b.press();
    run(b, 29);
    expect(b.way).toBeUndefined();
    run(b, 2);
    expect(b.way).toBe("hold");
  });
  it("a tap released before she has started still starts her", () => {
    const b = createBlow();
    press(b, 1);
    const ticks = run(b, 20);
    expect(ticks.indexOf(true)).toBe(8);
    expect(all(ticks.slice(8), true)).toBe(true);
  });
  it("a zero-length press (screen reader, switch) chooses the tap way", () => {
    const b = createBlow();
    press(b, 0);
    expect(b.way).toBe("tap");
    expect(run(b, 20)[19]).toBe(true);
  });
  it("the way holds for the round: in the tap way a long later press changes nothing", () => {
    const b = tapOn();
    expect(all(press(b, 100), false)).toBe(true);
    expect(all(run(b, 100), false)).toBe(true);
    expect(b.way).toBe("tap");
  });
  it("in the hold way a short later press does not switch blowing on", () => {
    const b = holdWay();
    press(b, 15);
    expect(all(run(b, 100), false)).toBe(true);
    expect(b.way).toBe("hold");
  });
  it("a first press that a pause releases before 0.5 s chooses nothing; the next one chooses", () => {
    const b = createBlow();
    b.press();
    run(b, 29);
    b.pause();
    b.release();
    expect(b.way).toBeUndefined();
    expect(all(run(b, 100), false)).toBe(true);
    press(b, 40);
    expect(b.way).toBe("hold");
    expect(all(run(b, 10), false)).toBe(true);
  });
});

describe("#21 AC 25: the tap way, stopping and catching her breath", () => {
  it("a press stops at once, also with its own tick", () => {
    const b = tapOn();
    b.press();
    expect(b.breath).toBe("catch");
    expect(b.step()).toBe(false);
  });
  it("only the press counts: its release and length change nothing", () => {
    const b = tapOn();
    expect(all(press(b, 200), false)).toBe(true);
  });
  it("a press during the drawn breath is a stop", () => {
    const b = createBlow();
    press(b, 2);
    b.press();
    b.release();
    expect(all(run(b, 60), false)).toBe(true);
  });
  it("a press 71 ticks after the stop does nothing and is not kept", () => {
    const b = tapOn();
    press(b, 5);
    run(b, 66);
    expect(b.breath).toBe("catch");
    b.press();
    b.release();
    expect(all(run(b, 200), false)).toBe(true);
  });
  it("a press 72 ticks after the stop starts, after the usual 9 ticks", () => {
    const b = tapOn();
    press(b, 5);
    run(b, 67);
    expect(b.breath).toBe("rest");
    startsAfter(b, 9);
  });
  it("an ignored press does not make the wait longer", () => {
    const b = tapOn();
    press(b, 5);
    run(b, 30);
    press(b, 5);
    run(b, 32);
    startsAfter(b, 9);
  });
  it("the catching mark shows from the stop for exactly 72 ticks", () => {
    const b = tapOn();
    b.press();
    for (let i = 0; i < 72; i++) {
      expect(b.breath, "tick " + i).toBe("catch");
      b.step();
    }
    expect(b.breath).toBe("rest");
  });
  it("stopping is never refused", () => {
    const b = createBlow();
    for (let i = 0; i < 4; i++) {
      press(b, 2);
      run(b, 90);
      expect(b.breath).toBe("blow");
      press(b, 2);
      expect(all(run(b, 90), false)).toBe(true);
    }
  });
});

describe("#21 AC 26: the hold way", () => {
  it("blows while down from 9 ticks on and stops with the release", () => {
    const b = holdWay();
    const ticks = press(b, 100);
    expect(all(ticks.slice(0, 9), false)).toBe(true);
    expect(all(ticks.slice(9), true)).toBe(true);
    expect(b.step()).toBe(false);
  });
  /** Two short presses in a run, then `gap` ticks of rest. */
  function twoShort(gap: number): Blow {
    const b = holdWay();
    press(b, 10);
    run(b, 20);
    press(b, 10);
    run(b, gap);
    return b;
  }
  it("the third press of a run takes effect at 0.5 s, not before", () => {
    startsAfter(twoShort(20), 30);
  });
  it("also 71 ticks after the second release", () => {
    startsAfter(twoShort(71), 30);
  });
  it("a press at exactly 1.2 s is after the rest: 0.15 s", () => {
    startsAfter(twoShort(72), 9);
  });
  it("29 ticks is still a short press of a run", () => {
    const b = holdWay();
    press(b, 29);
    run(b, 20);
    press(b, 29);
    run(b, 20);
    startsAfter(b, 30);
  });
  it("a press of 30 ticks ends the run", () => {
    const b = twoShort(20);
    press(b, 30);
    run(b, 20);
    startsAfter(b, 9);
  });
  it("one short press is not a run", () => {
    const b = holdWay();
    press(b, 10);
    run(b, 20);
    startsAfter(b, 9);
  });
  it("short presses 72 ticks apart never build a run", () => {
    const b = holdWay();
    for (let i = 0; i < 5; i++) {
      press(b, 10);
      run(b, 72);
    }
    startsAfter(b, 9);
  });
  it("the catching mark shows from the waiting press until blowing starts", () => {
    const b = twoShort(20);
    b.press();
    expect(b.breath).toBe("catch");
    run(b, 29);
    expect(b.breath).toBe("catch");
    run(b, 2);
    expect(b.breath).toBe("blow");
  });
  it("or until the release, if that comes first; she never blows for that press", () => {
    const b = twoShort(20);
    expect(all(press(b, 20), false)).toBe(true);
    expect(b.breath).toBe("rest");
    expect(all(run(b, 60), false)).toBe(true);
  });
  it("an ordinary press shows the drawn breath, not the catching mark", () => {
    const b = holdWay();
    b.press();
    expect(b.breath).toBe("draw");
  });
});

describe("#21 AC 3 and 27: a pause", () => {
  it("switches the tap way off and leaves no breath wait; the next press is a normal start", () => {
    const b = tapOn();
    b.pause();
    expect(all(run(b, 60), false)).toBe(true);
    expect(b.breath).toBe("rest");
    expect(b.way).toBe("tap");
    startsAfter(b, 9);
  });
  it("clears a breath wait that was running", () => {
    const b = tapOn();
    press(b, 5);
    run(b, 10);
    b.pause();
    expect(b.breath).toBe("rest");
    startsAfter(b, 9);
  });
  it("releases a held press in the hold way", () => {
    const b = holdWay();
    b.press();
    run(b, 40);
    b.pause();
    expect(all(run(b, 40), false)).toBe(true);
    b.release();
    expect(all(run(b, 40), false)).toBe(true);
    expect(b.way).toBe("hold");
  });
  it("ends a run in the hold way", () => {
    const b = holdWay();
    press(b, 10);
    run(b, 20);
    press(b, 10);
    b.pause();
    run(b, 10);
    startsAfter(b, 9);
  });
});

describe("#21 AC 26: without a press within 1.2 s after two short ones, holding is unchanged", () => {
  /**
   * Long presses with lifts of 0.1 to 0.4 s, and now and then one short press with 1.2 s or more of
   * rest before the next but one.
   */
  function script(seed: number): { at: number; length: number }[] {
    const u = seeded(seed);
    const int = (from: number, to: number): number => from + Math.floor(u() * (to - from + 1));
    const out = [{ at: int(0, 30), length: int(30, 200) }];
    let end = (out[0]?.at ?? 0) + (out[0]?.length ?? 0);
    let short = false;
    while (end < 1500) {
      const nextShort: boolean = !short && u() < 0.3;
      const gap = short && u() < 0.5 ? int(72, 100) : int(6, 24);
      const length = nextShort ? int(1, 29) : int(30, 200);
      out.push({ at: end + gap, length });
      end += gap + length;
      short = nextShort;
    }
    return out;
  }

  it("the flame is step for step that of 'blowing while down for 9 ticks or more'", () => {
    for (const mode of MODES) {
      for (let seed = 1; seed <= 40; seed++) {
        const blow = createBlow();
        const a = createFlame(mode, seed);
        const b = createFlame(mode, seed);
        const presses = script(seed);
        let i = 0;
        let downSince: number | undefined;
        let upAt = -1;
        for (let t = 0; t < 1500; t++) {
          if (t === upAt) {
            blow.release();
            downSince = undefined;
          }
          const p = presses[i];
          if (p && p.at === t) {
            blow.press();
            downSince = t;
            upAt = t + p.length;
            i++;
          }
          a.step(blow.step());
          b.step(downSince !== undefined && t - downSince >= 9);
          if (a.strength !== b.strength) {
            expect.fail(`${mode} seed ${seed} tick ${t}: ${a.strength} and ${b.strength}`);
          }
        }
        expect(a.inBand).toBe(b.inBand);
      }
    }
  });
});
