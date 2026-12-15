import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parseBible, readBible, tableRows } from "../tools/bible";
import type { InkFile } from "../tools/ink-source";
import { readInkFiles } from "../tools/ink-source";
import { checkStory } from "../tools/story-check";
import { mod } from "./helpers/intro-api";

// #106 AC 3: the story check rules for the cast tag (tools/story-cast-check.ts). Every rule has a
// failing fixture that must name the line; the valid forms and the real story pass.
// API: checkCastTags(lang, files): string[] and checkCastParity(en, other): string[], where
// en and other are { lang, files } as for checkTagParity. A message reads
// "[en] story/en/main.ink:<line>: ...".

interface Api {
  checkCastTags(lang: string, files: InkFile[]): string[];
  checkCastParity(
    en: { lang: string; files: InkFile[] },
    other: { lang: string; files: InkFile[] },
  ): string[];
}
const api = (): Promise<Api> =>
  mod<Api>("tools/story-cast-check.ts", ["checkCastTags", "checkCastParity"]);

const file = (text: string, path = "story/en/main.ink"): InkFile => ({ path, text });
const P = ' {dog == "ours": dog}';
const S = ' {dog == "ours": dog_sleep}';

/** A fixture: line 1 is a knot header, line 2 a valid tagged line, line 3 the line under test. */
const fixture = (bad: string): string =>
  ["=== start ===", "Fine. # cast: mira lili dani", bad, "-> END", ""].join("\n");

async function problemsOf(bad: string, lang = "en"): Promise<string[]> {
  const { checkCastTags } = await api();
  return checkCastTags(lang, [file(fixture(bad), `story/${lang}/main.ink`)]);
}

describe("AC 3: valid cast tags pass", () => {
  const valid: [string, string][] = [
    ["a plain trio", "Text. # cast: mira lili dani"],
    ["after scene and pov", "Text. # scene: cabin # pov: mira # cast: mira lili dani"],
    ["a pose with a standing figure", "Text. # cast: mira lili_tag dani"],
    ["a family pose", "Text. # cast: family_huddle"],
    ["a family pose with Patch", "Text. # cast: family_walk dog"],
    ["the sitting Patch entry", `Text. # cast: mira lili dani${P}`],
    ["the sleeping Patch entry", `Text. # cast: family_huddle${S}`],
    ["an unconditional sleeping Patch", "Text. # cast: family_huddle dog_sleep"],
    ["Mira with her basket", "Text. # scene: wood_clearing # cast: mira_basket"],
    ["Lili alone", "Text. # scene: cabin_loft # pov: lili # cast: lili"],
    ["an indented line in a conditional", "    Text. # scene: wood_path # cast: mira lili dani"],
    ["a line with logic before the tags", "{ x: Text. } More. # cast: mira lili dani"],
    ["the word cast in the text, no tag", "The cast of the play is here. # scene: cabin"],
    ["the word cast in a tag value of another key", "Text. # scene: cast_iron_stove"],
    ["a gather line with a valid cast tag", "- Text. # cast: mira lili dani"],
    ["a nested gather line with a valid cast tag", "- - Text. # cast: mira lili dani"],
    ["a gather with a tag before it", "- (here) Text. # scene: cabin # cast: mira lili dani"],
    ["braces with no tag, then a valid tag", "{ x: A } B # cast: mira"],
    ["text then glue then a valid tag", "Text <> # cast: mira"],
    ["glue before text and a valid tag", "<> Text. # cast: mira"],
  ];
  for (const [name, bad] of valid) {
    it(name, async () => {
      expect(await problemsOf(bad)).toEqual([]);
    });
  }

  it("every id of CAST_FIGURES is accepted alone", async () => {
    const { CAST_FIGURES } = await mod<{ CAST_FIGURES: Record<string, unknown> }>(
      "src/game/cast-tag.ts",
      ["CAST_FIGURES"],
    );
    for (const id of Object.keys(CAST_FIGURES))
      expect(await problemsOf(`Text. # cast: ${id}`), id).toEqual([]);
  });

  it("a cast tag inside a comment is not read", async () => {
    expect(await problemsOf("Text. // # cast: bob")).toEqual([]);
    const { checkCastTags } = await api();
    const text = "=== a ===\n/* Text. # cast: bob\n# cast: mira mira */\nFine.\n";
    expect(checkCastTags("en", [file(text)])).toEqual([]);
  });

  it("a story with no cast tag at all passes", async () => {
    const { checkCastTags } = await api();
    expect(checkCastTags("en", [file("=== a ===\nHello. # scene: cabin\n-> END\n")])).toEqual([]);
  });
});

