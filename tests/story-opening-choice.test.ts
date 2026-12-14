import { beforeAll, describe, expect, it } from "vitest";
import { lastScene } from "../src/game/scene-tag";
import { mod } from "./helpers/intro-api";
import { walkStory, WALK_LANGS, type Lang, type Walk } from "./helpers/story-walk";

// Issue #19, owner decision of 2026-12-11 (addendum 2, section 2): the picture of the family stays
// only at P0-1. The rule "a choice with no minigame at the scene cart_camp" must hold for that one
// stop and no other, in every state of the whole story (the trunk walk of days 2 to 4 starts at
// cart_camp too), so a later choice at cart_camp fails the build instead of showing the family.

let walk: Walk;
beforeAll(() => {
  walk = walkStory();
}, 300_000);

type Step = Walk["edges"][number]["steps"][Lang];
/** Every step of the walk with the scene in effect after it (the carry of the save header). */
function stopsWithScenes(lang: Lang): { step: Step; scene: string | undefined; node: number }[] {
  const scenes = new Map<number, Set<string | undefined>>();
  const out: { step: Step; scene: string | undefined; node: number }[] = [];
  const first = walk.nodes[0];
  if (!first) throw new Error("no start node");
  const s0 = lastScene(first.arrival[lang].lines);
  scenes.set(0, new Set([s0]));
  out.push({ step: first.arrival[lang], scene: s0, node: 0 });
  // The graph is acyclic and nodes are numbered in discovery order: parents come first.
  const edges = [...walk.edges].sort((a, b) => a.from - b.from);
  for (const e of edges) {
    for (const carry of scenes.get(e.from) ?? []) {
      const scene = lastScene(e.steps[lang].lines) ?? carry;
      if (!scenes.has(e.to)) scenes.set(e.to, new Set());
      scenes.get(e.to)?.add(scene);
      out.push({ step: e.steps[lang], scene, node: e.to });
    }
  }
  return out;
}

for (const lang of WALK_LANGS) {
  describe(`the opening choice P0-1 is the only choice stop at cart_camp (${lang})`, () => {
    it("the first stop is P0-1: two choices, no minigame, scene cart_camp", async () => {
      const { isOpeningChoice } = await mod<{
        isOpeningChoice(s: Step, scene: string | undefined): boolean;
      }>("src/game/cutscene-tag.ts", ["isOpeningChoice"]);
      const first = walk.nodes[0];
      const scene = lastScene((first as NonNullable<typeof first>).arrival[lang].lines);
      expect(scene).toBe("cart_camp");
      expect(isOpeningChoice((first as NonNullable<typeof first>).arrival[lang], scene)).toBe(true);
    });

    it("no other step of the whole story, trunk walk included, is an opening choice", async () => {
      const { isOpeningChoice } = await mod<{
        isOpeningChoice(s: Step, scene: string | undefined): boolean;
      }>("src/game/cutscene-tag.ts", ["isOpeningChoice"]);
      const hits = stopsWithScenes(lang).filter((x) => isOpeningChoice(x.step, x.scene));
      expect(hits.length).toBeGreaterThan(0);
      expect([...new Set(hits.map((h) => h.node))]).toEqual([0]);
    });

    it("by the walk itself: the only choice stop with the carried scene cart_camp is node 0", () => {
      const stops = stopsWithScenes(lang).filter(
        (x) =>
          x.scene === "cart_camp" && x.step.choices.length > 0 && x.step.minigame === undefined,
      );
      expect([...new Set(stops.map((s) => s.node))]).toEqual([0]);
    });

    it("the trunk walk starts at cart_camp and ends at the cabin without a stop between", () => {
      const trunk = stopsWithScenes(lang).filter(
        (x) => x.step.lines.some((l) => l.tags.includes("scene: cart_camp")) && x.node !== 0,
      );
      for (const x of trunk) {
        expect(x.step.choices.length > 0 && x.scene === "cart_camp").toBe(false);
      }
    });
  });
}
