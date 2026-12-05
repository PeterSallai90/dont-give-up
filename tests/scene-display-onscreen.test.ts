import { describe, expect, it } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { deferred, flush } from "./helpers/story-view-rig";

// #18 review: the picture on screen is never released; reset clears at once.

const FILES = new Set(["cabin.svg", "default.svg", "wood_road.svg"]);
type Art = { file: string };

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(hold: string[] = []) {
  const cache = new Map<string, Art>();
  const pending: ReturnType<typeof deferred<Art>>[] = [];
  const log: string[] = [];
  const released: Art[] = [];
  const alts: string[] = [];
  const loads: string[] = [];
  const shows: { file: string; fade: number }[] = [];
  const d = new SceneDisplay<Art>({
    files: FILES,
    load: (file) => {
      loads.push(file);
      const art = cache.get(file) ?? { file };
      cache.set(file, art);
      if (hold.includes(file)) {
        const p = deferred<Art>();
        pending.push(p);
        return p.promise.then(() => art);
      }
      return Promise.resolve(art);
    },
    show: (art, fade) => {
      shows.push({ file: art ? art.file : "flat", fade });
      log.push("show:" + (art ? art.file.replace(".svg", "") : "flat"));
    },
    release: (art) => released.push(art),
    onShown: (k) => alts.push(k),
    reducedMotion: () => false,
  });
  return { d, log, released, alts, pending, cache, loads, shows };
}

describe("the picture on screen", () => {
  it("A shown, want B, want A before B loads: A stays, nothing is released or re-shown", async () => {
    const r = rig(["wood_road.svg"]);
    r.d.want("cabin", "en");
    await flush();
    r.d.want("wood_road", "en");
    r.d.want("cabin", "en");
    r.pending[0]?.resolve({ file: "x" });
    await flush();
    expect(r.log).toEqual(["show:cabin"]);
    expect(r.released.map((a) => a.file)).toEqual(["wood_road.svg"]);
  });

  it("a stale load that returns the on-screen texture is not released or shown again", async () => {
    const r = rig(["cabin.svg"]);
    r.d.want("cabin", "en");
    await flush();
    r.pending[0]?.resolve({ file: "x" });
    await flush();
    r.d.want("wood_road", "en");
    await flush();
    r.d.want("cabin", "en");
    r.d.want("wood_road", "en");
    r.pending[1]?.resolve({ file: "x" });
    await flush();
    expect(r.log.filter((l) => l === "show:cabin")).toHaveLength(1);
    expect(r.released.map((a) => a.file)).not.toContain("wood_road.svg");
  });
});

describe("reset", () => {
  it("clears the picture at once, with the flat alt, then shows the default", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    expect(r.log.slice(1)).toEqual(["show:flat"]);
    expect(r.alts.at(-1)).toBe("scene.default.alt");
    await flush();
    expect(r.log.at(-1)).toBe("show:default");
  });

  it("reset followed at once by want shows the new picture, the old one is already gone", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    r.d.want("wood_road", "en");
    await flush();
    expect(r.log).toEqual(["show:cabin", "show:flat", "show:wood_road"]);
  });

  it("reset then want(wood_road) in the same tick never loads default.svg", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    r.d.want("wood_road", "en");
    await flush();
    expect(r.loads).not.toContain("default.svg");
    expect(r.log.at(-1)).toBe("show:wood_road");
    expect(r.released).toEqual([]);
  });

  it("reset alone loads default.svg once and shows it with no fade", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    await Promise.resolve();
    await flush();
    expect(r.loads.filter((f) => f === "default.svg")).toHaveLength(1);
    expect(r.shows.at(-1)).toEqual({ file: "default.svg", fade: 0 });
    expect(r.alts.at(-1)).toBe("scene.default.alt");
  });

  it("reset then want(undefined) loads default.svg exactly once with no fade", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    r.d.want(undefined, "en");
    await flush();
    expect(r.loads.filter((f) => f === "default.svg")).toHaveLength(1);
    expect(r.shows.at(-1)).toEqual({ file: "default.svg", fade: 0 });
  });
});
