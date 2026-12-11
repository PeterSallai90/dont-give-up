import { describe, expect, it, vi } from "vitest";
import { LINES_TEXT, mod, READING, type IntroState } from "./helpers/intro-api";
import { flush } from "./helpers/story-view-rig";

// Issue #19 AC 4, 5, 8, 11, 12 on the session that wires player, stills, backdrops, clock and
// view.
// ASSUMPTION (the plan shows only "{...}"): startIntro({ lines, lang, motion, startPaused, now,
// pictures, clock, onChange }) with the ports of the plan; skip and taps reach the player through
// the view, so these tests drive the timeline with the clock only.

interface Session {
  readonly done: Promise<void>;
  interrupt(): void;
  destroy(): void;
  advance(repeat?: boolean): void;
  togglePause(): void;
  skip(): void;
}
type Call = string;
/** What the session hands over at the end (addendum 2, section 4). */
interface Handover {
  pictures: Promise<unknown>;
  art: unknown;
  load: Promise<unknown> | undefined;
  alpha: number;
}
function ports(opts: { loadStill?: (b: number) => Promise<unknown>; drawThrows?: boolean } = {}): {
  calls: Call[];
  backdropOpts: Record<string, unknown>[];
  pictures: Record<string, unknown>;
  clock: { start(f: (dt: number) => void): void; stop(): void };
  run(ms: number): Promise<void>;
  running(): boolean;
  starts(): number;
  t: { now: number };
  states: IntroState[];
  loaded: unknown[];
  releasedArts: unknown[];
  handovers: Handover[];
} {
  const calls: Call[] = [];
  const backdropOpts: Record<string, unknown>[] = [];
  const loaded: unknown[] = [];
  const releasedArts: unknown[] = [];
  const handovers: Handover[] = [];
  let tick: ((dt: number) => void) | undefined;
  let starts = 0;
  const t = { now: 1000 };
  const states: IntroState[] = [];
  const pictures = {
    backdrop: (id: string, o?: Record<string, unknown>) => {
      calls.push(`backdrop:${id}`);
      backdropOpts.push(o ?? {});
      return Promise.resolve();
    },
    preload: (id: string) => {
      calls.push(`preload:${id}`);
      return Promise.resolve();
    },
    loadStill: (b: number) => {
      calls.push(`loadStill:${b}`);
      if (opts.loadStill) return opts.loadStill(b);
      const a = { still: b };
      loaded.push(a);
      return Promise.resolve(a);
    },
    releaseStill: (a: unknown) => releasedArts.push(a),
    draw: () => {
      calls.push("draw");
      if (opts.drawThrows) throw new Error("draw failed");
    },
    settle: () => calls.push("settle"),
    end: () => calls.push("end"),
  };
  return {
    calls,
    backdropOpts,
    pictures,
    clock: {
      start: (f) => {
        starts++;
        tick = f;
      },
      stop: () => {
        tick = undefined;
      },
    },
    async run(ms) {
      for (let left = ms; left > 0; left -= 16) {
        if (!tick) {
          t.now += 16;
          continue;
        }
        t.now += 16;
        tick(16);
        await flush();
      }
      await flush();
    },
    running: () => tick !== undefined,
    starts: () => starts,
    t,
    states,
    loaded,
    releasedArts,
    handovers,
  };
}
async function start(
  p: ReturnType<typeof ports>,
  extra: Record<string, unknown> = {},
  pictures?: Promise<unknown>,
): Promise<Session> {
  const { startIntro } = await mod<{ startIntro(deps: unknown): Session }>(
    "src/game/intro-session.ts",
    ["startIntro"],
  );
  return startIntro({
    lines: LINES_TEXT,
    lang: "en",
    motion: true,
    startPaused: false,
    now: () => p.t.now,
    pictures: pictures ?? Promise.resolve(p.pictures),
    clock: p.clock,
    onChange: (s: IntroState) => p.states.push(s),
    handOver: (h: Handover) => p.handovers.push(h),
    ...extra,
  });
}
const FULL = READING.en.reduce((a, b) => a + b, 0) + 3400 + 1000;

