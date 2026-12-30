// The gate of scene-measure.ts --hope-sets (#76 AC 30 and 32): pure judging and reporting of the
// walks, so it is tested without a browser.
//
// - Load: decode plus drawImage of a picture of the set, per part (D36, D64), under 50 ms.
// - Task: no main-thread task over 50 ms from the request of a picture to the end of the switch. A
//   task that overlaps the load of a family picture is not the light's: it is listed under D58.
//   A task that develop shows too in this session, for the same load of the same picture and in at
//   least 2 walks, is an old miss: printed, not counted (AC 32: never silently passed).
// - Memory: more texture bytes than develop ends the run with a failure, to be judged by a person.
import { readdirSync } from "node:fs";
import {
  SCENE_BUDGET,
  loadsOf,
  longestFrame,
  longestTask,
  ms1,
  partName,
  partTotals,
  requestToDrawn,
  sceneStats,
  spread,
  statsTable,
  type Load,
  type LoadSample,
} from "./scene-metrics";
import type { Band } from "../../src/story/bands";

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
  /**
   * A set of --patch-sets (#89): the cabin is made a second time, and this is what that load has to
   * show on the branch.
   */
  patch?: { patch: Band; band: "low" | "steady" | "bright" };
  /** A set of --fire-sets (#166): the change that is measured. */
  fire?: FireChange;
  /** The start value of hope, when the walk needs its own (--fire-sets). */
  hope?: number;
  /** The walk runs with ?devband=1 and presses this band in every round. */
  devBand?: Band;
}

type HopeBandName = "low" | "steady" | "bright";

/**
 * The last cabin load of the branch shows this patch and fire at band; before it the cabin was at
 * from. frameMs is the longest frame the owner accepted for the change.
 */
export interface FireChange {
  fire: Band;
  patch?: Band;
  from: HopeBandName;
  band: HopeBandName;
  frameMs: number;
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
  /** --patch-sets: the patch groups each picture shows as decoded, in load order. */
  patches?: [string, string[]][];
  /** --fire-sets: the fire groups each picture shows as decoded; [] without any (develop). */
  fires?: [string, string[]][];
  /** --patch-sets, --fire-sets: every frame of the walk as [time stamp, length] in page ms. */
  timedFrames?: [number, number][];
}

/** How much longer than on develop a task may be and still be the same old miss (ms). */
export const SAME_TASK_MS = 5;

/** In how many develop walks a task has to show to make the branch's one an old miss. */
export const OLD_MISS_WALKS = 2;

/** The names of the character pictures; their loads are read under D58. */
const CHARACTERS: ReadonlySet<string> = new Set(
  readdirSync(new URL("../../src/assets/characters/", import.meta.url)).map((f) =>
    f.replace(/\.svg$/, ""),
  ),
);

const limit = SCENE_BUDGET.decodeDrawMax;
const BUILDS = ["base", "new"] as const;

/**
 * The longest task from the request of a picture to 200 ms after its last draw, apart for the tasks
 * that overlap the load of a character picture; 0 when there is none. A task that overlaps the
 * picture's own load is its own, whatever else starts in it: the game may set a figure's source in
 * the task that draws the new picture and the light.
 */
export function switchTasks(w: HopeRun, l: Load): { own: number; family: number } {
  const from = Math.min(...l.parts.map((p) => p.request ?? p.t0));
  const to = Math.max(...l.parts.map((p) => p.end)) + 200;
  const family = w.samples.filter((s) => CHARACTERS.has(s.name));
  const overlaps = ([start, dur]: readonly [number, number], t0: number, end: number): boolean =>
    start < end && start + dur > t0;
  const isFamily = (t: readonly [number, number]): boolean =>
    !overlaps(t, l.t0, l.end) && family.some((s) => overlaps(t, s.t0, s.end));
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
  /** Tasks during a family load, beside develop's: read under D58, not counted. */
  family: string[];
  /** More texture memory than develop: a stop to judge. */
  memory: string[];
}

