import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readInkFiles, stripComments } from "../tools/ink-source";

// Issue #81: the roof hole is cued in the lodge knot (two plain lines) and recorded in the docs.
// Source and docs checks only; the walk checks (once per path, order, tags) are in
// story-phase0-walk.test.ts and the picture checks in scene-art.test.ts.

const root = (p: string): string => fileURLToPath(new URL("../" + p, import.meta.url));
const text = (p: string): string => readFileSync(root(p), "utf8");
const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();
const LANGS = ["en", "hu"] as const;
type Lang = (typeof LANGS)[number];

const LINES: Record<Lang, { inventory: string; cue: string; dani: string; map: string }> = {
  en: {
    inventory: "Inside there is dust, a cold stove, a hole in the roof",
    cue: "Cold air sinks through the hole in the roof, and frost feathers the boards around it.",
    dani: 'Dani: "The lodge has a window in the ceiling!"',
    map: "An old map hangs on the wall",
  },
  hu: {
    inventory: "Bent por, hideg kályha, egy lyuk a tetőn",
    cue: "A tetőlyukon át hideg levegő ereszkedik le, a lyuk körül dér ül a deszkákon.",
    dani: "Dani: „Itt még a plafonon is van ablak!”",
    map: "A falon régi térkép lóg",
  },
};

const source = (lang: Lang): string[] =>
  stripComments(
    readInkFiles(lang)
      .map((f) => f.text)
      .join("\n"),
  ).split("\n");

function lodgeKnot(lang: Lang): string[] {
  const ls = source(lang);
  const start = ls.findIndex((l) => l.trim() === "=== lodge ===");
  expect(start, "lodge knot").toBeGreaterThanOrEqual(0);
  const end = ls.findIndex((l, i) => i > start && /^==/.test(l.trim()));
  return ls.slice(start + 1, end < 0 ? undefined : end).map((l) => l.trim());
}

describe.each(LANGS)("AC 1 and 2: the cue lines in the lodge knot (%s)", (lang) => {
  const w = LINES[lang];
  it("sit between the inventory line and the map line, word for word, in order", () => {
    const k = lodgeKnot(lang);
    const i = k.findIndex((l) => l.startsWith(w.inventory));
    expect(i, "inventory line").toBeGreaterThanOrEqual(0);
    expect(k[i + 1]).toBe(w.cue);
    expect(k[i + 2]).toBe(w.dani);
    expect(k[i + 3] ?? "").toContain(w.map);
  });
  it("are plain lines: no tilde, braces, tag, glue or choice marker", () => {
    for (const l of [w.cue, w.dani]) {
      expect(l, l).not.toMatch(/[~{}#]|<>|^[*+-]/);
    }
  });
  it("appear once in the story source and only in the lodge knot", () => {
    const all = source(lang).filter((l) => l.trim() === w.cue || l.trim() === w.dani);
    expect(all).toHaveLength(2);
  });
  it("carry no pressure word (AC 10)", () => {
    const re =
      lang === "en" ? /hurry|quick|too late|freeze|must/i : /siess|gyorsan|késő|megfagy|muszáj/i;
    for (const l of [w.cue, w.dani]) expect(l).not.toMatch(re);
  });
});

describe.each(LANGS)("AC 6: no line from patch_band on says the cue is gone (%s)", (lang) => {
  const GONE = new RegExp(
    (lang === "en"
      ? [
          "\\b(frost|draught|draft|cold air)\\b[^.!?]*",
          "\\b(gone|melts?|melted|no longer|stops?|disappears?)\\b",
          "|\\bno (more )?(frost|draught|draft)\\b",
        ]
      : [
          "(dér|huzat|hideg levegő)[^.!?]*(eltűn|elolvad|megszűn|elmúl|nincs)",
          "|nincs (több )?(dér|huzat)",
        ]
    ).join(""),
    "i",
  );
  const sample =
    lang === "en" ? "The frost is gone from the boards." : "A dér eltűnt a deszkákról.";
  it("the check catches a sample line", () => {
    expect(sample).toMatch(GONE);
  });
  it("no line matches", () => {
    const ls = source(lang);
    const from = ls.findIndex((l) => /^=\s*patch_band\b/.test(l.trim()));
    expect(from, "patch_band").toBeGreaterThanOrEqual(0);
    expect(ls.slice(from).filter((l) => GONE.test(l))).toEqual([]);
  });
});

describe("AC 9: the story bible names the roof cue", () => {
  const bible = text("docs/narrative/story-bible.md");
  const rows = bible.split("\n");
  it("Phase 0 section 2 (The lodge) says the frost feathers the boards around the hole", () => {
    const at = bible.indexOf("### 2. The lodge");
    expect(at).toBeGreaterThanOrEqual(0);
    const rest = bible.slice(at + 5);
    const next = rest.search(/\n### /);
    const section = collapse(next < 0 ? rest : rest.slice(0, next));
    expect(section).toContain("frost feathers the boards around it");
  });
  it("the lodge row of the Ink knot map names the roof cue and writes nothing", () => {
    const row = rows.find((l) => /^\|\s*`lodge`\s*\|\s*2\s*\|/.test(l));
    expect(row, "knot map row").toBeTruthy();
    expect(row).toContain("roof cue");
    expect(row).toContain("writes nothing");
  });
  it("the cabin row of the places table names the frost-rimmed gap", () => {
    const row = rows.find((l) => /^\|\s*`cabin`\s*\|/.test(l));
    expect(row, "places row").toBeTruthy();
    expect(row).toContain("frost-rimmed gap in the ceiling boards");
  });
  it("the cabin_loft row is unchanged", () => {
    const row = rows.find((l) => /^\|\s*`cabin_loft`\s*\|/.test(l));
    expect(collapse(row ?? "")).toBe(
      "| `cabin_loft` | The lodge loft | Secret, curious, dust in the light | " +
        "Loft slot (Lili) | M1 |",
    );
  });
});

describe("AC 7: docs/decisions.md records the roof cue decision", () => {
  it("has a decision row whose source cell names #81", () => {
    const rows = text("docs/decisions.md")
      .split("\n")
      .filter((l) => /^\|\s*D\d+\s*\|/.test(l));
    const hit = rows.filter((l) => {
      const cells = l.split("|").map((c) => c.trim());
      return /#81\b/.test(cells[cells.length - 2] ?? "");
    });
    expect(hit.length).toBeGreaterThanOrEqual(1);
  });
});
