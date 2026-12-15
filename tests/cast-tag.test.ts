import { describe, expect, it } from "vitest";
import { mod } from "./helpers/intro-api";

// #106 AC 4: the cast resolver (src/game/cast-tag.ts, technical plan "The tag contract"). The
// module is loaded by path, so a missing module fails each test with a clear message.

type Cast = readonly string[];
interface Line {
  text: string;
  tags: string[];
}
interface Api {
  CAST_FIGURES: Record<string, readonly string[]>;
  isCastId(id: string): boolean;
  castOf(tags: readonly string[]): Cast | undefined;
  castsForLines(lines: readonly Line[], carry?: Cast): { casts: Cast[]; end: Cast };
}
const api = (): Promise<Api> =>
  mod<Api>("src/game/cast-tag.ts", ["CAST_FIGURES", "isCastId", "castOf", "castsForLines"]);

const line = (text: string, ...tags: string[]): Line => ({ text, tags });

describe("AC 4: the ids of the cast tag (CAST_FIGURES, isCastId)", () => {
  it("knows exactly ten entries, each with the figures it shows", async () => {
    const { CAST_FIGURES } = await api();
    expect(CAST_FIGURES).toEqual({
      mira: ["mira"],
      lili: ["lili"],
      dani: ["dani"],
      dog: ["dog"],
      family_huddle: ["mira", "lili", "dani"],
      family_walk: ["mira", "lili", "dani"],
      mira_basket: ["mira"],
      lili_reading: ["lili"],
      lili_tag: ["lili"],
      dog_sleep: ["dog"],
    });
  });

  it("isCastId is true for every known entry", async () => {
    const { CAST_FIGURES, isCastId } = await api();
    for (const id of Object.keys(CAST_FIGURES)) expect(isCastId(id), id).toBe(true);
  });

  it(
    "isCastId is false for unknown ids, other case, " + "empty text and inherited object keys",
    async () => {
      const { isCastId } = await api();
      for (const id of ["", "Mira", "MIRA", "mira ", "patch", "mira_dance", "family", "toString"])
        expect(isCastId(id), JSON.stringify(id)).toBe(false);
      for (const id of ["constructor", "__proto__", "hasOwnProperty", "valueOf"])
        expect(isCastId(id), id).toBe(false);
    },
  );
});

describe("AC 4: castOf reads the last cast tag of one line", () => {
  it("is undefined when the line has no cast tag", async () => {
    const { castOf } = await api();
    expect(castOf([])).toBeUndefined();
    expect(castOf(["scene: cabin", "pov: mira"])).toBeUndefined();
  });

  it("returns the entries in tag order and ignores the other tags around it", async () => {
    const { castOf } = await api();
    expect(castOf(["cast: mira lili dani"])).toEqual(["mira", "lili", "dani"]);
    expect(castOf(["scene: cabin", "pov: mira", "cast: mira lili_tag dani dog"])).toEqual([
      "mira",
      "lili_tag",
      "dani",
      "dog",
    ]);
    expect(castOf(["cast: family_huddle", "scene: cabin"])).toEqual(["family_huddle"]);
  });

  it("skips an unknown entry and keeps the known ones", async () => {
    const { castOf } = await api();
    expect(castOf(["cast: mira bob dani"])).toEqual(["mira", "dani"]);
    expect(castOf(["cast: lili_dance family_walk"])).toEqual(["family_walk"]);
    expect(castOf(["cast: Mira"])).toEqual([]);
  });

  it("a cast with only unknown entries is the empty cast, not undefined", async () => {
    const { castOf } = await api();
    expect(castOf(["cast: bob"])).toEqual([]);
    expect(castOf(["cast:"])).toEqual([]);
  });

  it("the last of two cast tags on one line wins", async () => {
    const { castOf } = await api();
    expect(castOf(["cast: mira", "cast: lili"])).toEqual(["lili"]);
  });
});