describe("AC 8 and AC 12: what is requested and when", () => {
  it("wood_road first, then still 1 and still 2 one after the other; still 3 only when beat 2 starts", async () => {
    const p = ports();
    await start(p);
    await p.run(100);
    const first = p.calls.filter((c) => c !== "draw");
    expect(first.slice(0, 3)).toEqual(["backdrop:wood_road", "loadStill:1", "loadStill:2"]);
    expect(p.calls).not.toContain("loadStill:3");
    await p.run(8600);
    expect(p.calls).toContain("loadStill:3");
    expect(p.calls).not.toContain("loadStill:5");
  });

  it("cart_camp is preloaded by the start of beat 4, not at the start", async () => {
    const p = ports();
    await start(p);
    await p.run(500);
    expect(p.calls).not.toContain("preload:cart_camp");
    await p.run(8000 + 8000 + 7000 + 3000);
    expect(p.states.some((s) => s.beat === 4)).toBe(true);
    expect(p.calls).toContain("preload:cart_camp");
  });

  it("the move to beat 5 shows cart_camp with an 800 ms fade that may start flat", async () => {
    const p = ports();
    await start(p);
    await p.run(FULL);
    const i = p.calls.lastIndexOf("backdrop:cart_camp");
    expect(i).toBeGreaterThan(-1);
    const o =
      p.backdropOpts[
        p.calls.filter((c) => c.startsWith("backdrop:")).lastIndexOf("backdrop:cart_camp")
      ];
    expect(o).toMatchObject({ fadeMs: 800, flatIfLate: true });
    // on a full play cart_camp is shown once, not requested again at the end
    expect(p.calls.filter((c) => c === "backdrop:cart_camp")).toHaveLength(1);
  });

  it("at the end picture 5 and the pictures are handed over once, before done; stills 1 to 4 are released", async () => {
    const p = ports();
    const s = await start(p);
    let handedBeforeDone = -1;
    void s.done.then(() => (handedBeforeDone = p.handovers.length));
    await p.run(FULL);
    await s.done;
    expect(p.handovers).toHaveLength(1);
    expect(handedBeforeDone).toBe(1);
    const h = p.handovers[0] as Handover;
    const five = p.loaded.find((a) => (a as { still: number }).still === 5);
    expect(five).toBeDefined();
    expect(h.art).toBe(five);
    expect(h.alpha).toBe(1);
    expect(p.releasedArts).toHaveLength(p.loaded.length - 1);
    expect(p.releasedArts).not.toContain(five);
    // the owner of picture 5 ends the pictures: the session does not
    expect(p.calls.filter((c) => c === "end")).toHaveLength(0);
    expect(p.running()).toBe(false);
    expect(p.states[p.states.length - 1]?.phase).toBe("done");
    expect(await Promise.race([h.pictures, Promise.reject(new Error("x"))])).toBe(p.pictures);
  });

  it("a full play with still 5 landing late hands over its running load, never a second one", async () => {
    let land: (a: unknown) => void = () => undefined;
    const p = ports({
      loadStill: (b) =>
        b === 5 ? new Promise((resolve) => (land = resolve)) : Promise.resolve({ still: b }),
    });
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    expect(p.calls.filter((c) => c === "loadStill:5")).toHaveLength(1);
    const h = p.handovers[0] as Handover;
    expect(h.art).toBeUndefined();
    expect(h.load).toBeDefined();
    const art = { still: 5 };
    land(art);
    expect(await h.load).toBe(art);
    await flush();
    // the queue never releases it: the new owner does
    expect(p.releasedArts).not.toContain(art);
    expect(p.calls.filter((c) => c === "loadStill:5")).toHaveLength(1);
  });

  it("alpha is the alpha last drawn when a late still 5 is fading in at the end", async () => {
    let land: (a: unknown) => void = () => undefined;
    const p = ports({
      loadStill: (b) =>
        b === 5 ? new Promise((resolve) => (land = resolve)) : Promise.resolve({ still: b }),
    });
    const alphas: number[] = [];
    const draw = p.pictures["draw"] as (f: { stills: { beat: number; alpha: number }[] }) => void;
    p.pictures["draw"] = (f: { stills: { beat: number; alpha: number }[] }) => {
      draw(f);
      const a = f.stills.find((x) => x.beat === 5)?.alpha;
      if (a !== undefined) alphas.push(a);
    };
    const s = await start(p);
    await p.run(FULL - 9000 + 500);
    expect(p.states[p.states.length - 1]).toMatchObject({ beat: 5, phase: "beat" });
    land({ still: 5 });
    await p.run(100);
    s.advance();
    await p.run(500);
    await s.done;
    const h = p.handovers[0] as Handover;
    expect(h.alpha).toBeCloseTo(alphas[alphas.length - 1] as number, 5);
  });
});

