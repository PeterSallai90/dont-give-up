import { describe, expect, it } from "vitest";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import { compileInk } from "./helpers/ink-compile";

// #107 AC 1 on the runner (ADR 0009 decision 1): new StoryRunner(json, { lineVars }) gives every
// line the values of those variables as they were when ink produced the line. The replay of all
// paths of the real story is in tests/story-look-paths.test.ts.

type Ctor = new (json: string, options?: { lineVars?: readonly string[] }) => StoryRunner;
const Runner = StoryRunner as unknown as Ctor;

const SRC = [
  "VAR warmth = 3",
  "VAR hope = 2",
  "VAR trust = 5",
  "VAR other = 7",
  'VAR mg_fire = ""',
  "Line one. # cast: mira",
  "~ hope = hope + 7",
  "Line two. # cast: lili",
  "~ warmth = warmth + 1",
  "~ trust = 0",
  "Line three.",
  "* [Go on] -> next",
  "=== next ===",
  "~ hope = 1",
  "Line four. # cast: dani",
  "She holds the match. # minigame: fire",
  "~ other = 99",
  "After the round.",
  "-> END",
].join("\n");
const JSON_ = compileInk(SRC);
const LV = ["warmth", "hope", "trust"];

const varsOf = (s: StoryStep): unknown[] => s.lines.map((l) => (l as { vars?: unknown }).vars);

describe("AC 1: the runner reports the look inputs with every line", () => {
  it(
    "each line has the values right after it was " +
      "produced, not the values at the end of the step",
    () => {
      const r = new Runner(JSON_, { lineVars: LV });
      const step = r.next();
      expect(step.lines.map((l) => l.text)).toEqual(["Line one.", "Line two.", "Line three."]);
      expect(varsOf(step)).toEqual([
        { warmth: 3, hope: 2, trust: 5 },
        { warmth: 3, hope: 9, trust: 5 },
        { warmth: 4, hope: 9, trust: 0 },
      ]);
      expect(r.getVariable("trust")).toBe(0);
    },
  );

  it("the values are a copy: a later line does not change an earlier line's vars", () => {
    const r = new Runner(JSON_, { lineVars: LV });
    const [one, , three] = r.next().lines as unknown as { vars: Record<string, number> }[];
    expect(one?.vars.hope).toBe(2);
    expect(three?.vars.hope).toBe(9);
  });

  it("only the named variables are in vars, in whatever order they were named", () => {
    const r = new Runner(JSON_, { lineVars: ["trust", "other"] });
    expect(varsOf(r.next())).toEqual([
      { trust: 5, other: 7 },
      { trust: 5, other: 7 },
      { trust: 0, other: 7 },
    ]);
  });

  it("works on the steps after a choice and on the trigger step", () => {
    const r = new Runner(JSON_, { lineVars: LV });
    r.next();
    r.choose(0);
    const second = r.next();
    expect(second.minigame).toBe("fire");
    expect(second.lines.map((l) => l.text)).toEqual(["Line four.", "She holds the match."]);
    expect(varsOf(second)).toEqual([
      { warmth: 4, hope: 1, trust: 0 },
      { warmth: 4, hope: 1, trust: 0 },
    ]);
    r.completeMinigame("good");
    const third = r.next();
    expect(third.lines.map((l) => l.text)).toEqual(["After the round."]);
    expect(varsOf(third)).toEqual([{ warmth: 4, hope: 1, trust: 0 }]);
  });

  it("works after restore and restoreChoice", () => {
    const a = new Runner(JSON_, { lineVars: LV });
    a.next();
    const choiceState = a.snapshot();
    const b = new Runner(JSON_, { lineVars: LV });
    b.restoreChoice(choiceState);
    b.choose(0);
    expect(varsOf(b.next())[0]).toEqual({ warmth: 4, hope: 1, trust: 0 });
  });
});

describe("AC 1: without lineVars the lines are exactly what they were", () => {
  it("a line is text and tags only: no vars key, no undefined", () => {
    const r = new Runner(JSON_);
    const step = r.next();
    expect(step.lines).toEqual([
      { text: "Line one.", tags: ["cast: mira"] },
      { text: "Line two.", tags: ["cast: lili"] },
      { text: "Line three.", tags: [] },
    ]);
    for (const l of step.lines) expect(Object.keys(l).sort()).toEqual(["tags", "text"]);
  });

  it("an empty lineVars list is the same as none", () => {
    const r = new Runner(JSON_, { lineVars: [] });
    for (const l of r.next().lines) expect(Object.keys(l).sort()).toEqual(["tags", "text"]);
  });
});
