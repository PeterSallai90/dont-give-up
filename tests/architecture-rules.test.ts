import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NEW_LOGIC = [
  "src/game/storage-gate.ts",
  "src/game/mode-source.ts",
  "src/game/boot.ts",
  "src/game/settings-menu.ts",
  "src/i18n/document.ts",
  "src/game/story-view.ts",
  "src/game/tutorial-hint.ts",
];

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/(^|[^:])\/\/.*$/gmu, "$1");
}

function logicFiles(): string[] {
  return ["src/game", "src/i18n"].flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => join(dir, f).replace(/\\/gu, "/")),
  );
}

describe("AC 20: logic stays out of the rendering layer", () => {
  it("the new logic modules exist", () => {
    for (const f of NEW_LOGIC) expect(existsSync(f), f).toBe(true);
  });

  it("src/game and src/i18n import neither pixi.js nor src/ui", () => {
    for (const f of logicFiles()) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/from\s+["']pixi\.js["']/u);
      expect(code, f).not.toMatch(/from\s+["'](?:\.\.?\/)+ui(?:\/[^"']*)?["']/u);
      expect(code, f).not.toMatch(/import\(\s*["']pixi\.js["']\s*\)/u);
    }
  });

  it("src/game and src/i18n use no document or window global", () => {
    for (const f of logicFiles()) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/\b(?:document|window|localStorage)\s*[.[]/u);
      expect(code, f).not.toMatch(/\btypeof\s+(?:document|window)\b/u);
    }
  });
});

describe("#18: the scene layer keeps Pixi out of the logic layer", () => {
  it("src/game and src/i18n import nothing from src/render", () => {
    for (const f of logicFiles()) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/from\s+["'](?:\.\.?\/)+render(?:\/[^"']*)?["']/u);
    }
  });

  it("the pure scene modules exist in src/game and the Pixi layer in src/render", () => {
    for (const f of [
      "src/game/scene-art.ts",
      "src/game/scene-fit.ts",
      "src/game/scene-display.ts",
      "src/game/scene-tag.ts",
      "src/render/scene-layer.ts",
      "src/render/scene-files.ts",
    ]) {
      expect(existsSync(f), f).toBe(true);
    }
  });

  it("the scene modules use no timer (the fade runs on the Pixi ticker)", () => {
    for (const f of [
      "src/game/scene-art.ts",
      "src/game/scene-display.ts",
      "src/render/scene-layer.ts",
    ]) {
      if (!existsSync(f)) continue;
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/\b(?:setTimeout|setInterval)\b/u);
    }
  });

  it("the scene files are imported as urls, never as raw text", () => {
    const f = "src/render/scene-files.ts";
    expect(existsSync(f), f).toBe(true);
    const code = stripComments(readFileSync(f, "utf8"));
    expect(code).toMatch(/\?url/u);
    expect(code).not.toMatch(/\?raw/u);
  });
});

describe("#47 AC 2 and AC 16: the story screen is plain text, key-safe and timer-free", () => {
  const view = "src/ui/story-screen.ts";
  const logic = "src/game/story-view.ts";
  const card = "src/ui/tutorial-card.ts";
  const hint = "src/game/tutorial-hint.ts";

  it("src/ui/story-screen.ts exists", () => {
    expect(existsSync(view)).toBe(true);
  });

  it("sets no HTML: no innerHTML, outerHTML or insertAdjacentHTML (view and tutorial card)", () => {
    expect(existsSync(card), card).toBe(true);
    for (const f of [view, card]) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/u);
    }
  });

  it("has no global key handler on window or document (view and tutorial card)", () => {
    for (const f of [view, card]) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/\b(?:window|document)\s*\.\s*addEventListener\s*\(\s*["'`]key/u);
      expect(code, f).not.toMatch(/\bon(?:keydown|keyup|keypress)\s*=/u);
    }
  });

  it("uses no setTimeout or setInterval in the view or the view-model (nothing on a timer)", () => {
    for (const f of [view, logic, card, hint]) {
      const code = stripComments(readFileSync(f, "utf8"));
      expect(code, f).not.toMatch(/\b(?:setTimeout|setInterval|requestAnimationFrame)\b/u);
    }
  });
});

describe("#74: the character look module is pure logic", () => {
  const f = "src/game/character-look.ts";

  it("exists in src/game", () => {
    expect(existsSync(f), f).toBe(true);
  });

  it("imports no pixi.js, src/ui, src/render, src/story or inkjs and uses no DOM global", () => {
    const code = stripComments(readFileSync(f, "utf8"));
    expect(code).not.toMatch(/from\s+["']pixi\.js["']/u);
    expect(code).not.toMatch(/from\s+["']inkjs[^"']*["']/u);
    expect(code).not.toMatch(/from\s+["'](?:\.\.?\/)+(?:ui|render|story)(?:\/[^"']*)?["']/u);
    expect(code).not.toMatch(/\b(?:document|window|localStorage)\s*[.[]/u);
  });
});
