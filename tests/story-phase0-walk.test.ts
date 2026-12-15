import { beforeAll, describe, expect, it } from "vitest";
import {
  choiceTargets,
  normalize,
  tagsOf,
  visitsOf,
  type Kind,
  type Vars,
} from "./helpers/story-day1";
import { StoryRunner } from "../src/story/runner";
import { DELIVERED_TAG } from "./helpers/cast-lines";
import { storyJson } from "./helpers/story-day1";
import {
  endsFrom,
  walkStory,
  WALK_LANGS,
  type Lang,
  type Walk,
  type WalkEdge,
  type WalkNode,
} from "./helpers/story-walk";

// Issue #34 part b, every acceptance criterion that is a claim about all paths (AC 19): each
// assertion runs on every node or edge of the pruned walk, in EN and HU. They are expected to fail
// until the part b ink lands (today's story ends at the first morning).

const BANDS_DELTA: Record<string, Record<string, Record<string, number>>> = {
  fire: { good: { warmth: 3, hope: 1 }, fair: { warmth: 2, trust: 1 }, poor: { hope: 1 } },
  patch: { good: { warmth: 2, hope: 1 }, fair: { warmth: 1, trust: 1 }, poor: { hope: 1 } },
};

// Part a lines that repeat unchanged on nights 2 to 4 (BA decision on nights), and the bible lines.
const T = {
  en: {
    evening: "Evening comes to the lodge.",
    barley: "thin barley",
    roof: "hole in the wall whistles",
    stove: "stove stays cold",
    nightLow: "one heap under every coat",
    nightMid: "The lodge creaks in the frost",
    nightHigh: "kicks off his blanket",
    kidsQuiet: "eat without a word",
    dogOurs: "Patch sleeps across the doorway",
    dogNone: "sighs in his sleep",
    rose: "Rose hips for supper",
    coldQuilts: "Someone hid the good quilts",
    coldSandwich: "We're a sandwich. I'm the filling!",
    goOn: "We go on to the manor on the map.",
    oneMore: "One more day here.",
    catchphrase: "Rest means play. Everybody knows that.",
    kindling: [
      "",
      "",
      "Mira fills a sack with dry kindling, right to the top.",
      "Mira ties a small bundle of dry kindling.",
      "There is no kindling to carry. They travel light.",
    ],
    forced: "A lodge is no place for a whole winter. Today we go to the big house on the map.",
    arrival: [
      "",
      "",
      "Still tired, they climb the hill.",
      "They climb the hill at a steady pace.",
      "Rested, they almost race each other up the hill.",
    ],
    tag: "Mama, we were coming here?",
    tagReply: "It seems we were. Then we're in the right place.",
    dogGateOurs: "Patch runs ahead and sits by the gate, as if he has always lived here.",
    dogGateNone: "Behind them, two eyes shine in the bushes. One of them sits in a dark patch.",
    dusk: "It is dusk when the path climbs out of the trees.",
    lastLine: "Mira pushes the gate. It squeals, and swings open.",
    inventory: "a hole in the wall, a woodbox and a bench chest",
    cue: "Grey light seeps through the hole, and cold air pours in with it.",
    cueHook: "Grey light seeps through the hole",
    dani: 'Dani: "The lodge has a second window!"',
    daniHook: "a second window",
    map: "An old map hangs on the wall",
  },
  hu: {
    evening: "Beesteledik a vadászlakban.",
    barley: "híg árpakása",
    roof: "A fal lyukán egész éjjel fütyül",
    stove: "A kályha hideg marad",
    nightLow: "Egy kupacban alszanak",
    nightMid: "A vadászlak recseg a fagyban",
    nightHigh: "lerúgja a takarót",
    kidsQuiet: "szó nélkül esznek",
    dogOurs: "Foltos keresztben alszik az ajtó előtt",
    dogNone: "nagyot sóhajt álmában",
    rose: "Csipkebogyó vacsorára",
    goOn: "Továbbmegyünk a térképen jelölt kúriához.",
    oneMore: "Még egy napot maradunk.",
    inventory: "egy lyuk a falon, egy fásláda és egy padláda",
    cue: "A lyukon szürke fény szűrődik be, és ömlik be rajta a hideg.",
    cueHook: "szürke fény szűrődik be",
    dani: "Dani: „Itt egy második ablak is van!”",
    daniHook: "második ablak is van",
    map: "A falon régi térkép lóg",
  },
} as const;

const PICKS = new Set<Kind>(["fire", "patch", "forage", "loft", "rest_play", "trunk_walk"]);
const NUMBERS = ["warmth", "food", "hope", "trust", "memory"] as const;

type V = Record<string, number | string | boolean>;
const asV = (v: Vars): V => ({ ...(v as unknown as V) });
const num = (v: V, k: string): number => v[k] as number;
const clamp = (v: V, k: string, amount: number, top: number): void => {
  v[k] = Math.max(0, Math.min(top, num(v, k) + amount));
};

