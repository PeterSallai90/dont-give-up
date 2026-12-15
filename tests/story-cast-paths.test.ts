import { beforeAll, describe, expect, it } from "vitest";
import type { StoryLine } from "../src/story/advance";
import { mod } from "./helpers/intro-api";
import { walkStory, WALK_LANGS, type Lang, type Walk } from "./helpers/story-walk";

// #106 AC 5 (and the cast part of AC 2 on the real paths): every path of the story is played in
// EN and HU through the walk of #34 and the cast resolver is carried along each edge, the way
// tests/story-opening-choice.test.ts carries the scene. The resolver is src/game/cast-tag.ts.

type Cast = readonly string[];
interface Api {
  castsForLines(lines: readonly StoryLine[], carry?: Cast): { casts: Cast[]; end: Cast };
}

/** One step with the cast carried into it, and what the walk knows about the story there. */
interface Record1 {
  id: string;
  lines: StoryLine[];
  casts: Cast[];
  /** The value of the ink variable dog when the step ended. */
  dog: unknown;
  /** True per line: a cast with Patch (dog or dog_sleep) was already shown on this path. */
  dogBefore: boolean[];
  /** The step is one of the walk's edges (after the first stop, P0-1 and later). */
  afterOpening: boolean;
}

const PATCH = ["dog", "dog_sleep"];
const hasPatch = (cast: Cast): boolean => cast.some((c) => PATCH.includes(c));
const withoutPatch = (cast: Cast): string[] => cast.filter((c) => !PATCH.includes(c));
/** The casts of the family lines, without Patch (the "plain cast" of the Narrative table). */
const PLAIN = [
  ["mira", "lili", "dani"],
  ["mira", "lili_tag", "dani"],
  ["family_walk"],
  ["family_huddle"],
];

let walk: Walk;
const records: Record<Lang, Record1[]> = { en: [], hu: [] };

/** Nodes in an order where every node comes after all of its parents. */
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

beforeAll(async () => {
  const { castsForLines } = await mod<Api>("src/game/cast-tag.ts", ["castsForLines"]);
  walk = walkStory();
  const order = topological(walk);
  for (const lang of WALK_LANGS) {
    // The states reaching a node: the cast carried in and whether Patch was shown on the way.
    const states = new Map<number, Map<string, { carry: Cast; seen: boolean }>>();
    const put = (node: number, carry: Cast, seen: boolean): void => {
      const at = states.get(node) ?? new Map();
      at.set(JSON.stringify([carry, seen]), { carry, seen });
      states.set(node, at);
    };
    const play = (
      id: string,
      lines: StoryLine[],
      carry: Cast,
      seen: boolean,
      dog: unknown,
      to: number,
      afterOpening: boolean,
    ): void => {
      const { casts, end } = castsForLines(lines, carry);
      let seenNow = seen;
      const dogBefore = casts.map((c) => {
        const before = seenNow;
        if (hasPatch(c)) seenNow = true;
        return before;
      });
      records[lang].push({ id, lines, casts, dog, dogBefore, afterOpening });
      put(to, end, seenNow);
    };
    const first = walk.nodes[0];
    if (!first) throw new Error("no start node");
    play("start", first.arrival[lang].lines, [], false, first.vars.dog, 0, false);
    for (const node of order) {
      for (const e of walk.out[node] ?? []) {
        const dog = (walk.nodes[e.to] as { vars: { dog: unknown } }).vars.dog;
        for (const [key, s] of states.get(node) ?? []) {
          play(
            `${node}>${e.to}:${e.move ? JSON.stringify(e.move) : ""}:${key}`,
            e.steps[lang].lines,
            s.carry,
            s.seen,
            dog,
            e.to,
            true,
          );
        }
      }
    }
  }
}, 300_000);

describe("AC 5: the walk has the cast on its edges", () => {
  it("has records in both languages, with a dog on both sides of the ink variable", () => {
    for (const lang of WALK_LANGS) {
      expect(records[lang].length, lang).toBeGreaterThan(100);
      expect(
        records[lang].some((r) => r.dog === "none"),
        lang,
      ).toBe(true);
      expect(
        records[lang].some((r) => r.dog === "ours"),
        lang,
      ).toBe(true);
    }
  });
});

describe("AC 5: with dog none no resolved cast contains Patch", () => {
  for (const lang of WALK_LANGS) {
    it(`${lang}: no cast of a step that ends with dog "none" holds dog or dog_sleep`, () => {
      const none = records[lang].filter((r) => r.dog === "none");
      expect(none.length).toBeGreaterThan(0);
      const bad = none.filter((r) => r.casts.some(hasPatch)).map((r) => r.id);
      expect(bad).toEqual([]);
    });
  }
});

