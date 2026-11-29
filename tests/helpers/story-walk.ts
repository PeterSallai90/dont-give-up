import { Story } from "inkjs";
import { BANDS } from "../../src/story/bands";
import { StoryRunner, type StoryStep } from "../../src/story/runner";
import { countReadTargets } from "../../tools/ink";
import { stateKey } from "../../tools/story-explorer";
import {
  choiceTargets,
  kindFromVisits,
  readVars,
  storyJson,
  tagsOf,
  visitsOf,
  type Kind,
  type Move,
  type Vars,
} from "./story-day1";

// The pruned walk of #34 AC 19: every state of the story reached once, each expanded with every
// choice and every band, in EN and HU with the same indices. Only StoryRunner is used (no Pixi, no
// DOM). The graph must be acyclic (cabin_days only grows); endsFrom throws on a cycle.

export type Lang = "en" | "hu";
export const WALK_LANGS: readonly Lang[] = ["en", "hu"];

export interface WalkNode {
  id: number;
  /** stateKey of the EN ink state (no tags), the part a explorer's key. */
  stateKey: string;
  /** stateKey plus the tutorial tags and rose hips already shown: the walk's identity. */
  key: string;
  /** A shortest trail from the start to this state. */
  trail: Move[];
  at: "choice" | "trigger" | "end";
  /** Read on EN; HU is asserted equal on every edge. */
  vars: Vars;
  /** Tutorial tags shown on the way here, sorted. */
  tagsShown: string[];
  roseHipsShown: boolean;
  /** This choice stop is leave.choice (found from the choice target paths, never the text). */
  leave: boolean;
  /** The ink state JSON of EN at this stop (the checkpoint at a trigger). */
  snap: string;
  /** Not expanded because of the walk scope. */
  leaf: boolean;
  /** The step the story produced on arrival, per language. */
  arrival: Record<Lang, StoryStep>;
}

export interface WalkEdge {
  from: number;
  to: number;
  move: Move;
  /** What the move did, from the containers entered (state, not text). */
  kind: Kind | undefined;
  steps: Record<Lang, StoryStep>;
}

export interface Walk {
  nodes: WalkNode[];
  edges: WalkEdge[];
  out: WalkEdge[][];
  ends: WalkNode[];
  /** Lock-step differences between EN and HU, dead ends: must be empty. */
  problems: string[];
  stats: { states: number; edges: number; ms: number };
}

export interface WalkOptions {
  /** "day1": states at cabin_days 1 are leaves (part a's end point). Default: the whole story. */
  scope?: "day1" | "all";
}

const MAX_STATES = 60_000;
const cache = new Map<string, Walk>();

const trailText = (trail: Move[]): string =>
  trail.map((m) => ("choose" in m ? `c${m.choose}` : m.band)).join(",");

const tutorialTags = (step: StoryStep): string[] =>
  tagsOf(step).filter((t) => t.startsWith("tutorial:"));

