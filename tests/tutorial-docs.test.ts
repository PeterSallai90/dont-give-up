import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Issue #17 AC 12: the story bible and the glossary carry the shipped wording.
const norm = (s: string): string => s.replace(/\r\n/gu, "\n").replace(/[ \t]+/gu, " ");
const bible = norm(readFileSync("docs/narrative/story-bible.md", "utf8"));
const glossary = norm(readFileSync("docs/glossary.md", "utf8"));
const flat = (s: string): string => s.replace(/\s+/gu, " ");

const TEXTS = [
  "A day has time for only a few things. Each night is colder while the stove or the hole in the wall still waits.",
  "How well a task goes shapes what comes next. A poor result is a different story, never a dead end.",
  "Every evening costs a meal; with none left, supper is thin and spirits sink. A cold stove or an unpatched wall makes the night colder.",
  "One more day gives time for one more thing. It costs a meal, like every evening, and leaves less kindling to take along.",
  "Egy napba csak kevés dolog fér bele. Amíg a kályhára vagy a lyukas falra nem kerül sor, minden éjszaka hidegebb.",
  "Hogy egy feladat mennyire sikerül, az alakítja a folytatást. A gyengébb eredmény sem zsákutca, csak másfelé viszi a történetet.",
  "Minden este elfogy egy adag étel; ha nincs több, sovány a vacsora, és lohad a kedv. Hideg kályhával vagy foltozatlan fallal hidegebb az éjszaka.",
  "Még egy nap még egy dologra ad időt. Ez is egy adag ételbe kerül, mint minden este, és kevesebb gyújtós marad az útra.",
];

describe("#17 AC 12: story bible and glossary", () => {
  it.each(TEXTS)("the bible has: %s", (text) => {
    expect(flat(bible)).toContain(text);
  });

  it("the bible has the new band_result text in the table and in the Proposed wording (twice)", () => {
    const n = flat(bible).split("How well a task goes shapes what comes next.").length - 1;
    expect(n).toBeGreaterThanOrEqual(2);
    const h =
      flat(bible).split("Hogy egy feladat mennyire sikerül, az alakítja a folytatást.").length - 1;
    expect(h).toBeGreaterThanOrEqual(2);
  });

  it.each([
    "How well it went",
    "Hogy mennyire sikerült",
    "per undone task",
    "for each task still undone",
  ])("the bible no longer says: %s", (old) => {
    expect(flat(bible)).not.toContain(old);
  });

  it("the tutorial tag row in the tags table is no longer 'Proposed, not promised'", () => {
    const rows = bible.split("\n").filter((l) => /^\|/u.test(l) && /tutorial/iu.test(l));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r).not.toMatch(/Proposed, not promised/iu);
  });

  it("the paragraph with 'Phase 1 reads it' names #62", () => {
    const paras = bible.split(/\n\s*\n/u).filter((p) => p.includes("Phase 1 reads it"));
    expect(paras.length).toBeGreaterThan(0);
    for (const p of paras) expect(p).toContain("#62");
  });

  it("the glossary defines Tutorial hint", () => {
    expect(glossary).toMatch(/Tutorial hint/iu);
  });
});
