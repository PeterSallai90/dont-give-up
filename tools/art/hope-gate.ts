// The gate of scene-measure.ts --hope-sets (#76 AC 30 and 32): pure judging and reporting of the
// walks, so it is tested without a browser.
//
// - Load: decode plus drawImage of a picture of the set, per part (D36, D64), under 50 ms.
// - Task: no main-thread task over 50 ms from the request of a picture to the end of the switch. A
//   task that overlaps the load of a family picture is not the light's: it is listed under D58.
//   A task that develop shows too in this session, for the same load of the same picture, is an old
//   miss: printed, not counted (AC 32: never silently passed).
import { readdirSync } from "node:fs";
import {
  SCENE_BUDGET,
  loadsOf,
  longestTask,
  ms1,
  partName,
  partTotals,
  sceneStats,
  spread,
  statsTable,
  type Load,
  type LoadSample,
} from "./scene-metrics";

/** One walk of --hope-sets; choose and until name story knots, their labels come from the ink. */
export interface HopeSet {
  name: string;
  lang: "hu" | "en";
  scenes: string[];
  choose: string[];
  until?: string;
  motion: boolean;
  /** The story starts at a high hope, so every picture with details is the bright one. */
  bright: boolean;
}

/** Number and bytes of textures and buffers. */
export type GpuUse = {
  textures: number;
  textureBytes: number;
  buffers: number;
  bufferBytes: number;
};
export type GpuCounts = { rest: GpuUse; max: GpuUse };

/** What the gate reads of one walk. */
export interface HopeRun {
  build: string;
  run: number;
  seen: string[];
  bands?: [string, "low" | "steady" | "bright"][];
  samples: LoadSample[];
  longtasks: [number, number][];
  gpu?: GpuCounts;
  frames?: number[];
}

/** How much longer than on develop a task may be and still be the same old miss (ms). */
export const SAME_TASK_MS = 5;

/** The names of the character pictures; their loads are read under D58. */
const CHARACTERS: ReadonlySet<string> = new Set(
  readdirSync(new URL("../../src/assets/characters/", import.meta.url)).map((f) =>
    f.replace(/\.svg$/, ""),
  ),
);

const limit = SCENE_BUDGET.decodeDrawMax;

/**
 * The longest task from the request of a picture to 200 ms after its last draw, apart for the tasks
 * that overlap the load of a character picture; 0 when there is none.
 */
export function switchTasks(w: HopeRun, l: Load): { own: number; family: number } {
  const from = Math.min(...l.parts.map((p) => p.request ?? p.t0));
  const to = Math.max(...l.parts.map((p) => p.end)) + 200;
  const family = w.samples.filter((s) => CHARACTERS.has(s.name));
  const isFamily = ([start, dur]: readonly [number, number]): boolean =>
    family.some((s) => start < s.end && start + dur > s.t0);
  return {
    own: longestTask(
      w.longtasks.filter((t) => !isFamily(t)),
      from,
      to,
    ),
    family: longestTask(w.longtasks.filter(isFamily), from, to),
  };
}

/** The loads of a walk with their number among the loads of the same picture, from 1. */
function numbered(w: HopeRun): { l: Load; n: number }[] {
  const count = new Map<string, number>();
  return loadsOf(w.samples).map((l) => {
    const n = (count.get(l.name) ?? 0) + 1;
    count.set(l.name, n);
    return { l, n };
  });
}

export interface Verdict {
  /** The set could not be measured as planned. */
  invalid: string[];
  /** Decode plus drawImage over the limit; only these stop the run after set 1. */
  load: string[];
  task: string[];
  /** Tasks that develop shows too: printed, not counted. */
  old: string[];
}

