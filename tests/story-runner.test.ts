import { describe, expect, it } from "vitest";
import type { Band } from "../src/story/bands";
import { StoryRunner } from "../src/story/runner";
import { compileLanguage } from "../tools/ink";
import { runnerFromInk } from "./helpers/ink-fixture";

function runner(lang: string): StoryRunner {
  const { story } = compileLanguage(lang);
  if (!story) throw new Error(`story for ${lang} did not compile`);
  return new StoryRunner(story.ToJson() ?? "");
}

const BANDS_INK = `
{mg_fire == "good": The fire roars.}
{mg_fire == "fair": The fire holds.}
{mg_fire == "poor": The fire sputters.}
`;

const FIRE = `
VAR mg_fire = ""
VAR mg_patch = ""
-> lodge
=== lodge ===
The lodge is cold.
She holds the match. # minigame: fire
${BANDS_INK}
-> after
=== after ===
Morning comes.
+ [Go out] -> END
`;

const TWICE = `
VAR mg_fire = ""
VAR mg_patch = ""
-> lodge
=== lodge ===
She holds the match. # minigame: fire
{mg_fire == "poor": The fire sputters.}
{mg_fire == "fair": The fire holds.}
She lifts the patch. # minigame: patch
{mg_patch == "good": The roof holds.}
-> END
`;

const lines = (s: { lines: { text: string }[] }): string[] => s.lines.map((l) => l.text);

describe("StoryRunner on the real story", () => {
  it("offers the first choices and changes a variable when one is chosen", () => {
    for (const lang of ["en", "hu"]) {
      const r = runner(lang);
      const first = r.next();
      expect(first.choices.length).toBeGreaterThan(1);
      const names = ["warmth", "food", "hope", "trust", "memory", "camp", "trunk"];
      const before = names.map((n) => r.getVariable(n));
      r.choose(0);
      r.next();
      expect(names.map((n) => r.getVariable(n))).not.toEqual(before);
    }
  });

  it("a choice that raises a variable shows in getVariable (inline fixture)", () => {
    const r = runnerFromInk("VAR warmth = 2\n+ [Burn it]\n  ~ warmth = warmth + 2\n  -> END\n");
    r.next();
    const before = Number(r.getVariable("warmth"));
    r.choose(0);
    r.next();
    expect(Number(r.getVariable("warmth"))).toBeGreaterThan(before);
  });
});

describe("AC 1: stop at the trigger", () => {
  it("stops right after the tagged line and returns minigame id with the lead-in lines", () => {
    const r = runnerFromInk(FIRE);
    const step = r.next();
    expect(step.minigame).toBe("fire");
    expect(lines(step)).toEqual(["The lodge is cold.", "She holds the match."]);
    expect(step.choices).toEqual([]);
    expect(r.getVariable("mg_fire")).toBe("");
  });

  it("a story without the tag behaves as before and has no minigame field", () => {
    const r = runnerFromInk("Hello.\n+ [A] -> END\n+ [B] -> END\n");
    const step = r.next();
    expect(step).not.toHaveProperty("minigame");
    expect(step).not.toHaveProperty("checkpoint");
    expect(lines(step)).toEqual(["Hello."]);
    expect(step.choices.map((c) => c.text)).toEqual(["A", "B"]);
    expect(step.ended).toBe(false);
  });

  it("still stops when the trigger is the first line of a stitch", () => {
    const r = runnerFromInk(
      `VAR mg_fire = ""\n-> k.s\n=== k ===\n= s\nShe strikes it. # minigame: fire\nDone.\n-> END\n`,
    );
    const step = r.next();
    expect(step.minigame).toBe("fire");
    expect(lines(step)).toEqual(["She strikes it."]);
  });
});

