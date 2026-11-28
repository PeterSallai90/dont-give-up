import { describe, expect, it } from "vitest";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import type { Language } from "../src/i18n";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import { compileInk } from "./helpers/ink-compile";
import { StubStorage } from "./helpers/storage-stubs";

// Issue #35: autosave at every choice stop (ADR 0002 sections 7 and 8).

const KEY = "dontgiveup.save.1:/dont-give-up/";
const IDS = { en: "en-build-1", hu: "hu-build-1" };
const NOW = new Date("2026-11-28T15:00:00.000Z");
const NL = String.fromCharCode(10);
const ink = (...lines: string[]): string => lines.join(NL);

const CHOICES_EN = ink(
  'VAR mg_fire = ""',
  "-> start",
  "=== start ===",
  "{ start == 1:",
  "    The cold bites. # scene: cabin",
  "}",
  "Mira lights a candle.",
  "+ [Light the stove] -> stove",
  "+ [Look around again] -> again",
  "+ [Sleep] -> direct",
  "=== stove ===",
  "Warm now. # scene: kitchen",
  "+ [Eat] -> single",
  "+ [Wait] -> single",
  "=== single ===",
  "Evening comes.",
  "* [Only way] -> done",
  "=== direct ===",
  "+ [Rest] -> done",
  "+ [Rise] -> END",
  "=== again ===",
  "-> start",
  "=== done ===",
  "It is over.",
  "-> END",
);

const CHOICES_HU = ink(
  'VAR mg_fire = ""',
  "-> start",
  "=== start ===",
  "{ start == 1:",
  "    A hideg harap. # scene: cabin",
  "}",
  "Mira meggyújt egy gyertyát.",
  "+ [Begyújtom a kályhát] -> stove",
  "+ [Még egyszer körülnézek] -> again",
  "+ [Lefekszem] -> direct",
  "=== stove ===",
  "Már meleg van. # scene: kitchen",
  "+ [Eszünk] -> single",
  "+ [Várunk] -> single",
  "=== single ===",
  "Közeleg az este.",
  "* [Nincs más út] -> done",
  "=== direct ===",
  "+ [Pihenek] -> done",
  "+ [Felkelek] -> END",
  "=== again ===",
  "-> start",
  "=== done ===",
  "Vége.",
  "-> END",
);

const MAIN_EN = ink(
  'VAR mg_fire = ""',
  "-> cold",
  "=== cold ===",
  "{ cold == 1:",
  "    The cold bites. # scene: cabin",
  "}",
  "-> lodge",
  "=== lodge ===",
  "She holds the match. # minigame: fire",
  '{mg_fire == "good": The fire roars.}',
  "-> after",
  "=== after ===",
  "+ [Go back] -> cold",
  "+ [Sleep] -> END",
);

const CHAIN = ink(
  'VAR mg_fire = ""',
  'VAR mg_patch = ""',
  "-> lodge",
  "=== lodge ===",
  "She holds the match. # minigame: fire",
  "She lifts the patch. # minigame: patch",
  "-> END",
);

const NO_SCENE = ink("Hello.", "+ [A] -> END");
const ODD_SCENE = ink("Odd place. # scene: no_such_place", "+ [A] -> END");

type Stories = Record<Language, string>;
const stories = (en = CHOICES_EN, hu = CHOICES_HU): Stories => ({
  en: compileInk(en),
  hu: compileInk(hu),
});

interface Rig {
  storage: StubStorage;
  deps: SaveFlowDeps;
  loaded: Language[];
}

function rig(s: Stories, storage = new StubStorage(), buildIds = IDS): Rig {
  const loaded: Language[] = [];
  const store = new SaveStore({ storage, key: KEY, buildIds, now: () => NOW });
  return {
    storage,
    loaded,
    deps: {
      store,
      loadStory: (lang) => {
        loaded.push(lang);
        return Promise.resolve(s[lang]);
      },
    },
  };
}

const reboot = (from: Rig, s: Stories): Rig => rig(s, from.storage);

interface Stored {
  header: Record<string, unknown>;
  ink: string;
}

async function stored(r: Rig): Promise<Stored | null> {
  const raw = await r.storage.inner.get(KEY);
  return raw === null ? null : (JSON.parse(raw) as Stored);
}

