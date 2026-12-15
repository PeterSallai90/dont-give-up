import { describe, expect, it } from "vitest";
import { readInkFiles, splitTags, stripComments } from "../tools/ink-source";
import { CAST_LINES, SOURCE_TAG } from "./helpers/cast-lines";

// #106 AC 2: exactly the 33 listed lines carry a cast tag, and six of them also carry a new scene
// tag, in story/en and story/hu, entry by entry identical. Read from the ink source, so it needs
// no cast module. The list is CAST_LINES (tests/helpers/cast-lines.ts), in file order.

const LANGS = ["en", "hu"] as const;

interface Found {
  where: string;
  text: string;
  tags: string[];
}

/** Every line with a tag, with the knot or stitch it sits in, in file order. */
function taggedLines(lang: string): Found[] {
  const source = readInkFiles(lang)
    .map((f) => f.text)
    .join("\n");
  const out: Found[] = [];
  let knot = "";
  let stitch = "";
  for (const raw of stripComments(source).split("\n")) {
    const t = raw.trim();
    const k = /^===\s*(?:function\s+)?(\w+)/.exec(t);
    const s = /^=\s*(\w+)/.exec(t);
    if (k) {
      knot = k[1] as string;
      stitch = "";
    } else if (s && !t.startsWith("==")) stitch = s[1] as string;
    const { content, tags } = splitTags(raw);
    if (tags.length > 0) {
      out.push({ where: stitch ? `${knot}.${stitch}` : knot, text: content.trim(), tags });
    }
  }
  return out;
}

const castLines = (lang: string): Found[] =>
  taggedLines(lang).filter((l) => l.tags.some((t) => t.startsWith("cast")));

describe("AC 2: the 33 cast lines", () => {
  it("the list itself has 33 lines: 31 family lines and the two Patch lines", () => {
    expect(CAST_LINES).toHaveLength(33);
    const patch = CAST_LINES.filter(
      (l) => l.where === "dog_chance.share" || l.start.startsWith("Patch"),
    );
    expect(patch).toHaveLength(2);
    const conditional = CAST_LINES.filter((l) => l.tags.some((t) => t.includes("{dog ==")));
    expect(conditional).toHaveLength(18);
    expect(CAST_LINES.filter((l) => l.tags.some((t) => t.endsWith("dog_sleep}")))).toHaveLength(2);
  });

  for (const lang of LANGS) {
    it(
      `story/${lang}: exactly these 33 lines carry a ` + `cast tag, with these tags in this order`,
      () => {
        const found = castLines(lang);
        expect(found.map((l) => ({ where: l.where, tags: l.tags }))).toEqual(
          CAST_LINES.map((l) => ({ where: l.where, tags: l.tags })),
        );
      },
    );

    it(`story/${lang}: the cast tag is the last tag of its line, once, after scene and pov`, () => {
      for (const l of castLines(lang)) {
        const casts = l.tags.filter((t) => t.startsWith("cast"));
        expect(casts, l.text).toHaveLength(1);
        expect(l.tags[l.tags.length - 1], l.text).toBe(casts[0]);
        expect(l.text, "a cast tag sits on a line with text").not.toBe("");
        expect(
          l.tags.every((t) => SOURCE_TAG.test(t)),
          l.tags.join(" # "),
        ).toBe(true);
      }
    });

    it(`story/${lang}: no choice and no minigame line carries a cast tag`, () => {
      const source = stripComments(
        readInkFiles(lang)
          .map((f) => f.text)
          .join("\n"),
      );
      for (const raw of source.split("\n")) {
        if (!/#\s*cast\b/.test(raw)) continue;
        expect(raw.trim().startsWith("*") || raw.trim().startsWith("+"), raw).toBe(false);
        expect(raw, raw).not.toMatch(/#\s*minigame\b/);
      }
    });

    it(`story/${lang}: 13 scene tags before and six new ones: 19 in all`, () => {
      const scenes = taggedLines(lang).flatMap((l) => l.tags.filter((t) => t.startsWith("scene:")));
      expect(scenes).toHaveLength(19);
    });
  }

  it("story/en: the text of each line starts as the Narrative table says", () => {
    const found = castLines("en");
    CAST_LINES.forEach((row, i) => {
      expect((found[i] as Found).text.startsWith(row.start), row.start).toBe(true);
    });
  });

  it("story/hu: the same row has the same knot or stitch and the same tags as story/en", () => {
    const en = castLines("en");
    const hu = castLines("hu");
    expect(hu).toHaveLength(en.length);
    en.forEach((line, i) => {
      expect((hu[i] as Found).where).toBe(line.where);
      expect((hu[i] as Found).tags).toEqual(line.tags);
    });
  });

  it(
    "the new scene tags are on the four rest and play games, the closing line and the kindling " +
      "line",
    () => {
      for (const lang of LANGS) {
        const found = castLines(lang);
        const games = found.filter((l) => l.where === "slot.rest_play");
        expect(games).toHaveLength(5);
        expect(games.slice(0, 4).map((l) => l.tags[0])).toEqual(Array(4).fill("scene: wood_path"));
        expect(games[4]?.tags.slice(0, 2)).toEqual(["scene: cabin", "pov: mira"]);
        const kindling = found.filter((l) => l.where === "leave.kindling");
        expect(kindling.map((l) => l.tags[0])).toEqual(["scene: wood_path"]);
      }
    },
  );
});
