import { describe, expect, it } from "vitest";
import type { StoryStep } from "../src/story/runner";
import {
  follow,
  normalize,
  optionKinds,
  play,
  readVars,
  texts,
  type Kind,
  type Move,
  type Played,
  type Vars,
} from "./helpers/story-day1";

// Issue #34 part b: targeted plans through StoryRunner (AC 1, 2, 3, 5, 6, 8, 10, 12). Expected to
// fail until the part b ink lands.

const LANGS = ["en", "hu"] as const;
type Lang = (typeof LANGS)[number];
const last = <T>(xs: T[]): T => xs[xs.length - 1] as T;

const T = {
  en: {
    barley: "thin barley",
    nightLow: "one heap under every coat",
    quilts: "Someone hid the good quilts",
    dogOurs: "Patch sleeps across the doorway",
    dogNone: "sighs in his sleep",
    forced: "A lodge is no place for a whole winter",
  },
  hu: {
    barley: "híg árpakása",
    nightLow: "Egy kupacban alszanak",
    quilts: "",
    dogOurs: "Foltos keresztben alszik az ajtó előtt",
    dogNone: "nagyot sóhajt álmában",
    forced: "",
  },
} as const;

const AGAIN = ["again", "this time", "megint", "ezúttal", "újra"];

type Plan = (Kind | "poor" | "fair" | "good")[];
const lines = (p: Played): string[] => texts(last(p.steps));
const has = (ls: string[], s: string): boolean => normalize(ls.join(" ")).includes(normalize(s));

/** The lines of one step that the other variant lacks, and the other way round. */
function diff(a: string[], b: string[]): { onlyA: string[]; onlyB: string[] } {
  return { onlyA: a.filter((x) => !b.includes(x)), onlyB: b.filter((x) => !a.includes(x)) };
}

/** Plays a plan to a menu, sets variables there, picks the first option of the kind and returns the step. */
function pickWith(
  lang: string,
  plan: Plan,
  set: Record<string, string | number>,
  kind: Kind,
): StoryStep {
  const trail = follow(lang, plan);
  const index = optionKinds(lang, trail).indexOf(kind);
  if (index < 0) throw new Error("no " + kind + " here");
  const p = play(lang, trail);
  for (const [k, v] of Object.entries(set)) p.runner.setVariable(k, v);
  p.runner.choose((last(p.steps).choices[index] as { index: number }).index);
  return p.runner.next();
}

const BASE: Plan = ["explore", "fire", "poor", "share"]; // the day 2 menu (cabin_days 1), dog ours
const DAY3: Plan = [...BASE, "forage", "one_more_day"]; // the day 3 menu (cabin_days 2)
const DAY4: Plan = [...DAY3, "loft", "one_more_day"]; // the day 4 menu (cabin_days 3)

