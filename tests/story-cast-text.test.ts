import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readInkFiles, splitTags, stripComments } from "../tools/ink-source";

// #106 AC 2: the story text without tags is byte-identical to before the cast tags (the hashes
// were taken from develop at 81d8223, before any tag was added). This file guards this issue
// only: the next issue that changes story text deletes it.

const BEFORE: Record<string, string> = {
  en: "4afcd7f78ac84eb7992371e0beebc66a665abaacf7ba9a7aee8ac00b09798a0d",
  hu: "fbbef12f938b11820af3225e447c6d78e35bd60e006c439de8353742028790a3",
};

/** Comments out, each line cut at its first tag, trailing space off, empty lines dropped. */
function textWithoutTags(lang: string): string {
  const source = readInkFiles(lang)
    .map((f) => f.text)
    .join("\n");
  return stripComments(source)
    .split("\n")
    .map((line) => splitTags(line).content.trimEnd())
    .filter((line) => line !== "")
    .join("\n");
}

describe("AC 2: the story text without tags is unchanged", () => {
  for (const lang of ["en", "hu"]) {
    it(`story/${lang}: the text without tags hashes as before`, () => {
      const hash = createHash("sha256").update(textWithoutTags(lang)).digest("hex");
      expect(hash).toBe(BEFORE[lang]);
    });
  }
});
