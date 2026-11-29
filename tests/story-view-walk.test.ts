import { beforeAll, describe, expect, it } from "vitest";
import { SaveFlow } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { StoryViewModel } from "../src/game/story-view";
import type { Band } from "../src/story/bands";
import { MemoryStorage } from "../src/platform/storage";
import { storyJson, type Move } from "./helpers/story-day1";
import { walkStory, WALK_LANGS, type Lang, type Walk, type WalkNode } from "./helpers/story-walk";

// Issue #47 AC 12 and AC 18, Node only by choice: the real SaveFlow over the compiled story and an
// in-memory store, driven only through StoryViewModel (continue and pick). Trigger steps go to a
// handler that accepts the band of the trail. Expected to fail until src/game/story-view.ts lands.

const KEY = "walk";
const IDS = { en: "en-build", hu: "hu-build" };
const MAX_ACTIONS = 5000;

interface Outcome {
  reached: boolean;
  failures: string[];
  consumed: boolean;
  storeEmpty: boolean;
  actions: number;
  /** The keys of the tutorial cards closed on the way, in order (#17). */
  cards: string[];
}

const tick = (): Promise<void> => new Promise((res) => setImmediate(res));

/** Plays the story through the view-model. After the trail runs out, takes option 0 and "fair". */
async function drive(lang: Lang, trail: Move[]): Promise<Outcome> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS });
  const json = storyJson(lang);
  const flow = await SaveFlow.newGame(
    { store, loadStory: () => Promise.resolve(json) },
    lang,
    "normal",
  );
  const moves = [...trail];
  const failures: string[] = [];
  let clock = 0;
  const vm = new StoryViewModel({
    now: () => clock,
    onChange: () => undefined,
    logError: (e) => failures.push(String(e)),
    onTrigger: (ctx) => {
      const m = moves.shift();
      const band: Band = m && "band" in m ? m.band : "fair";
      if (m && !("band" in m)) failures.push("trail expected a choice at a trigger");
      ctx.accept(band);
    },
  });
  vm.attach(flow);
  const cards: string[] = [];
  let actions = 0;
  while (actions++ < MAX_ACTIONS) {
    do await tick();
    while (vm.state.busy && failures.length === 0);
    if (failures.length > 0) break;
    const screen = vm.state.screen;
    clock += 1000;
    // #17: a tutorial card blocks Continue and the options until Got it closes it.
    if (vm.state.card) {
      cards.push(vm.state.card.key);
      vm.closeCard();
      continue;
    }
    if (screen.kind === "end") break;
    if (screen.kind === "line") vm.continue();
    else if (screen.kind === "choice") {
      const m = moves.shift();
      let index: number;
      if (m && "choose" in m) index = m.choose;
      else {
        if (m) failures.push("trail expected a band at a choice");
        index = screen.options[0]?.index ?? 0;
      }
      if (!screen.options.some((o) => o.index === index)) failures.push(`no option ${index}`);
      vm.pick(index);
    } else if (screen.kind === "blank") {
      failures.push("blank screen mid-story");
    }
    // a "trigger" screen waits for the handler's accept, nothing to do
  }
  return {
    reached: vm.state.screen.kind === "end",
    failures,
    consumed: moves.length === 0,
    storeEmpty: (await storage.get(KEY)) === null,
    actions,
    cards,
  };
}

let walk: Walk;
beforeAll(() => {
  walk = walkStory();
}, 300_000);

describe("AC 18 (a): every end of the walk is reached through the view-model, in en and hu", () => {
  for (const lang of WALK_LANGS) {
    it(`${lang}: the trail of every end node reaches the end screen with no failure`, async () => {
      const bad: string[] = [];
      const seen = new Set<string>();
      for (const node of walk.ends) {
        const out = await drive(lang, node.trail);
        if (!out.reached || out.failures.length > 0 || !out.consumed || !out.storeEmpty)
          bad.push(`node ${node.id}: ${JSON.stringify(out)}`);
        // #17 AC 7: each card at most once on a path
        if (new Set(out.cards).size !== out.cards.length)
          bad.push(`node ${node.id}: a card showed twice: ${out.cards.join(",")}`);
        for (const c of out.cards) seen.add(c);
      }
      expect(walk.ends.length).toBeGreaterThan(0);
      expect(bad.slice(0, 5)).toEqual([]);
      // #17: the four cards all show on some path, and nothing else does
      expect([...seen].sort()).toEqual([
        "tutorial.hint.band_result",
        "tutorial.hint.leave_cost",
        "tutorial.hint.night_cost",
        "tutorial.hint.slot_costs",
      ]);
    }, 120_000);
  }
});

/** One run per distinct (choice stop, option index), deduped by the stop's state key. */
function optionRuns(): { node: WalkNode; index: number }[] {
  const seen = new Set<string>();
  const runs: { node: WalkNode; index: number }[] = [];
  for (const node of walk.nodes) {
    if (node.at !== "choice") continue;
    for (const c of node.arrival.en.choices) {
      const key = `${node.stateKey}|${c.index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      runs.push({ node, index: c.index });
    }
  }
  return runs;
}

describe("AC 18 (b): every option of every choice stop leads on to the end", () => {
  for (const lang of WALK_LANGS) {
    it(`${lang}: follow the trail to the stop, take the option, then option 0 and fair`, async () => {
      const bad: string[] = [];
      const runs = optionRuns();
      for (const { node, index } of runs) {
        const out = await drive(lang, [...node.trail, { choose: index }]);
        if (!out.reached || out.failures.length > 0 || !out.storeEmpty)
          bad.push(`node ${node.id} option ${index}: ${JSON.stringify(out)}`);
      }
      expect(runs.length).toBeGreaterThan(0);
      expect(bad.slice(0, 5)).toEqual([]);
    }, 300_000);
  }
});

describe("AC 12: the end of a played walk", () => {
  it("the last screen is the end, with no options, and the save is gone (en)", async () => {
    const node = walk.ends[0] as WalkNode;
    const out = await drive("en", node.trail);
    expect(out.reached).toBe(true);
    expect(out.storeEmpty).toBe(true);
  });
});
