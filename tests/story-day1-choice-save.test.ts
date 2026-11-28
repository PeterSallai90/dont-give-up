import { beforeAll, describe, expect, it } from "vitest";
import { SaveFlow } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { BANDS } from "../src/story/bands";
import type { StoryStep } from "../src/story/runner";
import { MemoryStorage } from "../src/platform/storage";
import { trailKey, storyJson, tagsOf, type Move } from "./helpers/story-day1";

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

async function visit(lang: Lang, trail: Move[]): Promise<{ stop: Stop; key: string }> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS, now: () => new Date(0) });
  const deps = { store, loadStory: () => Promise.resolve(storyJson(lang)) };
  const flow = await SaveFlow.newGame(deps, lang, "normal");
  let step = await flow.next();
  for (const m of trail) {
    if ("choose" in m) {
      flow.choose(m.choose);
      step = await flow.next();
    } else {
      step = await flow.accept(m.band);
    }
  }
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

async function walk(lang: Lang): Promise<Stop[]> {
  const seen = new Set<string>();
  const out: Stop[] = [];
  const queue: Move[][] = [[]];
  while (queue.length > 0) {
    const trail = queue.shift() as Move[];
    const { stop, key } = await visit(lang, trail);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(stop);
    if (stop.kind === "trigger") for (const band of BANDS) queue.push([...trail, { band }]);
    else if (stop.kind === "choice")
      for (const c of stop.step.choices) queue.push([...trail, { choose: c.index }]);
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
        expect(kinds).toEqual(new Set(["choice", "trigger", "ended"]));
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

      it("AC 12: where the story ends, the slot is empty", () => {
        const ends = walks[lang].filter((x) => x.kind === "ended");
        expect(ends.length).toBeGreaterThan(0);
        for (const s of ends) expect(s.header, trailKey(s.trail)).toBeNull();
      });

      it("a trigger stop still has its checkpoint save (#16)", () => {
        for (const s of walks[lang].filter((x) => x.kind === "trigger")) {
          expect(s.header?.pending, trailKey(s.trail)).toBe(s.step.minigame);
        }
      });
    });
  }
});
