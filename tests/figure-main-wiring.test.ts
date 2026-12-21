import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rel } from "./helpers/intro-api";

// #108 technical plan sections 3 and 4: what src/main.ts joins. The behaviour is tested through
// the rigs (tests/figure-opening-handover.test.ts and others); main.ts itself needs a browser, so
// this only pins that each connection exists.

const main = (): string => readFileSync(rel("src/main.ts"), "utf8");

describe("main.ts joins the pieces of #108", () => {
  it("holds the figures while picture 5 is up and releases them when it is gone", () => {
    expect(main()).toMatch(/holdFigures\(true\)/u);
    expect(main()).toMatch(/holdFigures\(false\)/u);
    expect(main()).toMatch(/onGone/u);
  });

  it("tells the view a restored cast is coming before the story view attaches", () => {
    const src = main();
    const at = src.search(/\.restored\(\)/u);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(src.search(/storyView\.attach\(/u));
  });

  it("reports the drawn figures to the label", () => {
    expect(main()).toMatch(/onShown/u);
    expect(main()).toMatch(/castAltKey/u);
    expect(main()).toMatch(/setCastAlt/u);
  });
});
