import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveFlow, STORAGE_WAIT_MS, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import type { Language } from "../src/i18n";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import { compileInk } from "./helpers/ink-compile";
import { StubStorage } from "./helpers/storage-stubs";

// Issue #35, post-pick save: AC 12 to 21 (ADR 0002 sections 7 and 8).

const KEY = "dontgiveup.save.1:/dont-give-up/";
const IDS = { en: "en-build-1", hu: "hu-build-1" };
const NOW = new Date("2026-11-28T15:00:00.000Z");
const NL = String.fromCharCode(10);
const ink = (...lines: string[]): string => lines.join(NL);

// The menu has four options: a reaction that writes a variable, plays a once-only stitch, has a
// tutorial tag and a scene tag (0); a pick that leads straight to a trigger (1); a pick that leads
// to a choice straight after a choice (2); a pick that leads straight to the end (3).
const REACT = ink(
  "VAR x = 0",
  'VAR mg_fire = ""',
  "-> menu",
  "=== menu ===",
  "Mira stands at the door. # scene: hall",
  "+ [Look closer] -> look",
  "+ [Go to the stove] -> stove",
  "+ [Rest] -> direct",
  "+ [Leave] -> END",
  "=== look ===",
  "~ x = x + 1",
  "She looks around. # tutorial: test_hint",
  "-> once",
  "=== once ===",
  "{ once == 1:",
  "    Dust falls only once.",
  "}",
  "The light shifts. # scene: attic",
  "-> after",
  "=== after ===",
  "+ [Back to the door] -> menu",
  "+ [Stay in the attic] -> single",
  "=== single ===",
  "Quiet.",
  "+ [The only way] -> menu",
  "=== stove ===",
  "She strikes a match. # minigame: fire",
  '{mg_fire == "good": It burns.}',
  "-> menu",
  "=== direct ===",
  "+ [Sit] -> END",
  "+ [Stand] -> menu",
);

// A reaction whose next line is a trigger with no ink variable: the continue throws.
const BAD = ink(
  'VAR mg_fire = ""',
  "-> menu",
  "=== menu ===",
  "Mira stands at the door.",
  "+ [Go] -> bad",
  "=== bad ===",
  "She strikes it. # minigame: nope",
  "-> END",
);

const MENU = ["Look closer", "Go to the stove", "Rest", "Leave"];
const story = compileInk(REACT);
const stories = (en = REACT): Record<Language, string> => ({
  en: compileInk(en),
  hu: compileInk(en),
});

interface Rig {
  storage: StubStorage;
  deps: SaveFlowDeps;
}

function rig(s: Record<Language, string>, storage = new StubStorage(), buildIds = IDS): Rig {
  const store = new SaveStore({ storage, key: KEY, buildIds, now: () => NOW });
  return { storage, deps: { store, loadStory: (lang) => Promise.resolve(s[lang]) } };
}

const reboot = (from: Rig, s = stories()): Rig => rig(s, from.storage);
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const texts = (step: { lines: { text: string }[] }): string[] => step.lines.map((l) => l.text);
const tagsOf = (step: StoryStep): string[] => step.lines.flatMap((l) => l.tags);
const options = (step: { choices: { text: string }[] }): string[] =>
  step.choices.map((c) => c.text);
const count = (r: Rig, op: string): number =>
  r.storage.calls.filter((c) => c.startsWith(op + ":")).length;

interface Stored {
  header: Record<string, unknown>;
  ink: string;
}

async function storedText(r: Rig): Promise<string | null> {
  return r.storage.inner.get(KEY);
}

async function stored(r: Rig): Promise<Stored | null> {
  const raw = await storedText(r);
  return raw === null ? null : (JSON.parse(raw) as Stored);
}

type Kind = "choice" | "post-pick" | "none";

/** The kind of a stored ink state, read from the state alone (ADR 0002 section 7). */
function kindOf(inkState: string, src = REACT): Kind {
  try {
    new StoryRunner(compileInk(src)).restoreChoice(inkState);
    return "choice";
  } catch {
    // not a choice stop
  }
  try {
    new StoryRunner(compileInk(src)).restoreAfterPick(inkState);
    return "post-pick";
  } catch {
    return "none";
  }
}

async function kindStored(r: Rig, src = REACT): Promise<Kind> {
  const s = await stored(r);
  return s ? kindOf(s.ink, src) : "none";
}

