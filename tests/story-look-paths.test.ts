import { Story } from "inkjs";
import { beforeAll, describe, expect, it } from "vitest";
import { castOf, castsForLines } from "../src/game/cast-tag";
import { characterLook, LOOKS } from "../src/game/character-look";
import { sceneOf } from "../src/game/scene-tag";
import { advance } from "../src/story/advance";
import { StoryRunner, type StoryStep } from "../src/story/runner";
import {
  castLookApi,
  FILES,
  PATCH,
  planApi,
  withoutPatch,
  type CastId,
  type HeldCast,
  type Look,
  type VarLine,
} from "./helpers/figure-api";
import { EMPTY } from "./helpers/figure-api";
import { storyJson } from "./helpers/story-day1";
import { walkStory, WALK_LANGS, type Lang, type Walk, type WalkNode } from "./helpers/story-walk";

// #107 AC 1, 2 and 10 on every path of the story (8,184 paths in EN and HU: the walk of #34 plays
// each edge of its graph once, and the state at a node decides everything after it, so every edge
// stands for all the paths through it).
//
// AC 1: each line of each edge is played again with a StoryRunner (lineVars on); its vars
// are compared with a replay on a bare inkjs Story that reads the variables after each line (all
// lines), and, for every 40th tagged line, with a fresh replay of the edge up to that line.
// AC 10 and AC 2: the held cast (heldForLines) is carried along each edge from every cast the paths
// can bring in, and each line is checked against the rule of ADR 0009 decision 3, written here
// again from the plan: a tag keeps the held look when a family entry stays in the same scene, else
// the look is read from the line; lines without a tag keep everything.

type Ctor = new (json: string, options?: { lineVars?: readonly string[] }) => StoryRunner;
const Runner = StoryRunner as unknown as Ctor;
const LV = ["warmth", "hope", "trust"];
const has = (l: VarLine, prefix: string): boolean => l.tags.some((t) => t.startsWith(prefix));
const j = (v: unknown): string => JSON.stringify(v);
/** The files of the helper plus the sleeping Patch, so every Patch entry has a file here. */
const WITH_SLEEP: ReadonlySet<CastId> = new Set<CastId>([...FILES, "dog_sleep"]);

interface Run {
  from: number;
  to: number;
  lines: VarLine[];
}
const runs: Record<Lang, Run[]> = { en: [], hu: [] };
const problems: Record<Lang, string[]> = { en: [], hu: [] };
const stats = {
  edges: { en: 0, hu: 0 },
  tagged: { en: 0, hu: 0 },
  sampled: { en: 0, hu: 0 },
  laterAtEnd: { en: 0, hu: 0 },
};
let walk: Walk;

/** Brings a bare story to the position after the move (a bare story reads no lineVars). */
function prepare(story: Story, node: WalkNode, move: { choose: number } | { band: string }): void {
  story.state.LoadJson(node.snap);
  if ("choose" in move) story.ChooseChoiceIndex(move.choose);
  else story.variablesState.$("mg_" + (node.arrival.en.minigame as string), move.band);
}

const readVars = (story: Story): Record<string, unknown> => {
  story.DiscardSnapshot();
  const out: Record<string, unknown> = {};
  for (const n of LV) out[n] = story.variablesState.$(n);
  return out;
};

/** One line at a time on the bare story: the vars after each shown line and its read index. */
function reference(story: Story): { vars: Record<string, unknown>; read: number }[] {
  const out: { vars: Record<string, unknown>; read: number }[] = [];
  let read = 0;
  for (;;) {
    const { lines, stop } = advance(story, 1);
    read++;
    if (lines.length > 0) out.push({ vars: readVars(story), read });
    if (stop.kind !== "limit") return out;
  }
}

function topological(w: Walk): number[] {
  const indegree = new Array<number>(w.nodes.length).fill(0);
  for (const e of w.edges) indegree[e.to] = (indegree[e.to] as number) + 1;
  const order: number[] = [];
  const ready = indegree.flatMap((n, i) => (n === 0 ? [i] : []));
  while (ready.length > 0) {
    const id = ready.pop() as number;
    order.push(id);
    for (const e of w.out[id] ?? []) {
      indegree[e.to] = (indegree[e.to] as number) - 1;
      if (indegree[e.to] === 0) ready.push(e.to);
    }
  }
  if (order.length !== w.nodes.length) throw new Error("the story graph has a cycle");
  return order;
}