const empty = (): Verdict => ({
  invalid: [],
  load: [],
  task: [],
  old: [],
  family: [],
  memory: [],
});

/** True when the run has to end with a failure. */
export const failed = (v: Verdict): boolean =>
  [v.invalid, v.load, v.task, v.memory].some((list) => list.length > 0);

/** The switch tasks of a build per load ("cabin 2"), one entry per walk that had the load. */
function tasksByLoad(
  runs: readonly HopeRun[],
  build: string,
): Map<string, { own: number; family: number }[]> {
  const out = new Map<string, { own: number; family: number }[]>();
  for (const w of runs.filter((r) => r.build === build))
    for (const { l, n } of numbered(w)) {
      const key = l.name + " " + n;
      out.set(key, [...(out.get(key) ?? []), switchTasks(w, l)]);
    }
  return out;
}

/** The most a build held at this moment over its walks; undefined when nothing was counted. */
function gpuOf(runs: readonly HopeRun[], build: string, when: keyof GpuCounts): GpuUse | undefined {
  const all = runs.filter((r) => r.build === build).flatMap((r) => r.gpu?.[when] ?? []);
  const of = (k: keyof GpuUse): number => Math.max(0, ...all.map((g) => g[k]));
  const use = {
    textures: of("textures"),
    textureBytes: of("textureBytes"),
    buffers: of("buffers"),
    bufferBytes: of("bufferBytes"),
  };
  // The game always holds a texture: none means the hook did not see the GPU.
  return use.textures > 0 ? use : undefined;
}

const WHEN = [
  ["rest", "at the end"],
  ["max", "at most"],
] as const;

/** The verdict of one set on the new build, against develop's walks of the same set. */
export function judgeSet(set: HopeSet, runs: readonly HopeRun[]): Verdict {
  const out = empty();
  const base = tasksByLoad(runs, "base");
  for (const build of BUILDS)
    if (!gpuOf(runs, build, "max")) out.invalid.push(set.name + ": no GPU counts for " + build);
  for (const [when, name] of WHEN) {
    const [develop, branch] = BUILDS.map((build) => gpuOf(runs, build, when));
    if (develop && branch && branch.textureBytes > develop.textureBytes)
      out.memory.push(
        set.name +
          ", " +
          name +
          ": texture bytes develop " +
          develop.textureBytes +
          ", branch " +
          branch.textureBytes,
      );
  }
  for (const [key, tasks] of tasksByLoad(runs, "new")) {
    const [picture = "", n = "1"] = key.split(" ");
    const most = Math.max(...tasks.map((x) => x.family));
    if (!set.scenes.includes(picture) || most <= limit) continue;
    const before = base.get(key);
    const develop = before
      ? "develop: family " +
        ms1(Math.max(...before.map((x) => x.family))) +
        " ms, own " +
        ms1(Math.max(...before.map((x) => x.own))) +
        " ms"
      : "develop has no such load";
    out.family.push(
      set.name +
        ", " +
        picture +
        " (load " +
        n +
        "): family task " +
        ms1(most) +
        " ms (" +
        develop +
        ")",
    );
  }
  const wanted = set.fire
    ? [set.fire.from, set.fire.band]
    : set.bright
      ? ["bright"]
      : set.patch && set.patch.band === "low"
        ? ["low"]
        : ["low", "steady"];
  for (const w of runs.filter((r) => r.build === "new")) {
    const at = set.name + ", walk " + w.run + ": ";
    for (const [name, band] of w.bands ?? [])
      if (!wanted.includes(band) && (!set.fire || set.scenes.includes(name)))
        out.invalid.push(at + name + " was decoded at " + band);
    const real = !set.bright && !set.patch && !set.fire;
    if (real && !w.bands?.some(([n, b]) => n === "cabin" && b === "steady"))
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
      const before = (base.get(l.name + " " + n) ?? []).map((x) => x.own);
      const longest = Math.max(0, ...before);
      const over = before.filter((ms) => ms > limit).length;
      const develop = before.length
        ? " (develop: longest " +
          ms1(longest) +
          " ms, over " +
          limit +
          " ms in " +
          over +
          " of " +
          before.length +
          " walks)"
        : " (develop has no such load)";
      // #89 AC 8, #166 AC 11: no load task over 50 ms, whatever develop does.
      const old =
        !set.patch && !set.fire && over >= OLD_MISS_WALKS && task <= longest + SAME_TASK_MS;
      (old ? out.old : out.task).push(line + develop);
    }
  }
  if (set.patch) judgePatch(set, runs, out);
  if (set.fire) judgeFire(set, set.fire, runs, out);
  return out;
}