async function varOf(r: Rig, name: string): Promise<unknown> {
  const s = await stored(r);
  const probe = new StoryRunner(story);
  probe.restoreChoice(s?.ink ?? "");
  return probe.getVariable(name);
}

async function resumed(r: Rig): Promise<{ flow: SaveFlow; step: StoryStep }> {
  const boot = await SaveFlow.boot(r.deps);
  if (boot.kind !== "resume") throw new Error("expected a resume");
  return { flow: boot.flow, step: boot.step };
}

async function bootKind(r: Rig): Promise<string> {
  return (await SaveFlow.boot(r.deps)).kind;
}

/** A new game, played to the first stop (the menu). */
async function atMenu(
  src = REACT,
  mode: "easy" | "normal" = "normal",
): Promise<{ r: Rig; flow: SaveFlow; step: StoryStep }> {
  const r = rig(stories(src));
  const flow = await SaveFlow.newGame(r.deps, "en", mode);
  const step = await flow.next();
  return { r, flow, step };
}

/** The runs after a pick, compared field by field. */
// Ink draws a new seed per new game; nothing here reads it (no RANDOM, no shuffle).
function seedless(inkState: string | undefined): unknown {
  if (inkState === undefined) return undefined;
  const o = JSON.parse(inkState) as Record<string, unknown>;
  delete o.storySeed;
  return o;
}

function savedSeedless(text: string | null): unknown {
  if (text === null) return null;
  const s = JSON.parse(text) as Stored;
  return { header: s.header, ink: seedless(s.ink) };
}

function sameStep(a: StoryStep, b: StoryStep): void {
  expect(b.lines).toEqual(a.lines);
  expect(b.choices).toEqual(a.choices);
  expect(b.ended).toBe(a.ended);
  expect(b.minigame).toBe(a.minigame);
  expect(seedless(b.checkpoint)).toEqual(seedless(a.checkpoint));
}

const CONTINUE = { lines: [], choices: [], ended: false };

describe("AC 15: the post-pick save", () => {
  it("when choose() resolves a save is stored: header as at the stop, no pending, ink after the pick", async () => {
    const { r, flow } = await atMenu(REACT, "easy");
    const choiceSave = await stored(r);
    expect(await kindStored(r)).toBe("choice");
    await flow.choose(0);
    const save = await stored(r);
    expect(count(r, "set")).toBe(2);
    expect(save?.header).toEqual({
      version: 1,
      storyBuildId: IDS.en,
      language: "en",
      timestamp: NOW.toISOString(),
      game_mode: "easy",
      scene: "hall",
    });
    expect(save?.ink).not.toBe(choiceSave?.ink);
    expect(await kindStored(r)).toBe("post-pick");
  });

  it("choose() resolves only after the write settled", async () => {
    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    let done = false;
    const p = Promise.resolve(flow.choose(0)).then(() => (done = true));
    await tick();
    expect(count(r, "set")).toBe(2);
    expect(done).toBe(false);
    r.storage.holdOn.delete("set");
    r.storage.release();
    await p;
    expect(done).toBe(true);
  });

  it("the reaction's scene tag is not in the header of the post-pick save", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    expect((await stored(r))?.header.scene).toBe("hall");
    expect(flow.scene).toBe("hall");
  });

  it("a pick on a single-option choice and a pick right after another choice are covered the same way", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    await flow.next();
    await flow.choose(1);
    const single = await flow.next();
    expect(options(single)).toEqual(["The only way"]);
    const before = await storedText(r);
    await flow.choose(0);
    expect(await storedText(r)).not.toBe(before);
    expect(await kindStored(r)).toBe("post-pick");

    const b = await atMenu();
    await b.flow.choose(2);
    const direct = await b.flow.next();
    expect(direct.lines).toEqual([]);
    expect(options(direct)).toEqual(["Sit", "Stand"]);
    const beforeDirect = await storedText(b.r);
    await b.flow.choose(1);
    expect(await storedText(b.r)).not.toBe(beforeDirect);
    expect(await kindStored(b.r)).toBe("post-pick");
  });

  it("choose() then next() without awaiting choose: the writes go post-pick, then next stop", async () => {
    const { r, flow } = await atMenu();
    const writes: string[] = [];
    const base = r.storage.inner;
    const set = base.set.bind(base);
    base.set = (key: string, value: string): Promise<void> => {
      writes.push(value);
      return set(key, value);
    };
    void flow.choose(0);
    await flow.next();
    expect(writes).toHaveLength(2);
    expect(kindOf((JSON.parse(writes[0] as string) as Stored).ink)).toBe("post-pick");
    expect(kindOf((JSON.parse(writes[1] as string) as Stored).ink)).toBe("choice");
  });

  it("saveNow() after a pick writes the post-pick state again", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const before = await storedText(r);
    const n = count(r, "set");
    await flow.saveNow();
    expect(count(r, "set")).toBe(n + 1);
    expect(await storedText(r)).toBe(before);
  });

  it("a choice save replaces a post-pick save: pick, next() to a choice, the stored ink is a choice stop", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    expect(await kindStored(r)).toBe("post-pick");
    await flow.next();
    expect(await kindStored(r)).toBe("choice");
    expect((await stored(r))?.header.scene).toBe("attic");
  });
});