/** Builds (and caches) the walk. Slow: put it in beforeAll with a long hook timeout. */
export function walkStory(options: WalkOptions = {}): Walk {
  const scope = options.scope ?? "all";
  const hit = cache.get(scope);
  if (hit) return hit;
  const started = performance.now();
  const runners: Record<Lang, StoryRunner> = {
    en: new StoryRunner(storyJson("en")),
    hu: new StoryRunner(storyJson("hu")),
  };
  const pending: Record<Lang, boolean> = { en: false, hu: false };
  const reads = countReadTargets(new Story(storyJson("en")));
  const nodes: WalkNode[] = [];
  const edges: WalkEdge[] = [];
  const out: WalkEdge[][] = [];
  const problems: string[] = [];
  const index = new Map<string, number>();
  const stored: { en: string; hu: string; id?: string | undefined }[] = [];

  /** next() on both runners, assert lock-step, and return the steps. */
  const advanceBoth = (where: string): { steps: Record<Lang, StoryStep>; vars: Vars } => {
    const steps = { en: runners.en.next(), hu: runners.hu.next() };
    pending.en = steps.en.minigame !== undefined;
    pending.hu = steps.hu.minigame !== undefined;
    const vars = readVars(runners.en);
    const huVars = readVars(runners.hu);
    const note = (what: string): void => {
      problems.push(`${where}: ${what}`);
    };
    if (JSON.stringify(vars) !== JSON.stringify(huVars)) note("variables differ between EN and HU");
    if (steps.en.choices.length !== steps.hu.choices.length) note("choice counts differ");
    if (steps.en.minigame !== steps.hu.minigame) note("minigame stops differ");
    if (steps.en.ended !== steps.hu.ended) note("ended differs");
    if (steps.en.lines.length !== steps.hu.lines.length) note("line counts differ");
    if (
      JSON.stringify(steps.en.lines.map((l) => l.tags)) !==
      JSON.stringify(steps.hu.lines.map((l) => l.tags))
    )
      note("tags differ (per line, in order)");
    return { steps, vars };
  };

  const arrive = (
    steps: Record<Lang, StoryStep>,
    vars: Vars,
    trail: Move[],
    shown: string[],
  ): { id: number; fresh: boolean } => {
    const en = steps.en;
    const at = en.minigame ? "trigger" : en.ended ? "end" : "choice";
    if (at === "choice" && en.choices.length === 0)
      problems.push(`dead end without END: ${trailText(trail)}`);
    const snapEn = en.minigame ? (en.checkpoint as string) : runners.en.snapshot();
    const snapHu = steps.hu.minigame ? (steps.hu.checkpoint as string) : runners.hu.snapshot();
    const visits = visitsOf(snapEn);
    const rose = (visits["night.rose_hips"] ?? 0) > 0;
    const base = stateKey(snapEn, reads);
    const tagsShown = [...new Set([...shown, ...tutorialTags(en)])].sort();
    const key = `${base}|${tagsShown.join(",")}|${rose ? "rose" : ""}`;
    const known = index.get(key);
    if (known !== undefined) return { id: known, fresh: false };
    const id = nodes.length;
    index.set(key, id);
    nodes.push({
      id,
      stateKey: base,
      key,
      trail,
      at: at === "choice" && en.choices.length === 0 ? "end" : at,
      vars,
      tagsShown,
      roseHipsShown: rose,
      leave: at === "choice" && choiceTargets(snapEn).some((t) => t.startsWith("leave.")),
      snap: snapEn,
      leaf: scope === "day1" && (vars.cabin_days as number) >= 1,
      arrival: steps,
    });
    stored.push({ en: snapEn, hu: snapHu, id: en.minigame });
    out.push([]);
    return { id, fresh: true };
  };

  const first = advanceBoth("start");
  arrive(first.steps, first.vars, [], []);
  if (nodes.length !== 1) throw new Error("walk: no start node");
  const queue: number[] = [0];
  const record = (from: number, move: Move, steps: Record<Lang, StoryStep>, vars: Vars): void => {
    const node = nodes[from] as WalkNode;
    const trail = [...node.trail, move];
    const to = arrive(steps, vars, trail, node.tagsShown);
    const toNode = nodes[to.id] as WalkNode;
    const pickKind = (n: WalkNode, m: Move, t: WalkNode): Kind | undefined => {
      if (!("choose" in m)) return undefined;
      const k = kindFromVisits(visitsOf(n.snap), visitsOf(t.snap));
      if ((k === "go_on" || k === "one_more_day") && !n.leave) return undefined;
      return k;
    };
    const edge: WalkEdge = {
      from,
      to: to.id,
      move,
      kind: pickKind(node, move, toNode),
      steps,
    };
    edges.push(edge);
    (out[from] as WalkEdge[]).push(edge);
    if (to.fresh) {
      if (nodes.length > MAX_STATES)
        throw new Error(`the walk found more than ${MAX_STATES} states`);
      queue.push(to.id);
    }
  };

  for (let head = 0; head < queue.length; head++) {
    const id = queue[head] as number;
    const node = nodes[id] as WalkNode;
    if (node.at === "end" || node.leaf) continue;
    const snaps = stored[id] as { en: string; hu: string; id?: string | undefined };
    if (node.at === "choice") {
      for (const c of node.arrival.en.choices) {
        for (const lang of WALK_LANGS) {
          const runner = runners[lang];
          if (pending[lang]) {
            runner.completeMinigame("poor");
            pending[lang] = false;
          }
          runner.restoreChoice(snaps[lang]);
          runner.choose(c.index);
        }
        const move: Move = { choose: c.index };
        const { steps, vars } = advanceBoth(`${trailText(node.trail)} > c${c.index}`);
        record(id, move, steps, vars);
      }
    } else {
      for (const band of BANDS) {
        for (const lang of WALK_LANGS) {
          const runner = runners[lang];
          runner.restore(snaps[lang], snaps.id as string);
          runner.completeMinigame(band);
          pending[lang] = false;
        }
        const { steps, vars } = advanceBoth(`${trailText(node.trail)} > ${band}`);
        record(id, { band }, steps, vars);
      }
    }
  }

  const walk: Walk = {
    nodes,
    edges,
    out,
    ends: nodes.filter((n) => n.at === "end"),
    problems,
    stats: {
      states: nodes.length,
      edges: edges.length,
      ms: Math.round(performance.now() - started),
    },
  };
  cache.set(scope, walk);
  return walk;
}

const reach = new WeakMap<Walk, Map<number, Uint8Array>>();

/** The end nodes reachable from a node (itself if it is an end), memoized; throws on a cycle. */
export function endsFrom(walk: Walk, node: number): WalkNode[] {
  let memo = reach.get(walk);
  if (!memo) {
    memo = new Map();
    reach.set(walk, memo);
  }
  const done = memo;
  const slot = new Map(walk.ends.map((n, i) => [n.id, i] as const));
  const active = new Set<number>();
  const visit = (id: number): Uint8Array => {
    const cached = done.get(id);
    if (cached) return cached;
    if (active.has(id)) throw new Error(`the story graph has a cycle at node ${id}`);
    active.add(id);
    const bits = new Uint8Array(walk.ends.length);
    const own = slot.get(id);
    if (own !== undefined) bits[own] = 1;
    for (const e of walk.out[id] ?? []) {
      const sub = visit(e.to);
      for (let i = 0; i < bits.length; i++) if (sub[i]) bits[i] = 1;
    }
    active.delete(id);
    done.set(id, bits);
    return bits;
  };
  const bits = visit(node);
  return walk.ends.filter((_, i) => bits[i] === 1);
}
