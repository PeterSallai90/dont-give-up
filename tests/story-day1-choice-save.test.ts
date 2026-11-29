import { beforeAll, describe, expect, it } from "vitest";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { BANDS } from "../src/story/bands";
import type { StoryStep } from "../src/story/runner";
import { MemoryStorage } from "../src/platform/storage";
import { play, trailKey, storyJson, tagsOf, type Move } from "./helpers/story-day1";

// Issue #35 AC 11 and 13 on the M1 story: every choice stop of every path is saved and resumes,
// the resumed stop replays no line and so no "# tutorial:" tag, and the end deletes the save.

const KEY = "dontgiveup.save.1:/dont-give-up/";
const IDS = { en: "en-build", hu: "hu-build" };
const LANGS = ["en", "hu"] as const;
type Lang = (typeof LANGS)[number];

interface Stop {
  trail: Move[];
  step: StoryStep;
  kind: "choice" | "trigger" | "ended";
  header: Record<string, unknown> | null;
  resumedChoices: StoryStep["choices"] | null;
  resumedLines: number | null;
  resumedTags: string[];
  resumedMinigame: string | undefined | null;
}

async function replayTo(
  lang: Lang,
  trail: Move[],
): Promise<{ storage: MemoryStorage; deps: SaveFlowDeps; flow: SaveFlow; step: StoryStep }> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS, now: () => new Date(0) });
  const deps = { store, loadStory: () => Promise.resolve(storyJson(lang)) };
  const flow = await SaveFlow.newGame(deps, lang, "normal");
  let step = await flow.next();
  for (const m of trail) {
    if ("choose" in m) {
      await flow.choose(m.choose);
      step = await flow.next();
    } else {
      step = await flow.accept(m.band);
    }
  }
  return { storage, deps, flow, step };
}

interface PickRecord {
  trail: Move[];
  index: number;
  header: Record<string, unknown> | null;
  sceneBefore: string | undefined;
  inkChanged: boolean;
  resumeStep: StoryStep | null;
  straight: StoryStep;
  replayed: StoryStep | null;
  sameStore: boolean;
}

/** AC 13, 15, 16: pick option index at the stop of trail; reboot on the post-pick save. */
async function pickCheck(lang: Lang, trail: Move[], index: number): Promise<PickRecord> {
  const { storage, deps, flow } = await replayTo(lang, trail);
  const beforeText = await storage.get(KEY);
  const sceneBefore = flow.scene;
  await flow.choose(index);
  const afterText = await storage.get(KEY);
  const boot = await SaveFlow.boot(deps);
  const straight = await flow.next();
  const straightText = await storage.get(KEY);
  let replayed: StoryStep | null = null;
  let sameStore = false;
  if (boot.kind === "resume") {
    if (afterText !== null) await storage.set(KEY, afterText);
    replayed = await boot.flow.next();
    sameStore = (await storage.get(KEY)) === straightText;
  }
  const parse = (t: string | null): { header: Record<string, unknown>; ink: string } | null =>
    t === null ? null : (JSON.parse(t) as { header: Record<string, unknown>; ink: string });
  return {
    trail,
    index,
    header: parse(afterText)?.header ?? null,
    sceneBefore,
    inkChanged: parse(afterText)?.ink !== parse(beforeText)?.ink,
    resumeStep: boot.kind === "resume" ? boot.step : null,
    straight,
    replayed,
    sameStore,
  };
}

async function visit(lang: Lang, trail: Move[]): Promise<{ stop: Stop; key: string }> {
  const { storage, deps, step } = await replayTo(lang, trail);
  const raw = await storage.get(KEY);
  const parsed =
    raw === null ? null : (JSON.parse(raw) as { header: Record<string, unknown>; ink: string });
  const kind = step.ended ? "ended" : step.minigame ? "trigger" : "choice";
  const stop: Stop = {
    trail,
    step,
    kind,
    header: parsed?.header ?? null,
    resumedChoices: null,
    resumedLines: null,
    resumedTags: [],
    resumedMinigame: null,
  };
  if (kind === "choice") {
    const boot = await SaveFlow.boot(deps);
    if (boot.kind === "resume") {
      stop.resumedChoices = boot.step.choices;
      stop.resumedLines = boot.step.lines.length;
      stop.resumedTags = tagsOf(boot.step);
      stop.resumedMinigame = boot.step.minigame;
    }
  }
  return { stop, key: kind + ":" + (parsed?.ink ?? trailKey(trail)) };
}

const picks = {} as Record<Lang, PickRecord[]>;

