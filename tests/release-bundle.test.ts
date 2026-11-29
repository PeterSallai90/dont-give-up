import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");
let out = "";

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe("#61 AC 12: the release bundle has no dev stub", () => {
  beforeAll(() => {
    if (!existsSync(join(root, "src/generated"))) {
      const r = spawnSync(
        process.execPath,
        [join(root, "node_modules/tsx/dist/cli.mjs"), "tools/compile-story.ts"],
        {
          cwd: root,
          encoding: "utf8",
        },
      );
      if (r.status !== 0) throw new Error("story compile failed: " + r.stderr);
    }
    out = mkdtempSync(join(tmpdir(), "dgu-release-"));
    const env = { ...process.env };
    delete env.GITHUB_EVENT_NAME;
    delete env.DGU_DEV_STUB;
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

  it("sanity: src/dev/devband.ts holds both markers, so the checks below are not vacuous", () => {
    const src = readFileSync(join(root, "src/dev/devband.ts"), "utf8");
    expect(src).toContain("devband");
    expect(src).toContain("data-dev-stub");
  });
  it("no source map lists a file under src/dev/", () => {
    const maps = walk(out).filter((f) => f.endsWith(".map"));
    expect(maps.length).toBeGreaterThan(0);
    for (const m of maps) {
      const sources = (JSON.parse(readFileSync(m, "utf8")) as { sources: string[] }).sources;
      expect(sources.filter((s) => s.replace(/\\/gu, "/").includes("src/dev/"))).toEqual([]);
    }
  });
  it("no js or html file contains the devband parameter or the stub marker", () => {
    const files = walk(out).filter((f) => /\.(js|html)$/u.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toContain("devband");
      expect(text, f).not.toContain("data-dev-stub");
    }
  });
});