/** #89 AC 2: from the request of the patched cabin to its fade, the longest frame included. */
export const PATCH_FADE_MS = 500;

/** #89 AC 8: the longest frame the owner accepted when the cabin changes after the patch game. */
export const PATCH_FRAME_MS = 171;

/** How long after the last draw a frame still belongs to the change: the upload and the fade. */
const AFTER_DRAW_MS = 600;

/**
 * Making the cabin the first time pauses the game (about 120 to 140 ms at 4x). A walk whose longest
 * frame there is below this did not see pauses, so its number for the change proves nothing.
 */
export const MIN_FIRST_FRAME_MS = 50;

/** What one walk says about the cabin being made again: its second load. */
export interface PatchLoad {
  /** The longest frame round the first cabin load: the proof that the recorder sees a pause. */
  firstFrame: number;
  /** From the request of the file to the end of its last drawImage (ms). */
  toDrawn: number;
  /** The longest frame from the request to shortly after the draw (ms). */
  frame: number;
}

/** The longest frame from the request of a cabin load to shortly after its draw, 0 without any. */
function frameRound(w: HopeRun, l: Load): number {
  const from = Math.min(...l.parts.map((p) => p.request ?? p.t0));
  return longestFrame(w.timedFrames ?? [], from, l.end + AFTER_DRAW_MS);
}

/**
 * The measured change of a walk, or why the walk is not the one that was planned. On the branch the
 * second cabin load shows the set's patch at its band; develop has the same band and no patch.
 */
export function patchLoad(set: HopeSet, w: HopeRun): PatchLoad | string {
  const [first, second] = loadsOf(w.samples).filter((l) => l.name === "cabin");
  if (!first) return "the cabin was not made";
  const firstFrame = frameRound(w, first);
  if (firstFrame < MIN_FIRST_FRAME_MS)
    return (
      "longest frame round the first cabin load is only " +
      ms1(firstFrame) +
      " ms: the recorder saw no pause"
    );
  if (!second) return "the cabin was not made a second time";
  const patches = (w.patches ?? []).filter(([name]) => name === "cabin").map(([, p]) => p.join());
  const bands = (w.bands ?? []).filter(([name]) => name === "cabin").map(([, band]) => band);
  if (patches[0] !== "") return "the first cabin load does not show the open hole";
  const patch = w.build === "new" ? (set.patch?.patch ?? "") : "";
  const band = set.patch?.band;
  if (patches[1] !== patch || bands[1] !== band)
    return (
      "the second cabin load does not show exactly " +
      (patch ? "the " + patch + " patch" : "the open hole") +
      " at " +
      band +
      " (got " +
      (patches[1] || "open hole") +
      " at " +
      bands[1] +
      ")"
    );
  const asked = second.parts.flatMap((p) => p.request ?? []);
  if (!asked.length || Math.min(...asked) < first.end)
    return "no request seen for the second cabin load";
  const frame = frameRound(w, second);
  if (frame === 0) return "no frame recorded round the second cabin load";
  return { firstFrame, toDrawn: requestToDrawn(second), frame };
}

/** Only develop's walks of a set whose band changes make the cabin again, to compare with. */
const comparable = (set: HopeSet, w: HopeRun): boolean =>
  w.build === "new" || set.patch?.band === "steady";