async function walk(lang: Lang): Promise<Stop[]> {
  const seen = new Set<string>();
  const out: Stop[] = [];
  picks[lang] = [];
  const queue: Move[][] = [[]];
  while (queue.length > 0) {
    const trail = queue.shift() as Move[];
    const { stop, key } = await visit(lang, trail);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(stop);
    // Part a's scope (#34 AC 18): the first stop with cabin_days 1 is a leaf; the later days are
    // covered by the whole-story walk (story-phase0-*.test.ts).
    const played = play(lang, trail);
    if ((played.vars[played.vars.length - 1] as { cabin_days: unknown }).cabin_days === 1) continue;
    if (stop.kind === "trigger") for (const band of BANDS) queue.push([...trail, { band }]);
    else if (stop.kind === "choice")
      for (const c of stop.step.choices) {
        queue.push([...trail, { choose: c.index }]);
        picks[lang].push(await pickCheck(lang, trail, c.index));
      }
  }
  return out;
}

const walks = {} as Record<Lang, Stop[]>;

describe("AC 13 and 11: the M1 story", () => {
  beforeAll(async () => {
    for (const lang of LANGS) walks[lang] = await walk(lang);
  }, 240_000);

  for (const lang of LANGS) {
    describe("(" + lang + ")", () => {
      it("the walk found choice stops, triggers and ends", () => {
        const kinds = new Set(walks[lang].map((s) => s.kind));
        // Part a's scope stops at the first morning, which is now a menu: the gate is covered in
        // story-phase0-restore.test.ts.
        expect(kinds).toEqual(new Set(["choice", "trigger"]));
      });

      it("AC 13: after every choice stop the stored save is a choice save and a fresh boot resumes there", () => {
        for (const s of walks[lang].filter((x) => x.kind === "choice")) {
          const where = trailKey(s.trail);
          expect(s.header, where).not.toBeNull();
          expect("pending" in (s.header as object), where).toBe(false);
          expect(s.resumedChoices, where).toEqual(s.step.choices);
          expect(s.resumedMinigame, where).toBeUndefined();
        }
      });

      it("AC 11: a resumed choice replays no line, so no tutorial tag", () => {
        for (const s of walks[lang].filter((x) => x.kind === "choice")) {
          expect(s.resumedLines, trailKey(s.trail)).toBe(0);
          expect(s.resumedTags, trailKey(s.trail)).toEqual([]);
        }
      });

      it("AC 11: the straight run showed slot_costs before a choice stop (the fixture is real)", () => {
        const withHint = walks[lang].filter(
          (s) => s.kind === "choice" && tagsOf(s.step).includes("tutorial: slot_costs"),
        );
        expect(withHint.length).toBeGreaterThan(0);
        for (const s of withHint) expect(s.resumedTags).toEqual([]);
      });

      it("AC 12: no day 1 stop is an end (the story ends at the gate, see story-phase0-restore)", () => {
        expect(walks[lang].filter((x) => x.kind === "ended")).toEqual([]);
      });

      it("AC 13 and 15: every pick of every option has a post-pick save (no pending, scene of the stop, new ink state)", () => {
        expect(picks[lang].length).toBeGreaterThan(0);
        for (const p of picks[lang]) {
          const where = trailKey(p.trail) + " pick " + p.index;
          expect(p.header, where).not.toBeNull();
          expect("pending" in (p.header as object), where).toBe(false);
          expect(p.header?.scene, where).toBe(p.sceneBefore);
          expect(p.inkChanged, where).toBe(true);
        }
      });

      it("AC 16: a reboot on the post-pick save resumes with the continue step and equals the straight run", () => {
        for (const p of picks[lang]) {
          const where = trailKey(p.trail) + " pick " + p.index;
          expect(p.resumeStep, where).toEqual({ lines: [], choices: [], ended: false });
          expect(p.replayed?.lines, where).toEqual(p.straight.lines);
          expect(p.replayed?.choices, where).toEqual(p.straight.choices);
          expect(p.replayed?.ended, where).toBe(p.straight.ended);
          expect(p.replayed?.minigame, where).toBe(p.straight.minigame);
          expect(p.replayed?.checkpoint, where).toBe(p.straight.checkpoint);
          expect(p.sameStore, where).toBe(true);
        }
      });

      it("a trigger stop still has its checkpoint save (#16)", () => {
        for (const s of walks[lang].filter((x) => x.kind === "trigger")) {
          expect(s.header?.pending, trailKey(s.trail)).toBe(s.step.minigame);
        }
      });
    });
  }
});