const lines = (e: WalkEdge, lang: Lang): string[] => e.steps[lang].lines.map((l) => l.text);
const has = (ls: string[], s: string): boolean => normalize(ls.join(" ")).includes(normalize(s));
const cd = (n: WalkNode): number => n.vars.cabin_days as number;
const visit = (n: WalkNode, path: string): number => visitsOf(n.snap)[path] ?? 0;
const last = <T>(xs: T[]): T => xs[xs.length - 1] as T;

let walk: Walk;
let byId: (id: number) => WalkNode;
let leaveNodes: WalkNode[];
let menuNodes: WalkNode[];

const isMenu = (n: WalkNode): boolean =>
  n.at === "choice" && choiceTargets(n.snap).every((t) => t.startsWith("slot.menu"));

/**
 * The night rule of the bible, from the variables after the pick (cabin_days is the nights so
 * far).
 */
function night(
  before: V,
  coldDone: boolean,
): { v: V; cold: boolean; barley: boolean; hope: number } {
  const v = { ...before };
  const barley = num(v, "food") === 0;
  if (barley) clamp(v, "hope", -1, 10);
  else clamp(v, "food", -1, 10);
  const hope = num(v, "hope");
  if (v.mg_patch === "") clamp(v, "warmth", -1, 10);
  if (v.mg_fire === "") clamp(v, "warmth", -1, 10);
  const cold = num(v, "warmth") === 0 && !coldDone;
  if (cold) clamp(v, "warmth", 1, 10);
  clamp(v, "cabin_days", 1, 4);
  return { v, cold, barley, hope };
}

/** The effect of a pick (no band) on the variables, before the night. */
function pick(kind: Kind, from: V): V {
  const v = { ...from };
  if (kind === "forage") clamp(v, "food", 2, 10);
  else if (kind === "loft") {
    clamp(v, "memory", 1, 5);
    clamp(v, "trust", 1, 10);
  } else if (kind === "rest_play") {
    clamp(v, "hope", 2, 10);
    if (v.dog === "ours") clamp(v, "dog_care", 1, 10);
  } else if (kind === "trunk_walk") {
    v.trunk = true;
    clamp(v, "food", 2, 10);
    clamp(v, "memory", 1, 5);
  }
  return v;
}

/**
 * The rules applied to one edge that starts at a day 2 or later menu or trigger; null for other
 * edges.
 */
function modelEdge(e: WalkEdge): { want: V; cold: boolean; barley: boolean; hope: number } | null {
  const from = byId(e.from);
  if (cd(from) < 1 || from.leave) return null;
  const f = asV(from.vars);
  const coldDone = visit(from, "night.cabin_cold") > 0;
  if (from.at === "trigger") {
    const id = from.arrival.en.minigame as string;
    const band = "band" in e.move ? e.move.band : "";
    const v: V = { ...f, ["mg_" + id]: band };
    for (const [k, a] of Object.entries(BANDS_DELTA[id]?.[band] ?? {})) clamp(v, k, a, 10);
    const n = night(v, coldDone);
    return { want: n.v, cold: n.cold, barley: n.barley, hope: n.hope };
  }
  if (!isMenu(from)) return null;
  if (e.kind === "fire" || e.kind === "patch")
    return { want: f, cold: false, barley: false, hope: 0 };
  const n = night(pick(e.kind as Kind, f), coldDone);
  return { want: n.v, cold: n.cold, barley: n.barley, hope: n.hope };
}

beforeAll(() => {
  walk = walkStory();
  byId = (id) => walk.nodes[id] as WalkNode;
  leaveNodes = walk.nodes.filter((n) => n.leave);
  menuNodes = walk.nodes.filter((n) => isMenu(n) && cd(n) >= 1);
}, 300_000);

describe("AC 19: the walk itself", () => {
  it(
    "every choice stop resumes through restoreChoice with the same choices and no replayed " +
      "line (EN)",
    () => {
      const runner = new StoryRunner(storyJson("en"));
      for (const n of walk.nodes.filter((x) => x.at === "choice")) {
        const step = runner.restoreChoice(n.snap);
        expect(step.lines, "node " + n.id).toHaveLength(0);
        expect(step.choices, "node " + n.id).toEqual(n.arrival.en.choices);
      }
    },
  );

  it(
    "EN and HU stay in lock step on every edge (variables, choices, minigame stops, tags, line " +
      "counts)",
    () => {
      expect(walk.problems).toEqual([]);
    },
  );

  it(
    "covers the whole story: leave choices, day 2 " + "and later menus and the gate are reached",
    () => {
      expect(menuNodes.length).toBeGreaterThan(0);
      expect(leaveNodes.length).toBeGreaterThan(0);
      expect(walk.ends.length).toBeGreaterThan(0);
      expect(walk.ends.every((n) => cd(n) >= 2)).toBe(true);
    },
  );

  it("is acyclic and every state can reach an end", () => {
    for (const n of walk.nodes) {
      if (n.at === "end") continue;
      expect(endsFrom(walk, n.id).length, "node " + n.id).toBeGreaterThan(0);
    }
  });
});