const sets = (r: Rig): number => r.storage.calls.filter((c) => c.startsWith("set:")).length;
const texts = (step: { lines: { text: string }[] }): string[] => step.lines.map((l) => l.text);
const options = (step: { choices: { text: string }[] }): string[] =>
  step.choices.map((c) => c.text);

async function resumed(r: Rig): Promise<{ flow: SaveFlow; step: StoryStep }> {
  const boot = await SaveFlow.boot(r.deps);
  if (boot.kind !== "resume") throw new Error("expected a resume");
  return { flow: boot.flow, step: boot.step };
}

async function bootKind(r: Rig): Promise<string> {
  return (await SaveFlow.boot(r.deps)).kind;
}

async function fresh(
  s: Stories = stories(),
  mode: "easy" | "normal" = "normal",
  lang: Language = "en",
): Promise<{ r: Rig; flow: SaveFlow; s: Stories }> {
  const r = rig(s);
  const flow = await SaveFlow.newGame(r.deps, lang, mode);
  return { r, flow, s };
}

/** Plays a few picks: the stop after each move. */
async function at(flow: SaveFlow, ...picks: number[]): Promise<StoryStep> {
  let step = await flow.next();
  for (const p of picks) {
    flow.choose(p);
    step = await flow.next();
  }
  return step;
}

describe("AC 1: a choice stop is saved before the choices are shown", () => {
  it("when next() resolves the store holds a choice save: no pending, scene, mode, language", async () => {
    const { r, flow } = await fresh(stories(), "easy");
    const step = await flow.next();
    expect(options(step)).toEqual(["Light the stove", "Look around again", "Sleep"]);
    const save = await stored(r);
    expect(save).not.toBeNull();
    expect("pending" in (save?.header ?? {})).toBe(false);
    expect(save?.header).toMatchObject({
      version: 1,
      storyBuildId: IDS.en,
      language: "en",
      game_mode: "easy",
      scene: "cabin",
    });
    expect(sets(r)).toBe(1);
  });

  it("the stored ink state resumes at that stop", async () => {
    const { r, flow } = await fresh();
    const step = await flow.next();
    const back = await resumed(reboot(r, stories()));
    expect(back.step.choices).toEqual(step.choices);
  });

  it("a choice save replaces a trigger checkpoint", async () => {
    const { r, flow } = await fresh(stories(MAIN_EN));
    const trigger = await flow.next();
    expect((await stored(r))?.header.pending).toBe("fire");
    await flow.accept("good");
    const save = await stored(r);
    expect(save?.header.pending).toBeUndefined();
    expect(save?.ink).not.toBe(trigger.checkpoint);
  });

  it("a choice save replaces the previous choice save", async () => {
    const { r, flow } = await fresh();
    await flow.next();
    const first = await stored(r);
    flow.choose(0);
    await flow.next();
    const second = await stored(r);
    expect(second?.ink).not.toBe(first?.ink);
    expect(second?.header.scene).toBe("kitchen");
    expect(sets(r)).toBe(2);
  });
});

describe("AC 2: a reload resumes at the same choice, nothing chosen", () => {
  it("boot gives resume with the same options (index and text) and no lines", async () => {
    const { r, flow } = await fresh();
    const step = await flow.next();
    const back = await resumed(reboot(r, stories()));
    expect(back.step.choices).toEqual(step.choices);
    expect(back.step.lines).toEqual([]);
    expect(back.step.ended).toBe(false);
  });

  it("each option leads to the same next step as in the uninterrupted run", async () => {
    for (const pick of [0, 1, 2]) {
      const { r, flow } = await fresh();
      await flow.next();
      const back = await resumed(reboot(r, stories()));
      flow.choose(pick);
      const straight = await flow.next();
      back.flow.choose(pick);
      const again = await back.flow.next();
      expect(texts(again)).toEqual(texts(straight));
      expect(again.choices).toEqual(straight.choices);
      expect(again.ended).toBe(straight.ended);
    }
  });

  it("the resumed flow keeps language and mode", async () => {
    const { r, flow } = await fresh(stories(), "easy");
    await flow.next();
    const back = await resumed(reboot(r, stories()));
    expect(back.flow.language).toBe("en");
    expect(back.flow.mode).toBe("easy");
  });
});

