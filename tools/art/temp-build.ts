// Helpers for the temp build folder of tools/art/scene-measure.ts (#95).
import { existsSync } from "node:fs";
import { lstat, rm, rmdir, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";

/**
 * How to run npm without a shell (a shell with args is deprecated, DEP0190, and spawning npm.cmd
 * directly fails on Windows): on Windows node runs npm's own cli script, elsewhere plain npm.
 */
export function npmCommand(): { cmd: string; pre: string[] } {
  const cli = join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (process.platform === "win32" && existsSync(cli)) return { cmd: process.execPath, pre: [cli] };
  return { cmd: "npm", pre: [] };
}

/**
 * Deletes a temp build folder whose node_modules is a link (symlink or junction) to the real one:
 * the link itself is removed first, never followed, so the target and its contents survive.
 */
export async function removeBuildDir(dir: string, linkName = "node_modules"): Promise<void> {
  const link = join(dir, linkName);
  const st = await lstat(link).catch(() => undefined);
  if (st?.isSymbolicLink()) {
    await unlink(link).catch(() => rmdir(link));
  }
  await rm(dir, { recursive: true, force: true });
}