describe("AC 13: every pick gets a post-pick save", () => {
  it("each option of the menu", async () => {
    for (let i = 0; i < MENU.length; i++) {
      const { r, flow } = await atMenu();
      const before = await stored(r);
      await flow.choose(i);
      const save = await stored(r);
      expect(save?.header.pending, "option " + i).toBeUndefined();
      expect(save?.ink, "option " + i).not.toBe(before?.ink);
      expect(await kindStored(r), "option " + i).toBe("post-pick");
    }
  });

  it("every option of the choice after the reaction", async () => {
    for (const i of [0, 1]) {
      const { r, flow } = await atMenu();
      await flow.choose(0);
      await flow.next();
      await flow.choose(i);
      expect(await kindStored(r), "option " + i).toBe("post-pick");
    }
  });
});

describe("AC 14: a pick is never lost or taken back, a failed write is never a start screen", () => {
  it("case 1: the write settled, close before the next stop: the continue step, then the same story as the straight run", async () => {
    const straight = await atMenu();
    await straight.flow.choose(1);
    const back = await atMenu();
    await back.flow.choose(1);
    const again = await resumed(reboot(back.r));
    expect(again.step).toEqual(CONTINUE);
    sameStep(await straight.flow.next(), await again.flow.next());
  });

  it("case 1: the picked choice is never shown again and cannot be picked again", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const back = await resumed(reboot(r));
    await back.flow.choose(2);
    expect(count(r, "set")).toBe(2);
    const step = await back.flow.next();
    expect(options(step)).toEqual(["Back to the door", "Stay in the attic"]);
    expect(texts(step)).toContain("She looks around.");
    void flow;
  });

  for (const how of ["throws", "rejects"] as const) {
    it(
      "case 2: the post-pick set " +
        how +
        ": the choice save stays, no remove, a reload shows the same choice",
      async () => {
        const { r, flow, step } = await atMenu();
        r.storage.calls.splice(0);
        const before = await storedText(r);
        if (how === "throws") {
          r.storage.set = (): Promise<void> => {
            throw new Error("blocked");
          };
        } else {
          r.storage.failOn.add("set");
        }
        await expect(flow.choose(0)).resolves.toBeUndefined();
        expect(count(r, "remove")).toBe(0);
        r.storage.failOn.delete("set");
        expect(await storedText(r)).toBe(before);
        const back = await resumed(reboot(r));
        expect(back.step.choices).toEqual(step.choices);
        expect(back.step.lines).toEqual([]);
      },
    );
  }

  it("case 2: saveNow() with a failing set after a pick keeps the stored save and a reboot gives the continue step", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const before = await storedText(r);
    r.storage.failOn.add("set");
    await flow.saveNow();
    r.storage.failOn.delete("set");
    expect(await storedText(r)).toBe(before);
    const back = await resumed(reboot(r));
    expect(back.step).toEqual(CONTINUE);
  });

  it("case 2: play goes on after the failed post-pick write", async () => {
    const { r, flow } = await atMenu();
    r.storage.failOn.add("set");
    await flow.choose(0);
    r.storage.failOn.delete("set");
    const step = await flow.next();
    expect(options(step)).toEqual(["Back to the door", "Stay in the attic"]);
    expect(await kindStored(r)).toBe("choice");
  });

  it("control: a failed choice-save write (AC 7) still removes the older save", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    r.storage.failOn.add("set");
    await flow.next();
    r.storage.failOn.delete("set");
    expect(await storedText(r)).toBeNull();
  });

  it("case 3: the page is killed while the post-pick write is held and dropped: the same choice, stored value whole", async () => {
    const { r, flow, step } = await atMenu();
    r.storage.calls.splice(0);
    const before = await storedText(r);
    r.storage.holdOn.add("set");
    void flow.choose(0);
    await tick();
    expect(await storedText(r)).toBe(before);
    expect(JSON.parse(before as string)).toBeTruthy();
    expect(count(r, "remove")).toBe(0);
    const back = await resumed(reboot(r));
    expect(back.step.choices).toEqual(step.choices);
  });

  it("case 3: the same write applied: the continue step and the reaction", async () => {
    const { r, flow } = await atMenu();
    r.storage.calls.splice(0);
    r.storage.holdOn.add("set");
    const p = flow.choose(0);
    await tick();
    r.storage.holdOn.delete("set");
    r.storage.release();
    await p;
    expect(JSON.parse((await storedText(r)) as string)).toBeTruthy();
    expect(count(r, "remove")).toBe(0);
    const back = await resumed(reboot(r));
    expect(back.step).toEqual(CONTINUE);
    expect(texts(await back.flow.next())).toContain("She looks around.");
  });
});

