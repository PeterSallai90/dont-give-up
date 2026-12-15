import { describe, expect, it } from "vitest";
import { compileLanguage, containerNames, variableNames } from "../tools/ink";
import { lineKind, readInkFiles, splitTags, stripComments } from "../tools/ink-source";
import { checkStory } from "../tools/story-check";
import { MAX_PATHS } from "../tools/story-explorer";
import { lintStory } from "../tools/story-lint";
import { SOURCE_TAG } from "./helpers/cast-lines";
import { runnerFromInk } from "./helpers/ink-fixture";

const LANGS = ["en", "hu"] as const;

const sourceOf = (lang: string): string =>
  readInkFiles(lang)
    .map((f) => f.text)
    .join("\n");
const linesOf = (lang: string): string[] => stripComments(sourceOf(lang)).split("\n");

/** The ink text of one knot or function, header excluded, up to the next "==" header. */
function sectionOf(source: string, header: RegExp): string | null {
  const lines = stripComments(source).split("\n");
  const start = lines.findIndex((l) => header.test(l.trim()));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^==/.test(l.trim()));
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

const CHANGE = /^===\s*function\s+change\s*\(\s*ref\s+value\s*,\s*amount\s*,\s*top\s*\)\s*===?/;

// Bible tops (docs/narrative/story-bible.md "Story variables").
const TOPS: Record<string, number> = {
  warmth: 10,
  food: 10,
  hope: 10,
  trust: 10,
  dog_care: 10,
  memory: 5,
  cabin_days: 4,
};

/** Direct writes to a numeric VAR or to mg_* outside the body of change(). */
export function findDirectWrites(source: string): string[] {
  const lines = stripComments(source).split("\n");
  const numeric = new Set<string>();
  for (const l of lines) {
    const m = l.trim().match(/^VAR\s+(\w+)\s*=\s*-?\d+\s*$/);
    if (m) numeric.add(m[1] as string);
  }
  const out: string[] = [];
  let inChange = false;
  lines.forEach((raw, i) => {
    const t = raw.trim();
    if (/^==/.test(t)) inChange = CHANGE.test(t);
    if (inChange) return;
    const m = t.match(/^~\s*(?:temp\s+)?(\w+)\s*(\+\+|--|\+=|-=|=(?!=))/);
    if (m && (numeric.has(m[1] as string) || (m[1] as string).startsWith("mg_")))
      out.push(`line ${i + 1}: ${t}`);
  });
  return out;
}

describe("AC 9: change() clamps (the shipped function, cut out of both story files)", () => {
  for (const lang of LANGS) {
    describe(lang, () => {
      const body = sectionOf(sourceOf(lang), CHANGE);

      it("is present in story/${lang}/main.ink".replace("${lang}", lang), () => {
        expect(body).not.toBeNull();
      });

      for (const top of [10, 5, 4]) {
        it(`clamps to 0 and ${top}`, () => {
          expect(body).not.toBeNull();
          const run = (v: number, amount: number): number => {
            const runner = runnerFromInk(
              `VAR a = 0\nVAR b = 0\nVAR t = 0\n~ change(a, b, t)\n-> END\n${body}`,
            );
            runner.setVariable("a", v);
            runner.setVariable("b", amount);
            runner.setVariable("t", top);
            runner.next();
            return runner.getVariable("a") as number;
          };
          expect(run(0, -1)).toBe(0);
          expect(run(0, -5)).toBe(0);
          expect(run(0, 0)).toBe(0);
          expect(run(top, 1)).toBe(top);
          expect(run(top, 0)).toBe(top);
          expect(run(top - 1, 5)).toBe(top);
          expect(run(0, 100)).toBe(top);
          expect(run(1, -1)).toBe(0);
          expect(run(2, 1)).toBe(3);
          expect(run(top, -1)).toBe(top - 1);
        });
      }
    });
  }
});

