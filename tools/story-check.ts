import { compileLanguage, containerNames, storyLanguages, STORY_DIR, variableNames } from "./ink";
import type { Story } from "inkjs";
import { readInkFiles } from "./ink-source";
import { exploreStories, type ExploreOptions, type LangStats } from "./story-explorer";
import { checkLookReach } from "./look-reach";
import { lintStory } from "./story-lint";
import { parseBible, readBible } from "./bible";
import { checkBible, checkTagParity } from "./story-bible-check";
import { checkCastParity, checkCastTags } from "./story-cast-check";

// Story checks, run in CI by tools/check-story.ts:
// 1. every language compiles with no errors and no warnings;
// 2. every language has the same knots, stitches and global variables (structure parity);
// 3. the source lint (tag form, no leading glue, nothing that pruning could not model);
// 4. a bounded exhaustive playthrough, forking on every choice and on every minigame band, reaches
//    every knot and runs without ink errors.

export type CheckOptions = ExploreOptions & {
  storyDir?: string;
  /** Bible markdown, or null for a missing file; default: read docs/narrative/story-bible.md. */
  bible?: string | null;
};

export function checkStory(options: CheckOptions = {}): {
  problems: string[];
  stats: LangStats[];
  lookReach: string[];
} {
  const storyDir = options.storyDir ?? STORY_DIR;
  const problems: string[] = [];
  const languages = storyLanguages(storyDir);
  const shapes = new Map<string, string>();
  const compiled: { lang: string; story: Story }[] = [];
  const bible = parseBible(options.bible !== undefined ? options.bible : readBible());
  for (const p of bible.problems) problems.push(`bible: ${p}`);
  const sources = new Map<string, ReturnType<typeof readInkFiles>>();
  for (const lang of languages) {
    const { story, errors, warnings } = compileLanguage(lang, storyDir);
    for (const e of errors) problems.push(`[${lang}] compile error: ${e}`);
    for (const w of warnings) problems.push(`[${lang}] compile warning: ${w}`);
    const files = readInkFiles(lang, storyDir);
    sources.set(lang, files);
    problems.push(...lintStory(lang, files));
    problems.push(...checkCastTags(lang, files));
    if (bible.problems.length === 0) problems.push(...checkBible(lang, files, bible));
    if (!story) continue;
    shapes.set(
      lang,
      JSON.stringify({ containers: containerNames(story), variables: variableNames(story) }),
    );
    compiled.push({ lang, story });
  }
  const reference = shapes.get("en");
  for (const [lang, shape] of shapes) {
    if (reference && shape !== reference) {
      problems.push(`[${lang}] structure differs from en (knots, stitches or variables)`);
    }
  }
  const enFiles = sources.get("en");
  if (enFiles) {
    for (const [lang, files] of sources) {
      if (lang !== "en") {
        const en = { lang: "en", files: enFiles };
        problems.push(...checkTagParity(en, { lang, files }));
        problems.push(...checkCastParity(en, { lang, files }));
      }
    }
  }
  const report = exploreStories(compiled, options);
  problems.push(...report.problems);
  const reach = checkLookReach(report.roundStarts);
  problems.push(...reach.problems);
  return { problems: [...new Set(problems)], stats: report.stats, lookReach: reach.summary };
}

/** The first max problems, then "and N more" with the exact count of the rest. */
export function formatReport(problems: string[], max = 20): string[] {
  if (problems.length <= max) return [...problems];
  return [...problems.slice(0, max), `and ${problems.length - max} more`];
}