describe("AC 12 (changed): a pick that leads straight to the end", () => {
  it("the slot holds a post-pick save after choose, is empty after next() reaches ended, and a reboot shows the start screen", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(3);
    expect(await kindStored(r)).toBe("post-pick");
    const end = await flow.next();
    expect(end.ended).toBe(true);
    expect(await storedText(r)).toBeNull();
    expect(await bootKind(reboot(r))).toBe("start");
  });

  it("a reload after the post-pick save replays to ended and deletes the save", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(3);
    const back = await resumed(reboot(r));
    expect(back.step).toEqual(CONTINUE);
    const end = await back.flow.next();
    expect(end.ended).toBe(true);
    expect(await storedText(r)).toBeNull();
    void flow;
  });

  it("Sit at the choice after a choice also ends: post-pick save, then delete", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(2);
    await flow.next();
    await flow.choose(0);
    expect(await kindStored(r)).toBe("post-pick");
    expect((await flow.next()).ended).toBe(true);
    expect(await storedText(r)).toBeNull();
  });
});

describe("AC 16: reload after a post-pick save equals the straight run", () => {
  async function compare(picks: number[]): Promise<void> {
    const a = await atMenu();
    const b = await atMenu();
    for (let k = 0; k < picks.length; k++) {
      const pick = picks[k] as number;
      await a.flow.choose(pick);
      await b.flow.choose(pick);
      const back = await resumed(reboot(b.r));
      expect(back.step).toEqual(CONTINUE);
      const straight = await a.flow.next();
      const replayed = await back.flow.next();
      sameStep(straight, replayed);
      expect(savedSeedless(await storedText(b.r)), "pick " + pick).toEqual(
        savedSeedless(await storedText(a.r)),
      );
      b.flow = back.flow;
    }
  }

  it("the reaction with a variable, once-only stitch and tags", async () => {
    await compare([0]);
  });
  it("pick straight to a trigger", async () => {
    await compare([1]);
  });
  it("pick to a choice straight after a choice", async () => {
    await compare([2]);
  });
  it("pick to the end", async () => {
    await compare([3]);
  });
  it("a longer walk: look, stay, only way, look again", async () => {
    await compare([0, 1, 0, 0]);
  });
});

describe("AC 17: load check of a pending-less save", () => {
  async function bootOn(text: string, src = REACT): Promise<{ kind: string; r: Rig }> {
    const storage = new StubStorage();
    await storage.inner.set(KEY, text);
    const r = rig(stories(src), storage);
    return { kind: await bootKind(r), r };
  }

  async function postPick(src = REACT): Promise<string> {
    const { r, flow } = await atMenu(src);
    await flow.choose(0);
    expect(await kindStored(r, src)).toBe("post-pick");
    return (await storedText(r)) as string;
  }

  async function startUntouched(text: string, src = REACT): Promise<void> {
    const { kind, r } = await bootOn(text, src);
    expect(kind).toBe("start");
    expect(await storedText(r)).toBe(text);
    expect(count(r, "set")).toBe(0);
    expect(count(r, "remove")).toBe(0);
  }

  it("a valid post-pick save resumes and boot writes and removes nothing", async () => {
    const text = await postPick();
    const { kind, r } = await bootOn(text);
    expect(kind).toBe("resume");
    expect(count(r, "set")).toBe(0);
    expect(count(r, "remove")).toBe(0);
    expect(await storedText(r)).toBe(text);
  });

  it("bad JSON, garbage ink, an ended state", async () => {
    await startUntouched("{not json");
    const save = JSON.parse(await postPick()) as Stored;
    save.ink = "this is not a story state";
    await startUntouched(JSON.stringify(save));
    const end = new StoryRunner(story);
    end.next();
    end.choose(3);
    end.next();
    save.ink = end.snapshot();
    await startUntouched(JSON.stringify(save));
  });

  it("version 0 and 2, a build mismatch, a flipped language", async () => {
    const base = JSON.parse(await postPick()) as Stored;
    for (const patch of [
      { version: 0 },
      { version: 2 },
      { storyBuildId: "old" },
      { language: "hu" },
    ]) {
      const save = { ...base, header: { ...base.header, ...patch } };
      await startUntouched(JSON.stringify(save));
    }
  });

  it("a post-pick state whose continue throws counts as corrupted", async () => {
    const text = await postPick(BAD);
    await startUntouched(text, BAD);
  });
});