describe("AC 2: tags per line", () => {
  it("gives { text, tags } with only the tags of that line", () => {
    const r = runnerFromInk(
      "First. # scene: kitchen\nSecond.\nThird. # mood: calm\n+ [Go] -> END\n",
    );
    expect(r.next().lines).toEqual([
      { text: "First.", tags: ["scene: kitchen"] },
      { text: "Second.", tags: [] },
      { text: "Third.", tags: ["mood: calm"] },
    ]);
  });

  it("keeps a line with empty text but with tags, drops one with neither", () => {
    const r = runnerFromInk("-> a\n=== a ===\n# scene: kitchen\n-> b\n=== b ===\nText.\n-> END\n");
    const step = r.next();
    // own-line tag attaches to the next text line, so no empty-text entry here
    expect(step.lines.every((l) => l.text !== "" || l.tags.length > 0)).toBe(true);
    expect(step.lines.length).toBeGreaterThan(0);
  });

  it("has no flat tags list on the step", () => {
    const step = runnerFromInk("Hi. # a: b\n-> END\n").next();
    expect(step).not.toHaveProperty("tags");
  });
});

describe("AC 3: own-line tag", () => {
  it("reports the tag on the next text line (the band line), as inkjs does", () => {
    const r = runnerFromInk(
      `VAR mg_fire = ""\nShe holds the match.\n# minigame: fire\nThe fire sputters.\n-> END\n`,
    );
    const step = r.next();
    expect(step.minigame).toBe("fire");
    expect(step.lines[0]).toEqual({ text: "She holds the match.", tags: [] });
    const last = step.lines[step.lines.length - 1];
    expect(last?.tags).toEqual(["minigame: fire"]);
    expect(last?.text).toBe("The fire sputters.");
  });

  it("stops on a tag-only line when the divert reaches no text line", () => {
    const r = runnerFromInk(`VAR mg_fire = ""\n-> a\n=== a ===\n# minigame: fire\n-> END\n`);
    const step = r.next();
    expect(step.minigame).toBe("fire");
    expect(step.lines).toEqual([{ text: "", tags: ["minigame: fire"] }]);
  });
});

describe("AC 4: ended", () => {
  it("a trigger step has no choices and is not ended", () => {
    const step = runnerFromInk(FIRE).next();
    expect(step.choices).toEqual([]);
    expect(step.ended).toBe(false);
  });

  it("is true only at the real end of the story", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("good");
    const after = r.next();
    expect(after.ended).toBe(false);
    expect(after.choices.length).toBe(1);
    r.choose(0);
    const end = r.next();
    expect(end.ended).toBe(true);
    expect(end.choices).toEqual([]);
    expect(end.minigame).toBeUndefined();
  });
});

describe("AC 5: pending state", () => {
  it("stops even when mg_fire already holds an older band", () => {
    const r = runnerFromInk(FIRE);
    r.setVariable("mg_fire", "good");
    const step = r.next();
    expect(step.minigame).toBe("fire");
    expect(lines(step)).not.toContain("The fire roars.");
  });

  it("next() and choose() throw while pending", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    expect(() => r.next()).toThrow();
    expect(() => r.choose(0)).toThrow();
  });
});

describe("AC 6: atomic completion", () => {
  it("writes the band and the next step continues after the tag", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("fair");
    expect(r.getVariable("mg_fire")).toBe("fair");
    const step = r.next();
    expect(lines(step)).toContain("The fire holds.");
    expect(lines(step)).not.toContain("She holds the match.");
    expect(lines(step)).not.toContain("The fire roars.");
  });

  it("clears pending so the story goes on", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("good");
    expect(() => r.next()).not.toThrow();
  });
});