describe("AC 3: a pick is never stored before the next stop", () => {
  it("pick, next stop, reboot: resumes at the next stop, not at the picked choice", async () => {
    const { r, flow } = await fresh();
    await at(flow, 0);
    const back = await resumed(reboot(r, stories()));
    expect(options(back.step)).toEqual(["Eat", "Wait"]);
  });
});

describe("AC 4 and 10: accept at a minigame", () => {
  it("next stop a choice: a choice save is stored before accept resolves; a reload shows the choice, never the minigame", async () => {
    const { r, flow } = await fresh(stories(MAIN_EN));
    await flow.next();
    const after = await flow.accept("good");
    const save = await stored(r);
    expect(save?.header.pending).toBeUndefined();
    const back = await resumed(reboot(r, stories(MAIN_EN)));
    expect(back.step.minigame).toBeUndefined();
    expect(back.step.checkpoint).toBeUndefined();
    expect(back.step.choices).toEqual(after.choices);
    expect(back.step.lines).toEqual([]);
  });

  it("next stop a trigger: the checkpoint of the next trigger is stored (#16 unchanged)", async () => {
    const { r, flow } = await fresh(stories(CHAIN));
    await flow.next();
    const second = await flow.accept("good");
    expect(second.minigame).toBe("patch");
    expect((await stored(r))?.header.pending).toBe("patch");
    expect((await stored(r))?.ink).toBe(second.checkpoint);
  });

  it("the accepted band survives: after the choice save the story still reads it", async () => {
    const { r, flow } = await fresh(stories(MAIN_EN));
    await flow.next();
    await flow.accept("good");
    const back = await resumed(reboot(r, stories(MAIN_EN)));
    expect(back.flow).toBeDefined();
    const save = await stored(r);
    const probe = new StoryRunner(compileInk(MAIN_EN));
    probe.restoreChoice(save?.ink ?? "");
    expect(probe.getVariable("mg_fire")).toBe("good");
  });
});

describe("AC 5: the scene is stored with the choice", () => {
  it("header.scene is the last scene shown; the resumed flow.scene equals it", async () => {
    const { r, flow } = await fresh();
    await at(flow, 0);
    expect((await stored(r))?.header.scene).toBe("kitchen");
    const back = await resumed(reboot(r, stories()));
    expect(back.flow.scene).toBe("kitchen");
  });

  it("a stop with no new scene tag keeps the last scene", async () => {
    const { r, flow } = await fresh();
    await at(flow, 0, 0);
    expect((await stored(r))?.header.scene).toBe("kitchen");
  });

  it("no scene tag at all: no scene field", async () => {
    const { r, flow } = await fresh(stories(NO_SCENE, NO_SCENE));
    await flow.next();
    const save = await stored(r);
    expect(save).not.toBeNull();
    expect("scene" in (save?.header ?? {})).toBe(false);
    const back = await resumed(reboot(r, stories(NO_SCENE, NO_SCENE)));
    expect(back.flow.scene).toBeUndefined();
  });

  it("an unknown scene id is saved as it is", async () => {
    const { r, flow } = await fresh(stories(ODD_SCENE, ODD_SCENE));
    await flow.next();
    expect((await stored(r))?.header.scene).toBe("no_such_place");
  });
});

describe("AC 6: once-only beats do not replay after a resume", () => {
  it("the first-visit text is not shown again after resume and a pick that loops back", async () => {
    const { r, flow } = await fresh();
    const first = await flow.next();
    expect(texts(first)).toContain("The cold bites.");
    const back = await resumed(reboot(r, stories()));
    back.flow.choose(1);
    const again = await back.flow.next();
    expect(texts(again)).not.toContain("The cold bites.");
    expect(texts(again)).toContain("Mira lights a candle.");
  });
});

