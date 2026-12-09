import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// #79 AC 9: the generator tools/art/places.ts is the single source; its output equals the files.
const root = resolve(__dirname, "..");
const OUTPUTS = [
  "scenes/cabin",
  "scenes/wood_road",
  "scenes/cart_camp",
  "scenes/wood_path",
  "scenes/wood_clearing",
  "scenes/cabin_loft",
  "scenes/manor_gate",
  "scenes/manor_gate.hu",
  "scenes/default",
  "props/cart",
].map((n) => `${n}.svg`);
let dir = "";

describe("#79 AC 9: regenerated output equals the committed files", () => {
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "dgu-places-"));
    const r = spawnSync(
      process.execPath,
      [join(root, "node_modules/tsx/dist/cli.mjs"), join(root, "tools/art/places.ts")],
      { cwd: dir, encoding: "utf8" },
    );
    if (r.status !== 0) throw new Error("places.ts failed: " + r.stdout + r.stderr);
  }, 60_000);
  afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it.each(OUTPUTS)("%s equals the file in src/assets byte for byte", (f) => {
    const made = readFileSync(join(dir, "src/assets", f), "utf8");
    const committed = readFileSync(join(root, "src/assets", f), "utf8");
    expect(made === committed).toBe(true);
  });
});
