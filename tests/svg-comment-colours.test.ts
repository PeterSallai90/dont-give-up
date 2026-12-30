import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blankComments, checkLooks, extractHexes } from "../tools/art/lib";
import { CHARACTER_SET } from "../tools/art/palette";
import { withoutFire } from "./helpers/fire";
import { withoutHope } from "./helpers/hope-details";

// #126: issue numbers in XML comments are not colours.

describe("blankComments", () => {
  it("keeps length and newlines", () => {
    const s = 'a<!-- x #114\n y -->b<path fill="#112233"/>';
    const b = blankComments(s);
    expect(b.length).toBe(s.length);
    expect(b.indexOf("#112233")).toBe(s.indexOf("#112233"));
    expect(b.split("\n").length).toBe(s.split("\n").length);
    expect(b).not.toContain("#114");
  });
});

describe("extractHexes", () => {
  it("skips colour-like numbers in comments", () => {
    const svg = '<svg><!-- issue #114 and #abc --><path fill="#2e2347"/></svg>';
    expect(extractHexes(svg)).toEqual(["#2E2347"]);
  });
});

const BASE = '<svg><path fill="#2E2347"/></svg>';
const withComment = (c: string): string => BASE.replace("<path", "<!-- " + c + " --><path");

describe("checkLooks", () => {
  it("gives no palette finding for colour-like numbers in comments", () => {
    for (const c of ["issue #109", "#114233", "Don't Give Up, issue #114. #abc"]) {
      expect(checkLooks(withComment(c), CHARACTER_SET).problems, c).toEqual([]);
    }
  });

  it("reports a wrong colour after a comment as without it, with the look id", () => {
    const variant = (c: string): string =>
      '<svg><g id="hair"><g id="look_worn_hair">' + c + '<path fill="#123456"/></g></g></svg>';
    const plain = checkLooks(variant(""), CHARACTER_SET).problems;
    const commented = checkLooks(variant("<!-- issue #114 -->"), CHARACTER_SET).problems;
    expect(plain.some((p) => p.includes("#123456 in look_worn_hair"))).toBe(true);
    expect(commented).toEqual(plain);
  });
});

type Baseline = Record<string, { hexes: string[]; problems: string[] }>;
const BASELINE = JSON.parse(
  readFileSync("tests/fixtures/art-comment-baseline.json", "utf8"),
) as Baseline;

describe("existing art gives the results recorded before the fix (develop)", () => {
  for (const [path, expected] of Object.entries(BASELINE)) {
    it(path, () => {
      // #75: the baseline is the picture outside the hope details; their colours are checked in
      // tests/hope-details.test.ts. #166: the fire groups of the cabin likewise; their colours are
      // held to the details scope in tests/scene-art.test.ts.
      const svg = withoutFire(path, withoutHope(readFileSync(path, "utf8")));
      expect(extractHexes(svg)).toEqual(expected.hexes);
      expect(checkLooks(svg, CHARACTER_SET).problems).toEqual(expected.problems);
    });
  }
});