describe("AC 9: no direct numeric write outside change()", () => {
  it("the scanner finds ~ x = ..., +=, -=, ++ and mg_ writes (self-test)", () => {
    const bad =
      'VAR warmth = 3\nVAR mg_fire = ""\n-> k\n' +
      "=== k ===\n~ warmth = 4\n~ warmth += 1\n" +
      '~ warmth -= 1\n~ warmth++\n~ mg_fire = "good"\n' +
      "-> END\n";
    expect(findDirectWrites(bad)).toHaveLength(5);
    const good =
      "VAR warmth = 3\n=== function change(ref " +
      "value, amount, top) ===\n~ value = MAX(0, " +
      "MIN(top, value + amount))\n=== k ===\n~ " +
      "change(warmth, 1, 10)\n{warmth == 3: x}\n";
    expect(findDirectWrites(good)).toEqual([]);
  });

  for (const lang of LANGS) {
    it(`story/${lang} has no direct write, and every change() call uses the bible top`, () => {
      const source = sourceOf(lang);
      expect(findDirectWrites(source)).toEqual([]);
      const text = stripComments(source)
        .split("\n")
        .filter((l) => !l.trim().startsWith("=="))
        .join("\n");
      const calls = [...text.matchAll(/\bchange\(([^()]*)\)/g)].map((m) =>
        (m[1] as string).split(",").map((s) => s.trim()),
      );
      expect(calls.length).toBeGreaterThan(8);
      const bad = calls.filter(
        ([v, a, top]) =>
          !(v !== undefined && v in TOPS && /^-?\d+$/.test(a ?? "") && Number(top) === TOPS[v]),
      );
      expect(bad).toEqual([]);
    });

    it(
      `story/${lang} writes dog_care only as change(dog_care, 4, 10) and change(dog_care, 1, ` +
        `10)`,
      () => {
        const text = stripComments(sourceOf(lang));
        const writers = [
          ...text.matchAll(/change\(\s*dog_care\s*,\s*(-?\d+)\s*,\s*(\d+)\s*\)/g),
        ].map((m) => `${m[1]},${m[2]}`);
        expect([...new Set(writers)].sort()).toEqual(["1,10", "4,10"]);
        expect(writers.filter((x) => x === "4,10")).toHaveLength(1);
        expect(writers.filter((x) => x === "1,10")).toHaveLength(1);
        expect(text).toMatch(/=== function food_cost\(\s*\) ===?/);
      },
    );
  }
});

describe("AC 8 (part b): the morning knot in the source", () => {
  for (const lang of LANGS) {
    it(
      `story/${lang}: one switch on cabin_days, a text line and a divert per branch, no END, ` +
        `only the cast tag`,
      () => {
        const section = sectionOf(sourceOf(lang), /^===\s*morning\b/);
        expect(section).not.toBeNull();
        const text = section as string;
        expect(text).toContain("cabin_days");
        for (const target of ["day.next", "leave.choice", "leave.forced"])
          expect(text, target).toMatch(new RegExp("->\\s*" + target.replace(".", "\\.")));
        expect(text).not.toContain("END");
        // The three morning lines carry the cast tag (#106) and no other tag.
        const tags = text.split("\n").flatMap((l) => splitTags(l).tags);
        expect(tags).toEqual(Array(3).fill('cast: mira lili dani {dog == "ours": dog}'));
        expect(text.includes("<>")).toBe(false);
      },
    );

    it(`story/${lang}: the only END is the last line of the gate knot`, () => {
      const ends = linesOf(lang)
        .map((l, i) => ({ l: l.trim(), i }))
        .filter((x) => /(^|\s)->\s*END\b/.test(x.l));
      expect(ends).toHaveLength(1);
      const section = sectionOf(sourceOf(lang), /^===\s*gate\b/);
      expect(section).not.toBeNull();
      const body = (section as string).split("\n").filter((l) => l.trim() !== "");
      expect((body[body.length - 1] as string).trim()).toBe("-> END");
    });
  }
});

describe("AC 11: tags in the source", () => {
  for (const lang of LANGS) {
    it(
      `story/${lang}: only scene, minigame, tutorial, cutscene, pov and cast, with lowercase ` +
        `ids`,
      () => {
        const tags = linesOf(lang).flatMap((l) => splitTags(l).tags);
        expect(tags.length).toBeGreaterThan(10);
        // cast (#106) is allowed in its own form: entries, and at most one trailing Patch entry.
        expect(tags.filter((t) => !SOURCE_TAG.test(t))).toEqual([]);
      },
    );
  }
});

