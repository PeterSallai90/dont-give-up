import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { sceneCandidates } from "../src/game/scene-art";

// #18 AC 2, 3, 4, 16: which picture files to try. Fails until src/game/scene-art.ts exists.

const FILES = new Set([
  "cabin.svg",
  "default.svg",
  "manor_gate.svg",
  "manor_gate.hu.svg",
  "wood_path.svg",
]);
const files = (lang: "en" | "hu", id: string | undefined, set: Set<string> = FILES): string[] =>
  sceneCandidates(id, lang, set).map((c) => c.file);

describe("AC 2: the language file, then the plain file, never default for a missing language file", () => {
  it("hu manor_gate tries manor_gate.hu.svg first, then default", () => {
    expect(sceneCandidates("manor_gate", "hu", FILES)).toEqual([
      { id: "manor_gate", file: "manor_gate.hu.svg" },
      { id: "default", file: "default.svg" },
    ]);
  });
  it("en manor_gate uses manor_gate.svg", () => {
    expect(files("en", "manor_gate")).toEqual(["manor_gate.svg", "default.svg"]);
  });
  it("hu cabin has no .hu file and uses cabin.svg", () => {
    expect(files("hu", "cabin")).toEqual(["cabin.svg", "default.svg"]);
  });
  it("a missing .hu file falls back to the plain file, not to default", () => {
    const set = new Set(["manor_gate.svg", "default.svg"]);
    expect(files("hu", "manor_gate", set)).toEqual(["manor_gate.svg", "default.svg"]);
  });
});

describe("AC 3 and 4: no id and unknown ids give the default, silently", () => {
  it("undefined gives only default", () => {
    expect(sceneCandidates(undefined, "en", FILES)).toEqual([
      { id: "default", file: "default.svg" },
    ]);
  });
  it("an unknown id (wood_crash, courtyard) gives only default", () => {
    for (const id of ["wood_crash", "courtyard"]) {
      expect(sceneCandidates(id, "hu", FILES)).toEqual([{ id: "default", file: "default.svg" }]);
    }
  });
  it("an id with a file that is not in the set gives only default", () => {
    expect(files("en", "cabin_loft")).toEqual(["default.svg"]);
  });
  it("the id default gives one default entry", () => {
    expect(files("en", "default")).toEqual(["default.svg"]);
  });
  it("an id that is not [a-z0-9_]+ never reaches a file name", () => {
    for (const id of ["../cabin", "cabin.svg", "Cabin", "a b", "", "cabin/../x", "cabin.hu"]) {
      expect(files("en", id), id).toEqual(["default.svg"]);
    }
  });
  it("an empty file set gives an empty list (the flat colour)", () => {
    expect(files("en", "cabin", new Set())).toEqual([]);
  });
  it("calling it throws nothing and logs no error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => sceneCandidates("nope", "en", FILES)).not.toThrow();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("AC 2 and 16: every scene tag of the story resolves to its own file in both languages", () => {
  const dir = (p: string): string => fileURLToPath(new URL("../" + p, import.meta.url));
  const real = new Set(readdirSync(dir("src/assets/scenes")).filter((f) => f.endsWith(".svg")));

  for (const lang of ["en", "hu"] as const) {
    it(`every # scene: value in story/${lang} has its own file (${lang})`, () => {
      const ids = new Set<string>();
      for (const f of readdirSync(dir(`story/${lang}`)).filter((n) => n.endsWith(".ink"))) {
        const src = readFileSync(dir(`story/${lang}/${f}`), "utf8");
        for (const m of src.matchAll(/#\s*scene\s*:\s*(\S+)/gu)) ids.add(m[1] ?? "");
      }
      expect(ids.size).toBeGreaterThan(0);
      for (const id of ids) {
        const first = sceneCandidates(id, lang, real)[0];
        const own = real.has(`${id}.${lang}.svg`) ? `${id}.${lang}.svg` : `${id}.svg`;
        expect(first, id).toEqual({ id, file: own });
        expect(first?.id).not.toBe("default");
      }
    });
  }

  it("the real files give manor_gate.hu.svg in Hungarian and manor_gate.svg in English", () => {
    expect(files("hu", "manor_gate", real)[0]).toBe("manor_gate.hu.svg");
    expect(files("en", "manor_gate", real)[0]).toBe("manor_gate.svg");
  });
});
