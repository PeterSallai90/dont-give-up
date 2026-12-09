import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { npmCommand, removeBuildDir } from "../tools/art/temp-build";

describe("removeBuildDir", () => {
  it("removes the folder but keeps the target of the node_modules link", async () => {
    const root = await mkdtemp(join(tmpdir(), "dgu-clean-test-"));
    try {
      const real = join(root, "real_modules");
      const dir = join(root, "build");
      await mkdir(real);
      await mkdir(dir);
      await writeFile(join(real, "pkg.txt"), "keep");
      await writeFile(join(dir, "other.txt"), "x");
      await symlink(real, join(dir, "node_modules"), "junction");
      await removeBuildDir(dir);
      await expect(stat(dir)).rejects.toThrow();
      expect(await readFile(join(real, "pkg.txt"), "utf8")).toBe("keep");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("works when there is no link", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dgu-clean-test-"));
    await removeBuildDir(dir);
    await expect(stat(dir)).rejects.toThrow();
  });
});

describe("npmCommand", () => {
  it("never needs a shell", () => {
    const c = npmCommand();
    expect(c.cmd.endsWith(".cmd")).toBe(false);
  });
});
