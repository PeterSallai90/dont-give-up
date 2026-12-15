import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lineKind, readInkFiles, splitTags, stripComments } from "../tools/ink-source";

// #83: the cart wording matches the tilted cart picture. Regression guard for AC 3: the old
// "on its side" / "sit up" phrases must not come back. It does not pin the new wording.

const LANGS = ["en", "hu"] as const;

const linesOf = (lang: string): string[] =>
  stripComments(
    readInkFiles(lang)
      .map((f) => f.text)
      .join("\n"),
  ).split("\n");

/** Lines from the header matching `header` up to the next knot or stitch header. */
function sectionLines(lang: string, header: RegExp, stopAtStitch: boolean): string[] {
  const lines = linesOf(lang);
  const start = lines.findIndex((l) => header.test(l.trim()));
  if (start < 0) return [];
  const end = lines.findIndex((l, i) => {
    if (i <= start) return false;
    const kind = lineKind(l);
    return kind === "knot" || (stopAtStitch && kind === "stitch");
  });
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

const CART = /^===\s*cart\s*=*\s*$/;
const TRUNK_WALK = /^=\s*trunk_walk\s*$/;
const STAY = /^=\s*stay\s*$/;

const textLines = (lines: string[]): string[] =>
  lines.filter((l) => lineKind(l) === "text" && !/^\s*(->|[{}])/.test(l));
const tagsOf = (line: string): string[] => splitTags(line).tags;
// #106: the cast tag is new and not what these tests are about; they look at the other tags.
const noCast = (line: string): string[] => tagsOf(line).filter((t) => !t.startsWith("cast:"));

// Old phrases. EN from develop; HU exact phrases from git history (the cart knot, trunk_walk and
// the children "sit up" line). No bare "felül" or "oldalán": they are common words.
const OLD: Record<string, RegExp[]> = {
  en: [/lies on its side/i, /\bsits? up\b/i, /overturn/i],
  hu: [/az oldalán fekszik/i, /fekszik az oldalán/i, /felülnek/i, /felborul/i],
};

describe("story cart wording (#83)", () => {
  for (const lang of LANGS) {
    it(`AC 3: no old tipped-over or sit-up phrase in story/${lang}`, () => {
      const text = textLines(linesOf(lang)).map((l) => splitTags(l).content);
      const olds = OLD[lang];
      if (!olds) throw new Error(`no OLD phrases for ${lang}`);
      for (const phrase of olds) {
        const hits = text.filter((l) => phrase.test(l));
        expect(hits, `${lang}: ${phrase}`).toEqual([]);
      }
    });
  }

  // #91: the alt text of the cart picture says the cart is tilted, not tipped over.
  const ALT_OLD: Record<string, RegExp> = { en: /\btipped\b|overturn/i, hu: /felborul/i };
  for (const lang of LANGS) {
    it(`#91: scene.cart_camp.alt in ${lang} does not say the cart is overturned`, () => {
      const json = JSON.parse(readFileSync(`src/i18n/${lang}.json`, "utf8")) as Record<
        string,
        unknown
      >;
      const alt = json["scene.cart_camp.alt"];
      expect(typeof alt).toBe("string");
      expect((alt as string).length).toBeGreaterThan(0);
      expect(alt as string).not.toMatch(ALT_OLD[lang] as RegExp);
    });
  }

  it("AC 3 edge: the Stay path still says 'tipped cart' in English", () => {
    const stay = sectionLines("en", STAY, true).join("\n");
    expect(stay).toMatch(/tipped cart/);
  });

  for (const lang of LANGS) {
    it(`AC 1, 2: scene tags stay where they were in story/${lang}`, () => {
      const cart = textLines(sectionLines(lang, CART, false));
      expect(cart.length).toBeGreaterThan(0);
      const cartFirst = cart[0];
      if (cartFirst === undefined) throw new Error("no cart line");
      expect(tagsOf(cartFirst)).toEqual(["scene: cart_camp"]);
      for (const l of cart.slice(1)) expect(tagsOf(l)).not.toContain("scene: cart_camp");

      const walk = textLines(sectionLines(lang, TRUNK_WALK, true));
      expect(walk.length).toBeGreaterThan(0);
      const walkFirst = walk[0];
      const walkLast = walk[walk.length - 1];
      if (walkFirst === undefined || walkLast === undefined) throw new Error("no walk line");
      expect(noCast(walkFirst)).toEqual(["scene: cart_camp"]);
      expect(noCast(walkLast)).toEqual(["scene: cabin"]);
      for (const l of walk.slice(1, -1)) expect(noCast(l)).toEqual([]);
    });
  }

  it("AC 1, 2, 4: EN and HU keep the same text line count in the cart knot and trunk_walk", () => {
    const count = (lang: string, h: RegExp, stop: boolean): number =>
      textLines(sectionLines(lang, h, stop)).length;
    expect(count("hu", CART, false)).toBe(count("en", CART, false));
    expect(count("hu", TRUNK_WALK, true)).toBe(count("en", TRUNK_WALK, true));
  });
});
