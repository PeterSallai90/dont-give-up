/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { startIntro } from "../src/game/intro-session";
import { flush } from "./helpers/story-view-rig";
import { READING } from "./helpers/intro-api";

// #19 review round 2, finding B2 (and the rule behind it): every picture call may throw. done must
// always settle, destroy() must never throw, and still 1 is requested whatever backdrop() does.

type Method = "end" | "settle" | "backdrop" | "releaseStill" | "preload";
const METHODS: Method[] = ["end", "settle", "backdrop", "releaseStill", "preload"];
const FULL = READING.en.reduce((a, b) => a + b, 0) + 3400 + 1000;

function rig(throwing: Method[]): Rig {
  const calls: string[] = [];
  const loaded: unknown[] = [];
  const attempted: unknown[] = [];
  const states: { phase: string }[] = [];
  let tick: ((dt: number) => void) | undefined;
  let now = 1000;
  const boom = (m: Method): void => {
    if (throwing.includes(m)) throw new Error(m + " failed");
  };
  const pictures = {
    backdrop: (id: string) => {
      calls.push("backdrop:" + id);
      boom("backdrop");
      return Promise.resolve();
    },
    preload: (id: string) => {
      calls.push("preload:" + id);
      boom("preload");
      return Promise.resolve();
    },
    loadStill: (b: number) => {
      calls.push("loadStill:" + String(b));
      const art = { still: b };
      loaded.push(art);
      return Promise.resolve(art);
    },
    releaseStill: (art: unknown) => {
      attempted.push(art);
      boom("releaseStill");
    },
    draw: () => undefined,
    settle: () => {
      calls.push("settle");
      boom("settle");
    },
    end: () => {
      calls.push("end");
      boom("end");
    },
  };
  const deps = {
    lines: ["a", "b", "c", "d", "e"],
    lang: "en",
    motion: true,
    startPaused: false,
    now: () => now,
    pictures: Promise.resolve(pictures as any),
    clock: {
      start: (f: (dt: number) => void) => (tick = f),
      stop: () => (tick = undefined),
    },
    onChange: (s: { phase: string }) => states.push(s),
    // addendum 2: the owner of picture 5 takes it and the pictures over at the end
    handOver: () => calls.push("handOver"),
  };
  const session = startIntro<unknown>(deps as never);
  async function run(ms: number): Promise<void> {
    for (let left = ms; left > 0; left -= 50) {
      now += 50;
      tick?.(50);
      await flush();
    }
    await flush();
  }
  return { session, calls, loaded, attempted, states, run };
}

interface Rig {
  session: ReturnType<typeof startIntro<unknown>>;
  calls: string[];
  loaded: unknown[];
  attempted: unknown[];
  states: { phase: string }[];
  run(ms: number): Promise<void>;
}

async function settles(p: Promise<void>): Promise<boolean> {
  return await Promise.race([p.then(() => true), flush().then(() => false)]);
}

describe("B2: done settles and nothing throws, whichever picture call throws", () => {
  for (const m of METHODS) {
    it(m + " throws: a full play ends, done settles, the intro reaches done", async () => {
      const r = rig([m]);
      await r.run(FULL);
      expect(await settles(r.session.done)).toBe(true);
      expect(r.states.at(-1)?.phase).toBe("done");
    });

    it(m + " throws: skip() does not throw and done settles", async () => {
      const r = rig([m]);
      await r.run(2000);
      expect(() => r.session.skip()).not.toThrow();
      expect(await settles(r.session.done)).toBe(true);
    });

    it(m + " throws: destroy() does not throw and done settles", async () => {
      const r = rig([m]);
      await r.run(2000);
      expect(() => r.session.destroy()).not.toThrow();
      expect(await settles(r.session.done)).toBe(true);
    });

    it(m + " throws: destroy() right away does not throw and done settles", async () => {
      const r = rig([m]);
      await flush();
      expect(() => r.session.destroy()).not.toThrow();
      expect(await settles(r.session.done)).toBe(true);
    });
  }

  it("settle throws: interrupt() does not throw and the intro can go on", async () => {
    const r = rig(["settle"]);
    await r.run(1000);
    expect(() => r.session.interrupt()).not.toThrow();
  });

  it("end throws: the pictures were still asked to end once", async () => {
    const r = rig(["end"]);
    await r.run(2000);
    r.session.destroy();
    expect(r.calls.filter((c) => c === "end")).toHaveLength(1);
  });

  it("releaseStill throws for one still: every loaded still is still released and end runs", async () => {
    const r = rig(["releaseStill"]);
    await r.run(2000);
    expect(r.loaded.length).toBeGreaterThan(1);
    expect(() => r.session.destroy()).not.toThrow();
    expect(r.attempted.length).toBe(r.loaded.length);
    expect(r.calls).toContain("end");
  });

  it("preload throws: the intro runs on to the end and cart_camp is still wanted", async () => {
    const r = rig(["preload"]);
    await r.run(FULL);
    expect(r.calls).toContain("preload:cart_camp");
    expect(r.calls).toContain("backdrop:cart_camp");
    // after a full play the pictures go to the owner of picture 5; the session does not end them
    expect(r.calls).toContain("handOver");
    expect(r.calls).not.toContain("end");
  });
});

describe("B2: a throwing backdrop() when the pictures arrive", () => {
  it("still 1 is requested", async () => {
    const r = rig(["backdrop"]);
    await r.run(500);
    expect(r.calls).toContain("backdrop:wood_road");
    expect(r.calls).toContain("loadStill:1");
  });

  it("a rejecting backdrop() does not stop still 1 either (guard)", async () => {
    const calls: string[] = [];
    const handOver = vi.fn();
    const s = startIntro<unknown>({
      lines: ["a", "b", "c", "d", "e"],
      lang: "en",
      motion: true,
      startPaused: false,
      now: () => 0,
      handOver,
      pictures: Promise.resolve({
        backdrop: () => Promise.reject(new Error("no")),
        preload: () => Promise.resolve(),
        loadStill: (b: number) => {
          calls.push("loadStill:" + String(b));
          return Promise.resolve({});
        },
        releaseStill: vi.fn(),
        draw: vi.fn(),
        settle: vi.fn(),
        end: vi.fn(),
      } as any),
      clock: { start: () => undefined, stop: () => undefined },
      onChange: () => undefined,
    });
    await flush();
    expect(calls).toContain("loadStill:1");
    s.destroy();
    expect(handOver).not.toHaveBeenCalled();
  });
});