/** Adds the patch checks of the walks to the verdict of a set. */
function judgePatch(set: HopeSet, runs: readonly HopeRun[], out: Verdict): void {
  if (!runs.some((r) => r.build === "new")) out.invalid.push(set.name + ": no walk of the branch");
  for (const w of runs.filter((r) => comparable(set, r))) {
    const at = set.name + ", " + (w.build === "new" ? "" : "develop ") + "walk " + w.run + ": ";
    const got = patchLoad(set, w);
    if (typeof got === "string") {
      out.invalid.push(at + got);
      continue;
    }
    // Develop's numbers are for comparison only.
    if (w.build !== "new") continue;
    out.task.push(...changeMisses(at, got, PATCH_FRAME_MS));
  }
}

/** The loads of the cabin in a walk. */
const cabinLoads = (w: HopeRun): Load[] => loadsOf(w.samples).filter((l) => l.name === "cabin");

/** One value per cabin load of a list the walk kept in load order. */
const ofCabin = <T>(list: readonly [string, T][] | undefined): T[] =>
  (list ?? []).filter(([name]) => name === "cabin").map(([, value]) => value);

/**
 * The measured change of a walk of a fire set, or why the walk is not the one that was planned. On
 * the branch the last cabin load shows the set's patch and fire at its band; develop shows the same
 * without the fire.
 */
export function fireLoad(set: FireChange, w: HopeRun): PatchLoad | string {
  const loads = cabinLoads(w);
  const [first] = loads;
  if (!first) return "the cabin was not made";
  const firstFrame = frameRound(w, first);
  if (firstFrame < MIN_FIRST_FRAME_MS)
    return (
      "longest frame round the first cabin load is only " +
      ms1(firstFrame) +
      " ms: the recorder saw no pause"
    );
  const n = loads.length - 1;
  const last = loads[n];
  const before = loads[n - 1];
  if (!last || !before) return "the cabin was not made a second time";
  const patches = ofCabin(w.patches).map((p) => p.join());
  const fires = ofCabin(w.fires).map((f) => f.join());
  if (patches[0] || fires[0])
    return "the first cabin load does not show the open hole and the cold stove";
  const fire = w.build === "new" ? set.fire : "";
  const patch = set.patch ?? "";
  const bands = ofCabin(w.bands);
  const got = [patches[n] ?? "", fires[n] ?? "", bands[n - 1], bands[n]];
  const want = [patch, fire, set.from, set.band];
  if (got.join() !== want.join())
    return (
      "the last cabin load is not the planned change: [patch, fire, band before, band] is [" +
      got.join(", ") +
      "], not [" +
      want.join(", ") +
      "]"
    );
  const asked = last.parts.flatMap((p) => p.request ?? []);
  if (!asked.length || Math.min(...asked) < before.end)
    return "no request seen for the last cabin load";
  const frame = frameRound(w, last);
  if (frame === 0) return "no frame recorded round the last cabin load";
  return { firstFrame, toDrawn: requestToDrawn(last), frame };
}

/** A miss of the measured change: the time to the fade and the longest frame. */
function changeMisses(at: string, got: PatchLoad, frameMs: number): string[] {
  const out: string[] = [];
  if (got.toDrawn + got.frame > PATCH_FADE_MS)
    out.push(
      at +
        "request to drawn " +
        ms1(got.toDrawn) +
        " ms plus longest frame " +
        ms1(got.frame) +
        " ms is over " +
        PATCH_FADE_MS +
        " ms",
    );
  if (got.frame > frameMs)
    out.push(
      at +
        "longest frame " +
        ms1(got.frame) +
        " ms is over the " +
        frameMs +
        " ms the owner accepted: GOES TO THE OWNER",
    );
  return out;
}

/** Develop's walks of a set whose band changes make the cabin again, to compare with. */
const fireComparable = (set: FireChange, w: HopeRun): boolean =>
  w.build === "new" || set.from !== set.band;