describe("AC 15b and AC 4: tutorial and minigame tag lines in the source", () => {
  for (const lang of LANGS) {
    it(
      `story/${lang}: four tutorial tags, once each, on plain text lines outside choices and ` +
        `conditionals, never with a minigame tag, in their stitch`,
      () => {
        const tutorial: string[] = [];
        const where: Record<string, string> = {};
        let stitch = "";
        for (const raw of linesOf(lang)) {
          const header = raw.trim().match(/^=+\s*(?:function\s+)?(\w+)/);
          if (header && /^=/.test(raw.trim())) stitch = header[1] as string;
          const { content, tags } = splitTags(raw);
          const tut = tags.filter((t) => t.startsWith("tutorial:"));
          if (tut.length === 0) continue;
          tutorial.push(...tut);
          for (const t of tut) where[t] = stitch;
          expect(raw, "a tutorial tag line is not indented (not inside a conditional)").toMatch(
            /^\S/,
          );
          expect(raw.startsWith("-")).toBe(false);
          expect(lineKind(raw)).toBe("text");
          expect(content.trim()).not.toBe("");
          expect(content.includes("<>")).toBe(false);
          expect(tags.some((t) => t.startsWith("minigame:"))).toBe(false);
        }
        expect(tutorial.sort()).toEqual([
          "tutorial: band_result",
          "tutorial: leave_cost",
          "tutorial: night_cost",
          "tutorial: slot_costs",
        ]);
        expect(where["tutorial: night_cost"]).toBe("first_evening");
        expect(where["tutorial: leave_cost"]).toBe("cost_hint");
        expect(where["tutorial: slot_costs"]).toBe("costs_hint");
        expect(where["tutorial: band_result"]).toBe("band_hint");
      },
    );

    it(
      `story/${lang}: scene tags sit on unconditional ` +
        `lines, except the four games of rest_play`,
      () => {
        // #106: the four games of slot.rest_play sit in a switch, each branch sets wood_path, and
        // the unconditional closing line sets cabin.
        let stitch = "";
        const scenes: string[] = [];
        const indented: string[] = [];
        const closing: string[] = [];
        for (const l of linesOf(lang)) {
          const header = l.trim().match(/^=+\s*(?:function\s+)?(\w+)/);
          if (header && /^=/.test(l.trim())) stitch = header[1] as string;
          if (!/#\s*scene:/.test(l)) continue;
          scenes.push(l);
          if (/^[^\s\-*+]/.test(l)) {
            if (stitch === "rest_play") closing.push(splitTags(l).tags[0] as string);
          } else {
            expect(stitch, l).toBe("rest_play");
            expect(splitTags(l).tags[0], l).toBe("scene: wood_path");
            indented.push(l);
          }
        }
        expect(scenes.length).toBeGreaterThan(8);
        expect(indented).toHaveLength(4);
        expect(closing).toEqual(["scene: cabin"]);
      },
    );

    it(`story/${lang}: both minigame tags end a plain text line with no glue and no braces`, () => {
      const ids: string[] = [];
      for (const raw of linesOf(lang)) {
        const { content, tags } = splitTags(raw);
        const mg = tags.filter((t) => t.startsWith("minigame:"));
        if (mg.length === 0) continue;
        ids.push(...mg);
        expect(lineKind(raw)).toBe("text");
        expect(content.trim()).not.toBe("");
        expect(content.includes("<>")).toBe(false);
        expect(content.includes("{")).toBe(false);
      }
      expect(ids.sort()).toEqual(["minigame: fire", "minigame: patch"]);
    });

    it(`story/${lang}: files are LF only`, () => {
      expect(sourceOf(lang).includes("\r")).toBe(false);
    });
  }
});

describe("AC 12: structure of the real story", () => {
  const PART_A = [
    "cart",
    "cart.explore",
    "cart.stay",
    "change",
    "day",
    "day.first",
    "dog_chance",
    "dog_chance.refuse",
    "dog_chance.share",
    "food_cost",
    "intro",
    "lodge",
    "morning",
    "night",
    "night.rose_hips",
    "slot",
    "slot.band_hint",
    "slot.costs_hint",
    "slot.fire",
    "slot.fire_band",
    "slot.forage",
    "slot.loft",
    "slot.menu",
    "slot.patch",
    "slot.patch_band",
    "slot.rest_play",
  ];
  const PART_B = [
    "day.next",
    "gate",
    "leave",
    "leave.choice",
    "leave.cost_hint",
    "leave.forced",
    "leave.kindling",
    "leave.one_more_day",
    "night.cabin_cold",
    "night.first_evening",
    "slot.trunk_walk",
  ];
  const VARS = [
    "cabin_days",
    "camp",
    "dog",
    "dog_care",
    "food",
    "hope",
    "memory",
    "mg_fire",
    "mg_patch",
    "trunk",
    "trust",
    "warmth",
  ];

  for (const lang of LANGS) {
    it(
      `story/${lang} has exactly the part a and part ` +
        `b knots and stitches and the twelve variables`,
      () => {
        const { story, errors } = compileLanguage(lang);
        expect(errors).toEqual([]);
        expect(containerNames(story as NonNullable<typeof story>)).toEqual(
          [...PART_A, ...PART_B].sort(),
        );
        expect(variableNames(story as NonNullable<typeof story>)).toEqual(VARS);
      },
    );
  }
});

describe("AC 15 (part b): the explorer limits on the whole phase 0", () => {
  it("completes inside the default caps with full coverage and no problems", () => {
    const report = checkStory();
    expect(report.problems).toEqual([]);
    for (const s of report.stats) {
      expect(s.segments, "the whole story, not day 1 only").toBeGreaterThan(1000);
      expect(s.partial).toBe(false);
      expect(s.knotsReached).toBe(s.knotsTotal);
      expect(s.segments).toBeLessThanOrEqual(MAX_PATHS);
    }
  }, 60_000);
});

describe("AC 16: writing rules (the #22 lint)", () => {
  for (const lang of LANGS) {
    it(
      `story/${lang} passes the lint: visit counts as visited or not, no sequences, shuffles, ` +
        `TURNS or randomness`,
      () => {
        expect(lintStory(lang, readInkFiles(lang))).toEqual([]);
      },
    );
  }
});
