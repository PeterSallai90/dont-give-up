import { describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { startIntro, type IntroPictures } from "../src/game/intro-session";
import { flush } from "./helpers/story-view-rig";

// #19 review round 1: M1 (no default.svg for a new game), m1 (no double load), B1 (late pictures).

function rig(): { d: SceneDisplay<string>; loads: string[] } {
  const loads: string[] = [];
  const d = new SceneDisplay<string>({
    files: new Set(["default.svg", "cart_camp.svg", "wood_road.svg"]),
    load: (f) => {
      loads.push(f);
      return Promise.resolve(f);
    },
    show: () => undefined,
    release: () => undefined,
    onShown: () => undefined,
    reducedMotion: () => false,
  });
  return { d, loads };
}

describe("M1: a new game with an intro", () => {
  it("reset(false), then want(wood_road): loads wood_road only, never default.svg", async () => {
    const r = rig();
    r.d.reset(false);
    await flush();
    await flush();
    await r.d.want("wood_road", "en");
    expect(r.loads).toEqual(["wood_road.svg"]);
  });
});

describe("m1: preload of a picture that is already wanted", () => {
  it("does not load cart_camp a second time", async () => {
    const r = rig();
    void r.d.want("cart_camp", "en", { fadeMs: 0 });
    await r.d.preload("cart_camp", "en");
    await flush();
    expect(r.loads.filter((f) => f === "cart_camp.svg")).toHaveLength(1);
  });
});

describe("B1: pictures that arrive after the intro is over", () => {
  it("are ended at once", async () => {
    let ended = 0;
    const handOver = vi.fn();
    let resolve: (p: IntroPictures<string>) => void = () => undefined;
    const pictures = new Promise<IntroPictures<string>>((r) => (resolve = r));
    const s = startIntro<string>({
      lines: ["a", "b", "c", "d", "e"],
      lang: "en",
      motion: false,
      startPaused: true,
      now: () => 0,
      handOver,
      pictures,
      clock: { start: () => undefined, stop: () => undefined },
      onChange: () => undefined,
    });
    s.destroy();
    resolve({
      backdrop: () => Promise.resolve(),
      preload: () => Promise.resolve(),
      loadStill: () => Promise.resolve("x"),
      releaseStill: () => undefined,
      draw: () => undefined,
      settle: () => undefined,
      end: () => void ended++,
    });
    await flush();
    expect(ended).toBe(1);
    expect(handOver).not.toHaveBeenCalled();
  });
});
