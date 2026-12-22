import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TWO_PART_FILES, splitSvg, type SvgCut } from "../src/game/svg-parts";
import { countElements, cutPlaces } from "../tools/art/svg-cut";
import { withoutHope } from "./helpers/hope-details";

// #93 AC 10: the pure split of a big picture into two valid SVG texts (plan:
// src/game/svg-parts.ts).
// The counting here is its own small tokenizer, so the test does not trust the code it checks.

const FILE = "src/assets/scenes/wood_path.svg";
const svg = readFileSync(FILE, "utf8");
const CUT: SvgCut = { before: "pines_left", inside: ["mid"] };
// T is the element count of wood_path.svg without the hope details of #75: every start tag except
// the root and the <defs> with its content. The limits are ceil(0.60 T) and floor(0.40 T); the
// guard fails above 303, hope details included.
const T = 276;
const MAX_OWN = 166;
const MIN_OWN = 110;
const GROWTH_GUARD = 303;

const TAG = /<(\/?)([A-Za-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gu;

interface Tok {
  close: boolean;
  self: boolean;
  name: string;
  text: string;
}
function tokens(src: string): Tok[] {
  const bare = src.replace(/<!--[\s\S]*?-->/gu, "");
  return [...bare.matchAll(TAG)].map((m) => ({
    close: m[1] === "/",
    self: m[4] === "/",
    name: m[2] ?? "",
    text: (m[0] ?? "").replace(/\s+/gu, " "),
  }));
}
/** The start tags of the picture in file order, without the root and the defs with content. */
function elements(src: string): string[] {
  const out: string[] = [];
  let inDefs = 0;
  let first = true;
  for (const t of tokens(src)) {
    if (first) {
      first = false;
      continue;
    }
    if (t.name === "defs") {
      inDefs += t.close ? -1 : t.self ? 0 : 1;
      continue;
    }
    if (inDefs === 0 && !t.close) out.push(t.text);
  }
  return out;
}
function problems(src: string): string[] {
  const stack: string[] = [];
  const out: string[] = [];
  for (const t of tokens(src)) {
    if (t.self) continue;
    if (!t.close) stack.push(t.name);
    else if (stack.pop() !== t.name) out.push("mismatched </" + t.name + ">");
  }
  if (stack.length > 0) out.push("unclosed " + stack.join(","));
  return out;
}
const defsOf = (src: string): string => /<defs>[\s\S]*?<\/defs>/u.exec(src)?.[0] ?? "";
const rootOf = (src: string): string => /<svg\b[^>]*>/u.exec(src)?.[0] ?? "";
const reopened = (cut: SvgCut): string[] => cut.inside.map((id) => '<g id="' + id + '">');

describe("TWO_PART_FILES (#93)", () => {
  it("only wood_path is on the list, with the cut inside mid before pines_left", () => {
    expect([...TWO_PART_FILES.keys()]).toEqual(["wood_path.svg"]);
    expect(TWO_PART_FILES.get("wood_path.svg")).toEqual(CUT);
  });
});

describe("splitSvg on wood_path.svg (#93 AC 10)", () => {
  const parts = splitSvg(svg, CUT);
  const [one = "", two = ""] = parts;

  it("gives two parts", () => {
    expect(parts).toHaveLength(2);
  });

  it("T is 276 without the hope details, by countElements and by the test's tokenizer", () => {
    expect(countElements(withoutHope(svg))).toBe(T);
    expect(elements(withoutHope(svg))).toHaveLength(T);
    expect(Math.ceil(0.6 * T)).toBe(MAX_OWN);
    expect(Math.floor(0.4 * T)).toBe(MIN_OWN);
  });

  it("growth guard: the file has not grown past 303 elements", () => {
    expect(countElements(svg)).toBeLessThanOrEqual(GROWTH_GUARD);
  });

  it("part 1 has 153 and part 2 has 123 elements besides the hope details", () => {
    // The reopened mid is not counted twice. Part 1 holds no hope detail: it is counted whole.
    expect(countElements(one)).toBe(153);
    expect(countElements(withoutHope(two)) - CUT.inside.length).toBe(123);
    expect(elements(one)).toHaveLength(153);
    expect(elements(withoutHope(two))).toHaveLength(123 + CUT.inside.length);
  });

  it("each part has at most 166 and at least 110 elements besides the hope details", () => {
    const bare = elements(withoutHope(two)).length - CUT.inside.length;
    for (const own of [elements(one).length, bare]) {
      expect(own).toBeLessThanOrEqual(MAX_OWN);
      expect(own).toBeGreaterThanOrEqual(MIN_OWN);
    }
  });

  it("each part holds 40 to 60 percent of all elements, hope details included", () => {
    const total = elements(svg).length;
    for (const own of [elements(one).length, elements(two).length - CUT.inside.length]) {
      expect(own).toBeLessThanOrEqual(Math.ceil(0.6 * total));
      expect(own).toBeGreaterThanOrEqual(Math.floor(0.4 * total));
    }
  });

  it("the parts together hold every element exactly once, in file order", () => {
    const second = elements(two);
    expect(second.slice(0, CUT.inside.length)).toEqual(reopened(CUT));
    const joined = [...elements(one), ...second.slice(CUT.inside.length)];
    expect(joined).toEqual(elements(svg));
  });

  it("the cut is right before pines_left, and the lodge stays whole in part 1", () => {
    expect(elements(two)[CUT.inside.length]).toBe('<g id="pines_left">');
    expect(one).toContain('<g id="lodge"');
    expect(one).not.toContain('id="pines_left"');
    expect(two).not.toContain('id="lodge"');
  });

  it("the reopened group has no attribute except id, and part 1 closes it", () => {
    expect(reopened(CUT)).toEqual(['<g id="mid">']);
    expect(/<g id="mid">/u.test(one)).toBe(true);
  });

  it("each part is well formed and an SVG of its own", () => {
    for (const p of parts) {
      expect(problems(p)).toEqual([]);
      expect(p.trimStart().startsWith("<") && p.trimEnd().endsWith("</svg>")).toBe(true);
      expect(p.match(/<svg\b/gu)).toHaveLength(1);
    }
  });

  it("each part has the same viewBox and namespace as the file", () => {
    const viewBox = /viewBox="([^"]+)"/u.exec(rootOf(svg))?.[1];
    expect(viewBox).toBe("0 0 1600 1200");
    for (const p of parts) {
      expect(/viewBox="([^"]+)"/u.exec(rootOf(p))?.[1]).toBe(viewBox);
      expect(rootOf(p)).toContain('xmlns="http://www.w3.org/2000/svg"');
    }
  });

  it("the root tag of each part carries data-part, the file's own root does not", () => {
    expect(rootOf(svg)).not.toContain("data-part");
    expect(rootOf(one)).toContain('data-part="1/2"');
    expect(rootOf(two)).toContain('data-part="2/2"');
  });

  it("each part has the shared definitions, all 8 gradients, unchanged", () => {
    const defs = defsOf(svg);
    expect(defs.match(/<(?:linear|radial)Gradient\b/gu)).toHaveLength(8);
    for (const p of parts) expect(defsOf(p)).toBe(defs);
  });

  it('every url(#id) and href="#id" of a part resolves inside that part', () => {
    for (const p of parts) {
      const ids = new Set([...p.matchAll(/\sid="([^"]+)"/gu)].map((m) => m[1]));
      const refs = [
        ...[...p.matchAll(/url\(#([^)]+)\)/gu)].map((m) => m[1]),
        ...[...p.matchAll(/href="#([^"]+)"/gu)].map((m) => m[1]),
      ];
      expect(refs.length).toBeGreaterThan(0);
      for (const r of refs) expect(ids.has(r), String(r)).toBe(true);
    }
  });

  it("does not change the input and gives the same parts twice", () => {
    const before = svg.slice();
    expect(splitSvg(svg, CUT)).toEqual(parts);
    expect(svg).toBe(before);
  });
});

describe("splitSvg refuses a cut that is not safe (#93 AC 10)", () => {
  it("a cut that is not found gives the whole text, one part", () => {
    expect(splitSvg(svg, { before: "no_such_id", inside: ["mid"] })).toEqual([svg]);
    expect(splitSvg(svg, { before: "pines_left", inside: ["no_such_group"] })).toEqual([svg]);
  });

  it("a cut inside the lodge (it has a transform) is refused", () => {
    expect(splitSvg(svg, { before: "window_right", inside: ["lodge", "mid"] })).toEqual([svg]);
  });

  it("a cut inside the far trees (they have an opacity) is refused", () => {
    expect(splitSvg(svg, { before: "far_dead_trees", inside: ["far"] })).toEqual([svg]);
  });

  it("a cut whose group list is not the real chain around it is refused", () => {
    expect(splitSvg(svg, { before: "pines_left", inside: [] })).toEqual([svg]);
    expect(splitSvg(svg, { before: "pines_left", inside: ["near"] })).toEqual([svg]);
  });

  it("a small text with a group that has an attribute besides id is not cut inside it", () => {
    const tiny =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs></defs>' +
      '<g id="a" opacity="0.5"><rect id="x"/><rect id="y"/></g></svg>';
    expect(splitSvg(tiny, { before: "y", inside: ["a"] })).toEqual([tiny]);
  });

  it("a small text with a plain group is cut, and both parts hold the definitions", () => {
    const tiny =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs>' +
      '<linearGradient id="g"><stop offset="0"/></linearGradient></defs>' +
      '<g id="a"><rect id="x" fill="url(#g)"/><rect id="y" fill="url(#g)"/></g></svg>';
    const p = splitSvg(tiny, { before: "y", inside: ["a"] });
    expect(p).toHaveLength(2);
    expect(p[0]).toContain('id="x"');
    expect(p[0]).not.toContain('id="y"');
    expect(p[1]).toContain('<g id="a">');
    expect(p[1]).not.toContain('id="x"');
    for (const part of p) expect(part).toContain('<linearGradient id="g">');
  });

  it("a text with no id at the cut and a text that is not an svg give one part", () => {
    expect(splitSvg("not an svg", CUT)).toEqual(["not an svg"]);
    const plain = '<svg viewBox="0 0 1 1"><rect/><rect/></svg>';
    expect(splitSvg(plain, { before: "pines_left", inside: [] })).toEqual([plain]);
  });
});

describe("tools/art/svg-cut.ts (#93, used by the tests and by #120)", () => {
  it("countElements counts start tags without the root and the defs", () => {
    const tiny = '<svg viewBox="0 0 1 1"><defs><g id="d"/></defs><g><rect/><rect/></g></svg>';
    expect(countElements(tiny)).toBe(3);
  });

  it("cutPlaces lists the chosen cut with its share, and only places that are safe", () => {
    const places = cutPlaces(svg);
    const mine = cutPlaces(withoutHope(svg)).find((p) => p.before === "pines_left");
    expect(mine?.inside).toEqual(["mid"]);
    // The share is 153 of 276 without the hope details, as a fraction or as a percent.
    const s = mine?.share ?? 0;
    expect(Math.abs(s - 0.5543) < 0.001 || Math.abs(s - 55.43) < 0.1).toBe(true);
    for (const p of places) {
      expect(p.inside).not.toContain("lodge");
      expect(p.inside).not.toContain("far");
      expect(splitSvg(svg, { before: p.before, inside: p.inside })).toHaveLength(2);
    }
  });
});

describe("the split module stays pure (#93, architecture rule)", () => {
  it("src/game/svg-parts.ts imports nothing from Pixi and uses no DOM or timer", () => {
    const code = readFileSync("src/game/svg-parts.ts", "utf8").replace(
      /\/\*[\s\S]*?\*\/|\/\/.*/gu,
      "",
    );
    expect(code).not.toMatch(/from "pixi\.js"|from "\.\.\/render/u);
    expect(code).not.toMatch(/\b(?:document|window|DOMParser|setTimeout|fetch)\b/u);
  });
});
