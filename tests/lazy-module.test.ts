import { describe, expect, it, vi } from "vitest";
import { lazyModule } from "../src/minigames/lazy";
import type { MinigameModule } from "../src/minigames/types";
import { stubHost, stubModule } from "./helpers/minigame-stubs";

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const host = (): { element: HTMLElement; signal: AbortSignal } => ({
  element: stubHost(),
  signal: new AbortController().signal,
});
const input = { id: "fire", params: { look: "gaunt" } };

describe("#21 AC 1 and 12: the round is loaded only when it starts", () => {
  it("loads nothing before play", () => {
    const load = vi.fn(() => Promise.resolve(stubModule() as MinigameModule));
    const lazy = lazyModule(load);
    lazy.setPaused?.(true);
    expect(load).not.toHaveBeenCalled();
  });
  it("passes input, mode, ready and host on, and the result back", async () => {
    const real = stubModule();
    const ready = vi.fn();
    const h = host();
    const result = lazyModule(() => Promise.resolve(real)).play(input, "easy", ready, h);
    await settle();
    const round = real.rounds[0];
    expect(round?.input).toEqual(input);
    expect(round?.mode).toBe("easy");
    expect(round?.host).toBe(h);
    round?.ready();
    expect(ready).toHaveBeenCalledTimes(1);
    round?.resolve({ band: "good" });
    await expect(result).resolves.toEqual({ band: "good" });
  });
  it("a load failure rejects, so D26 applies", async () => {
    const lazy = lazyModule(() => Promise.reject(new Error("no chunk")));
    await expect(lazy.play(input, "easy", () => {}, host())).rejects.toThrow("no chunk");
  });
  it("a throw of the loaded module rejects", async () => {
    const lazy = lazyModule(() => Promise.resolve(stubModule({ throwSyncOn: [0] })));
    await expect(lazy.play(input, "easy", () => {}, host())).rejects.toThrow();
  });
});

describe("#21 AC 3: a pause given while loading is not lost", () => {
  it("keeps the last setPaused and forwards it, then forwards later ones", async () => {
    const real = stubModule();
    let done!: (m: MinigameModule) => void;
    const lazy = lazyModule(() => new Promise<MinigameModule>((r) => (done = r)));
    void lazy.play(input, "easy", () => {}, host());
    lazy.setPaused?.(true);
    done(real);
    await settle();
    expect(real.pauses[real.pauses.length - 1]).toBe(true);
    lazy.setPaused?.(false);
    expect(real.pauses[real.pauses.length - 1]).toBe(false);
  });
});
