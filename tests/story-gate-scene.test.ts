import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// #18 AC 21: the walk down the valley shows wood_path; manor_gate stays on the dusk line.

function gate(lang: "en" | "hu"): string[] {
  const src = readFileSync(
    fileURLToPath(new URL(`../story/${lang}/main.ink`, import.meta.url)),
    "utf8",
  );
  const lines = src.split("\n");
  const start = lines.findIndex((l) => /^===\s*gate\s*===/u.test(l));
  expect(start, "knot gate").toBeGreaterThanOrEqual(0);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^===/u.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).filter((l) => l.trim() !== "");
}
const idx = (ls: string[], tag: string): number => ls.findIndex((l) => l.includes(tag));

describe("AC 21: the gate knot", () => {
  for (const lang of ["en", "hu"] as const) {
    it(
      `the first content line of gate carries # scene: ` + `wood_path, then its cast tag (${lang})`,
      () => {
        // #106: the scene tag is followed by the cast tag, which ends the line.
        expect(gate(lang)[0]).toMatch(/#\s*scene:\s*wood_path\s+#\s*cast:[^#]*$/u);
      },
    );
    it(`manor_gate is still on the dusk line, after the walk lines (${lang})`, () => {
      const ls = gate(lang);
      expect(idx(ls, "scene: manor_gate")).toBe(3);
      expect(ls.filter((l) => l.includes("scene: wood_path"))).toHaveLength(1);
    });
  }
  it("the tags are at the same position in both languages", () => {
    const en = gate("en");
    const hu = gate("hu");
    expect(idx(hu, "scene: wood_path")).toBe(idx(en, "scene: wood_path"));
    expect(idx(hu, "scene: manor_gate")).toBe(idx(en, "scene: manor_gate"));
  });
});
