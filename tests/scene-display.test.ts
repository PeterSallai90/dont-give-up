import { afterEach, describe, expect, it, vi } from "vitest";
import { SCENE_FADE_MS, sceneFadeMs } from "../src/game/scene-art";
import { SceneDisplay } from "../src/game/scene-display";
import { deferred, flush } from "./helpers/story-view-rig";

// #18 AC 3, 4, 5, 8, 11: the scene controller with a fake loader. Fails until scene-display.ts exists.

const FILES = new Set(["cabin.svg", "default.svg", "manor_gate.svg", "manor_gate.hu.svg"]);
type Art = { file: string };

afterEach(() => vi.restoreAllMocks());

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(opts: { fail?: string[]; reduced?: boolean; hold?: string[] } = {}) {
  const loads: string[] = [];
  const pending = new Map<string, ReturnType<typeof deferred<Art>>>();
  const shows: { art: Art | null; fadeMs: number }[] = [];
  const released: Art[] = [];
  const alts: string[] = [];
  const d = new SceneDisplay<Art>({
    files: FILES,
    load: (file) => {
      loads.push(file);
      if (opts.fail?.includes(file)) return Promise.reject(new Error("no " + file));
      if (opts.hold?.includes(file)) {
        const p = deferred<Art>();
        pending.set(file, p);
        return p.promise;
      }
      return Promise.resolve({ file });
    },
    show: (art, fadeMs) => shows.push({ art, fadeMs }),
    release: (art) => released.push(art),
    onShown: (k) => alts.push(k),
    reducedMotion: () => opts.reduced ?? false,
  });
  return { d, loads, shows, released, alts, pending };
}

describe("AC 11: the fade", () => {
  it("is 400 ms, and 0 with reduced motion", () => {
    expect(SCENE_FADE_MS).toBe(400);
    expect(sceneFadeMs(false)).toBe(400);
    expect(sceneFadeMs(true)).toBe(0);
  });
  it("show gets the fade for the setting at that moment", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    expect(r.shows).toEqual([{ art: { file: "cabin.svg" }, fadeMs: 400 }]);
    const q = rig({ reduced: true });
    q.d.want("cabin", "en");
    await flush();
    expect(q.shows[0]?.fadeMs).toBe(0);
  });
});

describe("loading and the alt label", () => {
  it("loads the language file and reports its alt key", async () => {
    const r = rig();
    r.d.want("manor_gate", "hu");
    await flush();
    expect(r.loads).toEqual(["manor_gate.hu.svg"]);
    expect(r.alts).toEqual(["scene.manor_gate.alt"]);
  });
  it("the same resolved file again loads and shows nothing", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.want("cabin", "en");
    await flush();
    expect(r.loads).toEqual(["cabin.svg"]);
    expect(r.shows).toHaveLength(1);
  });
  it("a changed language for a language file loads the other file", async () => {
    const r = rig();
    r.d.want("manor_gate", "en");
    await flush();
    r.d.want("manor_gate", "hu");
    await flush();
    expect(r.loads).toEqual(["manor_gate.svg", "manor_gate.hu.svg"]);
  });
});

describe("AC 3 and 4: no id and unknown ids show the default, silently", () => {
  it("undefined and unknown ids load default.svg with the default alt", async () => {
    for (const id of [undefined, "wood_crash", "courtyard"]) {
      const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const r = rig();
      r.d.want(id, "en");
      await flush();
      expect(r.loads, String(id)).toEqual(["default.svg"]);
      expect(r.alts).toEqual(["scene.default.alt"]);
      expect(err).not.toHaveBeenCalled();
      err.mockRestore();
    }
  });
});

describe("AC 5: a failed picture never blocks", () => {
  it("own file fails: default shows with the default alt, nothing at error level", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = rig({ fail: ["cabin.svg"] });
    r.d.want("cabin", "en");
    await flush();
    expect(r.loads).toEqual(["cabin.svg", "default.svg"]);
    expect(r.shows).toEqual([{ art: { file: "default.svg" }, fadeMs: 400 }]);
    expect(r.alts).toEqual(["scene.default.alt"]);
    expect(err).not.toHaveBeenCalled();
  });
  it("default fails too: the flat colour (show null) with the default alt", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = rig({ fail: ["cabin.svg", "default.svg"] });
    r.d.want("cabin", "en");
    await flush();
    expect(r.shows).toHaveLength(1);
    expect(r.shows[0]?.art).toBeNull();
    expect(r.alts).toEqual(["scene.default.alt"]);
    expect(err).not.toHaveBeenCalled();
  });
  it("a stale load is dropped and released; only the latest wanted scene shows", async () => {
    const r = rig({ hold: ["cabin.svg"] });
    r.d.want("cabin", "en");
    await flush();
    r.d.want("manor_gate", "en");
    await flush();
    expect(r.shows.map((s) => s.art)).toEqual([{ file: "manor_gate.svg" }]);
    const old = { file: "cabin.svg" };
    r.pending.get("cabin.svg")?.resolve(old);
    await flush();
    expect(r.shows).toHaveLength(1);
    expect(r.released).toContain(old);
    expect(r.alts).toEqual(["scene.manor_gate.alt"]);
  });
  it("requests are never queued: a pending load does not delay the next want", async () => {
    const r = rig({ hold: ["cabin.svg"] });
    r.d.want("cabin", "en");
    r.d.want("manor_gate", "en");
    await flush();
    expect(r.loads).toContain("manor_gate.svg");
    expect(r.shows[0]?.art).toEqual({ file: "manor_gate.svg" });
  });
});

describe("AC 8: new game", () => {
  it("reset shows the default at once (fade 0) with the default alt", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    await flush();
    const last = r.shows[r.shows.length - 1];
    expect(last).toEqual({ art: { file: "default.svg" }, fadeMs: 0 });
    expect(r.alts[r.alts.length - 1]).toBe("scene.default.alt");
  });
  it("after reset the same scene loads again (the old picture is gone)", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.d.reset();
    await flush();
    r.d.want("cabin", "en");
    await flush();
    expect(r.loads.filter((f) => f === "cabin.svg")).toHaveLength(2);
  });
  it("a load pending at reset is dropped", async () => {
    const r = rig({ hold: ["cabin.svg"] });
    r.d.want("cabin", "en");
    r.d.reset();
    await flush();
    r.pending.get("cabin.svg")?.resolve({ file: "cabin.svg" });
    await flush();
    expect(r.shows.every((s) => s.art?.file !== "cabin.svg")).toBe(true);
  });
});
