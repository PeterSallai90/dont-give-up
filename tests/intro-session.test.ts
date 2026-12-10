import { describe, expect, it } from "vitest";
import { LINES_TEXT, mod, READING, type IntroState } from "./helpers/intro-api";
import { flush } from "./helpers/story-view-rig";

// Issue #19 AC 4, 5, 8, 11, 12 on the session that wires player, stills, backdrops, clock and view.
// ASSUMPTION (the plan shows only "{...}"): startIntro({ lines, lang, motion, startPaused, now,
// pictures, clock, onChange }) with the ports of the plan; skip and taps reach the player through the
// view, so these tests drive the timeline with the clock only. Expected to fail until
// src/game/intro-session.ts exists.

interface Session {
  readonly done: Promise<void>;
  interrupt(): void;
  destroy(): void;
}
type Call = string;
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
} {
  const calls: Call[] = [];
  const backdropOpts: Record<string, unknown>[] = [];
  const loaded: unknown[] = [];
  const releasedArts: unknown[] = [];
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
  });

  it("at the end the pictures are ended once, every loaded still is released and the clock stops", async () => {
    const p = ports();
    const s = await start(p);
    await p.run(FULL);
    await s.done;
    expect(p.calls.filter((c) => c === "end")).toHaveLength(1);
    expect(p.releasedArts.length).toBe(p.loaded.length);
    expect(p.running()).toBe(false);
    expect(p.states[p.states.length - 1]?.phase).toBe("done");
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

  it("started paused: the clock does not start", async () => {
    const p = ports();
    await start(p, { startPaused: true });
    await p.run(2000);
    expect(p.running()).toBe(false);
    expect(p.states[p.states.length - 1]).toMatchObject({ beat: 1, paused: true });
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
    const s = await start(p);
    await p.run(FULL);
    await s.done;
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
