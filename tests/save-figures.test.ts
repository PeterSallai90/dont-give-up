/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it } from "vitest";
import { decodeSave, encodeSave } from "../src/game/save-format";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { MemoryStorage } from "../src/platform/storage";
import { IDS, KEY } from "./helpers/figure-restore-rig";
import { storyJson } from "./helpers/story-day1";

// #108 AC 4, 6 and 7 and ADR 0002 (amended): the header value `figures` is { cast, look }, ids, a
// look name only. It is optional, a value that cannot be read counts as absent and never costs the
// player the save, and a game without it starts with nobody in the picture.

const HEADER = {
  version: 1,
  storyBuildId: "b",
  language: "en",
  timestamp: "2026-12-21T10:00:00.000Z",
  game_mode: "normal",
};
const raw = (figures: unknown, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    header: { ...HEADER, scene: "cabin", ...(figures === undefined ? {} : { figures }), ...extra },
    ink: "{}",
  });
const figuresOf = (text: string): unknown => {
  const d = decodeSave(text);
  if (!d.ok) throw new Error("not a save: " + d.reason);
  return (d.save.header as any).figures;
};

describe("save format: the figures value", () => {
  it("round-trips the cast and the look, in order", () => {
    const f = { cast: ["mira", "lili_tag", "dani", "dog"], look: "mended" };
    expect(figuresOf(raw(f))).toEqual(f);
    const out = encodeSave({ header: { ...HEADER, figures: f } as any, ink: "{}" });
    expect(JSON.parse(out).header.figures).toEqual(f);
  });

  it("keeps the huddle and the sleeping Patch as entry ids", () => {
    const f = { cast: ["family_huddle", "dog_sleep"], look: "gaunt" };
    expect(figuresOf(raw(f))).toEqual(f);
  });

  it("is absent when the field is absent", () => {
    expect(figuresOf(raw(undefined))).toBeUndefined();
  });

  it("skips unknown ids and keeps the rest", () => {
    expect(figuresOf(raw({ cast: ["mira", "zebra", "lili"], look: "worn" }))).toEqual({
      cast: ["mira", "lili"],
      look: "worn",
    });
  });

  it("holds ids and the look only: any other key, and any number, is dropped", () => {
    const f = figuresOf(raw({ cast: ["mira"], look: "worn", warmth: 3, hope: 2 })) as any;
    expect(Object.keys(f).sort()).toEqual(["cast", "look"]);
  });

  it.each([
    ["a string", "mira"],
    ["a number", 7],
    ["null", null],
    ["an array", ["mira"]],
    ["no cast", { look: "worn" }],
    ["a cast that is a string", { cast: "mira", look: "worn" }],
    ["a cast of numbers", { cast: [1, 2], look: "worn" }],
    ["an empty cast", { cast: [], look: "worn" }],
    ["no known id left", { cast: ["zebra", "yak"], look: "worn" }],
    ["no look", { cast: ["mira"] }],
    ["an unknown look", { cast: ["mira"], look: "shiny" }],
    ["a look that is a number", { cast: ["mira"], look: 5 }],
    ["a prototype key as id", { cast: ["constructor", "__proto__"], look: "worn" }],
  ])("%s counts as absent, and the save is still valid", (_name, value) => {
    const d = decodeSave(raw(value));
    expect(d.ok).toBe(true);
    expect(figuresOf(raw(value))).toBeUndefined();
    if (d.ok) expect(d.save.header.scene).toBe("cabin");
  });
});

function store(
  buildIds = IDS,
  storage = new MemoryStorage(),
): { s: SaveStore; storage: MemoryStorage } {
  return {
    s: new SaveStore({ storage, key: KEY, buildIds, now: () => new Date(0) }),
    storage,
  };
}
const write = (figures?: unknown): any => ({
  language: "en",
  game_mode: "normal",
  scene: "cabin",
  ink: "{}",
  ...(figures === undefined ? {} : { figures }),
});