/** The verdict of one set on the new build, against develop's walks of the same set. */
export function judgeSet(set: HopeSet, runs: readonly HopeRun[]): Verdict {
  const out: Verdict = { invalid: [], load: [], task: [], old: [] };
  const base = new Map<string, number>();
  for (const w of runs.filter((r) => r.build === "base"))
    for (const { l, n } of numbered(w)) {
      const key = l.name + " " + n;
      base.set(key, Math.max(base.get(key) ?? 0, switchTasks(w, l).own));
    }
  const wanted = set.bright ? ["bright"] : ["low", "steady"];
  for (const w of runs.filter((r) => r.build === "new")) {
    const at = set.name + ", walk " + w.run + ": ";
    for (const [name, band] of w.bands ?? [])
      if (!wanted.includes(band)) out.invalid.push(at + name + " was decoded at " + band);
    if (!set.bright && !w.bands?.some(([n, b]) => n === "cabin" && b === "steady"))
      out.invalid.push(at + "the cabin never went to steady");
    const missing = set.scenes.filter((s) => !w.seen.includes(s));
    if (missing.length) out.invalid.push(at + "not seen: " + missing.join(", "));
    for (const { l, n } of numbered(w)) {
      if (!set.scenes.includes(l.name)) continue;
      const which = l.name + (n > 1 ? " (load " + n + ")" : "");
      partTotals(l).forEach((total, i) => {
        const part = l.parts[i];
        if (part && total >= limit)
          out.load.push(at + partName(part) + " load " + ms1(total) + " ms");
      });
      const task = switchTasks(w, l).own;
      if (task <= limit) continue;
      const line = at + which + " task from request to switch " + ms1(task) + " ms";
      const before = base.get(l.name + " " + n) ?? 0;
      if (before > limit && task <= before + SAME_TASK_MS)
        out.old.push(line + " (develop: " + ms1(before) + " ms)");
      else out.task.push(line);
    }
  }
  return out;
}

const BUILDS = ["base", "new"] as const;

/** The second and later loads of a walk: sceneStats counts only the first. */
function laterLoads(set: HopeSet, runs: readonly HopeRun[]): string[] {
  const later = new Map<number, LoadSample[]>();
  for (const w of runs)
    for (const { l, n } of numbered(w))
      if (n > 1 && set.scenes.includes(l.name)) later.set(n, [...(later.get(n) ?? []), ...l.parts]);
  return [...later]
    .sort(([a], [b]) => a - b)
    .map(
      ([n, samples]) =>
        "\nload " +
        n +
        " of a picture in a walk:\n\n" +
        statsTable(sceneStats(samples), set.scenes, SCENE_BUDGET),
    );
}

/** The longest task of each picture's switch, and the family tasks under D58. */
function taskTables(set: HopeSet, runs: readonly HopeRun[]): string[] {
  const own = [
    "\n| build | picture | longest task, request to switch (ms) |",
    "| --- | --- | --- |",
  ];
  const family: string[] = [];
  for (const build of BUILDS) {
    const walks = runs.filter((r) => r.build === build);
    for (const scene of set.scenes) {
      const tasks = walks.flatMap((w) =>
        loadsOf(w.samples)
          .filter((l) => l.name === scene)
          .map((l) => switchTasks(w, l)),
      );
      if (!tasks.length) continue;
      own.push(`| ${build} | ${scene} | ${ms1(Math.max(...tasks.map((t) => t.own)))} |`);
      const most = Math.max(...tasks.map((t) => t.family));
      if (most > limit) family.push(`| ${build} | ${scene} | ${ms1(most)} |`);
    }
    // The first switch of a walk also draws the light for the first time.
    const first = walks.flatMap((w) =>
      loadsOf(w.samples)
        .slice(0, 1)
        .map((l) => switchTasks(w, l).own),
    );
    if (first.length) own.push(`| ${build} | first switch | ${ms1(Math.max(...first))} |`);
  }
  if (family.length)
    family.unshift(
      "\nTasks over " + limit + " ms that overlap a family load (read under D58):\n",
      "| build | picture | longest (ms) |",
      "| --- | --- | --- |",
    );
  return [own.join("\n"), ...(family.length ? [family.join("\n")] : [])];
}