describe("AC 4: interruptions and destroy", () => {
  it("interrupt stops the clock and nothing runs while it is stopped", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(1000);
    s.interrupt();
    await flush();
    expect(p.running()).toBe(false);
    expect(p.states[p.states.length - 1]?.paused).toBe(true);
    const n = p.states.length;
    await p.run(60_000);
    expect(p.states.length).toBe(n);
  });

  it("started paused: no reading time runs", async () => {
    const p = ports();
    await start(p, { startPaused: true });
    // still 1 fades in also while paused, so the clock may run briefly; it must then stop
    await p.run(2000);
    await p.run(2000);
    expect(p.running()).toBe(false);
    expect(p.states[p.states.length - 1]).toMatchObject({ beat: 1, paused: true, phase: "beat" });
  });

  it("the buttons are there from the first frame: onChange fires inside startIntro", async () => {
    const p = ports();
    await start(p);
    expect(p.states.length).toBeGreaterThan(0);
    expect(p.states[0]).toMatchObject({ beat: 1, line: LINES_TEXT[0], lineVisible: true });
  });

  it("destroy leaves no clock, no still and no further drawing, and settles done", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(1500);
    s.destroy();
    await flush();
    expect(p.running()).toBe(false);
    expect(p.releasedArts.length).toBe(p.loaded.length);
    const draws = p.calls.filter((c) => c === "draw").length;
    await p.run(5000);
    expect(p.calls.filter((c) => c === "draw").length).toBe(draws);
    await s.done;
  });
});

describe("AC 5 and AC 11: skip through the session", () => {
  const moments: [string, (p: ReturnType<typeof ports>, s: Session) => Promise<void>][] = [
    ["on a beat", async (p) => p.run(3000)],
    [
      "in a transition",
      async (p, s) => {
        await p.run(500);
        s.advance();
        await p.run(100);
      },
    ],
    [
      "while paused",
      async (p, s) => {
        await p.run(500);
        s.togglePause();
        await p.run(500);
      },
    ],
  ];
  for (const [name, setup] of moments) {
    it(`skip ${name}: done settles, cart_camp is cut in flat-safe, stills released, handed over once, clock stopped`, async () => {
      const p = ports();
      const s = await start(p);
      await setup(p, s);
      const lineBefore = p.states[p.states.length - 1]?.line;
      s.skip();
      await flush();
      await s.done;
      const opts = p.backdropOpts.filter(
        (_, i) => p.calls.filter((c) => c.startsWith("backdrop:"))[i] === "backdrop:cart_camp",
      );
      expect(opts[opts.length - 1]).toMatchObject({ fadeMs: 0, flatIfLate: true });
      expect(p.calls).toContain("settle");
      // The pictures go to the owner of picture 5 (addendum 2): the session does not end them.
      expect(p.calls.filter((c) => c === "end")).toHaveLength(0);
      expect(p.handovers).toHaveLength(1);
      expect(p.handovers[0]).toMatchObject({ alpha: 1, art: undefined, load: undefined });
      expect(p.handovers[0]?.pictures).toBeInstanceOf(Promise);
      expect(p.releasedArts.length).toBe(p.loaded.length);
      expect(p.running()).toBe(false);
      expect(p.states[p.states.length - 1]?.phase).toBe("done");
      expect(p.states[p.states.length - 1]?.line).toBe(lineBefore);
    });
  }

  it("advance, togglePause and skip reach the player: a tap moves a beat, Pause stops time", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(400);
    s.advance();
    await p.run(1500);
    expect(p.states[p.states.length - 1]).toMatchObject({ beat: 2, phase: "beat" });
    s.togglePause();
    await p.run(30_000);
    expect(p.states[p.states.length - 1]).toMatchObject({ beat: 2, paused: true });
  });
});

