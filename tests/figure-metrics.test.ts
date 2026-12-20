import { describe, expect, it } from "vitest";
import {
  FIGURE_BUDGET,
  assetNameOf,
  countsTable,
  figureTable,
  loadCounts,
  meetsFigureBudget,
  parsePick,
  spread,
  visited,
  type LoadSample,
} from "../tools/art/scene-metrics";
import * as metrics from "../tools/art/scene-metrics";

// pickOption is new in #112 Part B; loaded as a member so a missing export fails the test only
const pickOption = (...a: [readonly string[], "first" | "last", readonly string[]]): number =>
  (metrics as unknown as { pickOption: (...x: typeof a) => number }).pickOption(...a);

// #107 AC 9 and the measuring tools: the pure functions of tools/art/scene-metrics.ts that the
// figure gate (--file, --counts, --pick, the scene walk) rests on. The browser tools need no test.

const sample = (o: Partial<LoadSample>): LoadSample => ({
  run: 1,
  build: "worn",
  name: "mira",
  decode: 10,
  draw: 5,
  t0: 0,
  end: 15,
  task: null,
  ...o,
});

describe("assetNameOf", () => {
  it("reads a scene name, a language file name and an intro beat like sceneNameOf", () => {
    expect(assetNameOf("<!-- cart_camp: the cart -->")).toBe("cart_camp");
    expect(assetNameOf("<!-- manor_gate.hu: the gate -->")).toBe("manor_gate.hu");
    expect(assetNameOf('<svg id="beat_3" viewBox="0 0 1 1">')).toBe("beat_3");
  });
  it("reads the cast id of a standing figure and of a pose file", () => {
    expect(assetNameOf("<!-- Mira (mira), base pose -->")).toBe("mira");
    expect(assetNameOf("<!-- Dani (dani), base pose -->")).toBe("dani");
    expect(assetNameOf("<!-- family_huddle: Mira and the children -->")).toBe("family_huddle");
  });
  it("is null for a file with neither", () => {
    expect(assetNameOf("<svg viewBox='0 0 1 1'/>")).toBeNull();
    expect(assetNameOf("<!-- just a comment -->")).toBeNull();
  });
});

describe("parsePick", () => {
  it("is first without a value, first and last as given", () => {
    expect(parsePick(undefined)).toBe("first");
    expect(parsePick("first")).toBe("first");
    expect(parsePick("last")).toBe("last");
  });
  it("throws on another word, naming it", () => {
    expect(() => parsePick("middle")).toThrow(/--pick needs first or last.*middle/);
    expect(() => parsePick("")).toThrow();
  });
});

describe("pickOption (#112, --choose)", () => {
  const labels = ["Stay with the cart", "Explore the loft", "Go to the wood", "Look at the loft"];
  it("takes the first option whose label holds one of the texts, in the middle too", () => {
    expect(pickOption(labels, "first", ["Explore"])).toBe(1);
    expect(pickOption(labels, "last", ["Explore"])).toBe(1);
    expect(pickOption(labels, "first", ["nothing", "wood"])).toBe(2);
  });
  it("two matching options give the first option", () => {
    expect(pickOption(labels, "last", ["loft"])).toBe(1);
    expect(pickOption(labels, "first", ["wood", "cart"])).toBe(0);
  });
  it("no match falls back to the first or to the last option", () => {
    expect(pickOption(labels, "first", ["castle"])).toBe(0);
    expect(pickOption(labels, "last", ["castle"])).toBe(3);
  });
  it("an empty list changes nothing", () => {
    expect(pickOption(labels, "first", [])).toBe(0);
    expect(pickOption(labels, "last", [])).toBe(3);
  });
});

describe("visited", () => {
  it("is true when the wanted pictures came in this order, others in between", () => {
    expect(visited(["a", "x", "b", "y", "c"], ["a", "b", "c"])).toBe(true);
    expect(visited(["a", "b"], ["a", "b"])).toBe(true);
    expect(visited(["a"], [])).toBe(true);
  });
  it("is false for a missing picture or the wrong order", () => {
    expect(visited(["a", "c"], ["a", "b", "c"])).toBe(false);
    expect(visited(["b", "a"], ["a", "b"])).toBe(false);
    expect(visited([], ["a"])).toBe(false);
  });
  it("needs a picture shown again to count twice", () => {
    expect(visited(["a", "b"], ["a", "b", "a"])).toBe(false);
    expect(visited(["a", "b", "a"], ["a", "b", "a"])).toBe(true);
  });
});