for (const lang of LANGS) {
  const t = T[lang as Lang];

  describe("part b plans (" + lang + ")", () => {
    it("AC 1: day 2 offers the full menu, one pick per day, then the night and the morning choice", () => {
      const kinds = optionKinds(lang, follow(lang, BASE));
      expect([...kinds].sort()).toEqual(["forage", "loft", "patch", "rest_play", "trunk_walk"]);
      const p = play(lang, follow(lang, [...BASE, "forage"]));
      const step = last(p.steps);
      expect(last(p.vars).cabin_days).toBe(2);
      expect(step.choices).toHaveLength(2);
      expect(optionKinds(lang, follow(lang, [...BASE, "forage"]))).toEqual([
        "go_on",
        "one_more_day",
      ]);
    });

    it("AC 1: Explore, trunk walk first, then patch: the cart tarp lead-in; patch first: pine boughs; no 'again'", () => {
      const stayLead = texts(last(play(lang, follow(lang, ["stay", "patch"])).steps));
      const exploreLead = texts(last(play(lang, follow(lang, ["explore", "patch"])).steps));
      expect(stayLead).not.toEqual(exploreLead);
      const tarp = last(
        play(
          lang,
          follow(lang, [
            ...BASE.slice(0, 1),
            "fire",
            "poor",
            "share",
            "trunk_walk",
            "one_more_day",
            "patch",
          ]),
        ).steps,
      );
      expect(tarp.minigame).toBe("patch");
      expect(texts(tarp)).toEqual(stayLead);
      const boughs = last(
        play(lang, follow(lang, ["explore", "fire", "poor", "share", "patch"])).steps,
      );
      expect(boughs.minigame).toBe("patch");
      expect(texts(boughs)).toEqual(exploreLead);
      for (const step of [tarp, boughs])
        for (const l of texts(step))
          for (const w of AGAIN) expect(normalize(l)).not.toContain(normalize(w));
    });

    it("AC 1: the trunk walk writes trunk, food +1 net of the meal, memory +1 and tells the Stay tag lines", () => {
      const before = last(play(lang, follow(lang, BASE)).vars);
      const p = play(lang, follow(lang, [...BASE, "trunk_walk"]));
      const v = last(p.vars);
      expect(v.trunk).toBe(true);
      expect(v.memory).toBe((before.memory as number) + 1);
      expect(v.food).toBe((before.food as number) + 2 - 1);
      const stayLines = texts(last(play(lang, follow(lang, ["stay"])).steps));
      const common = lines(p).filter((l) => stayLines.includes(l));
      expect(common.length).toBeGreaterThanOrEqual(3);
      const withDog = lines(p);
      const noDog = texts(pickWith(lang, BASE, { dog: "none" }, "trunk_walk"));
      expect(diff(withDog, noDog).onlyA.length).toBeGreaterThanOrEqual(2); // a Patch line plus the night dog line
    });

    it("AC 2: rest and play gives hope +2 and dog_care +1 only when ours; the game changes by day; no dog line for none", () => {
      const trails: Plan[] = [BASE, DAY3, DAY4];
      const sets: string[][] = [];
      for (const plan of trails) {
        const ours = texts(pickWith(lang, plan, {}, "rest_play"));
        const none = texts(pickWith(lang, plan, { dog: "none" }, "rest_play"));
        const d = diff(ours, none);
        expect(d.onlyB.length, "none has only the dog lines").toBeLessThanOrEqual(2);
        expect(d.onlyB[0]).toContain(t.dogNone);
        expect(d.onlyA.length).toBeGreaterThanOrEqual(2);
        sets.push(none);
        const before = last(play(lang, follow(lang, plan)).vars);
        const after = last(play(lang, follow(lang, [...plan, "rest_play"])).vars);
        expect(after.dog_care).toBe((before.dog_care as number) + 1);
        const p = play(lang, follow(lang, plan));
        p.runner.setVariable("dog", "none");
        expect(p.runner.getVariable("dog_care")).toBe(4);
      }
      for (let i = 0; i < sets.length; i++)
        for (let j = i + 1; j < sets.length; j++)
          expect(
            diff(sets[i] as string[], sets[j] as string[]).onlyA.length,
            i + " vs " + j,
          ).toBeGreaterThanOrEqual(1);
    });

    it("AC 3: the barley plan keeps food 0 and costs hope on every night, hope never below 0, and reaches the gate", () => {
      const plan: Plan = [
        ...BASE,
        "patch",
        "poor",
        "one_more_day",
        "loft",
        "one_more_day",
        "rest_play",
      ];
      const p = play(lang, follow(lang, plan));
      const end = last(p.steps);
      expect(end.ended).toBe(true);
      let nights = 0;
      p.steps.forEach((step, i) => {
        const v = p.vars[i] as Vars;
        expect(v.hope as number).toBeGreaterThanOrEqual(0);
        if (i > 0 && (p.vars[i - 1] as Vars).cabin_days !== v.cabin_days) {
          nights++;
          expect(v.food, "food at night " + nights).toBe(0);
          expect(has(texts(step), t.barley), "barley at night " + nights).toBe(true);
          expect((p.vars[i - 1] as Vars).hope as number).toBeGreaterThanOrEqual(0);
        }
      });
      expect(nights).toBe(4);
      expect(last(p.vars).cabin_days).toBe(4);
    });

    it("AC 3: at food 0 and hope 0 the meal costs nothing more, the night still comes (variables set through inkjs)", () => {
      const p = play(lang, follow(lang, BASE));
      p.runner.setVariable("food", 0);
      p.runner.setVariable("hope", 0);
      const kinds = optionKinds(lang, follow(lang, BASE));
      p.runner.choose((last(p.steps).choices[kinds.indexOf("loft")] as { index: number }).index);
      const step = p.runner.next();
      const v = readVars(p.runner);
      expect(v.hope).toBe(0);
      expect(v.food).toBe(0);
      expect(v.cabin_days).toBe(2);
      expect(has(texts(step), t.barley)).toBe(true);
      expect(step.choices.length).toBeGreaterThan(0);
    });

    // Explore, patch, dog ours: fire stays undone, so warmth falls to 0 on the third night.
    const COLD: Plan = ["explore", "patch", "poor", "share", "forage", "one_more_day"];

    it("AC 5: a real warmth 0 night runs cabin_cold once (+1, night line replaced); a later warmth 0 night is ordinary", () => {
      const p = play(lang, follow(lang, [...COLD, "loft"]));
      const v = last(p.vars);
      const before = p.vars[p.vars.length - 2] as Vars;
      expect(before.warmth).toBe(1);
      expect(v.warmth).toBe(1);
      expect(v.cabin_days).toBe(3);
      if (lang === "en") expect(has(lines(p), t.quilts)).toBe(true);
      expect(has(lines(p), t.nightLow)).toBe(false);
      const later = play(lang, follow(lang, [...COLD, "loft", "one_more_day", "rest_play"]));
      expect(last(later.vars).warmth).toBe(0);
      expect(last(later.vars).cabin_days).toBe(4);
      expect(has(lines(later), t.nightLow)).toBe(true);
      if (lang === "en") expect(has(lines(later), t.quilts)).toBe(false);
      expect(last(later.steps).ended).toBe(true);
    });

    it("AC 5: the feet line appears with the dog ours and not with none (the difference is the dog lines only)", () => {
      const ours = texts(pickWith(lang, COLD, {}, "loft"));
      const none = texts(pickWith(lang, COLD, { dog: "none" }, "loft"));
      const d = diff(ours, none);
      expect(d.onlyB).toHaveLength(1);
      expect(d.onlyB[0]).toContain(t.dogNone);
      expect(d.onlyA.length).toBeGreaterThanOrEqual(2);
      expect(d.onlyA.some((l) => l.includes(t.dogOurs))).toBe(true);
    });

    it("AC 6, 7: going on after day 2 or day 3 reaches the gate; one more day returns to the menu with nothing written", () => {
      for (const plan of [DAY3.slice(0, -1), DAY4.slice(0, -1)] as Plan[]) {
        const stay = play(lang, follow(lang, [...plan, "one_more_day"]));
        const at = play(lang, follow(lang, plan));
        expect(last(stay.vars)).toEqual(last(at.vars));
        expect(last(stay.steps).choices.length).toBeGreaterThan(2);
        const go = play(lang, follow(lang, [...plan, "go_on"]));
        expect(last(go.steps).ended).toBe(true);
        expect(last(go.steps).choices).toHaveLength(0);
        expect(last(go.vars)).toEqual(last(at.vars));
      }
    });

    it("AC 8: after day 4 there is no choice: the forced departure leads to the gate, with no digit", () => {
      const p = play(lang, follow(lang, [...DAY4, "rest_play"]));
      const step = last(p.steps);
      expect(step.ended).toBe(true);
      expect(step.choices).toHaveLength(0);
      expect(last(p.vars).cabin_days).toBe(4);
      if (lang === "en") expect(has(texts(step), t.forced)).toBe(true);
      expect(texts(step).some((l) => /\d/.test(l))).toBe(false);
    });

    it("AC 10 and 12: the worst path (Explore, one task, dog ours, barley, warmth 0, four days) reaches the gate", () => {
      const plan: Plan = [
        ...BASE,
        "rest_play",
        "one_more_day",
        "rest_play",
        "one_more_day",
        "rest_play",
      ];
      const p = play(lang, follow(lang, plan));
      const step = last(p.steps);
      const v = last(p.vars);
      expect(step.ended).toBe(true);
      expect(v.cabin_days).toBe(4);
      expect(v.food).toBe(0);
      expect(v.warmth).toBe(0);
      expect(p.steps.filter((s) => s.ended)).toHaveLength(1);
    });

    it("AC 10: going on at once after day 2 on the best path reaches the gate", () => {
      const plan: Plan = ["stay", "fire", "good", "patch", "good", "share", "forage", "go_on"];
      const p = play(lang, follow(lang, plan));
      expect(last(p.steps).ended).toBe(true);
      expect(last(p.vars).cabin_days).toBe(2);
    });
  });
}

describe("part b plans, EN and HU parity", () => {
  it("the same plan gives the same variables and tags in both languages", () => {
    const plan: Plan = [
      ...BASE,
      "trunk_walk",
      "one_more_day",
      "patch",
      "good",
      "one_more_day",
      "loft",
    ];
    const trailEn: Move[] = follow("en", plan);
    const trailHu: Move[] = follow("hu", plan);
    expect(trailHu).toEqual(trailEn);
    const en = play("en", trailEn);
    const hu = play("hu", trailHu);
    expect(hu.vars).toEqual(en.vars);
    expect(hu.steps.map((s) => s.lines.map((l) => l.tags))).toEqual(
      en.steps.map((s) => s.lines.map((l) => l.tags)),
    );
  });
});