beforeAll(() => {
  walk = walkStory();
  for (const lang of WALK_LANGS) {
    const json = storyJson(lang);
    const runner = new Runner(json, { lineVars: LV });
    const raw = new Story(json);
    const sample = new Story(json);
    let pending: boolean;
    const bad = problems[lang];
    let taggedSeen = 0;

    const check = (
      id: string,
      step: StoryStep,
      expected: { vars: Record<string, unknown>; read: number }[],
      redo: () => Story,
    ): void => {
      const lines = step.lines as VarLine[];
      if (lines.length !== expected.length) {
        bad.push(`${id}: ${lines.length} lines, the reference has ${expected.length}`);
        return;
      }
      const end = characterLook(
        runner.getVariable("warmth"),
        runner.getVariable("hope"),
        runner.getVariable("trust"),
      );
      lines.forEach((l, i) => {
        const want = expected[i] as { vars: Record<string, unknown>; read: number };
        if (j(l.vars) !== j(want.vars)) {
          bad.push(`${id} line ${i}: vars ${j(l.vars)}, replay ${j(want.vars)}`);
          return;
        }
        if (!has(l, "cast:")) return;
        stats.tagged[lang]++;
        taggedSeen++;
        const here = characterLook(l.vars?.warmth, l.vars?.hope, l.vars?.trust);
        if (here !== end) stats.laterAtEnd[lang]++;
        if (taggedSeen % 40 === 0) {
          const story = redo();
          advance(story, want.read);
          if (j(readVars(story)) !== j(want.vars))
            bad.push(`${id} line ${i}: fresh replay differs`);
          stats.sampled[lang]++;
        }
      });
    };

    const all: Run[] = runs[lang];
    // the first step of a game
    {
      const step = runner.next();
      pending = step.minigame !== undefined;
      const fresh = (): Story => new Story(json);
      check("start", step, reference(fresh()), fresh);
      all.push({ from: -1, to: 0, lines: step.lines as VarLine[] });
    }
    for (const e of walk.edges) {
      const node = walk.nodes[e.from] as WalkNode;
      if (node.at === "trigger") {
        runner.restore(node.snap, node.arrival.en.minigame as string);
        runner.completeMinigame((e.move as { band: never }).band);
      } else {
        if (pending) runner.completeMinigame("poor");
        runner.restoreChoice(node.snap);
        runner.choose((e.move as { choose: number }).choose);
      }
      const step = runner.next();
      pending = step.minigame !== undefined;
      const tags = (s: StoryStep): string => j(s.lines.map((l) => l.tags));
      const id = `${e.from}>${e.to}:${j(e.move)}`;
      if (tags(step) !== tags(e.steps[lang])) bad.push(`${id}: the replay is not the walk's step`);
      prepare(raw, node, e.move);
      check(id, step, reference(raw), () => {
        prepare(sample, node, e.move);
        return sample;
      });
      stats.edges[lang]++;
      all.push({ from: e.from, to: e.to, lines: step.lines as VarLine[] });
    }
  }
}, 600_000);

describe("AC 1: the look inputs of every tagged line, on every path", () => {
  for (const lang of WALK_LANGS) {
    it(
      `${lang}: each line's vars equal an ` + `independent replay up to that line, on every edge`,
      () => {
        expect(stats.edges[lang]).toBe(walk.edges.length);
        expect(stats.tagged[lang]).toBeGreaterThan(5000);
        expect(stats.sampled[lang]).toBeGreaterThan(100);
        expect(problems[lang].slice(0, 5)).toEqual([]);
      },
    );

    it(
      `${lang}: the test can fail: many tagged ` +
        `lines have another look at the end of their step`,
      () => {
        // Reading the look at show time (the end of the step) would be wrong on these lines.
        expect(stats.laterAtEnd[lang]).toBeGreaterThan(500);
      },
    );
  }
});

interface Seen {
  bad: string[];
  held: number;
  stays: number;
  reread: number;
  patchOnly: number;
  naming: number;
  wouldDiffer: number;
  pairs: Map<string, { scene: string; cast: CastId[]; look: Look }>;
}
const seen: Record<Lang, Seen> = {} as never;