describe("AC 7: a broken choice save gives the start screen and is left alone", () => {
  async function saved(): Promise<{ r: Rig; text: string }> {
    const { r, flow } = await fresh();
    await flow.next();
    const text = (await r.storage.inner.get(KEY)) as string;
    return { r, text };
  }

  async function startsWith(
    text: string,
    header?: (h: Record<string, unknown>) => void,
  ): Promise<void> {
    const { r } = await saved();
    let body = text;
    if (header) {
      const save = JSON.parse(text) as Stored;
      header(save.header);
      body = JSON.stringify(save);
    }
    await r.storage.inner.set(KEY, body);
    const next = reboot(r, stories());
    expect(await bootKind(next)).toBe("start");
    expect(await next.storage.inner.get(KEY)).toBe(body);
  }

  it("bad JSON", async () => {
    await startsWith("{not json");
  });

  it("garbage ink state", async () => {
    const { text } = await saved();
    const save = JSON.parse(text) as Stored;
    save.ink = "this is not a story state";
    await startsWith(JSON.stringify(save));
  });

  it("an ink state that can still continue (not a stop)", async () => {
    const { text } = await saved();
    const save = JSON.parse(text) as Stored;
    save.ink = new StoryRunner(compileInk(CHOICES_EN)).snapshot();
    await startsWith(JSON.stringify(save));
  });

  it("an ink state past the end of the story (no choice)", async () => {
    const { text } = await saved();
    const save = JSON.parse(text) as Stored;
    const ended = new StoryRunner(compileInk(CHOICES_EN));
    ended.next();
    ended.choose(2);
    ended.next();
    ended.choose(1);
    expect(ended.next().ended).toBe(true);
    save.ink = ended.snapshot();
    await startsWith(JSON.stringify(save));
  });

  it("a trigger state (no pending id in the header)", async () => {
    const { text } = await saved();
    const save = JSON.parse(text) as Stored;
    const trig = new StoryRunner(compileInk(MAIN_EN));
    save.ink = trig.next().checkpoint ?? "";
    await startsWith(JSON.stringify(save));
  });

  it("version 0 and version 2", async () => {
    const { text } = await saved();
    await startsWith(text, (h) => (h.version = 0));
    await startsWith(text, (h) => (h.version = 2));
  });

  it("a different build id", async () => {
    const { r } = await saved();
    const other = rig(stories(), r.storage, { en: "changed", hu: "changed" });
    expect(await bootKind(other)).toBe("start");
  });

  it("a hu choice save resumes in hu and loads only the hu story", async () => {
    const { r, flow } = await fresh(stories(), "normal", "hu");
    await flow.next();
    expect((await stored(r))?.header.language).toBe("hu");
    const next = reboot(r, stories());
    const back = await resumed(next);
    expect(next.loaded).toEqual(["hu"]);
    expect(options(back.step)).toEqual([
      "Begyújtom a kályhát",
      "Még egyszer körülnézek",
      "Lefekszem",
    ]);
  });

  it("a write that throws: play goes on and the old save is removed", async () => {
    const { r, flow } = await fresh(stories(MAIN_EN));
    await flow.next();
    expect(await stored(r)).not.toBeNull();
    r.storage.failOn.add("set");
    const after = await flow.accept("good");
    expect(after.choices).toHaveLength(2);
    expect(await stored(r)).toBeNull();
  });
});

describe("AC 8: the resumed step is a plain StoryStep", () => {
  it("only lines, choices and ended; no lines, not ended, no trigger fields", async () => {
    const { r, flow } = await fresh();
    await flow.next();
    const back = await resumed(reboot(r, stories()));
    expect(Object.keys(back.step).sort()).toEqual(["choices", "ended", "lines"]);
    expect(back.step.lines).toEqual([]);
    expect(back.step.ended).toBe(false);
  });
});

describe("AC 9: the mode at a choice stop", () => {
  it("setMode at a choice stop is kept after a reboot, and so is the stop", async () => {
    const { r, flow } = await fresh(stories(), "normal");
    const step = await flow.next();
    await flow.setMode("easy");
    const back = await resumed(reboot(r, stories()));
    expect(back.flow.mode).toBe("easy");
    expect(back.step.choices).toEqual(step.choices);
    expect((await stored(r))?.header.game_mode).toBe("easy");
  });

  it("setMode started first, then next() without await: the new stop and the new mode are stored", async () => {
    const { r, flow } = await fresh(stories(), "normal");
    await flow.next();
    flow.choose(0);
    const m = flow.setMode("easy");
    const n = flow.next();
    await Promise.all([m, n]);
    const back = await resumed(reboot(r, stories()));
    expect(options(back.step)).toEqual(["Eat", "Wait"]);
    expect(back.flow.mode).toBe("easy");
  });

  it("next() started first, then setMode without await: the new stop and the new mode are stored", async () => {
    const { r, flow } = await fresh(stories(), "normal");
    await flow.next();
    flow.choose(0);
    const n = flow.next();
    const m = flow.setMode("easy");
    await Promise.all([n, m]);
    const back = await resumed(reboot(r, stories()));
    expect(options(back.step)).toEqual(["Eat", "Wait"]);
    expect(back.flow.mode).toBe("easy");
  });
});

