import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { TUTORIAL_IDS } from "../src/game/tutorial-hint";
import type { StoryStep } from "../src/story/runner";
import { walkStory, WALK_LANGS, type Lang, type Walk } from "./helpers/story-walk";

// Issue #17 AC 4 on the real story, en and hu: the four tags sit in four named stitches in the
// same order, each tagged line has text, and each tag shows at most once on any path.

const PLACES: Record<string, string> = {
  "tutorial: slot_costs": "slot.costs_hint",
  "tutorial: band_result": "slot.band_hint",
  "tutorial: night_cost": "night.first_evening",
  "tutorial: leave_cost": "leave.cost_hint",
};

function sourceTags(lang: Lang): { tag: string; where: string; text: string }[] {
  const src = readFileSync(`story/${lang}/main.ink`, "utf8").replace(/\r\n/gu, "\n").split("\n");
  let knot = "";
  let stitch = "";
  const found: { tag: string; where: string; text: string }[] = [];
  for (const raw of src) {
    const k = /^===\s*(?:function\s+)?(\w+)/u.exec(raw.trim());
    const s = /^=\s*(\w+)/u.exec(raw.trim());
    if (k) {
      knot = k[1] as string;
      stitch = "";
    } else if (s) stitch = s[1] as string;
    const m = /^(.*?)\s*#\s*tutorial:\s*(\w*)/u.exec(raw);
    if (m)
      found.push({
        tag: `tutorial: ${m[2]}`,
        where: `${knot}.${stitch}`,
        text: (m[1] ?? "").trim(),
      });
  }
  return found;
}

describe("#17 AC 4: the four tags in the source", () => {
  for (const lang of WALK_LANGS) {
    it(`story/${lang}: every tutorial id is one of the four, each in its named stitch`, () => {
      const found = sourceTags(lang);
      expect(found.map((f) => f.tag.replace("tutorial: ", "")).sort()).toEqual(
        [...TUTORIAL_IDS].sort(),
      );
      for (const f of found) expect(f.where, f.tag).toBe(PLACES[f.tag]);
    });

    it(`story/${lang}: each tagged line has non-empty text`, () => {
      for (const f of sourceTags(lang)) expect(f.text.length, f.tag).toBeGreaterThan(0);
    });
  }

  it("en and hu have the same tags in the same order", () => {
    expect(sourceTags("hu").map((f) => [f.tag, f.where])).toEqual(
      sourceTags("en").map((f) => [f.tag, f.where]),
    );
  });
});

describe("#17 AC 4 and 7: on the compiled story, along every path", () => {
  let walk: Walk;
  beforeAll(() => {
    walk = walkStory();
  }, 300_000);

  const tutTags = (step: StoryStep): string[] =>
    step.lines.flatMap((l) => l.tags.filter((t) => t.startsWith("tutorial:")));

  it("no EN/HU difference in tags, per line and in order", () => {
    expect(walk.problems.filter((p) => /tags differ/u.test(p))).toEqual([]);
  });

  for (const lang of WALK_LANGS) {
    it(`${lang}: every tutorial tag on a step is a known id on a line with text`, () => {
      const known = new Set(Object.keys(PLACES));
      const steps = [
        ...walk.nodes.map((n) => n.arrival[lang]),
        ...walk.edges.map((e) => e.steps[lang]),
      ];
      const seen = new Set<string>();
      for (const st of steps)
        for (const l of st.lines)
          for (const t of l.tags.filter((x) => x.startsWith("tutorial:"))) {
            expect(known.has(t), t).toBe(true);
            expect(l.text.trim().length, t).toBeGreaterThan(0);
            seen.add(t);
          }
      expect([...seen].sort()).toEqual([...known].sort());
    });
  }

  it("a tag shows at most once on any path (en; hu has the same tags per line)", () => {
    const repeats: string[] = [];
    for (const e of walk.edges) {
      const from = walk.nodes[e.from];
      for (const t of tutTags(e.steps.en))
        if (from?.tagsShown.includes(t)) repeats.push(`${t} again after node ${e.from}`);
    }
    expect(repeats.slice(0, 5)).toEqual([]);
  });

  it("at most one tutorial tag per step in the lines a card could open on twice", () => {
    for (const n of walk.nodes) {
      const tags = tutTags(n.arrival.en);
      expect(new Set(tags).size, `node ${n.id}`).toBe(tags.length);
    }
  });
});