describe("AC 8 and AC 11: a failure of any picture part never stops the story", () => {
  it("Pixi never loads: the five lines still run by time", async () => {
    const p = ports();
    const s = await start(p, {}, new Promise(() => undefined));
    await p.run(FULL);
    await s.done;
    const lines: string[] = [];
    for (const st of p.states) if (lines[lines.length - 1] !== st.line) lines.push(st.line);
    expect(lines).toEqual(LINES_TEXT);
  });

  it("Pixi fails to load: the intro runs on", async () => {
    const p = ports();
    const failing = Promise.reject(new Error("no pixi"));
    failing.catch(() => undefined);
    const s = await start(p, {}, failing);
    await p.run(FULL);
    await s.done;
    expect(p.states[p.states.length - 1]?.phase).toBe("done");
  });

  it("all five stills fail: the five lines come in order and the intro ends", async () => {
    const p = ports({ loadStill: () => Promise.reject(new Error("decode")) });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    const lines: string[] = [];
    for (const st of p.states) if (lines[lines.length - 1] !== st.line) lines.push(st.line);
    expect(lines).toEqual(LINES_TEXT);
  });

  it("a still that never lands costs only that picture, not the timeline", async () => {
    const p = ports({ loadStill: () => new Promise(() => undefined) });
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    expect(p.states[p.states.length - 1]?.phase).toBe("done");
  });

  it("a throwing draw does not stop the intro", async () => {
    const p = ports({ drawThrows: true });
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    expect(p.states[p.states.length - 1]?.phase).toBe("done");
  });
});

describe("AC 8 and AC 11: no still leaks when the intro ends before the pictures arrive", () => {
  for (const how of ["skip", "destroy"] as const) {
    it(`${how} at beat 2 before Pixi: every still that was loaded is released exactly once`, async () => {
      const p = ports();
      let arrive: (v: unknown) => void = () => undefined;
      const late = new Promise<unknown>((resolve) => {
        arrive = resolve;
      });
      const s = await start(p, {}, late);
      await p.run(8700);
      expect(p.states[p.states.length - 1]).toMatchObject({ beat: 2 });
      s[how]();
      await p.run(100);
      arrive(p.pictures);
      await p.run(500);
      await flush();
      // Not loading at all after the end is also fine: then nothing was loaded.
      for (const art of p.loaded) {
        expect(p.releasedArts.filter((a) => a === art)).toHaveLength(1);
      }
      expect(p.releasedArts).toHaveLength(p.loaded.length);
    });
  }
});

describe("addendum 2: the hand-over of picture 5 and the pictures", () => {
  it("skip before Pixi: the late pictures are handed over and the session never ends them", async () => {
    const p = ports();
    let arrive: (v: unknown) => void = () => undefined;
    const late = new Promise<unknown>((resolve) => {
      arrive = resolve;
    });
    const s = await start(p, {}, late);
    await p.run(1500);
    s.skip();
    await p.run(100);
    expect(p.handovers).toHaveLength(1);
    expect(p.handovers[0]?.pictures).toBe(late);
    arrive(p.pictures);
    await p.run(500);
    expect(p.calls.filter((c) => c === "end")).toHaveLength(0);
    expect(p.loaded).toEqual([]);
  });

  it("destroy: no hand-over, and pictures that come later are ended once as before", async () => {
    const p = ports();
    let arrive: (v: unknown) => void = () => undefined;
    const late = new Promise<unknown>((resolve) => {
      arrive = resolve;
    });
    const s = await start(p, {}, late);
    await p.run(1500);
    s.destroy();
    arrive(p.pictures);
    await p.run(300);
    expect(p.handovers).toEqual([]);
    expect(p.calls.filter((c) => c === "end")).toHaveLength(1);
  });

  it("destroy with the pictures there: no hand-over, art released, ended once", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(12_000);
    s.destroy();
    await flush();
    expect(p.handovers).toEqual([]);
    expect(p.releasedArts).toHaveLength(p.loaded.length);
    expect(p.calls.filter((c) => c === "end")).toHaveLength(1);
  });

  for (const how of ["played", "skipped"] as const) {
    it(`${how}: a hand-over that throws releases the art, ends the pictures, and done settles`, async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const p = ports();
      const s = await start(p, {
        handOver: () => {
          throw new Error("hand-over failed");
        },
      });
      if (how === "played") await p.run(FULL);
      else {
        await p.run(40_000);
        s.skip();
      }
      await flush();
      await s.done;
      expect(p.releasedArts).toHaveLength(p.loaded.length);
      expect(p.calls.filter((c) => c === "end")).toHaveLength(1);
      warn.mockRestore();
    });
  }

  it("nothing is handed over twice: skip after the end does nothing", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    s.skip();
    s.destroy();
    await flush();
    expect(p.handovers).toHaveLength(1);
    expect(p.calls.filter((c) => c === "end")).toHaveLength(0);
  });
});
