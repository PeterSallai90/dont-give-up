import { describe, expect, it } from "vitest";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { MemoryStorage } from "../src/platform/storage";
import { BANDS } from "../src/story/bands";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import {
  follow,
  normalize,
  play,
  readVars,
  storyJson,
  texts,
  visitsOf,
  type Move,
} from "./helpers/story-day1";

// Issue #34 part b: save and restore on days 2 to 4 (AC 1 resume, AC 5 cabin_cold not replayed).
// Expected to fail until the part b ink lands.

const LANGS = ["en", "hu"] as const;
type Lang = (typeof LANGS)[number];
const last = <T>(xs: T[]): T => xs[xs.length - 1] as T;
const KEY = "dontgiveup.save.1:/dont-give-up/";
const IDS = { en: "en-build", hu: "hu-build" };

const LOOK = ["warmth", "hope", "trust"];

type Plan = Parameters<typeof follow>[1];

const TRIGGERS: { name: string; plan: Plan; id: "fire" | "patch" }[] = [
  { name: "day 2 patch", plan: ["explore", "fire", "poor", "share", "patch"], id: "patch" },
  { name: "day 2 fire", plan: ["explore", "patch", "poor", "share", "fire"], id: "fire" },
  {
    name: "day 3 patch",
    plan: ["explore", "fire", "good", "share", "forage", "one_more_day", "patch"],
    id: "patch",
  },
  {
    name: "day 4 fire",
    plan: [
      "explore",
      "patch",
      "fair",
      "share",
      "forage",
      "one_more_day",
      "loft",
      "one_more_day",
      "fire",
    ],
    id: "fire",
  },
];

async function flowTo(
  lang: Lang,
  trail: Move[],
): Promise<{ storage: MemoryStorage; deps: SaveFlowDeps; flow: SaveFlow; step: StoryStep }> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS, now: () => new Date(0) });
  const deps = { store, loadStory: () => Promise.resolve(storyJson(lang)) };
  const flow = await SaveFlow.newGame(deps, lang, "normal");
  let step = await flow.next();
  for (const m of trail) {
    if ("choose" in m) {
      await flow.choose(m.choose);
      step = await flow.next();
    } else step = await flow.accept(m.band);
  }
  return { storage, deps, flow, step };
}

for (const lang of LANGS) {
  describe("restore on days 2 to 4 (" + lang + ")", () => {
    it.each(TRIGGERS.map((c, i) => [c.name, i] as const))(
      "AC 1: %s: restoring at the trigger and applying each band matches the straight run",
      (_name, i) => {
        const c = TRIGGERS[i] as (typeof TRIGGERS)[number];
        const trail = follow(lang, c.plan);
        const trigger = last(play(lang, trail).steps);
        expect(trigger.minigame).toBe(c.id);
        for (const band of BANDS) {
          const straight = play(lang, [...trail, { band }]);
          const runner = new StoryRunner(storyJson(lang));
          runner.restore(trigger.checkpoint as string, c.id);
          runner.completeMinigame(band);
          const resumed = runner.next();
          const want = last(straight.steps);
          expect(resumed.lines).toEqual(want.lines);
          expect(resumed.choices).toEqual(want.choices);
          expect(resumed.ended).toBe(want.ended);
          expect(readVars(runner)).toEqual(last(straight.vars));
          expect(
            last(straight.vars).cabin_days,
            "the same day's night follows",
          ).toBeGreaterThanOrEqual(2);
        }
      },
    );

    it(
      "AC 1: the #15 save round trip at a day 3 trigger " +
        "resumes there and the band gives the straight run",
      async () => {
        const c = TRIGGERS[2] as (typeof TRIGGERS)[number];
        const trail = follow(lang, c.plan);
        for (const band of BANDS) {
          const { deps } = await flowTo(lang, trail);
          const boot = await SaveFlow.boot(deps);
          expect(boot.kind).toBe("resume");
          if (boot.kind !== "resume") continue;
          expect(boot.step.minigame).toBe(c.id);
          const resumed = await boot.flow.accept(band);
          // The flow's runner reports the look inputs with each line (#107, ADR 0009): the same
          // names, written out here, from an independent runner. A resume that lost them fails.
          const want = last(play(lang, [...trail, { band }], { lineVars: LOOK }).steps);
          expect(want.lines.length).toBeGreaterThan(0);
          expect(resumed.lines).toEqual(want.lines);
          expect(resumed.choices).toEqual(want.choices);
        }
      },
    );

    it("AC 1: a new game reports the look inputs with the lines (no reload)", async () => {
      const c = TRIGGERS[2] as (typeof TRIGGERS)[number];
      const trail = follow(lang, c.plan);
      const { step } = await flowTo(lang, trail);
      const want = last(play(lang, trail, { lineVars: LOOK }).steps);
      expect(want.lines.length).toBeGreaterThan(0);
      expect(step.lines).toEqual(want.lines);
      for (const band of BANDS) {
        const { flow } = await flowTo(lang, trail);
        const after = await flow.accept(band);
        const straight = last(play(lang, [...trail, { band }], { lineVars: LOOK }).steps);
        expect(straight.lines.length).toBeGreaterThan(0);
        expect(after.lines).toEqual(straight.lines);
      }
    });

    it(
      "AC 5: cabin_cold is not replayed after a restore: " +
        "the later warmth 0 night equals the straight run",
      () => {
        const base = follow(lang, [
          "explore",
          "patch",
          "poor",
          "share",
          "forage",
          "one_more_day",
          "loft",
        ]);
        const tail = follow(lang, [
          "explore",
          "patch",
          "poor",
          "share",
          "forage",
          "one_more_day",
          "loft",
          "one_more_day",
          "rest_play",
        ]).slice(base.length);
        const at = play(lang, base);
        expect(last(at.vars).warmth).toBe(1);
        expect(visitsOf(last(at.snaps))["night.cabin_cold"]).toBe(1);
        const straight = play(lang, [...base, ...tail]);
        const runner = new StoryRunner(storyJson(lang));
        runner.restoreChoice(last(at.snaps));
        let step: StoryStep = { lines: [], choices: [], ended: false };
        for (const m of tail) {
          if ("choose" in m) runner.choose(m.choose);
          step = runner.next();
        }
        expect(readVars(runner)).toEqual(last(straight.vars));
        expect(step.lines).toEqual(last(straight.steps).lines);
        expect(readVars(runner).warmth).toBe(0);
        expect(visitsOf(runner.snapshot())["night.cabin_cold"]).toBe(1);
        expect(normalize(texts(step).join(" "))).not.toContain(
          normalize("Someone hid the good quilts"),
        );
      },
    );

    it("AC 12: the gate ends the story and deletes the save slot", async () => {
      const trail = follow(lang, [
        "stay",
        "fire",
        "good",
        "patch",
        "good",
        "share",
        "forage",
        "go_on",
      ]);
      const { storage, step } = await flowTo(lang, trail);
      expect(step.ended).toBe(true);
      expect(await storage.get(KEY)).toBeNull();
    });

    it(
      "AC 1: a save at the day 2 menu resumes " + "at the same menu with no replayed line",
      async () => {
        const trail = follow(lang, ["explore", "fire", "poor", "share"]);
        const { deps, step } = await flowTo(lang, trail);
        const boot = await SaveFlow.boot(deps);
        expect(boot.kind).toBe("resume");
        if (boot.kind !== "resume") return;
        expect(boot.step.choices).toEqual(step.choices);
        expect(boot.step.lines).toHaveLength(0);
      },
    );
  });
}