describe("AC 18: replayed reaction lines", () => {
  it("variables equal the straight run: the reaction's change applies once", async () => {
    const a = await atMenu();
    await a.flow.choose(0);
    await a.flow.next();
    const b = await atMenu();
    await b.flow.choose(0);
    const back = await resumed(reboot(b.r));
    await back.flow.next();
    expect(await varOf(b.r, "x")).toBe(1);
    expect(await varOf(b.r, "x")).toBe(await varOf(a.r, "x"));
  });

  it("the once-only stitch shows once in the replay and not again when the loop comes back", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const back = await resumed(reboot(r));
    const reaction = await back.flow.next();
    expect(texts(reaction)).toEqual([
      "She looks around.",
      "Dust falls only once.",
      "The light shifts.",
    ]);
    await back.flow.choose(0);
    await back.flow.next();
    await back.flow.choose(0);
    const again = await back.flow.next();
    expect(texts(again)).toEqual(["She looks around.", "The light shifts."]);
    expect(await varOf(r, "x")).toBe(2);
  });

  it("the tutorial tag is in the replayed lines' tags, silently", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const back = await resumed(reboot(r));
    expect(tagsOf(await back.flow.next())).toContain("tutorial: test_hint");
  });

  it("flow.scene is the saved scene before next() and the reaction's scene after it", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const back = await resumed(reboot(r));
    expect(back.flow.scene).toBe("hall");
    await back.flow.next();
    expect(back.flow.scene).toBe("attic");
  });

  it("two reboots in a row on the same post-pick save give the same replay", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    const one = await resumed(reboot(r));
    const two = await resumed(reboot(r));
    sameStep(await one.flow.next(), await two.flow.next());
    void flow;
  });
});

describe("AC 19: a pick that leads straight to a trigger", () => {
  it("a reload replays the reaction lines, reaches the trigger and writes its checkpoint; another reload resumes there", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(1);
    expect(await kindStored(r)).toBe("post-pick");
    const back = await resumed(reboot(r));
    const trigger = await back.flow.next();
    expect(texts(trigger)).toEqual(["She strikes a match."]);
    expect(trigger.minigame).toBe("fire");
    const save = await stored(r);
    expect(save?.header.pending).toBe("fire");
    expect(save?.ink).toBe(trigger.checkpoint);
    const again = await resumed(reboot(r));
    expect(again.step.minigame).toBe("fire");
    void flow;
  });
});

describe("AC 9 (changed): a mode tap and a pick", () => {
  for (const order of ["pick first", "mode first"] as const) {
    it(
      "started without await, " +
        order +
        ": the stored save is the post-pick state with the new mode",
      async () => {
        const { r, flow } = await atMenu(REACT, "normal");
        if (order === "pick first") {
          void flow.choose(0);
          void flow.setMode("easy");
        } else {
          void flow.setMode("easy");
          void flow.choose(0);
        }
        await tick();
        await tick();
        expect(await kindStored(r)).toBe("post-pick");
        expect((await stored(r))?.header.game_mode).toBe("easy");
      },
    );
  }
});