describe("AC 7: validation and poor", () => {
  it("rejects a band outside the list and writes nothing", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    expect(() => r.completeMinigame("" as Band)).toThrow();
    expect(() => r.completeMinigame("great" as Band)).toThrow();
    expect(r.getVariable("mg_fire")).toBe("");
    expect(() => r.next()).toThrow(); // still pending
    r.completeMinigame("poor"); // and still completable
    expect(r.getVariable("mg_fire")).toBe("poor");
  });

  it("throws when nothing is pending and writes nothing", () => {
    const r = runnerFromInk(FIRE);
    expect(() => r.completeMinigame("good")).toThrow();
    expect(r.getVariable("mg_fire")).toBe("");
    r.next();
    r.completeMinigame("good");
    expect(() => r.completeMinigame("poor")).toThrow();
    expect(r.getVariable("mg_fire")).toBe("good");
  });

  it("next() throws when mg_<id> does not exist, then keeps throwing the same error", () => {
    const r = runnerFromInk("She holds the match. # minigame: fire\n-> END\n");
    let first: unknown;
    try {
      r.next();
    } catch (e) {
      first = e;
    }
    expect(first).toBeInstanceOf(Error);
    let second: unknown;
    try {
      r.next();
    } catch (e) {
      second = e;
    }
    expect(second).toBe(first);
    expect(() => r.completeMinigame("good")).toThrow();
    expect(() => r.choose(0)).toThrow();
  });

  it("next() throws on a malformed tag and on two minigame tags on one line", () => {
    const bad = runnerFromInk('VAR mg_fire = ""\nShe holds it. # minigame:\n-> END\n');
    expect(() => bad.next()).toThrow();
    expect(() => bad.next()).toThrow();
    const two = runnerFromInk(
      'VAR mg_fire = ""\nVAR mg_patch = ""\nShe holds it. # minigame: fire # minigame: patch\n-> END\n',
    );
    expect(() => two.next()).toThrow();
    expect(() => two.completeMinigame("good")).toThrow();
  });

  it("two tagged lines are two stops", () => {
    const r = runnerFromInk(TWICE);
    expect(r.next().minigame).toBe("fire");
    r.completeMinigame("fair");
    const second = r.next();
    expect(second.minigame).toBe("patch");
    expect(lines(second)).toContain("The fire holds.");
    r.completeMinigame("good");
    const last = r.next();
    expect(lines(last)).toContain("The roof holds.");
    expect(last.ended).toBe(true);
  });

  it("poor continues on the poor branch, no dead end", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("poor");
    const step = r.next();
    expect(lines(step)).toContain("The fire sputters.");
    expect(step.choices.length).toBe(1);
  });
});

describe("AC 8: checkpoint and restore", () => {
  function atTrigger(): { r: StoryRunner; checkpoint: string } {
    const r = runnerFromInk(FIRE);
    const step = r.next();
    const checkpoint = step.checkpoint;
    if (checkpoint === undefined) throw new Error("trigger step has no checkpoint");
    return { r, checkpoint };
  }

  it("the trigger step carries a checkpoint string", () => {
    const { checkpoint } = atTrigger();
    expect(typeof checkpoint).toBe("string");
    expect(() => JSON.parse(checkpoint)).not.toThrow();
  });

  it("restore returns an empty-lines trigger step with the same checkpoint", () => {
    const { r, checkpoint } = atTrigger();
    r.completeMinigame("good");
    r.next();
    r.choose(0);
    r.next();
    const step = r.restore(checkpoint, "fire");
    expect(step).toEqual({
      lines: [],
      choices: [],
      ended: false,
      minigame: "fire",
      checkpoint,
    });
  });

  it("restore, then next() throws, then completeMinigame continues after the tag", () => {
    const { r, checkpoint } = atTrigger();
    r.completeMinigame("good");
    r.next();
    r.restore(checkpoint, "fire");
    expect(() => r.next()).toThrow();
    r.completeMinigame("fair");
    const step = r.next();
    expect(lines(step)).toContain("The fire holds.");
    expect(lines(step)).not.toContain("She holds the match.");
  });

  it("works on a fresh runner too (restore after an app restart)", () => {
    const { checkpoint } = atTrigger();
    const fresh = runnerFromInk(FIRE);
    fresh.restore(checkpoint, "fire");
    fresh.completeMinigame("poor");
    expect(lines(fresh.next())).toContain("The fire sputters.");
  });

  it("an invalid checkpoint throws and leaves the runner as it was", () => {
    const { r } = atTrigger();
    expect(() => r.restore("not json", "fire")).toThrow();
    expect(() => r.next()).toThrow(); // still pending
    r.completeMinigame("good");
    expect(lines(r.next())).toContain("The fire roars.");
  });

  it("an id with no mg_<id> variable throws and leaves the runner as it was", () => {
    const { r, checkpoint } = atTrigger();
    expect(() => r.restore(checkpoint, "nope")).toThrow();
    expect(() => r.next()).toThrow(); // still pending
    r.completeMinigame("good");
    expect(r.getVariable("mg_fire")).toBe("good");
  });

  it("a bad id throws and leaves a not-pending runner not pending", () => {
    const r = runnerFromInk(FIRE);
    const cp = JSON.stringify({});
    expect(() => r.restore(cp, "Fire")).toThrow();
    const step = r.next();
    expect(step.minigame).toBe("fire");
  });

  it("no longer has save() and load()", () => {
    const r = runnerFromInk(FIRE) as unknown as Record<string, unknown>;
    expect(r.save).toBeUndefined();
    expect(r.load).toBeUndefined();
  });
});