describe("AC 1: the day 2 and later menu", () => {
  it("no day 2 or later menu is empty, and rest and play is in every one", () => {
    expect(menuNodes.length).toBeGreaterThan(0);
    for (const n of menuNodes) {
      const kinds = (walk.out[n.id] ?? []).map((e) => e.kind);
      expect(kinds.length, "node " + n.id).toBeGreaterThan(0);
      expect(kinds, "node " + n.id).toContain("rest_play");
    }
  });

  it("each option is offered exactly under its condition", () => {
    for (const n of menuNodes) {
      const kinds = new Set((walk.out[n.id] ?? []).map((e) => e.kind));
      const want = new Set<Kind>(["rest_play"]);
      if (n.vars.mg_fire === "") want.add("fire");
      if (n.vars.mg_patch === "") want.add("patch");
      if (n.vars.trunk === false) want.add("trunk_walk");
      if (visit(n, "slot.forage") === 0) want.add("forage");
      if (visit(n, "slot.loft") === 0) want.add("loft");
      expect([...kinds].sort(), "node " + n.id).toEqual([...want].sort());
      expect((walk.out[n.id] ?? []).length, "one edge per option, node " + n.id).toBe(kinds.size);
    }
  });

  it(
    "exactly one pick between two nights: the night follows the pick (or its band) and there " +
      "is no second menu",
    () => {
      for (const n of menuNodes) {
        for (const e of walk.out[n.id] ?? []) {
          const to = byId(e.to);
          if (e.kind === "fire" || e.kind === "patch") {
            expect(to.at).toBe("trigger");
            expect(cd(to)).toBe(cd(n));
            for (const b of walk.out[to.id] ?? []) expect(cd(byId(b.to)), "band").toBe(cd(n) + 1);
          } else {
            expect(PICKS.has(e.kind as Kind)).toBe(true);
            expect(cd(to), "pick " + String(e.kind)).toBe(cd(n) + 1);
          }
          expect(isMenu(to) && cd(to) === cd(n)).toBe(false);
        }
      }
    },
  );

  it(
    "share and refuse (the dog chance) appear only " +
      "on day 1: the dog chance does not come again",
    () => {
      const dog = walk.edges.filter((e) => e.kind === "share" || e.kind === "refuse");
      expect(dog.length).toBeGreaterThan(0);
      for (const e of dog) expect(cd(byId(e.from)), "edge from " + e.from).toBe(0);
      for (const n of walk.nodes) {
        if (cd(n) >= 1)
          expect(choiceTargets(n.snap).some((t) => t.startsWith("dog_chance"))).toBe(false);
      }
    },
  );

  it(
    "the trunk walk is offered only while trunk is false and writes trunk true, memory +1; " +
      "scene cart_camp then cabin",
    () => {
      const walks = walk.edges.filter((e) => e.kind === "trunk_walk");
      expect(walks.length).toBeGreaterThan(0);
      for (const e of walks) {
        const from = byId(e.from);
        const to = byId(e.to);
        expect(from.vars.trunk).toBe(false);
        expect(to.vars.trunk).toBe(true);
        expect(num(asV(to.vars), "memory") - num(asV(from.vars), "memory")).toBe(1);
        for (const lang of WALK_LANGS) {
          const tags = tagsOf(e.steps[lang]);
          const a = tags.indexOf("scene: cart_camp");
          const b = tags.indexOf("scene: cabin");
          expect(a, lang).toBeGreaterThanOrEqual(0);
          expect(b, lang).toBeGreaterThan(a);
        }
      }
    },
  );
});