describe("loadCounts", () => {
  it("counts every load of a file in a run, not only the first", () => {
    const s = [sample({ run: 1 }), sample({ run: 1 }), sample({ run: 2 })];
    const [c] = loadCounts(s, { worn: 2 });
    expect(c?.perRun).toMatchObject({ n: 2, min: 1, median: 1.5, max: 2 });
  });
  it("counts a walk without the file as 0", () => {
    const [c] = loadCounts([sample({ run: 1 })], { worn: 3 });
    expect(c?.perRun).toMatchObject({ n: 3, min: 0, median: 0, max: 1 });
  });
  it("keeps builds and files apart and gives the slowest decode plus draw", () => {
    const s = [
      sample({ name: "mira", decode: 10, draw: 5 }),
      sample({ name: "mira", run: 2, decode: 30, draw: 4 }),
      sample({ name: "lili", build: "mended", decode: 1, draw: 1 }),
    ];
    const c = loadCounts(s, { worn: 2, mended: 1 });
    expect(c).toHaveLength(2);
    expect(c.find((x) => x.name === "mira")?.slowest).toBe(34);
    expect(c.find((x) => x.name === "lili")).toMatchObject({ build: "mended", slowest: 2 });
  });
});

describe("countsTable", () => {
  it("has a header and one row per file and build, sorted by name then build", () => {
    const s = [
      sample({ name: "mira", build: "worn" }),
      sample({ name: "lili", build: "worn" }),
      sample({ name: "mira", build: "mended" }),
    ];
    const lines = countsTable(loadCounts(s, { worn: 1, mended: 1 })).split("\n");
    expect(lines).toHaveLength(2 + 3);
    expect(lines[0]).toContain("decodes per walk");
    expect(lines.slice(2).map((l) => l.split(" | ").slice(0, 2).join("|"))).toEqual([
      "| lili|worn",
      "| mira|mended",
      "| mira|worn",
    ]);
    expect(lines[2]).toContain("1 / 1 / 1");
    expect(lines[2]).toContain("15.0");
  });
});

describe("meetsFigureBudget", () => {
  it("is 40 ms for the median and 50 ms for the slowest, both exclusive", () => {
    expect(FIGURE_BUDGET).toEqual({ median: 40, max: 50 });
    expect(meetsFigureBudget(spread([30, 35, 49]))).toBe(true);
    expect(meetsFigureBudget(spread([40, 40, 40]))).toBe(false);
    expect(meetsFigureBudget(spread([10, 20, 50]))).toBe(false);
    expect(meetsFigureBudget(spread([10, 20, 49.9]))).toBe(true);
  });
  it("takes another budget", () => {
    expect(meetsFigureBudget(spread([5, 6, 7]), { median: 5, max: 10 })).toBe(false);
    expect(meetsFigureBudget(spread([1, 2, 3]), { median: 5, max: 10 })).toBe(true);
  });
});

describe("figureTable", () => {
  const rows = (t: string): string[] => t.split("\n").slice(2);
  it("has a header and one row per file and look, with the verdict", () => {
    const s = [
      sample({ name: "mira", build: "worn", decode: 10, draw: 5 }),
      sample({ name: "mira", build: "gaunt", run: 1, decode: 60, draw: 5 }),
    ];
    const t = figureTable(s);
    expect(t.split("\n")[0]).toContain("budget");
    expect(rows(t)).toHaveLength(2);
    const worn = rows(t).find((r) => r.includes("| worn |")) as string;
    const gaunt = rows(t).find((r) => r.includes("| gaunt |")) as string;
    expect(worn.endsWith("| ok |")).toBe(true);
    expect(gaunt.endsWith("| OVER |")).toBe(true);
  });
  it("lists the decode plus draw of each run, the later loads too", () => {
    const s = [sample({ run: 1, decode: 10, draw: 5 }), sample({ run: 2, decode: 20, draw: 6.04 })];
    expect(rows(figureTable(s))[0]).toContain("15.0, 26.0");
  });
  it("marks a file over the budget even when only its slowest run is over", () => {
    const s = [10, 12, 55].map((d, i) => sample({ run: i + 1, decode: d, draw: 0 }));
    expect(rows(figureTable(s))[0]?.endsWith("| OVER |")).toBe(true);
  });
});
