import { describe, expect, it } from "vitest";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import { scenesForShownLines } from "../src/game/scene-tag";
import { inkIntroLines, LANGS, mod } from "./helpers/intro-api";
import { line, step } from "./helpers/story-view-rig";
import { storyJson } from "./helpers/story-day1";

// Issue #19 AC 1 (the tag, the five lines, the edge cases) and the data side of AC 5.
// Expected to fail until src/game/cutscene-tag.ts exists (the ink checks pass today).

interface TagApi {
  INTRO_CUTSCENE: string;
  INTRO_BEATS: number;
  cutsceneOf(tags: readonly string[]): string | undefined;
  introLines(step: StoryStep): readonly string[] | undefined;
  afterIntro(step: StoryStep): StoryStep;
}
const api = (): Promise<TagApi> =>
  mod<TagApi>("src/game/cutscene-tag.ts", [
    "INTRO_CUTSCENE",
    "INTRO_BEATS",
    "cutsceneOf",
    "introLines",
    "afterIntro",
  ]);

const TAG = "cutscene: intro_crash";
const five = (...extraTags: string[][]): StoryStep["lines"] => [
  line("L1", "scene: wood_road", TAG),
  line("L2", ...(extraTags[0] ?? [])),
  line("L3"),
  line("L4"),
  line("L5"),
];

describe("AC 1: the knot intro keeps five lines with the tag on the first (en and hu)", () => {
  for (const lang of LANGS) {
    it(`${lang}: exactly five non-empty lines, the tag only on the first`, () => {
      const lines = inkIntroLines(lang);
      expect(lines).toHaveLength(5);
      for (const l of lines) expect(l.text).not.toBe("");
      expect(lines[0]?.raw).toContain("# cutscene: intro_crash");
      for (const l of lines.slice(1)) expect(l.raw).not.toContain("cutscene");
    });

    it(`${lang}: the first story step delivers those five lines first, then the cart lines`, async () => {
      const { introLines } = await api();
      const runner = new StoryRunner(storyJson(lang));
      const first = runner.next();
      const got = introLines(first);
      expect(got).toEqual(inkIntroLines(lang).map((l) => l.text));
      expect(first.lines.filter((l) => l.text !== "").length).toBeGreaterThan(5);
    });
  }
});

describe("AC 1: reading the tag", () => {
  it("names the cutscene the beats are for", async () => {
    const m = await api();
    expect(m.INTRO_CUTSCENE).toBe("intro_crash");
    expect(m.INTRO_BEATS).toBe(5);
  });

  it("cutsceneOf finds the id and ignores other tags", async () => {
    const { cutsceneOf } = await api();
    expect(cutsceneOf(["scene: wood_road", TAG])).toBe("intro_crash");
    expect(cutsceneOf(["scene: wood_road"])).toBeUndefined();
    expect(cutsceneOf([])).toBeUndefined();
  });

  it("introLines gives the first five shown lines when the first shown line has the tag", async () => {
    const { introLines } = await api();
    const s = step([...five(), line("L6", "scene: cart_camp"), line("L7")]);
    expect(introLines(s)).toEqual(["L1", "L2", "L3", "L4", "L5"]);
    expect(introLines(step(five()))).toEqual(["L1", "L2", "L3", "L4", "L5"]);
  });

  it("empty-text lines do not count as shown lines", async () => {
    const { introLines } = await api();
    const s = step([
      line("L1", TAG),
      line("", "scene: x"),
      line("L2"),
      line("L3"),
      line("L4"),
      line("L5"),
      line("L6"),
    ]);
    expect(introLines(s)).toEqual(["L1", "L2", "L3", "L4", "L5"]);
  });

  it("a tag on an empty-text line before line 1 starts no intro (only the first shown line counts)", async () => {
    const { introLines } = await api();
    const s = step([
      line("", TAG),
      line("L1", "scene: wood_road"),
      line("L2"),
      line("L3"),
      line("L4"),
      line("L5"),
      line("L6"),
    ]);
    expect(introLines(s)).toBeUndefined();
  });

  it("an unknown cutscene id starts nothing", async () => {
    const { introLines } = await api();
    const lines = five();
    lines[0] = line("L1", "cutscene: something_else");
    expect(introLines(step([...lines, line("L6")]))).toBeUndefined();
  });

  it("fewer than five shown lines starts nothing", async () => {
    const { introLines } = await api();
    expect(introLines(step(five().slice(0, 4)))).toBeUndefined();
    expect(introLines(step([]))).toBeUndefined();
  });

  it("the tag must be on the first shown line", async () => {
    const { introLines } = await api();
    const lines = five();
    lines[0] = line("L1", "scene: wood_road");
    lines[1] = line("L2", TAG);
    expect(introLines(step([...lines, line("L6")]))).toBeUndefined();
  });
});