describe("AC 4: castsForLines holds, clears and carries", () => {
  it("a line before any tag has an empty cast, and so has a plain story", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([line("One."), line("Two.")]);
    expect(out.casts).toEqual([[], []]);
    expect(out.end).toEqual([]);
  });

  it("an empty list gives no casts and passes the carry on", async () => {
    const { castsForLines } = await api();
    expect(castsForLines([])).toEqual({ casts: [], end: [] });
    expect(castsForLines([], ["mira"])).toEqual({ casts: [], end: ["mira"] });
  });

  it("a cast holds from its own line until the next cast tag", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([
      line("a"),
      line("b", "cast: mira lili dani"),
      line("c"),
      line("d"),
      line("e", "cast: family_huddle"),
      line("f"),
    ]);
    const trio = ["mira", "lili", "dani"];
    expect(out.casts).toEqual([[], trio, trio, trio, ["family_huddle"], ["family_huddle"]]);
    expect(out.end).toEqual(["family_huddle"]);
  });

  it("a scene tag without a cast tag clears the cast, on its own line already", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([
      line("a", "cast: mira"),
      line("b"),
      line("c", "scene: cabin"),
      line("d"),
    ]);
    expect(out.casts).toEqual([["mira"], ["mira"], [], []]);
    expect(out.end).toEqual([]);
  });

  it("a line with scene and cast in either tag order has that cast", async () => {
    const { castsForLines } = await api();
    for (const tags of [
      ["scene: wood_path", "cast: family_walk"],
      ["cast: family_walk", "scene: wood_path"],
    ]) {
      const out = castsForLines([line("a", "cast: mira"), line("b", ...tags), line("c")]);
      expect(out.casts, tags.join(" ")).toEqual([["mira"], ["family_walk"], ["family_walk"]]);
    }
  });

  it("pov and other tags neither clear nor set a cast", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([
      line("a", "cast: mira"),
      line("b", "pov: lili"),
      line("c", "tutorial: night_cost"),
    ]);
    expect(out.casts).toEqual([["mira"], ["mira"], ["mira"]]);
  });

  it("a line without text still counts: casts has one entry per line", async () => {
    const { castsForLines } = await api();
    const lines = [line("", "cast: lili"), line("x"), line("", "scene: cabin"), line("y")];
    const out = castsForLines(lines);
    expect(out.casts).toHaveLength(lines.length);
    expect(out.casts).toEqual([["lili"], ["lili"], [], []]);
  });

  it("an unknown entry is skipped and the known ones stay", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([line("a", "cast: mira bob dani"), line("b")]);
    expect(out.casts).toEqual([
      ["mira", "dani"],
      ["mira", "dani"],
    ]);
  });

  it("a cast of only unknown entries is empty and clears the one before it", async () => {
    const { castsForLines } = await api();
    const out = castsForLines([line("a", "cast: mira"), line("b", "cast: bob"), line("c")]);
    expect(out.casts).toEqual([["mira"], [], []]);
  });

  it(
    "the carry is the cast before the first line, and a " + "tag on the first line replaces it",
    async () => {
      const { castsForLines } = await api();
      const held = castsForLines([line("a"), line("b")], ["mira", "lili"]);
      expect(held.casts).toEqual([
        ["mira", "lili"],
        ["mira", "lili"],
      ]);
      expect(held.end).toEqual(["mira", "lili"]);
      const replaced = castsForLines([line("a", "cast: dani"), line("b")], ["mira"]);
      expect(replaced.casts).toEqual([["dani"], ["dani"]]);
      const cleared = castsForLines([line("a", "scene: cabin")], ["mira"]);
      expect(cleared.casts).toEqual([[]]);
      expect(cleared.end).toEqual([]);
    },
  );

  it("does not change its input lines or the carry", async () => {
    const { castsForLines } = await api();
    const lines = [line("a", "cast: mira"), line("b")];
    const before = JSON.stringify(lines);
    const carry: string[] = ["lili"];
    castsForLines(lines, carry as Cast);
    expect(JSON.stringify(lines)).toBe(before);
    expect(carry).toEqual(["lili"]);
  });
});

describe("AC 4: a step is resolved the same however it is split into steps", () => {
  const story: Line[] = [
    line("intro"),
    line("one", "scene: cart_camp"),
    line("two", "cast: mira lili dani"),
    line("three"),
    line("", "cast: family_huddle"),
    line("four"),
    line("five", "scene: wood_path"),
    line("six", "cast: family_walk dog"),
    line("seven", "pov: mira"),
    line("eight", "cast: nobody mira"),
    line("nine"),
  ];

  it("every split into two steps gives the casts of the whole, the end as the carry", async () => {
    const { castsForLines } = await api();
    const whole = castsForLines(story);
    for (let cut = 0; cut <= story.length; cut++) {
      const first = castsForLines(story.slice(0, cut));
      const second = castsForLines(story.slice(cut), first.end);
      expect([...first.casts, ...second.casts], "cut at " + cut).toEqual(whole.casts);
      expect(second.end, "end, cut at " + cut).toEqual(whole.end);
    }
  });

  it("splitting into single-line steps gives the same casts", async () => {
    const { castsForLines } = await api();
    const whole = castsForLines(story);
    let carry: Cast = [];
    const casts: Cast[] = [];
    for (const l of story) {
      const one = castsForLines([l], carry);
      casts.push(...one.casts);
      carry = one.end;
    }
    expect(casts).toEqual(whole.casts);
    expect(carry).toEqual(whole.end);
  });

  it("a cast set before a choice holds after it", async () => {
    const { castsForLines } = await api();
    const before = castsForLines([line("a", "cast: mira lili dani"), line("choice prompt")]);
    const after = castsForLines([line("b"), line("c")], before.end);
    expect(after.casts).toEqual([
      ["mira", "lili", "dani"],
      ["mira", "lili", "dani"],
    ]);
  });
});