/** The WebGL objects of both builds, and whether the branch holds more than develop (AC 30). */
function gpuTables(runs: readonly HopeRun[]): string[] {
  const rows = [
    "\n| build | when | textures | texture bytes | buffers | buffer bytes |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  const compared: string[] = [];
  for (const when of ["rest", "max"] as const) {
    const name = when === "rest" ? "at the end" : "at most";
    const most = BUILDS.map((build) => {
      const all = runs.filter((r) => r.build === build).flatMap((r) => r.gpu?.[when] ?? []);
      if (!all.length) return undefined;
      const of = (k: keyof GpuUse): number => Math.max(...all.map((g) => g[k]));
      const use: GpuUse = {
        textures: of("textures"),
        textureBytes: of("textureBytes"),
        buffers: of("buffers"),
        bufferBytes: of("bufferBytes"),
      };
      const cells = [use.textures, use.textureBytes, use.buffers, use.bufferBytes];
      rows.push(`| ${build} | ${name} | ${cells.join(" | ")} |`);
      return use;
    });
    const [base, branch] = most;
    if (!base || !branch) continue;
    for (const k of ["textures", "textureBytes"] as const)
      compared.push(
        name +
          ", " +
          k +
          ": develop " +
          base[k] +
          ", branch " +
          branch[k] +
          (branch[k] > base[k] ? " (MORE than develop)" : " (not more than develop)"),
      );
  }
  return [rows.join("\n"), ...(compared.length ? ["\n" + compared.join("\n")] : [])];
}

/** The tables of one set: loads, long tasks, WebGL objects and, with motion, the frames. */
export function hopeReport(set: HopeSet, runs: readonly HopeRun[]): string {
  const out = [
    "\n## set " + set.name + "\n",
    statsTable(sceneStats(runs.flatMap((r) => r.samples)), set.scenes, SCENE_BUDGET),
    ...laterLoads(set, runs),
    ...taskTables(set, runs),
    ...gpuTables(runs),
  ];
  if (set.motion)
    for (const build of BUILDS) {
      const f = runs.filter((r) => r.build === build).flatMap((r) => r.frames ?? []);
      if (f.length)
        out.push(
          `frames after the pick, ${build}: median ${ms1(spread(f).median)} ms, longest ` +
            `${ms1(Math.max(...f))} ms (information)`,
        );
    }
  return out.join("\n");
}

export type SetResult<R extends HopeRun = HopeRun> = { set: string; runs: R[] };

/**
 * Runs the sets in order and judges each. walkSet pushes every finished walk into runs, so a set
 * that breaks half way keeps them, and the next set still runs. save gets all sets after each one.
 * Only a decode plus drawImage miss of the first set stops the run.
 */
export async function runHopeSets<R extends HopeRun>(
  sets: readonly HopeSet[],
  walkSet: (set: HopeSet, runs: R[]) => Promise<void>,
  save: (results: readonly SetResult<R>[]) => Promise<void>,
  log: (text: string) => void,
): Promise<Verdict> {
  const results: SetResult<R>[] = [];
  const all: Verdict = { invalid: [], load: [], task: [], old: [] };
  for (const [i, set] of sets.entries()) {
    const runs: R[] = [];
    let broke: string | undefined;
    try {
      await walkSet(set, runs);
    } catch (e) {
      broke = set.name + ": " + (e instanceof Error ? e.message : String(e));
    }
    results.push({ set: set.name, runs });
    await save(results);
    const v = judgeSet(set, runs);
    if (broke !== undefined) v.invalid.unshift(broke);
    if (runs.length) log(hopeReport(set, runs));
    for (const k of ["invalid", "load", "task", "old"] as const) all[k].push(...v[k]);
    if (i === 0 && v.load.length) {
      log("\n" + set.name + " misses the load limit: the other sets are not run");
      break;
    }
  }
  return all;
}

/** The end of the output: nothing that missed is left out. */
export function summaryOf(v: Verdict): string {
  const out: string[] = [];
  if (v.invalid.length) out.push("\nNOT MEASURED AS PLANNED:\n" + v.invalid.join("\n"));
  if (v.load.length || v.task.length) out.push("\nMISSES:\n" + [...v.load, ...v.task].join("\n"));
  else out.push("\nno new miss");
  if (v.old.length)
    out.push("\nOLD MISSES (develop shows them too, not counted):\n" + v.old.join("\n"));
  return out.join("\n");
}
