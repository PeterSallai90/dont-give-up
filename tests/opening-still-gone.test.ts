import { describe, expect, it, vi } from "vitest";
import { OpeningStill } from "../src/game/opening-still";

// #108: onGone fires once on every way out of picture 5, also when the pictures never came.

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function make(pictures: Promise<unknown>) {
  const onGone = vi.fn();
  const still = new OpeningStill<unknown>({
    pictures: () => pictures as never,
    clock: { start: () => undefined, stop: () => undefined },
    motion: () => false,
    onChange: () => undefined,
    onGone,
  });
  return { still, onGone };
}
const pics = (): Promise<unknown> =>
  Promise.resolve({
    backdrop: () => Promise.resolve(),
    loadStill: () => new Promise(() => undefined),
    releaseStill: () => undefined,
    draw: () => undefined,
    end: () => undefined,
  });

describe("OpeningStill onGone", () => {
  it("fires once after destroy, also when destroy is called twice", async () => {
    const { still, onGone } = make(pics());
    still.restore();
    await tick();
    still.destroy();
    still.destroy();
    await tick();
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it("fires after leave without a picture", async () => {
    const { still, onGone } = make(pics());
    still.restore();
    await tick();
    still.leave();
    await tick();
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it("fires when the pictures never came (rejected)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { still, onGone } = make(Promise.reject(new Error("no pixi")));
    still.restore();
    await tick();
    still.leave();
    await tick();
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it("destroy in the middle of the leaving fade fires once and lets go once", async () => {
    const onGone = vi.fn();
    const released = vi.fn();
    let tickFn: ((dt: number) => void) | undefined;
    const art = {};
    const pictures = Promise.resolve({
      backdrop: () => Promise.resolve(),
      loadStill: () => Promise.resolve(art),
      releaseStill: released,
      draw: () => undefined,
      end: () => undefined,
    });
    const still = new OpeningStill<unknown>({
      pictures: () => pictures as never,
      clock: { start: (f) => (tickFn = f), stop: () => (tickFn = undefined) },
      motion: () => true,
      onChange: () => undefined,
      onGone,
    });
    still.restore();
    for (let i = 0; i < 20; i++) {
      await tick();
      tickFn?.(100);
    }
    still.leave();
    tickFn?.(100);
    expect(onGone).not.toHaveBeenCalled();
    still.destroy();
    await tick();
    tickFn?.(100);
    still.destroy();
    await tick();
    expect(onGone).toHaveBeenCalledTimes(1);
    expect(released).toHaveBeenCalledTimes(1);
    expect(tickFn).toBeUndefined();
  });

  it("a throwing onGone is caught", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const still = new OpeningStill<unknown>({
      pictures: () => pics() as never,
      clock: { start: () => undefined, stop: () => undefined },
      motion: () => false,
      onChange: () => undefined,
      onGone: () => {
        throw new Error("boom");
      },
    });
    still.restore();
    await tick();
    expect(() => still.destroy()).not.toThrow();
    await tick();
  });
});