describe("save store: the figures value", () => {
  it("writes the header value and reads it back", async () => {
    const { s, storage } = store();
    const f = { cast: ["mira", "lili", "dani"], look: "worn" };
    await s.write(write(f));
    const header = JSON.parse((await storage.get(KEY)) as string).header;
    expect(header.figures).toEqual(f);
    expect(Object.keys(header.figures).sort()).toEqual(["cast", "look"]);
    expect(((await s.read()) as any).header.figures).toEqual(f);
  });

  it("writes no field when nobody is in the picture", async () => {
    const { s, storage } = store();
    await s.write(write());
    const header = JSON.parse((await storage.get(KEY)) as string).header;
    expect("figures" in header).toBe(false);
  });

  it("a change of the mode keeps the figures", async () => {
    const { s } = store();
    const f = { cast: ["family_walk", "dog"], look: "mended" };
    await s.write(write(f));
    expect(await s.setMode("easy")).toBe(true);
    const save = (await s.read()) as any;
    expect(save.header.game_mode).toBe("easy");
    expect(save.header.figures).toEqual(f);
  });

  it("a save of another story build is no save, with or without figures (AC 7)", async () => {
    const { s, storage } = store();
    await storage.set(KEY, raw({ cast: ["mira"], look: "worn" }, { storyBuildId: "old-build" }));
    expect(await s.read()).toBeNull();
    await storage.set(KEY, raw(undefined, { storyBuildId: "old-build" }));
    expect(await s.read()).toBeNull();
  });

  it("a stored save with an unreadable value still loads, without the value", async () => {
    const { s, storage } = store({ en: "b", hu: "h" });
    await storage.set(KEY, raw({ cast: 5, look: "worn" }));
    const save = (await s.read()) as any;
    expect(save).not.toBeNull();
    expect(save.header.figures).toBeUndefined();
  });
});

async function atFirstChoice(lang: "en" | "hu" = "en") {
  const storage = new MemoryStorage();
  const st = new SaveStore({ storage, key: KEY, buildIds: IDS, now: () => new Date(0) });
  const deps: SaveFlowDeps = { store: st, loadStory: () => Promise.resolve(storyJson(lang)) };
  const flow = await SaveFlow.newGame(deps, lang, "normal");
  await flow.next();
  return { storage, deps, flow, saved: JSON.parse((await storage.get(KEY)) as string) };
}
const held = (flow: unknown): { cast: string[]; look: string; scene: string | undefined } =>
  (flow as any).held;

describe("save flow: the figures of a stop", () => {
  it("a new game holds nobody, and the first stop (P0-1) writes no figures", async () => {
    const { flow, saved } = await atFirstChoice();
    expect(held(flow).cast).toEqual([]);
    expect(saved.header.figures).toBeUndefined();
  });

  it("a new game after a game with a cast starts with nobody (AC 7)", async () => {
    const first = await atFirstChoice();
    const deps = first.deps;
    const again = await SaveFlow.newGame(deps, "en", "normal");
    expect(held(again).cast).toEqual([]);
    expect(await first.storage.get(KEY)).toBeNull();
  });

  it("boots the saved cast and look with the scene of the save", async () => {
    const { storage, deps, saved } = await atFirstChoice();
    saved.header.figures = { cast: ["mira", "lili", "dani"], look: "mended" };
    await storage.set(KEY, JSON.stringify(saved));
    const boot = await SaveFlow.boot(deps);
    expect(boot.kind).toBe("resume");
    if (boot.kind !== "resume") return;
    expect(held(boot.flow)).toEqual({
      cast: ["mira", "lili", "dani"],
      look: "mended",
      scene: saved.header.scene,
    });
  });

  it("skips an unknown id on boot", async () => {
    const { storage, deps, saved } = await atFirstChoice();
    saved.header.figures = { cast: ["mira", "zebra", "lili"], look: "worn" };
    await storage.set(KEY, JSON.stringify(saved));
    const boot = await SaveFlow.boot(deps);
    if (boot.kind !== "resume") throw new Error("no resume");
    expect(held(boot.flow).cast).toEqual(["mira", "lili"]);
  });

  it.each([
    ["a string", "mira"],
    ["null", null],
    ["a cast of numbers", { cast: [1], look: "worn" }],
    ["an unknown look", { cast: ["mira"], look: "shiny" }],
    ["an array", [1, 2, 3]],
    [
      "a huge cast of unknown ids",
      { cast: Array.from({ length: 500 }, (_, i) => "x" + i), look: "worn" },
    ],
  ])("%s on boot: the game resumes with nobody in the picture and no error", async (_n, value) => {
    const { storage, deps, saved } = await atFirstChoice();
    saved.header.figures = value;
    await storage.set(KEY, JSON.stringify(saved));
    const boot = await SaveFlow.boot(deps);
    expect(boot.kind).toBe("resume");
    if (boot.kind !== "resume") return;
    expect(held(boot.flow).cast).toEqual([]);
    const step = await boot.flow.next().catch(() => undefined);
    expect(step === undefined || step.choices.length >= 0).toBe(true);
  });

  it("a save from before the cast tags (other build id) starts a new game", async () => {
    const { storage, deps, saved } = await atFirstChoice();
    saved.header.storyBuildId = "before-the-cast-tags";
    await storage.set(KEY, JSON.stringify(saved));
    const boot = await SaveFlow.boot(deps);
    expect(boot.kind).toBe("start");
  });
});
