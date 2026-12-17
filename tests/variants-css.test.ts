import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCss } from "./helpers/css";

// #132 plan decision 6: the variant rules are active only on sideways phones, only through
// attributes on the root, and never on the intro box. Without the attributes the box is today's.
const root = resolve(__dirname, "..");
const file = resolve(root, "src/dev/variants.css");
const src = existsSync(file) ? readFileSync(file, "utf8") : "";
const rules = parseCss(src);
const ATTR = /^(?::root|html)?\[data-(box|button|bg|choices)(=|\])/u;

describe("#132: variants.css", () => {
  it("exists and has rules", () => {
    expect(existsSync(file)).toBe(true);
    expect(rules.length).toBeGreaterThan(3);
  });
  it("every rule is inside the sideways-phone media query, none outside", () => {
    for (const r of rules) {
      expect(r.media, r.selectors.join(", ")).not.toBeNull();
      expect(r.media).toMatch(/orientation:\s*landscape/u);
      expect(r.media).toMatch(/max-height:\s*480px/u);
    }
  });
  it("every selector starts with an attribute on the root", () => {
    for (const r of rules) for (const s of r.selectors) expect(s, s).toMatch(ATTR);
  });
  it("every selector stays out of the intro box and the other screens", () => {
    for (const r of rules)
      for (const s of r.selectors) expect(s, s).toContain(".story-screen:not([data-intro])");
  });
  it("each of the four switches has a rule for its non-default value", () => {
    const all = rules.flatMap((r) => r.selectors).join("\n");
    expect(all).toMatch(/\[data-box=["']?low["']?\]/u);
    expect(all).toMatch(/\[data-button=["']?beside["']?\]/u);
    expect(all).toMatch(/\[data-choices=["']?side["']?\]/u);
    for (const bg of [90, 80, 75, 70, 50])
      expect(all, "bg " + bg).toMatch(new RegExp("\\[data-bg=[\"']?" + bg + "[\"']?\\]", "u"));
  });
  it("a background rule mixes the box colour at the percent in its attribute", () => {
    for (const bg of [90, 80, 75, 70, 50]) {
      const hit = rules.filter((r) =>
        r.selectors.some((s) => new RegExp("\\[data-bg=[\"']?" + bg + "[\"']?\\]", "u").test(s)),
      );
      expect(hit.length, "bg " + bg).toBeGreaterThan(0);
      const text = hit.flatMap((r) => r.entries.map((e) => e.join(":"))).join(";");
      expect(text, "bg " + bg).toMatch(new RegExp("\\b" + bg + "%"));
    }
  });
  it("a background rule at 100 % does not exist (solid is the default)", () => {
    const all = rules.flatMap((r) => r.selectors).join("\n");
    expect(all).not.toMatch(/\[data-bg=["']?100["']?\]/u);
  });
  it("no backdrop-filter (cost on weak phones)", () => {
    expect(src).not.toContain("backdrop-filter");
  });
  it("the game's own css does not know the variant attributes", () => {
    for (const f of ["src/ui/theme.css", "src/ui/ui.css"]) {
      const text = readFileSync(resolve(root, f), "utf8");
      expect(text, f).not.toMatch(/data-(box|button|bg|choices)\b/u);
    }
  });
});