describe("snapshot (AC 17 of #16)", () => {
  const readVar = (json: string, name: string): unknown => {
    const fresh = runnerFromInk(FIRE);
    fresh.restore(json, "fire");
    return fresh.getVariable(name);
  };

  it("a snapshot taken right after completeMinigame holds the band", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("good");
    expect(readVar(r.snapshot(), "mg_fire")).toBe("good");
  });

  it("a variable written behind an open look-ahead survives in the snapshot", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.setVariable("mg_patch", "fair");
    expect(readVar(r.snapshot(), "mg_patch")).toBe("fair");
  });

  it("a snapshot at the trigger equals the step checkpoint", () => {
    const r = runnerFromInk(FIRE);
    const step = r.next();
    expect(r.snapshot()).toBe(step.checkpoint);
  });

  it("a snapshot after the band restores with the band kept", () => {
    const r = runnerFromInk(FIRE);
    r.next();
    r.completeMinigame("fair");
    const snap = r.snapshot();
    const r2 = runnerFromInk(FIRE);
    r2.restore(snap, "fire");
    expect(r2.getVariable("mg_fire")).toBe("fair");
  });

  it("restore on a runner that has already stepped, then completeMinigame and next, reads the right branch", () => {
    const r = runnerFromInk(FIRE);
    const checkpoint = r.next().checkpoint ?? "";
    r.completeMinigame("poor");
    r.next();
    r.restore(checkpoint, "fire");
    expect(r.getVariable("mg_fire")).toBe("");
    r.completeMinigame("good");
    const step = r.next();
    expect(lines(step)).toContain("The fire roars.");
    expect(lines(step)).not.toContain("The fire sputters.");
  });
});

// Issue #35: restoreChoice loads an ink state saved at a choice stop.
describe("restoreChoice (#35)", () => {
  const NL = String.fromCharCode(10);
  const SRC = [
    'VAR mg_fire = ""',
    "-> lodge",
    "=== lodge ===",
    "The lodge is cold.",
    "+ [Light it] -> fire",
    "+ [Wait] -> END",
    "=== fire ===",
    "She holds the match. # minigame: fire",
    "-> END",
  ].join(NL);

  function atChoice(): {
    runner: StoryRunner;
    state: string;
    choices: { index: number; text: string }[];
  } {
    const runner = runnerFromInk(SRC);
    const step = runner.next();
    return { runner, state: runner.snapshot(), choices: step.choices };
  }

  it("round trip: a fresh runner shows the same choices, with no lines, and plays on like the original", () => {
    const a = atChoice();
    const b = runnerFromInk(SRC);
    const step = b.restoreChoice(a.state);
    expect(step).toEqual({ lines: [], choices: a.choices, ended: false });
    a.runner.choose(0);
    b.choose(0);
    const straight = a.runner.next();
    const again = b.next();
    expect(again.minigame).toBe("fire");
    expect(again.lines).toEqual(straight.lines);
    expect(again.checkpoint).toBe(straight.checkpoint);
  });

  it("no trigger is pending after it, so choose() works at once", () => {
    const b = runnerFromInk(SRC);
    b.restoreChoice(atChoice().state);
    expect(() => b.choose(1)).not.toThrow();
    expect(b.next().ended).toBe(true);
  });

  it("throws on a trigger state, and the runner keeps its old state", () => {
    const trigger = runnerFromInk(SRC);
    trigger.next();
    trigger.choose(0);
    const checkpoint = trigger.next().checkpoint as string;
    const b = atChoice();
    const before = b.runner.snapshot();
    expect(() => b.runner.restoreChoice(checkpoint)).toThrow();
    expect(b.runner.snapshot()).toBe(before);
    b.runner.choose(1);
    expect(b.runner.next().ended).toBe(true);
  });

  it("throws on a state that can still continue (not yet advanced)", () => {
    const fresh = runnerFromInk(SRC);
    const start = fresh.snapshot();
    const b = atChoice();
    const before = b.runner.snapshot();
    expect(() => b.runner.restoreChoice(start)).toThrow();
    expect(b.runner.snapshot()).toBe(before);
  });

  it("throws on a state with no choice (the end of the story)", () => {
    const ended = atChoice();
    ended.runner.choose(1);
    ended.runner.next();
    const b = runnerFromInk(SRC);
    expect(() => b.restoreChoice(ended.runner.snapshot())).toThrow();
  });

  it("throws on garbage and on empty text", () => {
    const b = atChoice();
    const before = b.runner.snapshot();
    expect(() => b.runner.restoreChoice("not a story state")).toThrow();
    expect(() => b.runner.restoreChoice("")).toThrow();
    expect(b.runner.snapshot()).toBe(before);
  });

  it("throws while a trigger is pending, and the trigger stays pending", () => {
    const r = runnerFromInk(SRC);
    r.next();
    r.choose(0);
    r.next();
    expect(() => r.restoreChoice(atChoice().state)).toThrow();
    expect(() => r.next()).toThrow(/pending/);
  });

  it("throws after a runner failure", () => {
    const r = runnerFromInk(["-> l", "=== l ===", "Strike. # minigame: nope", "-> END"].join(NL));
    expect(() => r.next()).toThrow();
    expect(() => r.restoreChoice(atChoice().state)).toThrow();
  });
});

