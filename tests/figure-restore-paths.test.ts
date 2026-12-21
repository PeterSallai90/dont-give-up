import { beforeAll, describe, expect, it } from "vitest";
import { playStory, type Lang, type Run, type Save, type Seen } from "./helpers/figure-restore-rig";
import { follow, type Move, type PlanToken } from "./helpers/story-day1";

// #108 AC 4, 5, 6 and the save side of the plan (section 2): the real story is played through the
// real SaveFlow and story view on a Stay path and an Explore path, with Patch shared and refused.
// From every save of that play (choice, trigger, post-pick) a second game is restored and played on
// with the same moves; it must show the same place and the same figures, screen by screen, as the
// play that was never interrupted. The P0-1 stop is the first choice save.

const PLANS: Record<string, PlanToken[]> = {
  "Stay, Patch shared": ["stay", "fire", "fair", "patch", "fair", "share", "forage", "go_on"],
  "Stay, Patch refused": ["stay", "fire", "fair", "patch", "fair", "refuse", "forage", "go_on"],
  "Explore, Patch shared": ["explore", "fire", "fair", "share", "patch", "fair", "go_on"],
  "Explore, Patch refused": ["explore", "fire", "fair", "refuse", "patch", "fair", "go_on"],
};
const LANGS: Lang[] = ["en", "hu"];

interface Played {
  moves: Move[];
  full: Run;
}
const played = new Map<string, Played>();
const id = (name: string, lang: Lang): string => name + " / " + lang;

beforeAll(async () => {
  for (const [name, plan] of Object.entries(PLANS)) {
    for (const lang of LANGS) {
      const moves = follow(lang, plan);
      played.set(id(name, lang), { moves, full: await playStory(lang, moves) });
    }
  }
}, 300_000);

const shape = (s: Seen): unknown => ({ kind: s.kind, scene: s.scene, figures: s.figures });
const casts = (r: Run): string[][] => r.trace.flatMap((s) => (s.figures ? [s.figures.cast] : []));

for (const name of Object.keys(PLANS)) {
  for (const lang of LANGS) {
    describe("AC 6: " + id(name, lang), () => {
      const get = (): Played => played.get(id(name, lang)) as Played;

      it("the play reaches the end and has all three kinds of save", () => {
        const { full } = get();
        expect(full.errors).toEqual([]);
        expect(full.trace[full.trace.length - 1]?.kind).toBe("end");
        for (const kind of ["choice", "trigger", "post-pick"]) {
          expect(full.saves.filter((s) => s.kind === kind).length, kind).toBeGreaterThan(0);
        }
        // P0-1 is the first stop: no figure there, picture 5 shows (#19, D44).
        const p01 = full.saves[0] as Save;
        expect(p01.kind).toBe("choice");
        expect(p01.figures).toBeNull();
      });

      it("the family stands in the picture at some stops, and Patch only when he is ours", () => {
        const { full } = get();
        expect(casts(full).length).toBeGreaterThan(3);
        const dog = casts(full).some((c) => c.includes("dog") || c.includes("dog_sleep"));
        expect(dog).toBe(name.includes("shared"));
      });

      it("flow.held is the cast on screen at every choice and trigger stop", () => {
        const { full } = get();
        const stops = full.saves.filter((s) => s.kind !== "post-pick");
        const bad = stops.filter((s) => {
          const held = s.held as { cast: string[]; look: string } | undefined;
          if (!held) return true;
          if (!s.figures) return held.cast.length !== 0;
          return (
            JSON.stringify(held.cast) !== JSON.stringify(s.figures.cast) ||
            held.look !== s.figures.look
          );
        });
        expect(bad.map((s) => s.kind + "@" + s.mark)).toEqual([]);
      });

      it("the header of every save holds the ids and the look of the stop, nothing else", () => {
        const { full } = get();
        const bad: string[] = [];
        for (const s of full.saves) {
          const header = JSON.parse(s.raw).header as Record<string, unknown>;
          const figures = header["figures"] as { cast: string[]; look: string } | undefined;
          if (s.figures === null) {
            if (figures !== undefined) bad.push(s.kind + "@" + s.mark + ": present");
            continue;
          }
          if (JSON.stringify(figures) !== JSON.stringify(s.figures)) {
            bad.push(s.kind + "@" + s.mark + ": " + JSON.stringify(figures));
          }
          if (
            Object.keys(figures ?? {})
              .sort()
              .join() !== "cast,look"
          )
            bad.push("keys");
        }
        expect(bad).toEqual([]);
      });

      for (const kind of ["choice", "trigger", "post-pick"] as const) {
        it(
          "AC " +
            (kind === "trigger" ? 5 : kind === "choice" ? 4 : 6) +
            ": restored from " +
            kind +
            " saves, the pictures equal the uninterrupted play at every stop",
          async () => {
            const { full, moves } = get();
            const saves = full.saves.filter((s) => s.kind === kind);
            expect(saves.length).toBeGreaterThan(0);
            const bad: string[] = [];
            for (const save of saves) {
              const again = await playStory(lang, moves, { raw: save.raw, used: save.used });
              const want = full.trace.slice(save.mark).map(shape);
              const got = again.trace.map(shape);
              if (again.errors.length > 0) bad.push(kind + "@" + save.mark + ": errors");
              if (JSON.stringify(got) !== JSON.stringify(want)) {
                const at = got.findIndex((g, i) => JSON.stringify(g) !== JSON.stringify(want[i]));
                bad.push(
                  kind +
                    "@" +
                    save.mark +
                    " differs at " +
                    at +
                    ": got " +
                    JSON.stringify(got[at]) +
                    ", want " +
                    JSON.stringify(want[at]),
                );
              }
            }
            expect(bad).toEqual([]);
          },
        );
      }
    });
  }
}

describe("AC 4: the first screen after a choice save is the choice, no line is replayed", () => {
  it("restoring at P0-1 shows the first choice at once with no figure", async () => {
    const { full, moves } = played.get(id("Stay, Patch shared", "en")) as Played;
    const p01 = full.saves[0] as Save;
    const again = await playStory("en", moves, { raw: p01.raw, used: p01.used });
    expect(again.trace[0]).toMatchObject({ kind: "choice", scene: "cart_camp", figures: null });
  });
});