describe("AC 3: each rule fails, and the message names the line", () => {
  const failing: [string, string][] = [
    // an unknown character id or pose
    ["an unknown character id", "Text. # cast: mira bob"],
    ["an unknown pose", "Text. # cast: mira_dance lili dani"],
    ["a bare family id", "Text. # cast: family"],
    ["the old dog name patch", "Text. # cast: mira lili dani patch"],
    ["an unknown id in the sleeping Patch entry", 'Text. # cast: mira {dog == "ours": cat}'],
    // a character twice in one cast
    ["mira twice", "Text. # cast: mira mira"],
    ["dani twice", "Text. # cast: dani lili dani"],
    ["family_huddle with a standing figure", "Text. # cast: family_huddle mira"],
    ["family_walk with a pose of one", "Text. # cast: family_walk lili_tag"],
    ["family_huddle with family_walk", "Text. # cast: family_huddle family_walk"],
    ["mira and mira_basket", "Text. # cast: mira mira_basket"],
    ["lili and lili_tag", "Text. # cast: lili lili_tag dani"],
    ["lili_reading and lili_tag", "Text. # cast: lili_reading lili_tag"],
    ["dog twice", "Text. # cast: mira dog dog"],
    ["dog and dog_sleep together", "Text. # cast: family_huddle dog dog_sleep"],
    ["dog and the conditional dog (dog is ours)", `Text. # cast: mira lili dani dog${P}`],
    ["dog_sleep and the conditional dog_sleep", `Text. # cast: family_huddle dog_sleep${S}`],
    ["dog and the conditional dog_sleep", `Text. # cast: family_huddle dog${S}`],
    ["dog_sleep and the conditional dog", `Text. # cast: family_huddle dog_sleep${P}`],
    ["the family and the family_walk through the trio", `Text. # cast: mira family_walk${P}`],
    // an entry of any other form
    ["an empty value", "Text. # cast:"],
    ["entries with commas", "Text. # cast: mira, lili, dani"],
    ["a double space between entries", "Text. # cast: mira  lili dani"],
    ["an upper case id", "Text. # cast: Mira lili dani"],
    ["an upper case key", "Text. # Cast: mira lili dani"],
    ["other logic (the wrong value)", 'Text. # cast: mira {dog == "none": dog}'],
    ["other logic (another variable)", "Text. # cast: mira {warmth > 3: dog}"],
    ["two pieces of logic", `Text. # cast: mira${P}${S}`],
    ["the same logic twice", `Text. # cast: mira${P}${P}`],
    ["logic that is not at the end", 'Text. # cast: mira {dog == "ours": dog} lili dani'],
    ["logic first", 'Text. # cast: {dog == "ours": dog} mira'],
    ["logic with no space before the brace", 'Text. # cast: mira{dog == "ours": dog}'],
    ["logic that adds a figure other than Patch", 'Text. # cast: mira {dog == "ours": lili}'],
    ["an else branch", 'Text. # cast: mira {dog == "ours": dog: lili}'],
    ["an unclosed brace", 'Text. # cast: mira {dog == "ours": dog'],
    // a cast tag on a choice or on a line with a minigame tag
    ["a once-only choice", "* Take it. # cast: mira lili dani"],
    ["a sticky choice", "+ Take it. # cast: mira lili dani"],
    ["a choice with a bracket", "* [Take it.] # cast: mira lili dani"],
    // a missing colon: ink delivers "cast mira lili" and the resolver ignores it
    ["a missing colon", "Text. # cast mira lili"],
    ["a bare cast key", "Text. # cast"],
    ["a missing colon after a scene tag", "Text. # scene: cabin # cast mira lili dani"],
    // a tag in braces hidden by a valid one, and a choice after a gather
    ["a tag in braces and a valid tag", "{x: A # cast: mira} B # cast: lili"],
    ["a choice after a gather", "- * Take it. # cast: mira"],
    ["a sticky choice after a gather", "- + Take it. # cast: mira"],
    ["a choice after a nested gather", "- - * Take it. # cast: mira"],
    ["a choice after a labelled gather", "- (here) * Take it. # cast: mira"],
    ["a sticky choice after a labelled nested gather", "- (a) - + Take it. # cast: mira"],
    ["a gather with no text", "- # cast: mira"],
    ["a labelled gather with no text", "- (a) # cast: mira"],
    ["a glue-only line", "<> # cast: mira"],
    ["a gather with a glue-only line", "- <> # cast: mira"],
    ["a minigame line (cast last)", "Text. # minigame: fire # cast: mira lili dani"],
    ["a minigame line (cast first)", "Text. # cast: mira lili dani # minigame: fire"],
    // one per line, last, with a text
    ["two cast tags on a line", "Text. # cast: mira # cast: lili"],
    ["a cast tag followed by scene", "Text. # cast: mira lili dani # scene: cabin"],
    ["a cast tag followed by pov", "Text. # cast: mira lili dani # pov: mira"],
    ["a line with a tag and no text", "# cast: mira lili dani"],
    // a cast tag the tag splitter cannot see
    ["a cast tag inside inline braces", "{ x: Text. # cast: mira }"],
    ["a cast tag inside a conditional text", 'Text { dog == "ours": Patch # cast: dog } more.'],
  ];

  for (const [name, bad] of failing) {
    it(name, async () => {
      const out = await problemsOf(bad);
      expect(out.length, bad).toBeGreaterThan(0);
      for (const p of out) {
        expect(p.startsWith("[en] story/en/main.ink:3:"), p).toBe(true);
      }
    });
  }

  it("names the language and the file of the problem (hu, and a second file)", async () => {
    const { checkCastTags } = await api();
    const out = checkCastTags("hu", [
      file("=== a ===\nSzia. # cast: mira lili dani\n", "story/hu/main.ink"),
      file("=== b ===\nJó.\nRossz. # cast: bob\n", "story/hu/part.ink"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^\[hu\] story\/hu\/part\.ink:3: /);
  });

  it("reports every bad line, each with its own number", async () => {
    const { checkCastTags } = await api();
    const text = [
      "=== a ===",
      "One. # cast: bob",
      "Two. # cast: mira lili dani",
      "Three. # cast: mira mira",
      "",
      "* Four. # cast: mira",
    ].join("\n");
    const out = checkCastTags("en", [file(text)]);
    for (const n of [2, 4, 6])
      expect(
        out.some((p) => p.includes(`main.ink:${n}:`)),
        `line ${n}`,
      ).toBe(true);
    expect(out.some((p) => p.includes("main.ink:3:"))).toBe(false);
  });
});

describe("AC 3: a cast tag that is not identical in EN and HU on the same line", () => {
  const en = (lines: string[]): { lang: string; files: InkFile[] } => ({
    lang: "en",
    files: [file(lines.join("\n"))],
  });
  const hu = (lines: string[]): { lang: string; files: InkFile[] } => ({
    lang: "hu",
    files: [file(lines.join("\n"), "story/hu/main.ink")],
  });
  const EN = [
    "=== a ===",
    "// comment",
    "",
    "One. # cast: mira lili dani",
    "Two.",
    "Three. # scene: cabin # cast: family_huddle",
    "=== b ===",
    `Four. # cast: mira lili dani${P}`,
  ];

  it(
    "passes the same tags, although the raw line " + "numbers differ (comments and blanks)",
    async () => {
      const { checkCastParity } = await api();
      const HU = [
        "=== a ===",
        "// megjegyzés",
        "// még egy",
        "",
        "",
        "Egy. # cast: mira lili dani",
        "Kettő.",
        "Három. # scene: cabin # cast: family_huddle",
        "=== b ===",
        "/* több",
        "sor */",
        `Négy. # cast: mira lili dani${P}`,
      ];
      expect(checkCastParity(en(EN), hu(HU))).toEqual([]);
    },
  );

  it("fails a different entry on the same line and names both lines", async () => {
    const { checkCastParity } = await api();
    const HU = [
      "=== a ===",
      "// megjegyzés",
      "",
      "",
      "Egy. # cast: mira lili",
      "Kettő.",
      "Három. # scene: cabin # cast: family_huddle",
      "=== b ===",
      `Négy. # cast: mira lili dani${P}`,
    ];
    const out = checkCastParity(en(EN), hu(HU));
    expect(out.length).toBeGreaterThan(0);
    expect(out[0]).toContain("main.ink:4");
    expect(out[0]).toContain("main.ink:5");
  });

  it("fails the same entries in another order", async () => {
    const { checkCastParity } = await api();
    const HU = EN.map((l) => l.replace("# cast: mira lili dani", "# cast: lili mira dani"));
    expect(checkCastParity(en(EN), hu(HU)).length).toBeGreaterThan(0);
  });

  it("fails a tag without the colon in one language", async () => {
    const { checkCastParity } = await api();
    const HU = EN.map((l) => l.replace("# cast: mira lili dani", "# cast mira lili dani"));
    expect(checkCastParity(en(EN), hu(HU)).length).toBeGreaterThan(0);
  });

  it("fails a missing conditional Patch entry", async () => {
    const { checkCastParity } = await api();
    const HU = EN.map((l) => l.replace(P, ""));
    const out = checkCastParity(en(EN), hu(HU));
    expect(out.length).toBeGreaterThan(0);
    expect(out.join("\n")).toContain("main.ink:8");
  });

  it("fails a cast tag only in EN, and one only in HU", async () => {
    const { checkCastParity } = await api();
    const noCast = EN.map((l) => l.replace(/ # cast: mira lili dani$/, ""));
    expect(checkCastParity(en(EN), hu(noCast)).length).toBeGreaterThan(0);
    expect(checkCastParity(en(noCast), hu(EN)).length).toBeGreaterThan(0);
  });

  it(
    "fails a knot with a cast tag that has a different " + "number of lines in the two languages",
    async () => {
      const { checkCastParity } = await api();
      const HU = [...EN.slice(0, 5), "Extra sor.", ...EN.slice(5)];
      const out = checkCastParity(en(EN), hu(HU));
      expect(out.length).toBeGreaterThan(0);
    },
  );

  it("does not look at a knot with no cast tag", async () => {
    const { checkCastParity } = await api();
    const A = ["=== a ===", "One.", "Two.", "=== b ===", "Four. # cast: mira"];
    const B = ["=== a ===", "Egy.", "Kettő.", "Három.", "=== b ===", "Négy. # cast: mira"];
    expect(checkCastParity(en(A), hu(B))).toEqual([]);
  });

  it("compares by stitch inside a knot", async () => {
    const { checkCastParity } = await api();
    const A = ["=== k ===", "= s1", "One. # cast: mira", "= s2", "Two.", "Three. # cast: lili"];
    const B = ["=== k ===", "= s1", "Egy. # cast: mira", "= s2", "Kettő.", "Három. # cast: lili"];
    expect(checkCastParity(en(A), hu(B))).toEqual([]);
    const C = ["=== k ===", "= s1", "Egy. # cast: mira", "= s2", "Kettő. # cast: lili", "Három."];
    expect(checkCastParity(en(A), hu(C)).length).toBeGreaterThan(0);
  });
});

describe("AC 3: through checkStory (the check is called from the story check)", () => {
  const BIBLE = [
    "## Places and scene values",
    "",
    "| `scene` value | Place | Status |",
    "| --- | --- | --- |",
    "| `cabin` | Lodge | M1 |",
    "",
    "## Story variables",
    "",
    "| Variable | Type |",
    "| --- | --- |",
    "| `dog` | string |",
    "| `mg_fire` | string |",
    "| `mg_patch` | string |",
    "",
    "## Tags",
    "",
    "| Tag | Values | Status |",
    "| --- | --- | --- |",
    "| `# scene: <id>` | The values in Places and scene values | Supported |",
    "| `# minigame: <id>` | `fire`, `patch` | Supported |",
    "| `# tutorial: <id>` | `slot_costs` | Proposed, not promised |",
    "",
  ].join("\n");
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

  function story(enBody: string, huBody: string): string {
    const dir = mkdtempSync(join(tmpdir(), "cast-"));
    dirs.push(dir);
    for (const [lang, body] of [
      ["en", enBody],
      ["hu", huBody],
    ] as const) {
      mkdirSync(join(dir, lang), { recursive: true });
      writeFileSync(
        join(dir, lang, "main.ink"),
        `VAR dog = "none"\nVAR mg_fire = ""\nVAR ` +
          `mg_patch = ""\n-> start\n=== start ===\n` +
          `${body}\n-> END\n`,
      );
    }
    return dir;
  }
  const run = (dir: string): string[] => checkStory({ storyDir: dir, bible: BIBLE }).problems;

  it("passes a story with valid cast tags in both languages", () => {
    const en = `Hi. # scene: cabin # cast: mira lili dani${P}\nGo. # cast: family_huddle`;
    const hu = `Szia. # scene: cabin # cast: mira lili dani${P}\nMenj. # cast: family_huddle`;
    expect(run(story(en, hu))).toEqual([]);
  });

  it("fails an unknown id in hu, naming the language, the file and the line", () => {
    const out = run(story("Hi. # cast: mira", "Szia. # cast: bob"));
    expect(out.some((p) => p.startsWith("[hu] ") && p.includes("main.ink:6:"))).toBe(true);
  });

  it("fails a cast tag that differs between en and hu", () => {
    const out = run(story("Hi. # cast: mira lili dani", "Szia. # cast: mira lili"));
    expect(out.some((p) => p.includes("main.ink:6"))).toBe(true);
  });
});

describe("AC 3: the real story passes", () => {
  for (const lang of ["en", "hu"]) {
    it(`story/${lang} has no cast tag problem`, async () => {
      const { checkCastTags } = await api();
      expect(checkCastTags(lang, readInkFiles(lang))).toEqual([]);
    });
  }

  it("EN and HU have the same cast tags on the same lines", async () => {
    const { checkCastParity } = await api();
    expect(
      checkCastParity(
        { lang: "en", files: readInkFiles("en") },
        { lang: "hu", files: readInkFiles("hu") },
      ),
    ).toEqual([]);
  });

  it("the whole story check passes", () => {
    expect(checkStory().problems).toEqual([]);
  }, 60_000);
});

describe("AC 1 and 3: the ids in the bible's cast row are the ids of CAST_FIGURES", () => {
  it("the Tags table has a cast row, and every known id is in it and no other", async () => {
    const { CAST_FIGURES } = await mod<{ CAST_FIGURES: Record<string, unknown> }>(
      "src/game/cast-tag.ts",
      ["CAST_FIGURES"],
    );
    const markdown = readBible();
    expect(markdown).not.toBeNull();
    expect(parseBible(markdown).problems).toEqual([]);
    const row = (tableRows(markdown as string, "Tags") ?? []).find((r) =>
      /^`# cast:/.test(r[0] ?? ""),
    );
    expect(row, "a row for `# cast: ...` in the bible Tags table").toBeDefined();
    const values = (row as string[])[1] ?? "";
    const ids = [...values.matchAll(/`([a-z_]+)`/g)].map((m) => m[1] as string);
    expect([...new Set(ids)].sort()).toEqual(Object.keys(CAST_FIGURES).sort());
  });
});
