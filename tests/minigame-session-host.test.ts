import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "../src/minigames/session";
import type { GameMode } from "../src/minigames/types";
import {
  flush,
  stubComplete,
  stubHost,
  stubInput,
  stubMode,
  stubModule,
  stubRegistry,
  type StubModule,
  type StubRound,
} from "./helpers/minigame-stubs";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup(
  mode: GameMode = "easy",
  mod: StubModule = stubModule(),
): {
  mod: StubModule;
  host: HTMLElement;
  complete: ReturnType<typeof stubComplete>;
  onChange: ReturnType<typeof vi.fn>;
  session: ReturnType<typeof createSession>;
} {
  const host = stubHost();
  const complete = stubComplete();
  const onChange = vi.fn();
  const session = createSession({
    id: "fire",
    input: stubInput("fire"),
    registry: stubRegistry({ fire: mod }),
    modeSource: stubMode(mode),
    host,
    complete,
    onChange,
  });
  return { mod, host, complete, onChange, session };
}
const round = (mod: StubModule, n: number): StubRound => {
  const r = mod.rounds[n];
  if (!r) throw new Error("no round " + n);
  return r;
};

describe("#61 AC 2: the host parameter of play", () => {
  it("play gets the host element and an abort signal as the fourth argument", () => {
    const { mod, host } = setup();
    const h = round(mod, 0).host;
    expect(h?.element).toBe(host);
    expect(h?.signal.aborted).toBe(false);
  });
  it("the session reports ready false until the round calls ready, then onChange fires", () => {
    const { mod, session, onChange } = setup();
    expect(session.ready).toBe(false);
    onChange.mockClear();
    round(mod, 0).ready();
    expect(session.ready).toBe(true);
    expect(onChange).toHaveBeenCalled();
  });
  it("ready is false again in the next round", async () => {
    const { mod, session } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "good" });
    await flush();
    session.act("retry");
    expect(session.ready).toBe(false);
  });
});

describe("#61 AC 5: the round signal", () => {
  it("is not aborted when the band is shown, nor after Continue (the band text stays in the host)", async () => {
    const { mod, session } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "good" });
    await flush();
    expect(round(mod, 0).host?.signal.aborted).toBe(false);
    session.act("continue");
    expect(round(mod, 0).host?.signal.aborted).toBe(false);
  });
  it("aborts on Retry and the new round gets a fresh, live signal on the same element", async () => {
    const { mod, session, host } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "poor" });
    await flush();
    session.act("retry");
    expect(round(mod, 0).host?.signal.aborted).toBe(true);
    expect(round(mod, 1).host?.signal.aborted).toBe(false);
    expect(round(mod, 1).host?.element).toBe(host);
  });
  it("aborts the signal of a failed round", async () => {
    const { mod } = setup();
    round(mod, 0).reject(new Error("boom"));
    await flush();
    expect(round(mod, 0).host?.signal.aborted).toBe(true);
  });
});

describe("#61 AC 10: abandon", () => {
  it("ends the session: done, signal aborted, complete never called, no onChange", async () => {
    const { mod, session, complete, onChange } = setup();
    round(mod, 0).ready();
    onChange.mockClear();
    session.abandon();
    expect(session.state).toBe("done");
    expect(round(mod, 0).host?.signal.aborted).toBe(true);
    round(mod, 0).resolve({ band: "good" });
    await flush();
    expect(session.state).toBe("done");
    expect(complete).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("with a band shown: Continue after abandon does nothing", async () => {
    const { mod, session, complete } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "good" });
    await flush();
    session.abandon();
    expect(session.act("continue")).toBe(false);
    expect(complete).not.toHaveBeenCalled();
  });
  it("clears the ready timer: no restart and no complete after the time passes", async () => {
    const { mod, session, complete } = setup();
    session.abandon();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mod.calls).toBe(1);
    expect(complete).not.toHaveBeenCalled();
  });
  it("is safe in any state, also twice and after done", async () => {
    const { mod, session } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "fair" });
    await flush();
    session.act("continue");
    expect(() => {
      session.abandon();
      session.abandon();
    }).not.toThrow();
    expect(session.state).toBe("done");
  });
});

describe("#61 AC 8: setPaused", () => {
  it("forwards to the current round's module.setPaused", () => {
    const { mod, session } = setup();
    session.setPaused(true);
    session.setPaused(false);
    expect(mod.pauses).toEqual([true, false]);
  });
  it("a round started while paused gets setPaused(true) right after play", async () => {
    const { mod, session } = setup();
    round(mod, 0).ready();
    round(mod, 0).resolve({ band: "poor" });
    await flush();
    session.setPaused(true);
    session.act("retry");
    expect(round(mod, 1).pauses).toEqual([true]);
  });
  it("a module without setPaused is fine", () => {
    const mod = { play: stubModule().play } as unknown as StubModule;
    const { session } = setup("easy", mod);
    expect(() => session.setPaused(true)).not.toThrow();
  });
  it("a throwing setPaused is logged with console.warn and does not throw", () => {
    const { session } = setup("easy", stubModule({ setPausedThrows: true }));
    (console.warn as ReturnType<typeof vi.fn>).mockClear();
    expect(() => session.setPaused(true)).not.toThrow();
    expect(console.warn).toHaveBeenCalled();
  });
  it("the 10 s ready bound is not paused (D26 unchanged)", async () => {
    const { mod, session } = setup();
    session.setPaused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    await flush();
    expect(round(mod, 0).host?.signal.aborted).toBe(true);
  });
});
