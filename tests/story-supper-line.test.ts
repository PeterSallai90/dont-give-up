import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { WALK_LANGS, walkStory, type Lang, type Walk } from "./helpers/story-walk";

// #160: the food 0 supper line says where the barley comes from without naming anything the cabin
// picture draws (at hope 3 and up the jar on the shelf holds a green sprig, at low it is empty).

const BARLEY_START: Record<Lang, string> = {
  en: "Supper is thin barley",
  hu: "Vacsorára híg árpakása",
};

const NEW_LINE: Record<Lang, string> = {
  en: "Supper is thin barley from the lodge's old stores. It fills them, just.",
  hu: "Vacsorára híg árpakása a vadászlak régi készletéből. Épp elég, hogy jóllakjanak.",
};

/** The supper line with food above 0 (AC 4), as it was before #160. */
const FED_LINE: Record<Lang, string> = {
  en: "They share supper on the bench chest, slowly, to make it last.",
  hu: "A padládán osztják el a vacsorát, lassan, hogy tovább tartson.",
};

/** Drawn things: EN as whole words, HU as word stems (suffixes may follow). */
const DRAWN: Record<Lang, RegExp> = {
  en: /\b(jar|shelf|pot|stove|bench|chest|table|trunk|basket)\b/giu,
  hu: /(?<!\p{L})(bödön|polc|üveg|faz[eé]k|kályh|asztal|láda|kos[aá]r)/giu,
};

let walk: Walk;
beforeAll(() => {
  walk = walkStory();
}, 120_000);

/** Every different line the story delivers in any state that starts with `start`. */
function delivered(lang: Lang, start: string): string[] {
  const arrivals = walk.nodes.map((n) => n.arrival[lang]);
  const steps = [...arrivals, ...walk.edges.map((e) => e.steps[lang])];
  const texts = steps.flatMap((s) => s.lines.map((l) => l.text.trim()));
  return [...new Set(texts.filter((t) => t.startsWith(start)))];
}

describe("AC 1: at food 0 the supper is thin barley and names nothing the picture draws", () => {
  for (const lang of WALK_LANGS) {
    it(`AC 1 (${lang}): the line shows and names no jar, shelf or other drawn thing`, () => {
      const lines = delivered(lang, BARLEY_START[lang]);
      expect(lines.length, "the food 0 supper line is reached").toBeGreaterThan(0);
      expect(lines.flatMap((line) => line.match(DRAWN[lang]) ?? [])).toEqual([]);
    });

    it(`AC 1 (${lang}): the line is the text of the BA decision, letter for letter`, () => {
      expect(delivered(lang, BARLEY_START[lang])).toEqual([NEW_LINE[lang]]);
    });
  }
});

describe("AC 4: with food above 0 the other supper line is unchanged", () => {
  for (const lang of WALK_LANGS) {
    it(`AC 4 (${lang}): the fed supper line shows as before`, () => {
      expect(delivered(lang, FED_LINE[lang].slice(0, 20))).toEqual([FED_LINE[lang]]);
    });
  }
});

describe("AC 6: the story bible quotes the new line only", () => {
  // Quotes wrap over lines in the bible, so line breaks count as spaces.
  const bible = readFileSync("docs/narrative/story-bible.md", "utf8").replace(/\s+/g, " ");

  for (const lang of WALK_LANGS) {
    it(`AC 6 (${lang}): the bible holds the new supper line`, () => {
      expect(bible.includes(NEW_LINE[lang]), NEW_LINE[lang]).toBe(true);
    });
  }

  it("AC 6: no place still quotes the old line or names barley from the jar", () => {
    const old = [
      "barley from the jar on the shelf",
      "árpakása a polcon álló bödönből",
      "barley from the lodge jar",
    ];
    expect(old.filter((quote) => bible.includes(quote))).toEqual([]);
  });
});
