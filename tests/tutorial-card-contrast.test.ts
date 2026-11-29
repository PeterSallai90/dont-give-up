import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Issue #17 AC 9: the card text meets WCAG AA (4.5:1) with the theme tokens, no new colour.
const css = readFileSync("src/ui/theme.css", "utf8");

function lum(hex: string): number {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number);
}

function rules(src: string): { selectors: string[]; body: string }[] {
  const out: { selectors: string[]; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/gu;
  for (const m of src.replace(/\/\*[\s\S]*?\*\//gu, "").matchAll(re))
    out.push({ selectors: (m[1] as string).split(",").map((s) => s.trim()), body: m[2] as string });
  return out;
}

describe("#17 AC 9: card colours", () => {
  it("--ui-surface and --ui-text resolve to --pal-shadow and --pal-paper, ratio at least 4.5", () => {
    expect(css).toMatch(/--ui-surface:\s*var\(--pal-shadow\)/u);
    expect(css).toMatch(/--ui-text:\s*var\(--pal-paper\)/u);
    const hex = (name: string): string =>
      new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`, "u").exec(css)?.[1] ?? "#000000";
    const a = lum(hex("pal-paper"));
    const b = lum(hex("pal-shadow"));
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("the .tutorial-card rule uses var(--ui-surface) and var(--ui-text) only", () => {
    const body = rules(css)
      .filter((r) => r.selectors.includes(".tutorial-card"))
      .map((r) => r.body)
      .join("\n");
    expect(body).toMatch(/background:\s*var\(--ui-surface\)/u);
    expect(body).toMatch(/(?:^|[;\s])color:\s*var\(--ui-text\)/u);
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/u);
  });
});
