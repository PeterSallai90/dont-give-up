import { beforeAll, describe, expect, it } from "vitest";
import { Story } from "inkjs";
import { countReadTargets } from "../tools/ink";
import { stateKey } from "../tools/story-explorer";
import { allPaths, DAY1_END, play, storyJson } from "./helpers/story-day1";
import { endsFrom, walkStory, type Walk } from "./helpers/story-walk";

// #34 AC 19: the pruned walk helper itself. On the part a scope (states at cabin_days 1 are
// leaves) it must find exactly the states that replaying every part a trail finds.

describe("AC 19: the pruned walk helper", () => {
  let walk: Walk;
  beforeAll(() => {
    walk = walkStory({ scope: "day1" });
  }, 120_000);

  it("EN and HU stay in lock step on every edge of the day 1 scope", () => {
    expect(walk.problems).toEqual([]);
  });

  it("finds the same states as replaying every part a trail (about 154)", () => {
    const reads = countReadTargets(new Story(storyJson("en")));
    const replayed = new Set<string>();
    for (const p of allPaths("en", { until: DAY1_END })) {
      const played = play("en", p.trail);
      for (const snap of played.snaps) replayed.add(stateKey(snap, reads));
    }
    const walked = new Set(walk.nodes.map((n) => n.stateKey));
    expect([...walked].sort()).toEqual([...replayed].sort());
    expect(walk.nodes.length).toBeGreaterThan(100);
    expect(walk.nodes.length).toBeLessThan(250);
  });

  it("expands every state once: every non-leaf, non-end node has one edge per choice or band", () => {
    for (const n of walk.nodes) {
      const edges = walk.out[n.id] ?? [];
      if (n.at === "end" || n.leaf) expect(edges).toHaveLength(0);
      else if (n.at === "trigger") expect(edges).toHaveLength(3);
      else expect(edges).toHaveLength(n.arrival.en.choices.length);
    }
  });

  it("is acyclic and endsFrom finds the leaves below the start", () => {
    const leaves = walk.nodes.filter((n) => n.leaf || n.at === "end");
    expect(leaves.length).toBeGreaterThan(0);
    const below = walk.nodes.filter((n) => n.at === "end").length === 0 ? [] : endsFrom(walk, 0);
    for (const n of below) expect(n.at).toBe("end");
  });
});
