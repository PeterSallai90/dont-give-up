import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readInkFiles, stripComments } from "../tools/ink-source";

// Issue #81: the real hole in the lodge wall is cued in the lodge knot (two plain lines) and
// recorded in the docs. Source and docs checks only; the walk checks (once per path, order, tags,
// no hole line after a patch) are in story-phase0-walk.test.ts and the picture checks in
// scene-art.test.ts.

const root = (p: string): string => fileURLToPath(new URL("../" + p, import.meta.url));
const text = (p: string): string => readFileSync(root(p), "utf8");
const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();
const LANGS = ["en", "hu"] as const;
type Lang = (typeof LANGS)[number];

const LINES: Record<Lang, { inventory: string; cue: string; dani: string; map: string }> = {
  en: {
    inventory:
      "Inside there is dust, a cold stove, a hole in the wall, a woodbox and a bench chest.",
    cue: "Grey light seeps through the hole, and cold air pours in with it.",
    dani: 'Dani: "The lodge has a second window!"',
    map: "An old map hangs on the wall",
  },
  hu: {
    inventory: "Bent por, hideg kályha, egy lyuk a falon, egy fásláda és egy padláda.",
    cue: "A lyukon szürke fény szűrődik be, és ömlik be rajta a hideg.",
    dani: "Dani: „Itt egy második ablak is van!”",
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
  it("say no roof, ceiling, frost, snow, sunbeam or state word for the hole", () => {
    const re =
      lang === "en"
        ? /roof|ceiling|frost|snow|sunbeam|\b(open|fixed)\b/i
        : /tető|plafon|mennyezet|dér|hó|napsugár|nyitott|megjavít/i;
    expect(w.cue).not.toMatch(re);
  });
  it("name the hole in the wall in the inventory line, not in the roof", () => {
    expect(w.inventory).not.toMatch(lang === "en" ? /roof/i : /tető/i);
  });
  it("carry no pressure word (AC 11)", () => {
    const re =
      lang === "en" ? /hurry|quick|too late|freeze|must/i : /siess|gyorsan|késő|megfagy|muszáj/i;
    for (const l of [w.cue, w.dani]) expect(l).not.toMatch(re);
  });
});

describe.each(LANGS)("AC 15: the patch stitch no longer climbs onto the roof (%s)", (lang) => {
  const hook = lang === "en" ? "pulls the bench chest under the hole" : "a lyuk alá húzza";
  const gone = lang === "en" ? "onto the roof" : "a tetőre";
  it("has the bench chest line, with the minigame tag on that same line", () => {
    const ls = source(lang).filter((l) => l.includes(hook));
    expect(ls).toHaveLength(1);
    expect(ls[0]).toContain("# minigame: patch");
  });
  it("has the exact final line", () => {
    const want =
      lang === "en"
        ? "She pulls the bench chest under the hole and climbs up."
        : "A padládát a lyuk alá húzza, és felmászik rá.";
    expect(source(lang).some((l) => l.includes(want))).toBe(true);
  });
  it("says " + JSON.stringify(gone) + " nowhere in the story files", () => {
    expect(source(lang).filter((l) => l.includes(gone))).toEqual([]);
  });
});

describe("AC 10: the story bible names the hole in the wall and the patch pictures", () => {
  const bible = text("docs/narrative/story-bible.md");
  const rows = bible.split("\n");
  const row = (re: RegExp): string => rows.find((l) => re.test(l)) ?? "";
  const section2 = (): string => {
    const at = bible.indexOf("### 2. The lodge");
    expect(at).toBeGreaterThanOrEqual(0);
    const rest = bible.slice(at + 5);
    const next = rest.search(/\n### /);
    return collapse(next < 0 ? rest : rest.slice(0, next));
  };
  const lodgeRow = (): string => row(/^\|\s*`lodge`\s*\|\s*2\s*\|/);
  const cabinRow = (): string => row(/^\|\s*`cabin`\s*\|/);

  it("Phase 0 section 2 has the grey light through the hole", () => {
    expect(section2()).toContain("Grey light seeps through the hole");
  });
  it("the lodge row of the Ink knot map has grey light in the wall and writes nothing", () => {
    expect(lodgeRow(), "knot map row").not.toBe("");
    expect(lodgeRow()).toContain("grey light and cold air through the hole in the wall");
    expect(lodgeRow()).toContain("writes nothing");
  });
  it("the cabin row of the places table names wall_hole and the patch groups, no roof", () => {
    expect(cabinRow(), "places row").not.toBe("");
    expect(cabinRow()).toContain("wall_hole");
    expect(cabinRow()).toContain("detail_patch_poor");
    expect(cabinRow().toLowerCase()).not.toContain("roof");
  });
  it("the mg_patch row of the variables table says the cabin picture reads it", () => {
    const r = row(/^\|\s*`mg_patch`\s*\|\s*string/);
    expect(r, "variables row").not.toBe("");
    expect(collapse(r)).toContain("the cabin picture (the patch detail groups");
  });
  it("no frost or roof hole is left in section 2, the lodge row or the cabin row", () => {
    for (const t of [section2(), lodgeRow(), cabinRow()]) {
      expect(t.toLowerCase()).not.toContain("frost");
      expect(t.toLowerCase()).not.toContain("roof hole");
    }
  });
  it("section 3 says only the stove and patch tasks give a band", () => {
    expect(collapse(bible)).toContain("(only the stove and patch tasks give a band)");
    expect(collapse(bible)).not.toContain("(only the stove and roof tasks give a band)");
  });
  it("has a changelog entry dated 2026-12-09 for the move of the hole to the wall", () => {
    const l = rows.filter((x) => x.includes("2026-12-09"));
    expect(l.some((x) => /wall/i.test(x) && /roof/i.test(x))).toBe(true);
  });
  it("the cabin_loft row is unchanged", () => {
    const loft = row(/^\|\s*`cabin_loft`\s*\|/);
    expect(collapse(loft)).toBe(
      "| `cabin_loft` | The lodge loft | Secret, curious, dust in the light | " +
        "Loft slot (Lili) | M1 |",
    );
  });
});

describe("AC 8: docs/decisions.md D35 is the revised decision", () => {
  const rows = text("docs/decisions.md")
    .split("\n")
    .filter((l) => /^\|\s*D35\s*\|/.test(l));
  it("has exactly one D35 row", () => {
    expect(rows).toHaveLength(1);
  });
  it("names #81, wall_hole, detail_patch_, extends D32, and no roof_cue or roof_hole", () => {
    const r = collapse(rows[0] ?? "");
    expect(r).toContain("#81");
    expect(r).toContain("wall_hole");
    expect(r).toContain("detail_patch_");
    expect(r).toContain("extends D32");
    expect(r).not.toContain("roof_cue");
    expect(r).not.toContain("roof_hole");
  });
});
