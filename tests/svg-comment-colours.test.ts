import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blankComments, checkLooks, extractHexes } from "../tools/art/lib";
import { CHARACTER_SET } from "../tools/art/palette";

// #126: issue numbers in XML comments are not colours.

const OLD = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;
const oldHexes = (s: string): string[] => {
  const out = new Set<string>();
  for (const m of s.matchAll(OLD)) {
    let h = m[1] ?? "";
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    out.add("#" + h.toUpperCase());
  }
  return [...out].sort();
};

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

describe("checkLooks", () => {
  it("does not flag an issue number in a comment", () => {
    const svg = '<svg><!-- Don\'t Give Up, issue #114. --><path fill="#2E2347"/></svg>';
    const msgs = JSON.stringify(checkLooks(svg, CHARACTER_SET).problems);
    expect(msgs).not.toContain("#114");
  });
});

describe("existing art gives the same results", () => {
  const dirs = ["src/assets/characters", "src/assets/scenes"];
  for (const d of dirs) {
    for (const name of readdirSync(d).filter((n) => n.endsWith(".svg"))) {
      it(d + "/" + name, () => {
        const svg = readFileSync(d + "/" + name, "utf8");
        const stripped = svg.replace(/<!--[\s\S]*?-->/g, "");
        expect(extractHexes(svg)).toEqual(oldHexes(stripped));
        expect(checkLooks(svg, CHARACTER_SET).problems).toEqual(
          checkLooks(blankComments(svg), CHARACTER_SET).problems,
        );
      });
    }
  }
});
