import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// #139 AC 14: the committed baseline of develop before any layout change, made by the tool of
// AC 15 on the unchanged layout (commit order step 2). Tests that compare with it read the file;
// no number of it is written here. The file is a record of this PC (font), see the plan.
const file = resolve(__dirname, "..", "tools/art/story-box-baseline.json");
const ok = existsSync(file);
const data = (ok ? JSON.parse(readFileSync(file, "utf8")) : {}) as {
  head?: { version?: string; commit?: string; browser?: string; probe?: number };
  rows?: Record<string, unknown>[];
};
const rows = data.rows ?? [];
const SIDE = ["568x320", "640x360", "667x375", "800x300", "800x360", "844x390"];
const OTHER = ["320x180", "360x640", "360x800", "1280x720", "1600x720"];

describe("#139 AC 14: the baseline file", () => {
  it("is committed at tools/art/story-box-baseline.json", () => {
    expect(ok).toBe(true);
  });
  it("names the version, the commit, the browser and the probe width of the font", () => {
    expect(data.head?.version).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(data.head?.commit).toMatch(/^[0-9a-f]{7,40}$/u);
    expect((data.head?.browser ?? "").length).toBeGreaterThan(2);
    expect(data.head?.probe).toBeGreaterThan(0);
  });
  it("has rows for the six sideways windows and the five others, EN and HU", () => {
    for (const w of [...SIDE, ...OTHER])
      for (const lang of ["en", "hu"])
        expect(
          rows.filter((r) => r["window"] === w && r["lang"] === lang).length,
          w + " " + lang,
        ).toBeGreaterThan(50);
  });
  it("has the same screens in every window and language (one walk)", () => {
    const keys = (w: string, lang: string): string[] =>
      rows
        .filter((r) => r["window"] === w && r["lang"] === lang)
        .map((r) => String(r["hash"]))
        .sort();
    const first = keys("640x360", "en").length;
    for (const w of [...SIDE, ...OTHER])
      for (const lang of ["en", "hu"]) expect(keys(w, lang).length, w + lang).toBe(first);
  });
  it("every row has a hash, finite non-negative numbers and a cover per face", () => {
    for (const r of rows) {
      expect(String(r["hash"]), JSON.stringify(r)).toMatch(/^[0-9a-f]{8,}$/u);
      for (const k of ["boxTop", "boxHeight", "stageHeight"])
        expect(Number.isFinite(r[k]) && (r[k] as number) >= 0, k).toBe(true);
      const cover = r["cover"] as Record<string, number>;
      for (const v of Object.values(cover)) expect(v >= 0 && v <= 1, "cover").toBe(true);
    }
  });
  it("copies no story text and no option text", () => {
    for (const r of rows)
      expect(Object.keys(r).sort(), "no text key").not.toEqual(expect.arrayContaining(["text"]));
    for (const r of rows)
      for (const k of Object.keys(r)) expect(["text", "options", "line"]).not.toContain(k);
  });
  it("has no two rows with the same window, language and hash", () => {
    const seen = new Set<string>();
    for (const r of rows) {
      const k = [r["window"], r["lang"], r["hash"]].join("|");
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });
  it("holds menus (a menu height) as well as lines", () => {
    expect(rows.some((r) => typeof r["menuHeight"] === "number")).toBe(true);
    expect(rows.some((r) => r["menuHeight"] === undefined)).toBe(true);
  });
});