describe("AC 2 and 10: the held cast on every path", () => {
  beforeAll(async () => {
    const { heldForLines, lineLook } = await castLookApi();
    const order = topological(walk);
    for (const lang of WALK_LANGS) {
      const s: Seen = {
        bad: [],
        held: 0,
        stays: 0,
        reread: 0,
        patchOnly: 0,
        naming: 0,
        wouldDiffer: 0,
        pairs: new Map(),
      };
      seen[lang] = s;
      const byFrom = new Map<number, Run[]>();
      for (const r of runs[lang]) byFrom.set(r.from, [...(byFrom.get(r.from) ?? []), r]);
      const states = new Map<number, Map<string, HeldCast>>();
      const put = (node: number, c: HeldCast): void => {
        const at = states.get(node) ?? new Map<string, HeldCast>();
        at.set(j(c), c);
        states.set(node, at);
      };
      const play = (run: Run, carry: HeldCast): void => {
        const { held, end } = heldForLines(run.lines, carry);
        const tag = `${run.from}>${run.to}`;
        const note = (m: string): void => {
          if (s.bad.length < 20) s.bad.push(`${tag} ${m}`);
        };
        const ref = castsForLines(run.lines, carry.cast);
        if (held.length !== run.lines.length) return note("an entry per line is missing");
        if (j(held.map((h) => h.cast)) !== j(ref.casts))
          note("the cast differs from castsForLines");
        run.lines.forEach((line, i) => {
          const h = held[i] as HeldCast;
          const prev = i > 0 ? (held[i - 1] as HeldCast) : carry;
          s.held++;
          const scene = sceneOf(line.tags) ?? prev.scene;
          if (h.scene !== scene) note(`line ${i}: scene ${h.scene}, expected ${scene}`);
          const own = castOf(line.tags);
          if (own === undefined && sceneOf(line.tags) === undefined) {
            if (j(h) !== j(prev)) note(`line ${i}: a line without a tag changed the held cast`);
            return;
          }
          if (h.cast.length === 0) return;
          if (!LOOKS.includes(h.look)) note(`line ${i}: look ${String(h.look)}`);
          if (own !== undefined) {
            const stays =
              h.scene === prev.scene &&
              h.cast.some((c) => !PATCH.includes(c) && prev.cast.includes(c));
            const wanted = stays ? prev.look : lineLook(line);
            if (h.look !== wanted) note(`line ${i}: look ${h.look}, the rule gives ${wanted}`);
            if (stays) s.stays++;
            else s.reread++;
            const patchOnly =
              h.scene === prev.scene &&
              prev.cast.length > 0 &&
              j(withoutPatch(prev.cast)) === j(withoutPatch(h.cast)) &&
              j(prev.cast) !== j(h.cast);
            if (patchOnly) {
              s.patchOnly++;
              if (h.look !== prev.look) note(`line ${i}: Patch changed the look of the family`);
              if (lineLook(line) !== prev.look) s.wouldDiffer++;
              if (j(h.cast) === j(["mira", "lili", "dani", "dog"])) {
                s.naming++;
                if (j(prev.cast) !== j(["mira", "lili", "dani"]))
                  note(`line ${i}: the naming line follows ${prev.cast.join(" ")}`);
              }
            }
          }
          if (line.text !== "" && h.cast.length > 0 && h.scene !== undefined) {
            s.pairs.set(`${h.scene}|${h.cast.join(" ")}|${h.look}`, {
              scene: h.scene,
              cast: [...h.cast] as CastId[],
              look: h.look,
            });
          }
        });
        put(run.to, end);
      };
      const start = (byFrom.get(-1) ?? [])[0] as Run;
      play(start, EMPTY);
      for (const node of order) {
        for (const run of byFrom.get(node) ?? []) {
          for (const carry of [...(states.get(node)?.values() ?? [])]) play(run, carry);
        }
      }
    }
  }, 600_000);

  for (const lang of WALK_LANGS) {
    it(
      `${lang}: every line follows the rule: a tag ` +
        `keeps or reads the look, no tag changes nothing`,
      () => {
        const s = seen[lang] as Seen;
        expect(s.held).toBeGreaterThan(10_000);
        expect(s.bad).toEqual([]);
        expect(s.stays, "tags that keep the held look").toBeGreaterThan(100);
        expect(s.reread, "tags that read the look again").toBeGreaterThan(100);
      },
    );

    it(
      `${lang}: AC 10: on every path that adopts ` +
        `Patch the dog-only line keeps the family's look`,
      () => {
        const s = seen[lang] as Seen;
        expect(s.patchOnly, "lines that only add, remove or swap Patch").toBeGreaterThan(100);
        expect(s.naming, "naming lines").toBeGreaterThan(0);
        expect(s.bad).toEqual([]);
      },
    );

    it(
      `${lang}: AC 10: the test can fail: reading ` +
        `the look again would change it on some paths`,
      () => {
        const s = seen[lang] as Seen;
        expect(s.wouldDiffer).toBeGreaterThan(0);
      },
    );

    it(
      `${lang}: AC 2 and 4: every scene and cast of the ` +
        `story gives at least one figure, each character once`,
      async () => {
        const { figurePlan } = await planApi();
        const s = seen[lang] as Seen;
        expect(s.pairs.size).toBeGreaterThan(20);
        const bad: string[] = [];
        for (const { scene, cast, look } of s.pairs.values()) {
          const plan = figurePlan(scene, { cast, look }, FILES);
          const files = plan.map((p) => p.file);
          if (plan.length === 0) bad.push(`${scene} ${cast.join(" ")}: no figure`);
          if (new Set(files).size !== files.length) bad.push(`${scene} ${cast.join(" ")}: twice`);
          if (plan.some((p) => p.look !== look)) bad.push(`${scene} ${cast.join(" ")}: look`);
          // #104: a cast with Patch gives exactly his figure, one without gives none, so no
          // placement is missing anywhere in the real story (dog_sleep has a file here too)
          const patch = figurePlan(scene, { cast, look }, WITH_SLEEP).filter((p) =>
            PATCH.includes(p.file),
          );
          const want = cast.filter((c) => PATCH.includes(c));
          if (j(patch.map((p) => p.entry)) !== j(want))
            bad.push(`${scene} ${cast.join(" ")}: Patch gives ${patch.length} figures`);
        }
        expect(bad).toEqual([]);
      },
    );
  }
});
