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
  it("#18: each scene picture is its own asset file and none is inlined into the js", () => {
    const names = [
      "cabin",
      "cabin_loft",
      "cart_camp",
      "default",
      "manor_gate",
      "manor_gate.hu",
      "wood_clearing",
      "wood_path",
      "wood_road",
    ];
    const assets = walk(out).map((f) => f.replace(/\\/gu, "/"));
    for (const n of names) {
      const re = new RegExp("/" + n.replace(".", "\\.") + "-[^/]+\\.svg$", "u");
      expect(
        assets.some((f) => re.test(f)),
        n,
      ).toBe(true);
    }
    const js = assets.filter((f) => f.endsWith(".js"));
    expect(js.length).toBeGreaterThan(0);
    for (const n of names) {
      const svg = readFileSync(join(root, "src/assets/scenes", n + ".svg"), "utf8");
      const mid = svg.slice(Math.floor(svg.length / 2), Math.floor(svg.length / 2) + 80);
      for (const f of js) expect(readFileSync(f, "utf8"), n + " in " + f).not.toContain(mid);
    }
  });
  it("#19: each intro beat is its own asset file and none is inlined into the js", () => {
    const assets = walk(out).map((f) => f.replace(/\\/gu, "/"));
    const js = assets.filter((f) => f.endsWith(".js"));
    for (let n = 1; n <= 5; n++) {
      const name = "beat_" + n;
      expect(
        assets.some((f) => new RegExp("/" + name + "-[^/]+\\.svg$", "u").test(f)),
        name,
      ).toBe(true);
      const svg = readFileSync(join(root, "src/assets/intro", name + ".svg"), "utf8");
      const mid = svg.slice(Math.floor(svg.length / 2), Math.floor(svg.length / 2) + 80);
      for (const f of js) expect(readFileSync(f, "utf8"), name + " in " + f).not.toContain(mid);
    }
  });
  it("#132: no file of the release build has variants in its name", () => {
    const names = walk(out).map((f) => f.replace(/\\/gu, "/").split("/").pop() ?? "");
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => /variants/iu.test(n))).toEqual([]);
  });
  it("#132: no js, css or html file holds the page code or its attributes", () => {
    const files = walk(out).filter((f) => /\.(js|css|html)$/u.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toContain("variantsLab");
      expect(text, f).not.toContain("lab-strip");
      expect(text, f).not.toContain("data-bg");
      expect(text, f).not.toContain("variants.html");
    }
  });
  it("#21 AC 12: the fire drawing is its own asset file and is not inlined into the js", () => {
    const assets = walk(out).map((f) => f.replace(/\\/gu, "/"));
    expect(assets.some((f) => /\/fire_stove-[^/]+\.svg$/u.test(f))).toBe(true);
    const svg = readFileSync(join(root, "src/assets/minigames/fire_stove.svg"), "utf8");
    const mid = svg.slice(Math.floor(svg.length / 2), Math.floor(svg.length / 2) + 80);
    for (const f of assets.filter((x) => x.endsWith(".js")))
      expect(readFileSync(f, "utf8"), f).not.toContain(mid);
  });
  it("#21 AC 12: the fire round is its own chunk, not part of the first download", () => {
    const sourcesOf = (js: string): string[] =>
      !existsSync(js + ".map")
        ? []
        : (JSON.parse(readFileSync(js + ".map", "utf8")) as { sources: string[] }).sources.map(
            (s) => s.replace(/\\/gu, "/"),
          );
    const html = readFileSync(join(out, "index.html"), "utf8");
    const first = [...html.matchAll(/(?:src|href)="\.?\/?([^"]+\.js)"/gu)].map((m) =>
      join(out, m[1] as string),
    );
    expect(first.length).toBeGreaterThan(0);
    const heavy = /src\/minigames\/(?:fire\/|round\/(?:round-frame|layers|press-input)\.)/u;
    for (const f of first)
      expect(
        sourcesOf(f).filter((s) => heavy.test(s)),
        f,
      ).toEqual([]);
    const chunks = walk(out).filter((f) => f.endsWith(".js"));
    expect(
      chunks.some((f) => sourcesOf(f).some((s) => s.endsWith("src/minigames/fire/index.ts"))),
      "a chunk with the fire module",
    ).toBe(true);
  });
  it("#165 AC 1: the patch drawing is its own asset file and is not inlined into the js", () => {
    const assets = walk(out).map((f) => f.replace(/\\/gu, "/"));
    expect(assets.some((f) => /\/patch_wall-[^/]+\.svg$/u.test(f))).toBe(true);
    const svg = readFileSync(join(root, "src/assets/minigames/patch_wall.svg"), "utf8");
    const mid = svg.slice(Math.floor(svg.length / 2), Math.floor(svg.length / 2) + 80);
    for (const f of assets.filter((x) => x.endsWith(".js")))
      expect(readFileSync(f, "utf8"), f).not.toContain(mid);
  });
  it("#165 AC 1: the patch round is its own chunk, not part of the first download", () => {
    const sourcesOf = (js: string): string[] =>
      !existsSync(js + ".map")
        ? []
        : (JSON.parse(readFileSync(js + ".map", "utf8")) as { sources: string[] }).sources.map(
            (s) => s.replace(/\\/gu, "/"),
          );
    const html = readFileSync(join(out, "index.html"), "utf8");
    const first = [...html.matchAll(/(?:src|href)="\.?\/?([^"]+\.js)"/gu)].map((m) =>
      join(out, m[1] as string),
    );
    expect(first.length).toBeGreaterThan(0);
    for (const f of first)
      expect(
        sourcesOf(f).filter((s) => s.includes("src/minigames/patch/")),
        f,
      ).toEqual([]);
    const chunks = walk(out).filter((f) => f.endsWith(".js"));
    expect(
      chunks.some((f) => sourcesOf(f).some((s) => s.endsWith("src/minigames/patch/index.ts"))),
      "a chunk with the patch module",
    ).toBe(true);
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
