import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// #54 AC 3 g: the settings option row fits at 200% zoom (about 180 px wide).
const css = readFileSync("src/ui/ui.css", "utf8");

describe("#54 AC 3 g option row at 200% zoom", () => {
  it("the group grid track is min(8rem, 100%) so it never overflows a narrow panel", () => {
    const m = /\.option-row__group\s*\{[^}]*\}/.exec(css);
    expect(m?.[0]).toContain("minmax(min(8rem, 100%), 1fr)");
  });
  it("a max-width: 260px media block exists", () => {
    expect(css).toMatch(/@media \(max-width: 260px\)/);
  });
  it("option buttons have min-width 0 so they can shrink", () => {
    const m = /\.option-row__option\s*\{[^}]*\}/.exec(css);
    expect(m?.[0]).toMatch(/min-width:\s*0/);
  });
});
