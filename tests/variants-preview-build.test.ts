import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// #132: the preview build (the dev stub flag on) holds the page, so the owner can open it at
// .../pr-preview/pr-N/variants.html; the release build test (release-bundle.test.ts) holds the
// other half, that the page is not there without the flag.
const root = resolve(__dirname, "..");
let out = "";

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe("#132: the preview build has the variants page", () => {
  beforeAll(() => {
    if (!existsSync(join(root, "src/generated"))) {
      const r = spawnSync(
        process.execPath,
        [join(root, "node_modules/tsx/dist/cli.mjs"), "tools/compile-story.ts"],
        { cwd: root, encoding: "utf8" },
      );
      if (r.status !== 0) throw new Error("story compile failed: " + r.stderr);
    }
    out = mkdtempSync(join(tmpdir(), "dgu-preview-"));
    const env: NodeJS.ProcessEnv = { ...process.env, DGU_DEV_STUB: "1" };
    delete env.GITHUB_EVENT_NAME;
    const r = spawnSync(
      process.execPath,
      [join(root, "node_modules/vite/bin/vite.js"), "build", "--outDir", out, "--emptyOutDir"],
      { cwd: root, env, encoding: "utf8" },
    );
    if (r.status !== 0) throw new Error("vite build failed: " + r.stdout + r.stderr);
  }, 120_000);
  afterAll(() => {
    if (out) rmSync(out, { recursive: true, force: true });
  });

  it("variants.html is in the output next to index.html", () => {
    expect(existsSync(join(out, "index.html"))).toBe(true);
    expect(existsSync(join(out, "variants.html"))).toBe(true);
  });
  it("the page loads its own script, with relative paths (base ./)", () => {
    const html = readFileSync(join(out, "variants.html"), "utf8");
    expect(html).toMatch(/<script[^>]+src="\.\/assets\//u);
  });
  it("the page code and its css are in the output", () => {
    const text = walk(out)
      .filter((f) => /\.(js|css)$/u.test(f))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    expect(text).toContain("variantsLab");
    expect(text).toContain("data-box");
  });
  it("index.html does not point at the page", () => {
    expect(readFileSync(join(out, "index.html"), "utf8")).not.toContain("variants");
  });
});