describe("AC 12: the end of the story deletes the save", () => {
  async function toEnd(flow: SaveFlow): Promise<StoryStep> {
    await flow.next();
    flow.choose(2);
    await flow.next();
    flow.choose(1);
    return flow.next();
  }

  it("when next() reaches ended the slot is empty and a reboot shows the start screen", async () => {
    const { r, flow } = await fresh();
    await flow.next();
    expect(await stored(r)).not.toBeNull();
    flow.choose(2);
    await flow.next();
    expect(await stored(r)).not.toBeNull();
    flow.choose(1);
    const end = await flow.next();
    expect(end.ended).toBe(true);
    expect(await stored(r)).toBeNull();
    expect(await bootKind(reboot(r, stories()))).toBe("start");
  });

  it("saveNow() and setMode() after the end leave the slot empty", async () => {
    const { r, flow } = await fresh();
    await toEnd(flow);
    await flow.saveNow();
    await flow.setMode("easy");
    expect(await stored(r)).toBeNull();
  });

  it("a story that ends right after accept deletes a leftover checkpoint (accept path)", async () => {
    const { r, flow } = await fresh(stories(CHAIN));
    await flow.next();
    await flow.accept("good");
    const end = await flow.accept("fair");
    expect(end.ended).toBe(true);
    expect(await stored(r)).toBeNull();
  });

  it("a delete that throws: next() still resolves with the ended step", async () => {
    const { r, flow } = await fresh();
    await flow.next();
    flow.choose(2);
    await flow.next();
    flow.choose(1);
    r.storage.failOn.add("remove");
    const end = await flow.next();
    expect(end.ended).toBe(true);
  });
});

describe("AC 13: every kind of choice stop is saved", () => {
  async function savedMatches(
    r: Rig,
    step: { choices: { index: number; text: string }[] },
  ): Promise<void> {
    const save = await stored(r);
    expect(save).not.toBeNull();
    expect(save?.header.pending).toBeUndefined();
    const back = await resumed(reboot(r, stories()));
    expect(back.step.choices).toEqual(step.choices);
  }

  it("a menu with several options", async () => {
    const { r, flow } = await fresh();
    await savedMatches(r, await flow.next());
  });

  it("a single-option choice", async () => {
    const { r, flow } = await fresh();
    const step = await at(flow, 0, 0);
    expect(step.choices).toHaveLength(1);
    await savedMatches(r, step);
  });

  it("a choice straight after a choice (no lines between)", async () => {
    const { r, flow } = await fresh();
    const step = await at(flow, 2);
    expect(step.lines).toEqual([]);
    expect(options(step)).toEqual(["Rest", "Rise"]);
    await savedMatches(r, step);
  });
});

describe("AC 14: taking a pick back by closing the app", () => {
  it("choose without next, reboot: the same choice, and a different option can be picked", async () => {
    const { r, flow } = await fresh();
    const step = await flow.next();
    flow.choose(1);
    const back = await resumed(reboot(r, stories()));
    expect(back.step.choices).toEqual(step.choices);
    back.flow.choose(2);
    const other = await back.flow.next();
    expect(options(other)).toEqual(["Rest", "Rise"]);
  });

  it("saveNow() between choose() and next() writes nothing", async () => {
    const { r, flow } = await fresh();
    await flow.next();
    const before = await r.storage.inner.get(KEY);
    const count = sets(r);
    flow.choose(0);
    await flow.saveNow();
    expect(sets(r)).toBe(count);
    expect(await r.storage.inner.get(KEY)).toBe(before);
  });
});