describe("AC 5: the step the story view gets after the intro", () => {
  it("starts with line 5 over cart_camp and keeps everything after it", async () => {
    const { afterIntro } = await api();
    const choices = [{ index: 0, text: "Go" }];
    const s = step([...five(), line("L6", "scene: cart_camp"), line("L7")], { choices });
    const out = afterIntro(s);
    expect(out.lines.map((l) => l.text)).toEqual(["L5", "L6", "L7"]);
    expect(out.lines[0]?.tags).toContain("scene: cart_camp");
    expect(out.lines[1]).toEqual(s.lines[5]);
    expect(out.choices).toEqual(choices);
    expect(out.ended).toBe(false);
  });

  it("keeps the line's own tags, does not change the original step and passes minigame and end through", async () => {
    const { afterIntro } = await api();
    const lines = five();
    lines[4] = line("L5", "mood: calm");
    const s = step([...lines, line("L6")], { minigame: "fire", checkpoint: "{}" });
    const copy = JSON.parse(JSON.stringify(s)) as StoryStep;
    const out = afterIntro(s);
    expect(s).toEqual(copy);
    expect(out.lines[0]?.tags).toContain("mood: calm");
    expect(out.minigame).toBe("fire");
    expect(out.checkpoint).toBe("{}");
    const ended = afterIntro(step(five(), { ended: true }));
    expect(ended.ended).toBe(true);
    expect(ended.lines.map((l) => l.text)).toEqual(["L5"]);
  });

  it("drops everything before line 5 (tag-only lines too), keeps tag-only lines after it, scene tag comes last", async () => {
    const { afterIntro } = await api();
    const s = step([
      line("L1", TAG),
      line("", "mood: x"),
      line("L2"),
      line("L3"),
      line("L4"),
      line("L5", "scene: other", "mood: calm"),
      line("", "after: tag-only"),
      line("L6"),
    ]);
    const out = afterIntro(s);
    expect(out.lines).toHaveLength(3);
    expect(out.lines[0]?.tags[out.lines[0].tags.length - 1]).toBe("scene: cart_camp");
    expect(out.lines[0]?.tags).toContain("mood: calm");
    expect(out.lines[1]).toEqual(s.lines[6]);
    expect(out.lines[2]).toEqual(s.lines[7]);
  });

  it("the scene of line 5 is cart_camp and the later lines carry on as usual", async () => {
    const { afterIntro } = await api();
    const out = afterIntro(step([...five(), line("L6", "scene: cart_camp"), line("L7")]));
    const { shown, end } = scenesForShownLines(out.lines, undefined);
    expect(shown.map((s) => s.scene)).toEqual(["cart_camp", "cart_camp", "cart_camp"]);
    expect(end).toBe("cart_camp");
  });

  for (const lang of LANGS) {
    it(`${lang}: on the real story, line 5 is the memory line and the cart lines follow`, async () => {
      const { afterIntro } = await api();
      const first = new StoryRunner(storyJson(lang)).next();
      const all = first.lines.filter((l) => l.text !== "").map((l) => l.text);
      const out = afterIntro(first);
      const texts = out.lines.filter((l) => l.text !== "").map((l) => l.text);
      expect(texts).toEqual(all.slice(4));
      expect(texts[0]).toBe(inkIntroLines(lang)[4]?.text);
      expect(out.choices).toEqual(first.choices);
    });
  }
});