describe("AC 1, 2, 3 and 5: every day 2 and later edge follows the bible rules", () => {
  it(
    "the variables after every pick and night " +
      "equal the rules (picks, meal, undone tasks, " +
      "cabin_cold " +
      "once, cabin_days)",
    () => {
      const problems: string[] = [];
      let checked = 0;
      for (const e of walk.edges) {
        const m = modelEdge(e);
        if (!m) continue;
        const from = byId(e.from);
        const to = byId(e.to);
        checked++;
        const got = asV(to.vars);
        for (const k of Object.keys(m.want)) {
          if (got[k] !== m.want[k])
            problems.push(
              "edge " +
                e.from +
                ">" +
                e.to +
                " " +
                String(e.kind) +
                " " +
                k +
                ": got " +
                String(got[k]) +
                ", want " +
                String(m.want[k]),
            );
        }
        const ran = visit(to, "night.cabin_cold") - visit(from, "night.cabin_cold");
        if (to.at !== "trigger" && ran !== (m.cold ? 1 : 0))
          problems.push(
            "edge " +
              e.from +
              ">" +
              e.to +
              ": cabin_cold ran " +
              ran +
              " times, want " +
              (m.cold ? 1 : 0),
          );
      }
      expect(checked).toBeGreaterThan(0);
      expect(problems.slice(0, 20)).toEqual([]);
    },
  );

  it(
    "with dog none, dog_care is 0 on every node; with ours it rises by 1 only through rest " +
      "and play",
    () => {
      for (const n of walk.nodes)
        if (n.vars.dog === "none") expect(n.vars.dog_care, "node " + n.id).toBe(0);
      for (const e of walk.edges) {
        const from = byId(e.from);
        const to = byId(e.to);
        if (cd(from) < 1) continue;
        const d = num(asV(to.vars), "dog_care") - num(asV(from.vars), "dog_care");
        const rest =
          e.kind === "rest_play" &&
          from.vars.dog === "ours" &&
          num(asV(from.vars), "dog_care") < 10;
        expect(d, "edge " + e.from + ">" + e.to).toBe(rest ? 1 : 0);
      }
    },
  );

  it(
    "night lines: the repeat-unchanged lines appear exactly under their conditions on nights " +
      "2 to 4",
    () => {
      const problems: string[] = [];
      let nights = 0;
      for (const e of walk.edges) {
        const m = modelEdge(e);
        const from = byId(e.from);
        const to = byId(e.to);
        if (!m || to.at === "trigger" || cd(to) !== cd(from) + 1) continue;
        nights++;
        const ran = m.cold;
        for (const lang of WALK_LANGS) {
          const ls = lines(e, lang);
          const t = T[lang];
          const must = (cond: boolean, s: string, why: string): void => {
            if (has(ls, s) !== cond)
              problems.push(
                lang +
                  " edge " +
                  e.from +
                  ">" +
                  e.to +
                  " " +
                  why +
                  ": " +
                  (cond ? "missing " : "present ") +
                  s,
              );
          };
          must(m.barley, t.barley, "barley");
          must(to.vars.mg_patch === "", t.roof, "patch undone");
          must(to.vars.mg_fire === "", t.stove, "fire undone");
          must(to.vars.dog === "ours", t.dogOurs, "dog ours");
          must(to.vars.dog !== "ours", t.dogNone, "dog none");
          const w = num(asV(to.vars), "warmth");
          if (!ran) {
            must(w <= 2, t.nightLow, "night low");
            must(w >= 3 && w <= 5, t.nightMid, "night mid");
            must(w >= 6, t.nightHigh, "night high");
          } else must(false, t.nightLow, "night line replaced by cabin_cold");
          must(m.hope <= 2, t.kidsQuiet, "children quiet");
          must(
            visit(to, "slot.forage") > 0 && to.vars.mg_patch === "" && !from.roseHipsShown,
            t.rose,
            "rose hips",
          );
        }
      }
      expect(nights).toBeGreaterThan(0);
      expect(problems.slice(0, 20)).toEqual([]);
    },
  );

  it("the rose hips exchange appears at most once on any path", () => {
    for (const e of walk.edges) {
      if (has(lines(e, "en"), T.en.rose)) {
        expect(byId(e.from).roseHipsShown, "edge " + e.from + ">" + e.to).toBe(false);
        expect(byId(e.to).roseHipsShown).toBe(true);
      }
    }
  });

  it("hope and food never go below 0 on any state", () => {
    for (const n of walk.nodes) {
      expect(num(asV(n.vars), "hope")).toBeGreaterThanOrEqual(0);
      expect(num(asV(n.vars), "food")).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("AC 4 and 13: tutorial tags", () => {
  const TUTORIAL = [
    "tutorial: band_result",
    "tutorial: leave_cost",
    "tutorial: night_cost",
    "tutorial: slot_costs",
  ];

  it(
    "night_cost is on the first evening's opening line only; nights 2 to 4 openings carry no " +
      "tutorial tag",
    () => {
      for (const e of walk.edges) {
        const from = byId(e.from);
        const to = byId(e.to);
        for (const lang of WALK_LANGS) {
          const tagged = e.steps[lang].lines.filter((l) => l.tags.includes("tutorial: night_cost"));
          if (cd(from) === 0 && cd(to) === 1) {
            expect(
              tagged.map((l) => l.text),
              lang,
            ).toEqual([T[lang].evening]);
          } else {
            expect(tagged, lang + " edge " + e.from + ">" + e.to).toEqual([]);
          }
        }
      }
    },
  );

  it(
    "each tutorial tag is shown at most once per edge and never again on a path (the tags shown " +
      "are in the key)",
    () => {
      for (const e of walk.edges) {
        const from = byId(e.from);
        const shown = tagsOf(e.steps.en).filter((t) => t.startsWith("tutorial:"));
        expect(new Set(shown).size, "edge " + e.from + ">" + e.to).toBe(shown.length);
        for (const t of shown) expect(from.tagsShown, t).not.toContain(t);
      }
    },
  );

  it(
    "every path to the gate showed all four tutorial " + "tags, and no other tutorial tag exists",
    () => {
      expect(walk.ends.length).toBeGreaterThan(0);
      for (const n of walk.ends) expect(n.tagsShown, "end " + n.id).toEqual(TUTORIAL);
      for (const e of walk.edges)
        for (const t of tagsOf(e.steps.en).filter((x) => x.startsWith("tutorial:")))
          expect(TUTORIAL).toContain(t);
    },
  );

  it("a tutorial tag never shares a line with a minigame tag, and only bible tags appear", () => {
    const scenes = new Set([
      "wood_road",
      "cart_camp",
      "wood_path",
      "cabin",
      "wood_clearing",
      "cabin_loft",
      "manor_gate",
    ]);
    for (const e of walk.edges) {
      for (const lang of WALK_LANGS) {
        for (const l of e.steps[lang].lines) {
          expect(
            l.tags.some((t) => t.startsWith("tutorial")) &&
              l.tags.some((t) => t.startsWith("minigame")),
          ).toBe(false);
          for (const t of l.tags) {
            // #106: cast is a bible tag too (entries only; the Patch logic is evaluated by now).
            expect(t).toMatch(DELIVERED_TAG);
            if (t.startsWith("scene: ")) expect(scenes.has(t.slice(7)), t).toBe(true);
            if (t.startsWith("tutorial: ")) expect(TUTORIAL).toContain(t);
          }
        }
      }
    }
  });
});

describe("AC 5: cabin_cold", () => {
  it(
    "runs at most once on any path, adds warmth +1 and a night at warmth 0 later still ends " +
      "in a morning",
    () => {
      const colds = walk.edges.filter(
        (e) => visit(byId(e.to), "night.cabin_cold") > visit(byId(e.from), "night.cabin_cold"),
      );
      expect(colds.length).toBeGreaterThan(0);
      for (const e of walk.edges) {
        const a = visit(byId(e.from), "night.cabin_cold");
        const b = visit(byId(e.to), "night.cabin_cold");
        expect(b - a === 1 ? a : 0, "edge " + e.from + ">" + e.to).toBe(0);
        expect(b, "visit count").toBeLessThanOrEqual(1);
      }
      for (const e of colds) {
        expect(byId(e.to).vars.warmth, "warmth after cabin_cold").toBeGreaterThanOrEqual(1);
        for (const lang of WALK_LANGS)
          expect(tagsOf(e.steps[lang])).not.toContain("tutorial: night_cost");
        expect(has(lines(e, "en"), T.en.coldQuilts)).toBe(true);
        expect(has(lines(e, "en"), T.en.coldSandwich)).toBe(true);
      }
      const later = walk.edges.filter(
        (e) =>
          visit(byId(e.from), "night.cabin_cold") > 0 &&
          byId(e.to).vars.warmth === 0 &&
          byId(e.to).at !== "trigger",
      );
      expect(later.length).toBeGreaterThan(0);
      for (const e of later) {
        expect(has(lines(e, "en"), T.en.coldQuilts)).toBe(false);
        expect(byId(e.to).at === "choice" || byId(e.to).at === "end").toBe(true);
      }
    },
  );
});

describe("AC 6: the leave choice", () => {
  it(
    "is offered after day 2 and day 3, with exactly the two fixed options in order, EN and " + "HU",
    () => {
      expect(leaveNodes.length).toBeGreaterThan(0);
      expect(new Set(leaveNodes.map(cd))).toEqual(new Set([2, 3]));
      for (const n of leaveNodes) {
        for (const lang of WALK_LANGS) {
          const texts = n.arrival[lang].choices.map((c) => normalize(c.text));
          expect(texts, lang + " node " + n.id).toEqual([
            normalize(T[lang].goOn),
            normalize(T[lang].oneMore),
          ]);
        }
        expect((walk.out[n.id] ?? []).map((e) => e.kind)).toEqual(["go_on", "one_more_day"]);
      }
    },
  );

  it("the first prompt line carries leave_cost, the second visit's prompt has no tag", () => {
    for (const n of leaveNodes) {
      for (const lang of WALK_LANGS) {
        const prompt = last(n.arrival[lang].lines);
        if (cd(n) === 2) expect(prompt.tags, lang).toEqual(["tutorial: leave_cost"]);
        else {
          expect(
            tagsOf(n.arrival[lang]).filter((t) => t.startsWith("tutorial")),
            lang,
          ).toEqual([]);
        }
        expect(prompt.text.trim(), lang).not.toBe("");
      }
    }
    expect(leaveNodes.some((n) => cd(n) === 3)).toBe(true);
  });

  it(
    "every option on every choice stop of the whole story stands alone (no bare reply, none " +
      "empty)",
    () => {
      const banned = new Set([
        "yes",
        "no",
        "do it",
        "lets",
        "ok",
        "okay",
        "igen",
        "nem",
        "csináljuk",
        "gyerünk",
        "rendben",
        "jó",
      ]);
      const options = new Set<string>();
      for (const n of walk.nodes)
        for (const lang of WALK_LANGS) for (const c of n.arrival[lang].choices) options.add(c.text);
      expect(options.size).toBeGreaterThanOrEqual(12);
      for (const o of options) {
        expect(banned.has(normalize(o)), o).toBe(false);
        expect(normalize(o), o).not.toBe("");
      }
    },
  );
});

describe("AC 7, 8 and 9: one more day, forced departure, kindling", () => {
  it(
    "one more day writes nothing and goes to the day menu of the same day; cabin_days rises " +
      "only through a night",
    () => {
      const more = walk.edges.filter((e) => e.kind === "one_more_day");
      expect(more.length).toBeGreaterThan(0);
      for (const e of more) {
        const from = byId(e.from);
        const to = byId(e.to);
        expect(JSON.stringify(to.vars), "edge " + e.from + ">" + e.to).toBe(
          JSON.stringify(from.vars),
        );
        expect(isMenu(to)).toBe(true);
        expect(cd(to)).toBe(cd(from));
      }
      for (const e of walk.edges) {
        const d = cd(byId(e.to)) - cd(byId(e.from));
        expect(d === 0 || d === 1, "edge " + e.from + ">" + e.to).toBe(true);
        if (e.kind === "go_on" || e.kind === "one_more_day") expect(d).toBe(0);
      }
    },
  );

  it(
    "going on reaches the gate with no choice in between and writes nothing (kindling is text " +
      "only)",
    () => {
      const go = walk.edges.filter((e) => e.kind === "go_on");
      expect(go.length).toBeGreaterThan(0);
      for (const e of go) {
        const from = byId(e.from);
        const to = byId(e.to);
        expect(to.at).toBe("end");
        expect(JSON.stringify(to.vars)).toBe(JSON.stringify(from.vars));
      }
    },
  );

  it("kindling follows cabin_days: a full sack at 2, a small bundle at 3, none at 4", () => {
    for (const e of walk.edges.filter((x) => x.kind === "go_on")) {
      const c = cd(byId(e.from));
      for (const other of [2, 3, 4]) {
        expect(
          has(lines(e, "en"), T.en.kindling[other] as string),
          "cd " + c + " vs " + other,
        ).toBe(other === c);
      }
    }
    const into4 = walk.edges.filter((e) => cd(byId(e.to)) === 4 && byId(e.to).at === "end");
    expect(into4.length).toBeGreaterThan(0);
    for (const e of into4) expect(has(lines(e, "en"), T.en.kindling[4] as string)).toBe(true);
    // HU: the kindling text differs per cabin_days (three different line sets).
    const huSets = [2, 3].map((c) => {
      const sets = walk.edges
        .filter((e) => e.kind === "go_on" && cd(byId(e.from)) === c)
        .map((e) => new Set(lines(e, "hu")));
      return sets.reduce((a, b) => new Set([...a].filter((x) => b.has(x))));
    });
    expect(
      [...(huSets[0] as Set<string>)].filter((x) => !(huSets[1] as Set<string>).has(x)).length,
    ).toBeGreaterThan(0);
  });

  it(
    "the morning after day 4 has no choice: every state at cabin_days 4 is the end, with the " +
      "forced departure",
    () => {
      const four = walk.nodes.filter((n) => cd(n) === 4);
      expect(four.length).toBeGreaterThan(0);
      for (const n of four) expect(n.at, "node " + n.id).toBe("end");
      for (const n of leaveNodes) expect(cd(n)).toBeLessThan(4);
      for (const e of walk.edges.filter((x) => cd(byId(x.to)) === 4)) {
        expect(has(lines(e, "en"), T.en.forced)).toBe(true);
      }
      for (const e of walk.edges.filter((x) => x.kind === "go_on"))
        expect(has(lines(e, "en"), T.en.forced)).toBe(false);
    },
  );

  it("no digit appears in any step text or option on any edge, EN and HU", () => {
    const bad = new Set<string>();
    for (const e of walk.edges) {
      for (const lang of WALK_LANGS) {
        for (const l of lines(e, lang)) if (/\d/.test(l)) bad.add(l);
        for (const c of e.steps[lang].choices) if (/\d/.test(c.text)) bad.add(c.text);
      }
    }
    expect([...bad]).toEqual([]);
  });

  it("no blame or should-have line, EN and HU", () => {
    const bad = new Set<string>();
    for (const e of walk.edges) {
      for (const l of lines(e, "en"))
        if (/should have|your fault|because of you|you ought/i.test(l)) bad.add(l);
      for (const l of lines(e, "hu"))
        if (/miattad|a te hibád|neked kellett volna/i.test(l)) bad.add(l);
    }
    expect([...bad]).toEqual([]);
  });
});

describe("AC 10 and 12: the gate", () => {
  const gate = (n: WalkNode, lang: Lang): string[] => {
    const ls = n.arrival[lang].lines;
    const at = ls.findIndex((l) => l.tags.includes("scene: manor_gate"));
    return at < 0 ? [] : ls.slice(at).map((l) => l.text);
  };

  it(
    "every end is the gate: scene manor_gate once, no choice, nothing but the gate ends the " +
      "story",
    () => {
      expect(walk.ends.length).toBeGreaterThan(0);
      for (const n of walk.ends) {
        for (const lang of WALK_LANGS) {
          expect(n.arrival[lang].ended).toBe(true);
          expect(n.arrival[lang].choices).toHaveLength(0);
          expect(tagsOf(n.arrival[lang]).filter((t) => t === "scene: manor_gate")).toHaveLength(1);
          expect(last(n.arrival[lang].lines).tags, lang).toEqual([]);
        }
        expect(gate(n, "en")[0]).toContain(T.en.dusk);
        expect(last(gate(n, "en"))).toBe(T.en.lastLine);
      }
      for (const n of walk.nodes)
        if (n.at !== "end" && !n.leaf) expect((walk.out[n.id] ?? []).length).toBeGreaterThan(0);
      expect(endsFrom(walk, 0).length).toBe(walk.ends.length);
    },
  );

  it("all 12 combinations of cabin_days 2, 3, 4, trunk and dog are reached, and no others", () => {
    const combos = new Set(
      walk.ends.map((n) => cd(n) + "|" + String(n.vars.trunk) + "|" + String(n.vars.dog)),
    );
    const want = new Set<string>();
    for (const c of [2, 3, 4])
      for (const t of [true, false])
        for (const d of ["ours", "none"]) want.add(c + "|" + t + "|" + d);
    expect(combos).toEqual(want);
  });

  it(
    "the arrival line follows cabin_days, the tag line only trunk, the dog line only dog (EN " +
      "verbatim, HU by difference)",
    () => {
      for (const n of walk.ends) {
        const g = gate(n, "en");
        for (const c of [2, 3, 4])
          expect(has(g, T.en.arrival[c] as string), "cd " + c).toBe(cd(n) === c);
        expect(has(g, T.en.tag)).toBe(n.vars.trunk === true);
        expect(has(g, T.en.tagReply)).toBe(n.vars.trunk === true);
        expect(has(g, T.en.dogGateOurs)).toBe(n.vars.dog === "ours");
        expect(has(g, T.en.dogGateNone)).toBe(n.vars.dog !== "ours");
      }
      const hu = (pred: (n: WalkNode) => boolean): Set<string>[] =>
        walk.ends.filter(pred).map((n) => new Set(gate(n, "hu")));
      const only = (inSet: Set<string>[], outSet: Set<string>[]): string[] => {
        const common = inSet.reduce((a, b) => new Set([...a].filter((x) => b.has(x))));
        return [...common].filter((x) => !outSet.some((s) => s.has(x)));
      };
      expect(
        only(
          hu((n) => n.vars.trunk === true),
          hu((n) => n.vars.trunk === false),
        ).length,
      ).toBeGreaterThanOrEqual(2);
      expect(
        only(
          hu((n) => n.vars.dog === "ours"),
          hu((n) => n.vars.dog === "none"),
        ).length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        only(
          hu((n) => n.vars.dog === "none"),
          hu((n) => n.vars.dog === "ours"),
        ).length,
      ).toBeGreaterThanOrEqual(1);
      for (const c of [2, 3, 4]) {
        expect(
          only(
            hu((n) => cd(n) === c),
            hu((n) => cd(n) !== c),
          ).length,
          "cd " + c,
        ).toBeGreaterThanOrEqual(1);
      }
    },
  );

  it("reaching the gate at warmth 0 is allowed and happens", () => {
    expect(walk.ends.some((n) => n.vars.warmth === 0)).toBe(true);
  });
});

describe("AC 17: reachability and balance", () => {
  const range = (k: string, of: WalkNode[]): [number, number] => {
    const xs = of.map((n) => num(asV(n.vars), k));
    return [Math.min(...xs), Math.max(...xs)];
  };

  it("the gate values lie in the bible's gate column and reach each bound", () => {
    expect(walk.ends.length).toBeGreaterThan(0);
    expect(range("warmth", walk.ends)).toEqual([0, 7]);
    expect(range("food", walk.ends)).toEqual([0, 3]);
    expect(range("hope", walk.ends)).toEqual([0, 8]);
    expect(range("trust", walk.ends)).toEqual([5, 9]);
    expect(range("memory", walk.ends)).toEqual([0, 2]);
    expect(
      range(
        "dog_care",
        walk.ends.filter((n) => n.vars.dog === "ours"),
      ),
    ).toEqual([4, 7]);
    expect(range("cabin_days", walk.ends)).toEqual([2, 4]);
  });

  it(
    "neither leave option is strictly better, on every " +
      "leave state (six counts, kindling included)",
    () => {
      expect(leaveNodes.length).toBeGreaterThan(0);
      let minMargin = Infinity;
      const failures: string[] = [];
      for (const n of leaveNodes) {
        const out = walk.out[n.id] ?? [];
        const goEdge = out.find((e) => e.kind === "go_on");
        const stayEdge = out.find((e) => e.kind === "one_more_day");
        if (!goEdge || !stayEdge) {
          failures.push("node " + n.id + " lacks an option");
          continue;
        }
        const g = asV(byId(goEdge.to).vars);
        const S = endsFrom(walk, stayEdge.to).map((x) => asV(x.vars));
        let best = -Infinity;
        for (const s of S) {
          for (const k of NUMBERS) best = Math.max(best, num(s, k) - num(g, k));
        }
        if (best < 1)
          failures.push(
            "node " + n.id + ": going on is strictly better (best staying margin " + best + ")",
          );
        minMargin = Math.min(minMargin, best);
        for (const s of S) {
          const atLeast =
            NUMBERS.every((k) => num(s, k) >= num(g, k)) &&
            num(s, "cabin_days") <= num(g, "cabin_days");
          if (atLeast)
            failures.push("node " + n.id + ": staying is not strictly worse on any count");
        }
      }
      console.warn(
        "AC 17 balance: " +
          leaveNodes.length +
          " leave states checked, minimum margin " +
          minMargin,
      );
      expect(failures.slice(0, 10)).toEqual([]);
    },
  );
});

describe("#81 AC 1, 2 and 3: the wall cue in the lodge", () => {
  const count = (e: WalkEdge, lang: Lang, hook: string): number =>
    lines(e, lang).filter((l) => normalize(l).includes(normalize(hook))).length;

  /** Fewest and most hook lines on any path from the start to each node (the walk is acyclic). */
  function span(lang: Lang, hook: string): { min: number[]; max: number[] } {
    const seen = new Set<number>();
    const order: number[] = [];
    const visitNode = (id: number): void => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const e of walk.out[id] ?? []) visitNode(e.to);
      order.push(id);
    };
    visitNode(0);
    const min: number[] = walk.nodes.map(() => Infinity);
    const max: number[] = walk.nodes.map(() => -Infinity);
    min[0] = 0;
    max[0] = 0;
    for (const id of order.reverse()) {
      for (const e of walk.out[id] ?? []) {
        const c = count(e, lang, hook);
        min[e.to] = Math.min(min[e.to] as number, (min[id] as number) + c);
        max[e.to] = Math.max(max[e.to] as number, (max[id] as number) + c);
      }
    }
    return { min, max };
  }

  const HOOKS = ["cueHook", "daniHook"] as const;
  for (const lang of WALK_LANGS) {
    for (const h of HOOKS) {
      it(
        lang + ": the " + h + " line comes exactly once on every path to every menu and end",
        () => {
          const { min, max } = span(lang, T[lang][h]);
          const stops = walk.nodes.filter((n) => isMenu(n) || n.at === "end");
          expect(stops.length).toBeGreaterThan(0);
          const bad = stops.filter((n) => min[n.id] !== 1 || max[n.id] !== 1);
          expect(bad.map((n) => n.id + ": " + min[n.id] + " to " + max[n.id])).toEqual([]);
        },
      );
    }

    it(
      lang + ": on the lodge edge the order is inventory, cue, Dani, map, with no other tag",
      () => {
        const t = T[lang];
        const lodge = walk.edges.filter((e) => count(e, lang, t.cueHook) > 0);
        expect(lodge.length, "both camp starts").toBeGreaterThanOrEqual(2);
        for (const e of lodge) {
          const ls = e.steps[lang].lines;
          const i = ls.findIndex((l) => normalize(l.text).includes(normalize(t.inventory)));
          expect(i, "inventory line, edge " + e.from + ">" + e.to).toBeGreaterThanOrEqual(0);
          expect(normalize((ls[i + 1] as { text: string }).text)).toBe(normalize(t.cue));
          expect(normalize((ls[i + 2] as { text: string }).text)).toBe(normalize(t.dani));
          expect(normalize((ls[i + 3] as { text: string }).text)).toContain(normalize(t.map));
          for (const k of [1, 2]) {
            const tags = (ls[i + k] as { tags: string[] }).tags;
            expect(
              tags.filter((x) => x !== "scene: cabin"),
              "cue tags",
            ).toEqual([]);
          }
          expect(e.steps[lang].choices.length + (e.steps[lang].ended ? 1 : 0)).toBeGreaterThan(0);
        }
      },
    );
  }
});

describe("#81 AC 7: no line calls the hole present once mg_patch is set", () => {
  const HOLE = {
    en: ["hole in the wall whistles", "a hole in the wall for a view"],
    hu: ["egész éjjel fütyül", "kilátásnak meg egy lyuk"],
  } as const;
  it("on every edge from a node with mg_patch poor, fair or good (EN and HU)", () => {
    let checked = 0;
    const bad: string[] = [];
    for (const e of walk.edges) {
      const from = byId(e.from);
      if (!["poor", "fair", "good"].includes(from.vars.mg_patch as string)) continue;
      checked++;
      for (const lang of WALK_LANGS) {
        for (const h of HOLE[lang]) {
          if (has(lines(e, lang), h)) bad.push(lang + " edge " + e.from + ">" + e.to + ": " + h);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(bad.slice(0, 10)).toEqual([]);
  });
});