describe("AC 5: with dog ours the cast of a Patch line is the plain cast plus Patch", () => {
  for (const lang of WALK_LANGS) {
    it(
      `${lang}: every cast with Patch is a plain cast and Patch as the last entry, nothing ` +
        `else`,
      () => {
        const bad: string[] = [];
        let sitting = 0;
        let sleeping = 0;
        for (const r of records[lang]) {
          for (const cast of r.casts) {
            if (!hasPatch(cast)) continue;
            const plain = withoutPatch(cast);
            const entry = cast[cast.length - 1] as string;
            const okPlain = PLAIN.some((p) => JSON.stringify(p) === JSON.stringify(plain));
            const okEntry =
              (entry === "dog" && !plain.includes("family_huddle")) ||
              (entry === "dog_sleep" && plain.length === 1 && plain[0] === "family_huddle");
            if (!okPlain || !okEntry || cast.length !== plain.length + 1)
              bad.push(`${r.id}: ${cast.join(" ")}`);
            if (entry === "dog") sitting++;
            else sleeping++;
          }
        }
        expect(bad).toEqual([]);
        expect(sitting, "casts with a sitting Patch").toBeGreaterThan(0);
        expect(sleeping, "casts with a sleeping Patch").toBeGreaterThan(0);
      },
    );

    it(`${lang}: the first cast that holds Patch is the naming line, on every path`, () => {
      const naming = "cast: mira lili dani dog";
      let firsts = 0;
      for (const r of records[lang]) {
        r.casts.forEach((cast, i) => {
          if (!hasPatch(cast) || r.dogBefore[i]) return;
          firsts++;
          const line = r.lines[i] as StoryLine;
          expect(line.tags, r.id).toContain(naming);
          expect(cast, r.id).toEqual(["mira", "lili", "dani", "dog"]);
        });
      }
      expect(firsts).toBeGreaterThan(0);
    });

    it(`${lang}: after the naming line only the lines he is not part of lack Patch`, () => {
      // The conditional entry is on every family line after his name, except on the forage, the
      // loft and the gate line before his own (BA decision on #106).
      const without = [["mira_basket"], ["lili"], ["lili_reading"], ["family_walk"]];
      let after = 0;
      for (const r of records[lang]) {
        r.lines.forEach((l, i) => {
          if (!r.dogBefore[i] || !l.tags.some((t) => t.startsWith("cast:"))) return;
          after++;
          const cast = r.casts[i] as Cast;
          if (hasPatch(cast)) return;
          expect(without, `${r.id}: ${cast.join(" ")}`).toContainEqual(cast);
        });
      }
      expect(after).toBeGreaterThan(0);
    });
  }
});

describe("AC 5: the same tagged line with dog none and with dog ours", () => {
  for (const lang of WALK_LANGS) {
    it(`${lang}: none gives the plain cast, ours the same cast plus the right Patch entry`, () => {
      const seen = new Map<string, { none: Set<string>; ours: Set<string> }>();
      for (const r of records[lang]) {
        if (r.dog !== "none" && r.dog !== "ours") continue;
        r.lines.forEach((l, i) => {
          const tag = l.tags.find((t) => t.startsWith("cast:"));
          if (!tag) return;
          const base = tag.replace(/ (dog|dog_sleep)$/, "");
          const key = `${l.text}|${base}`;
          const at = seen.get(key) ?? { none: new Set(), ours: new Set() };
          seen.set(key, at);
          at[r.dog as "none" | "ours"].add(JSON.stringify([tag, r.casts[i]]));
        });
      }
      const both = [...seen.entries()].filter(([, v]) => v.none.size > 0 && v.ours.size > 0);
      expect(both.length, "tagged lines seen with both dog values").toBeGreaterThanOrEqual(15);
      const bad: string[] = [];
      let added = 0;
      for (const [key, v] of both) {
        const none = [...v.none].map((s) => JSON.parse(s) as [string, Cast]);
        const ours = [...v.ours].map((s) => JSON.parse(s) as [string, Cast]);
        for (const [tag, cast] of none) if (hasPatch(cast) || /dog/.test(tag)) bad.push(key);
        const plain = none[0] as [string, Cast];
        for (const [tag, cast] of ours) {
          if (tag === plain[0]) {
            if (JSON.stringify(cast) !== JSON.stringify(plain[1])) bad.push(key);
            continue;
          }
          const entry = tag.slice(plain[0].length + 1);
          const right = (entry === "dog" || entry === "dog_sleep") && tag.startsWith(plain[0]);
          const want = [...plain[1], entry];
          if (!right || JSON.stringify(cast) !== JSON.stringify(want)) bad.push(key);
          else added++;
        }
      }
      expect(bad).toEqual([]);
      expect(added, "lines that gain Patch with ours").toBeGreaterThan(0);
    });
  }
});

describe("AC 2 and 5: the cast on the real paths", () => {
  for (const lang of WALK_LANGS) {
    it(`${lang}: after P0-1 no shown line has an empty cast`, () => {
      const shown = records[lang].filter((r) => r.afterOpening);
      expect(shown.length).toBeGreaterThan(0);
      const bad: string[] = [];
      for (const r of shown) {
        r.lines.forEach((l, i) => {
          if (l.text !== "" && (r.casts[i] as Cast).length === 0) bad.push(`${r.id}: ${l.text}`);
        });
      }
      expect(bad).toEqual([]);
    });

    it(`${lang}: a cast tag only changes the cast on its own line and the lines after it`, () => {
      for (const r of records[lang]) {
        r.lines.forEach((l, i) => {
          if (l.tags.some((t) => t.startsWith("cast:"))) return;
          if (l.tags.some((t) => t.startsWith("scene:"))) {
            expect(r.casts[i], r.id).toEqual([]);
            return;
          }
          if (i > 0) expect(r.casts[i], r.id).toEqual(r.casts[i - 1]);
        });
      }
    });
  }

  it("EN and HU resolve to the same cast on every line of every step", () => {
    expect(records.hu.map((r) => r.id)).toEqual(records.en.map((r) => r.id));
    const bad: string[] = [];
    records.en.forEach((r, i) => {
      const other = records.hu[i] as Record1;
      if (JSON.stringify(r.casts) !== JSON.stringify(other.casts)) bad.push(r.id);
    });
    expect(bad).toEqual([]);
  });
});
