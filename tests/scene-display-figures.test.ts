/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { SCENE_FILES, SCENE_URLS } from "../src/render/scene-files";
import { createSceneLayer } from "../src/render/scene-layer";
import { settle } from "./helpers/figure-api";
import { cache, decodeLog, makeApp, resetPixi, unloadLog } from "./helpers/strict-pixi";
import { deferred, flush } from "./helpers/story-view-rig";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #107 AC 5 and 9 on SceneDisplay: showsOwn(id, lang) tells the figure layer whether the scene's
// own picture is on screen (a figure is true only for its own place), and keepPrevious(on) keeps
// the last story backdrop alive through a second user of its file, so a repeat visit (cabin,
// wood_path, cabin) decodes nothing again. The layer of the real game is used for the decodes.

beforeEach(() => resetPixi());

describe("AC 5: showsOwn", () => {
  const FILES = new Set(["cabin.svg", "default.svg", "manor_gate.svg", "manor_gate.hu.svg"]);
  function rig(opts: { fail?: string[]; hold?: string[]; files?: Set<string> } = {}) {
    const pending = new Map<string, ReturnType<typeof deferred<{ file: string }>>>();
    const d: any = new SceneDisplay<{ file: string }>({
      files: opts.files ?? FILES,
      load: (file) => {
        if (opts.fail?.includes(file)) return Promise.reject(new Error("no " + file));
        if (opts.hold?.includes(file)) {
          const p = deferred<{ file: string }>();
          pending.set(file, p);
          return p.promise;
        }
        return Promise.resolve({ file });
      },
      show() {},
      release() {},
      onShown() {},
      reducedMotion: () => false,
    });
    const own = async (id: string | undefined, lang: "en" | "hu" = "en") => {
      void d.want(id, lang);
      return await d.showsOwn(id, lang);
    };
    return { d, own, pending };
  }

  it("is true when the picture of the scene is the one shown", async () => {
    const { own } = rig();
    expect(await own("cabin")).toBe(true);
  });

  it("is true for the language file of the scene", async () => {
    const { own } = rig();
    expect(await own("manor_gate", "hu")).toBe(true);
  });

  it("is true again when the same scene is asked for while its picture is on screen", async () => {
    const { d, own } = rig();
    expect(await own("cabin")).toBe(true);
    void d.want("cabin", "en");
    expect(await d.showsOwn("cabin", "en")).toBe(true);
  });

  it(
    "is false for a scene without a picture " + "of its own (the default picture is shown)",
    async () => {
      const { own } = rig();
      expect(await own("wood_clearing")).toBe(false);
      expect(await own("nowhere")).toBe(false);
    },
  );

  it("is false for no scene at all (the default picture is not a place for figures)", async () => {
    const { own } = rig();
    expect(await own(undefined)).toBe(false);
  });

  it("is false when the picture of the scene fails to load", async () => {
    const { own } = rig({ fail: ["cabin.svg"] });
    expect(await own("cabin")).toBe(false);
  });

  it("is false over the flat colour (no file at all)", async () => {
    const { own } = rig({ files: new Set(), fail: [] });
    expect(await own("cabin")).toBe(false);
  });

  it("does not answer while the picture is still loading, then answers true", async () => {
    const { d, pending } = rig({ hold: ["cabin.svg"] });
    void d.want("cabin", "en");
    let answer: boolean | undefined;
    void d.showsOwn("cabin", "en").then((v: boolean) => (answer = v));
    await flush();
    await settle(2);
    expect(answer).toBeUndefined();
    pending.get("cabin.svg")?.resolve({ file: "cabin.svg" });
    await flush();
    await settle(2);
    expect(answer).toBe(true);
  });
});

describe("AC 9: a repeat visit decodes nothing again", () => {
  function rig() {
    const app = makeApp();
    const layer = createSceneLayer(app, new Map(SCENE_URLS));
    const d: any = new SceneDisplay<any>({
      files: SCENE_FILES,
      load: (f) => layer.load(f),
      show: (a, ms) => layer.show(a, ms),
      release: (a) => layer.release(a),
      onShown: () => undefined,
      reducedMotion: () => true,
    });
    const url = (name: string) => SCENE_URLS.get(name + ".svg") as string;
    const decodes = (name: string) => decodeLog.filter((u) => u === url(name)).length;
    const unloads = (name: string) => unloadLog.filter((u) => u === url(name)).length;
    const visit = async (id: string) => {
      void d.want(id, "en");
      await settle(12);
    };
    return { d, visit, url, decodes, unloads, app };
  }

  it(
    "cabin, wood_path, cabin with " +
      "keepPrevious(true): each file is decoded once and none is unloaded",
    async () => {
      const { d, visit, decodes, unloads, url } = rig();
      d.keepPrevious(true);
      await visit("cabin");
      await visit("wood_path");
      await visit("cabin");
      expect(decodes("cabin")).toBe(1);
      expect(decodes("wood_path")).toBe(1);
      expect(unloads("cabin") + unloads("wood_path")).toBe(0);
      expect(Object.keys(cache).sort()).toEqual([url("cabin"), url("wood_path")].sort());
    },
  );

  it("the control: without keepPrevious the third picture is decoded again", async () => {
    const { visit, decodes } = rig();
    await visit("cabin");
    await visit("wood_path");
    await visit("cabin");
    expect(decodes("cabin")).toBe(2);
  });

  it(
    "the kept picture is the last story backdrop " + "only: at most two scene textures are alive",
    async () => {
      const { d, visit, unloads, url } = rig();
      d.keepPrevious(true);
      await visit("cabin");
      await visit("wood_path");
      await visit("cabin");
      await visit("manor_gate");
      expect(Object.keys(cache).sort()).toEqual([url("cabin"), url("manor_gate")].sort());
      expect(unloads("wood_path")).toBe(1);
      expect(unloads("cabin")).toBe(0);
    },
  );

  it("reset releases the kept picture: nothing stays loaded", async () => {
    const { d, visit } = rig();
    d.keepPrevious(true);
    await visit("cabin");
    await visit("wood_path");
    d.reset(false);
    await settle(12);
    expect(Object.keys(cache)).toEqual([]);
    expect(unloadLog.length).toBeGreaterThanOrEqual(2);
  });

  it("a file is unloaded once per decode, never twice", async () => {
    const { d, visit } = rig();
    d.keepPrevious(true);
    for (const id of ["cabin", "wood_path", "cabin", "manor_gate", "wood_path", "cabin"])
      await visit(id);
    d.reset(false);
    await settle(12);
    for (const url of new Set(decodeLog)) {
      expect(unloadLog.filter((u) => u === url).length, url).toBe(
        decodeLog.filter((u) => u === url).length,
      );
    }
  });
});
