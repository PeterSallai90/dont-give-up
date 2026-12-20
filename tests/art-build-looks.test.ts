import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildLooks, LOOKS_BY_CHARACTER, type CharacterLooks } from "../tools/art/character-looks";
import { buildPose } from "../tools/art/poses/pose-file";
import { LILI_READING } from "../tools/art/poses/lili_reading";

// #112: buildLooks keeps shared shapes where they stand (before or after the look groups), and
// the committed character files are what their own specs build.

const read = (id: string): string => readFileSync(`src/assets/characters/${id}.svg`, "utf8");

describe("buildLooks on the committed character files", () => {
  for (const id of ["mira", "lili", "dani"]) {
    it(`rebuilding ${id} from its own spec returns the same file`, () => {
      const spec = LOOKS_BY_CHARACTER[id] as CharacterLooks;
      expect(buildLooks(read(id), spec)).toBe(read(id));
    });
  }
  it("rebuilding lili_reading from its own spec returns the same file", () => {
    expect(buildPose(read("lili_reading"), LILI_READING)).toBe(read("lili_reading"));
  });
});

describe("buildLooks keeps shared shapes in their place", () => {
  const SVG = [
    '<svg viewBox="0 0 1600 1200">',
    '  <g id="arm">',
    '    <path id="under_shape" d="M1 1 L2 2" fill="#111111"/>',
    '    <g id="look_worn_arm">',
    '      <path d="M5 5 L6 6" fill="#222222"/>',
    "    </g>",
    '    <g id="look_gaunt_arm" display="none">',
    '      <path d="M5 5 L6 6" fill="#222222"/>',
    "    </g>",
    '    <g id="look_mended_arm" display="none">',
    '      <path d="M5 5 L6 6" fill="#222222"/>',
    "    </g>",
    '    <path id="over_shape" d="M3 3 L4 4" fill="#333333"/>',
    "  </g>",
    "</svg>",
    "",
  ].join("\n");
  const SPEC: CharacterLooks = { parts: ["arm"], edits: { gaunt: {}, mended: {} } };

  it("a shared shape before the look groups stays before them, one after stays after", () => {
    const out = buildLooks(SVG, SPEC);
    const at = (s: string): number => out.indexOf(s);
    expect(at('id="under_shape"')).toBeGreaterThan(-1);
    expect(at('id="under_shape"')).toBeLessThan(at('id="look_worn_arm"'));
    expect(at('id="over_shape"')).toBeGreaterThan(at('id="look_mended_arm"'));
    expect(out.split('id="under_shape"').length).toBe(2);
    expect(out.split('id="over_shape"').length).toBe(2);
  });
  it("a second build gives the same text", () => {
    const once = buildLooks(SVG, SPEC);
    expect(buildLooks(once, SPEC)).toBe(once);
  });
});
