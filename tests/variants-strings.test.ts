import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// #132 (BA decision 4): the page's own labels are dev.variants.* keys in both languages, like
// dev.band.*; nothing the player gets changes except these inert strings.
const root = resolve(__dirname, "..");
const E = en as Record<string, string>;
const H = hu as Record<string, string>;
const keys = (t: Record<string, string>): string[] =>
  Object.keys(t).filter((k) => k.startsWith("dev.variants."));

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe("#132: dev.variants.* strings", () => {
  it("there are labels for the page (bundles, switches, panel, notes)", () => {
    expect(keys(E).length).toBeGreaterThanOrEqual(15);
  });
  it("English and Hungarian have the same keys, all non-empty", () => {
    expect(keys(H).sort()).toEqual(keys(E).sort());
    for (const k of keys(E)) {
      expect(E[k]?.trim(), "en " + k).toBeTruthy();
      expect(H[k]?.trim(), "hu " + k).toBeTruthy();
    }
  });
  it("Hungarian is a translation, not a copy of the English", () => {
    const same = keys(E).filter((k) => E[k] === H[k]);
    expect(same.length).toBeLessThanOrEqual(Math.floor(keys(E).length * 0.3));
  });
  it("the page says the phone must be turned and names the failing values in words", () => {
    const all = keys(E)
      .map((k) => E[k])
      .join("\n")
      .toLowerCase();
    expect(all).toContain("sideways");
    expect(all).toContain("too hard to read");
  });
  it("every dev.variants.* key written out in src/dev exists in both languages", () => {
    const files = existsSync(join(root, "src/dev"))
      ? walk(join(root, "src/dev")).filter((f) => /\.ts$/u.test(f))
      : [];
    const used = new Set<string>();
    for (const f of files)
      for (const m of readFileSync(f, "utf8").matchAll(/["'`](dev\.variants\.[a-z0-9_.]+)["'`]/gu))
        used.add(m[1] as string);
    expect(used.size).toBeGreaterThan(0);
    for (const k of used) {
      expect(E[k], "en " + k).toBeTruthy();
      expect(H[k], "hu " + k).toBeTruthy();
    }
  });
});

describe("#132 bundle E: the labels", () => {
  const need = [
    "dev.variants.bundle.e",
    "dev.variants.switch.faces",
    "dev.variants.faces.same",
    "dev.variants.faces.glass",
    "dev.variants.mix.faces.glass",
    "dev.variants.glass.note",
  ];
  it("each new label exists in English and Hungarian, non-empty", () => {
    for (const k of need) {
      expect(E[k]?.trim(), "en " + k).toBeTruthy();
      expect(H[k]?.trim(), "hu " + k).toBeTruthy();
    }
  });
  it("the Hungarian is not the English text", () => {
    for (const k of need) expect(H[k], k).not.toBe(E[k]);
  });
  it("bundle E says 50 % and a face; its name starts with E", () => {
    expect(E["dev.variants.bundle.e"]).toMatch(/^E:/u);
    expect(E["dev.variants.bundle.e"]).toMatch(/50 %/u);
    expect(E["dev.variants.bundle.e"]?.toLowerCase()).toContain("face");
    expect(H["dev.variants.bundle.e"]).toMatch(/^E:/u);
    expect(H["dev.variants.bundle.e"]).toMatch(/50 %/u);
    expect(H["dev.variants.bundle.e"]?.toLowerCase()).toContain("arc");
  });
  it("the switches are five, not four, in both languages", () => {
    expect(E["dev.variants.switches"]).not.toMatch(/four/iu);
    expect(E["dev.variants.switches"]).toMatch(/five/iu);
    expect(H["dev.variants.switches"]).not.toMatch(/négy/iu);
    expect(H["dev.variants.switches"]).toMatch(/öt/iu);
  });
  it("the recommendation names bundle E and no longer bundle B", () => {
    expect(E["dev.variants.recommendation"]).toMatch(/bundle E/u);
    expect(E["dev.variants.recommendation"]).not.toMatch(/bundle B/u);
    expect(H["dev.variants.recommendation"]).toMatch(/\bE csomag/u);
    expect(H["dev.variants.recommendation"]).not.toMatch(/\bB csomag/u);
  });
  it("plain 50 % and 70 % are still called too hard to read", () => {
    expect(E["dev.variants.hard"]).toBe("too hard to read");
    expect(H["dev.variants.hard"]).toBeTruthy();
  });
});

describe("#132: nothing the player gets changes", () => {
  const game = [
    "src/main.ts",
    ...walk(join(root, "src/ui")).map((f) => f.slice(root.length + 1)),
    ...walk(join(root, "src/game")).map((f) => f.slice(root.length + 1)),
    ...walk(join(root, "src/render")).map((f) => f.slice(root.length + 1)),
    ...walk(join(root, "story")).map((f) => f.slice(root.length + 1)),
    "index.html",
  ].map((f) => f.replace(/\\/gu, "/"));
  it("no game file, story file or index.html knows the page", () => {
    for (const f of game) {
      if (/\.(png|svg|woff2?)$/u.test(f)) continue;
      const text = readFileSync(join(root, f), "utf8");
      expect(text, f).not.toMatch(/variantsLab|variants\.html|dev\/variants|data-box\b/u);
    }
  });
  it("the page is a root file with its own entry in src/dev", () => {
    expect(existsSync(join(root, "variants.html"))).toBe(true);
    expect(readFileSync(join(root, "variants.html"), "utf8")).toContain("src/dev/variants.ts");
    expect(existsSync(join(root, "src/dev/variants.ts"))).toBe(true);
  });
  it("the model has no DOM and no Pixi (it runs in Node)", () => {
    const text = readFileSync(join(root, "src/dev/variants-model.ts"), "utf8");
    expect(text).not.toMatch(/\b(document|window|navigator)\./u);
    expect(text).not.toMatch(/from ["'](pixi\.js|\.\.\/render|\.\.\/ui)/u);
  });
  it("vite.config.ts takes the build inputs from buildInputs with the same flag", () => {
    const text = readFileSync(join(root, "vite.config.ts"), "utf8");
    expect(text).toContain("buildInputs(");
    expect(text).toContain("devStubEnabled(");
  });
  it("the README of tools/art and the architecture doc mention the page and the tool", () => {
    expect(readFileSync(join(root, "tools/art/README.md"), "utf8")).toContain("box-variants");
    expect(readFileSync(join(root, "docs/architecture.md"), "utf8")).toContain("variants.html");
    expect(existsSync(join(root, "tools/art/box-variants.ts"))).toBe(true);
  });
});