/** Adds the fire checks of the walks to the verdict of a set. */
function judgeFire(set: HopeSet, fire: FireChange, runs: readonly HopeRun[], out: Verdict): void {
  if (!runs.some((r) => r.build === "new")) out.invalid.push(set.name + ": no walk of the branch");
  for (const w of runs.filter((r) => fireComparable(fire, r))) {
    const at = set.name + ", " + (w.build === "new" ? "" : "develop ") + "walk " + w.run + ": ";
    const got = fireLoad(fire, w);
    if (typeof got === "string") out.invalid.push(at + got);
    // Develop's numbers are for comparison only.
    else if (w.build === "new") out.task.push(...changeMisses(at, got, fire.frameMs));
  }
}

/**
 * The numbers of a fire set: every walk, and the first cabin load of both builds on its own line
 * (develop has the old cold stove there; no frame limit).
 */
function fireTable(set: FireChange, runs: readonly HopeRun[]): string {
  const rows = [
    "\n| build | walk | first cabin load: longest frame (ms) | change: request to drawn (ms) " +
      "| change: longest frame (ms) |",
    "| --- | --- | --- | --- | --- |",
  ];
  const firstFrame = (w: HopeRun): number => {
    const [first] = cabinLoads(w);
    return first ? frameRound(w, first) : 0;
  };
  for (const w of [...runs].sort((x, y) => x.build.localeCompare(y.build))) {
    const got = fireComparable(set, w) ? fireLoad(set, w) : "no change at the fire";
    const cells = typeof got === "string" ? [got, "-"] : [ms1(got.toDrawn), ms1(got.frame)];
    rows.push(`| ${w.build} | ${w.run} | ${ms1(firstFrame(w))} | ${cells.join(" | ")} |`);
  }
  const of = (build: string): string =>
    runs
      .filter((r) => r.build === build)
      .map((w) => ms1(firstFrame(w)))
      .join(", ");
  rows.push(
    "\nfirst cabin load, longest frame per walk (ms, no limit): develop " +
      of("base") +
      "; branch " +
      of("new"),
  );
  return rows.join("\n");
}

/** The numbers of the cabin, every walk of both builds: they go into the pull request. */
function patchTable(set: HopeSet, runs: readonly HopeRun[]): string {
  const rows = [
    "\n| build | walk | first cabin load: longest frame (ms) | change: request to drawn (ms) " +
      "| change: longest frame (ms) |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const w of [...runs].sort((x, y) => x.build.localeCompare(y.build))) {
    const got = patchLoad(set, w);
    const cells =
      typeof got !== "string"
        ? [ms1(got.firstFrame), ms1(got.toDrawn), ms1(got.frame)]
        : [comparable(set, w) ? got : "no second cabin load", "-", "-"];
    rows.push(`| ${w.build} | ${w.run} | ${cells.join(" | ")} |`);
  }
  return rows.join("\n");
}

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
  for (const [when, name] of WHEN) {
    const most = BUILDS.map((build) => {
      const use = gpuOf(runs, build, when);
      if (!use) return undefined;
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
    ...(set.patch ? [patchTable(set, runs)] : []),
    ...(set.fire ? [fireTable(set.fire, runs)] : []),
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
 * Only a decode plus drawImage miss of the first set stops the run; a patch or fire set never does.
 */
export async function runHopeSets<R extends HopeRun>(
  sets: readonly HopeSet[],
  walkSet: (set: HopeSet, runs: R[]) => Promise<void>,
  save: (results: readonly SetResult<R>[]) => Promise<void>,
  log: (text: string) => void,
): Promise<Verdict> {
  const results: SetResult<R>[] = [];
  const all = empty();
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
    for (const k of Object.keys(all) as (keyof Verdict)[]) all[k].push(...v[k]);
    if (i === 0 && v.load.length && !set.patch && !set.fire) {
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
  if (v.family.length)
    out.push("\nTASKS DURING FAMILY LOADS (read under D58):\n" + v.family.join("\n"));
  if (v.memory.length)
    out.push(
      "\nMORE TEXTURE MEMORY THAN DEVELOP (a stop to judge, not proof of a fault: AC 30 lets " +
        "#76\nhold 2 pictures where develop holds 1 in some phases; the Node tests hold the hard " +
        "caps):\n" +
        v.memory.join("\n"),
    );
  return out.join("\n");
}
