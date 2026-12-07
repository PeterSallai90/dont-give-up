import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileLanguage, containerNames, storyLanguages, variableNames } from "../tools/ink";
import { readInkFiles, splitTags, stripComments } from "../tools/ink-source";

// #74 AC 12: no ink variable, knot, stitch or tag, and no i18n key segment, is named look*.

describe("AC 12: no look in the story or the i18n keys", () => {
  for (const lang of storyLanguages()) {
    it(`[${lang}] no variable, knot or stitch name starts with look`, () => {
      const { story } = compileLanguage(lang);
      expect(story).toBeTruthy();
      if (!story) return;
      const names = [...variableNames(story), ...containerNames(story)];
      const bad = names.filter((n) => n.split(".").some((part) => /^look/iu.test(part)));
      expect(bad).toEqual([]);
    });

    it(`[${lang}] no tag name starts with look`, () => {
      const bad: string[] = [];
      for (const f of readInkFiles(lang)) {
        for (const line of stripComments(f.text).split(/\r?\n/u)) {
          for (const tag of splitTags(line).tags) {
            const name = tag.split(":")[0]?.trim() ?? "";
            if (/^look/iu.test(name)) bad.push(`${f.path}: ${tag}`);
          }
        }
      }
      expect(bad).toEqual([]);
    });
  }

  for (const lang of ["en", "hu"]) {
    it(`src/i18n/${lang}.json has no key with a look segment`, () => {
      const keys = Object.keys(JSON.parse(readFileSync(`src/i18n/${lang}.json`, "utf8")) as object);
      expect(keys.filter((k) => k.split(".").some((s) => s.toLowerCase() === "look"))).toEqual([]);
    });
  }
});