// Issue #35: restoreAfterPick loads an ink state saved right after a pick.
describe("restoreAfterPick (#35)", () => {
  const NL = String.fromCharCode(10);
  const SRC = [
    'VAR mg_fire = ""',
    "VAR x = 0",
    "-> lodge",
    "=== lodge ===",
    "The lodge is cold.",
    "+ [Light it] -> fire",
    "+ [Wait] -> END",
    "=== fire ===",
    "~ x = x + 1",
    "She holds the match. # minigame: fire",
    "-> END",
  ].join(NL);

  function afterPick(): { runner: StoryRunner; state: string } {
    const runner = runnerFromInk(SRC);
    runner.next();
    runner.choose(0);
    return { runner, state: runner.snapshot() };
  }

  it("round trip: a fresh runner continues like the original, with the variable changed once", () => {
    const a = afterPick();
    const b = runnerFromInk(SRC);
    expect(b.restoreAfterPick(a.state)).toEqual({ lines: [], choices: [], ended: false });
    const straight = a.runner.next();
    const again = b.next();
    expect(again.lines).toEqual(straight.lines);
    expect(again.minigame).toBe("fire");
    expect(again.checkpoint).toBe(straight.checkpoint);
    expect(b.getVariable("x")).toBe(1);
  });

  it("throws on a choice-stop state, and the runner keeps its old state", () => {
    const stop = runnerFromInk(SRC);
    stop.next();
    const choiceState = stop.snapshot();
    const b = afterPick();
    const before = b.runner.snapshot();
    expect(() => b.runner.restoreAfterPick(choiceState)).toThrow();
    expect(b.runner.snapshot()).toBe(before);
    expect(b.runner.next().minigame).toBe("fire");
  });

  it("throws on an ended state, garbage and empty text", () => {
    const ended = runnerFromInk(SRC);
    ended.next();
    ended.choose(1);
    ended.next();
    const state = ended.snapshot();
    const b = afterPick();
    const before = b.runner.snapshot();
    expect(() => b.runner.restoreAfterPick(state)).toThrow();
    expect(() => b.runner.restoreAfterPick("not a story state")).toThrow();
    expect(() => b.runner.restoreAfterPick("")).toThrow();
    expect(b.runner.snapshot()).toBe(before);
  });

  it("throws while a trigger is pending, and the trigger stays pending", () => {
    const r = runnerFromInk(SRC);
    r.next();
    r.choose(0);
    r.next();
    expect(() => r.restoreAfterPick(afterPick().state)).toThrow();
    expect(() => r.next()).toThrow(/pending/);
  });

  it("throws after a runner failure", () => {
    const r = runnerFromInk(["-> l", "=== l ===", "Strike. # minigame: nope", "-> END"].join(NL));
    expect(() => r.next()).toThrow();
    expect(() => r.restoreAfterPick(afterPick().state)).toThrow();
  });
});