describe("AC 20: storage never blocks the story", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("the bound is a positive constant of at most 2 seconds", () => {
    expect(STORAGE_WAIT_MS).toBeGreaterThan(0);
    expect(STORAGE_WAIT_MS).toBeLessThanOrEqual(2000);
  });

  it("a held set: choose() resolves at the bound and not before", async () => {
    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    let done = false;
    void Promise.resolve(flow.choose(0)).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  it("a held set: next() to a choice resolves within the bound with the right step", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    r.storage.holdOn.add("set");
    let got: StoryStep | undefined;
    void flow.next().then((s) => (got = s));
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    expect(options(got as StoryStep)).toEqual(["Back to the door", "Stay in the attic"]);
  });

  it("a held set: accept() to a choice resolves within the bound", async () => {
    const r = rig(
      stories(ink('VAR mg_fire = ""', "She strikes it. # minigame: fire", "+ [On] -> END")),
    );
    const flow = await SaveFlow.newGame(r.deps, "en", "normal");
    await flow.next();
    r.storage.holdOn.add("set");
    let got: StoryStep | undefined;
    void flow.accept("good").then((s) => (got = s));
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    expect(options(got as StoryStep)).toEqual(["On"]);
  });

  it("a held remove: next() to ended resolves within the bound", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(3);
    r.storage.holdOn.add("remove");
    let got: StoryStep | undefined;
    void flow.next().then((s) => (got = s));
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    expect(got?.ended).toBe(true);
  });

  it("a stuck set stays queued: later saves are attempted in call order and the last one is the stored save", async () => {
    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    void flow.choose(0);
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    let got: StoryStep | undefined;
    void flow.next().then((s) => (got = s));
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    expect(got).toBeDefined();
    r.storage.holdOn.delete("set");
    r.storage.release();
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS);
    expect(count(r, "set")).toBe(3);
    expect(await kindStored(r)).toBe("choice");
    expect((await stored(r))?.header.scene).toBe("attic");
  });

  it("no timer is left pending after writes that settle in time", async () => {
    const { flow } = await atMenu();
    await flow.choose(0);
    await flow.next();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("AC 21: a second tap does not change the pick", () => {
  it("held set: choose(0) three times over, neither throws, one write; release: all equal the straight run of the first pick", async () => {
    const straight = await atMenu();
    await straight.flow.choose(0);
    const straightText = await storedText(straight.r);
    const straightNext = await straight.flow.next();

    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    const a = flow.choose(0);
    const b = flow.choose(0);
    const c = flow.choose(1);
    await tick();
    expect(count(r, "set")).toBe(2);
    r.storage.holdOn.delete("set");
    r.storage.release();
    await Promise.all([a, b, c]);
    expect(count(r, "set")).toBe(2);
    expect(savedSeedless(await storedText(r))).toEqual(savedSeedless(straightText));
    sameStep(straightNext, await flow.next());
  });

  it("choose(1) while next() runs is ignored", async () => {
    const straight = await atMenu();
    await straight.flow.choose(0);
    const straightNext = await straight.flow.next();
    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    const p = flow.choose(0);
    const n = flow.next();
    void flow.choose(1);
    await tick();
    r.storage.holdOn.delete("set");
    r.storage.release();
    await p;
    sameStep(straightNext, await n);
    expect(count(r, "set")).toBe(3);
  });

  it("after next() returned the picks of the new stop work and write", async () => {
    const { r, flow } = await atMenu();
    await flow.choose(0);
    await flow.next();
    const n = count(r, "set");
    await flow.choose(0);
    expect(count(r, "set")).toBe(n + 1);
    expect(await kindStored(r)).toBe("post-pick");
  });

  it("a boot on a post-pick save, then choose(0) before next(): ignored", async () => {
    const a = await atMenu();
    await a.flow.choose(0);
    const straightNext = await a.flow.next();
    const b = await atMenu();
    await b.flow.choose(0);
    const back = await resumed(reboot(b.r));
    const n = count(b.r, "set");
    await back.flow.choose(0);
    await back.flow.choose(1);
    expect(count(b.r, "set")).toBe(n);
    sameStep(straightNext, await back.flow.next());
  });

  it("next() without awaiting choose(): the reaction comes only after the held post-pick write is released", async () => {
    const { r, flow } = await atMenu();
    r.storage.holdOn.add("set");
    void flow.choose(0);
    let step: StoryStep | undefined;
    void flow.next().then((s) => (step = s));
    await tick();
    expect(step).toBeUndefined();
    r.storage.release();
    await tick();
    await tick();
    expect(await kindStored(r)).toBe("post-pick");
    r.storage.holdOn.delete("set");
    r.storage.release();
    await tick();
    await tick();
    expect(step).toBeDefined();
  });
});
