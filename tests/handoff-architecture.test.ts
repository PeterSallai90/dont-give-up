import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const code = (f: string): string =>
  readFileSync(f, "utf8")
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/^\s*\/\/.*$/gmu, "");

describe("#61: architecture rules for the hand-off", () => {
  it("minigame-handoff.ts is logic: no DOM global, no Pixi, no timer", () => {
    const c = code("src/game/minigame-handoff.ts");
    expect(c).not.toMatch(/\b(?:document|window|localStorage)\b/u);
    expect(c).not.toMatch(/from\s+["']pixi\.js["']/u);
    expect(c).not.toMatch(/\b(?:setTimeout|setInterval)\b/u);
  });
  it("minigame-host.ts: no timer, no innerHTML", () => {
    const c = code("src/ui/minigame-host.ts");
    expect(c).not.toMatch(/\b(?:setTimeout|setInterval)\b/u);
    expect(c).not.toMatch(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/u);
  });
  it("src/dev/devband.ts sets no HTML", () => {
    expect(code("src/dev/devband.ts")).not.toMatch(
      /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/u,
    );
  });
  it("src/main.ts has no devband literal", () => {
    expect(code("src/main.ts")).not.toMatch(/devband/iu);
  });
});
