import { execFile } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Helper for the night guard tests (#128): runs the Python hook as a subprocess inside a
// temporary copy of the project layout, so the real .claude/state and config/local are never
// touched. The hook finds its root from its own file location, so the copy is self-contained.

export const HOOK_TIMEOUT_MS = 15_000;
export const REAL_HOOK = join(__dirname, "..", "..", ".claude", "hooks", "night_guard.py");

const CANDIDATES = ["py", "python3", "python"];
const DROPPED_ENV = ["NIGHT_GUARD_NOW", "CLAUDE_PROJECT_DIR"];

export interface HookRun {
  stdout: string;
  stderr: string;
  code: number;
}

interface RawRun extends HookRun {
  timedOut: boolean;
  spawnFailed: boolean;
}

function exec(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<RawRun> {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { env, timeout: HOOK_TIMEOUT_MS, windowsHide: true, encoding: "utf8" },
      (err, stdout, stderr) => {
        const e = err as (NodeJS.ErrnoException & { killed?: boolean }) | null;
        resolve({
          stdout,
          stderr,
          code: e === null ? 0 : typeof e.code === "number" ? e.code : -1,
          timedOut: e?.killed === true,
          spawnFailed: e !== null && typeof e.code === "string",
        });
      },
    );
  });
}

let found: Promise<string> | undefined;

/** The first of py, python3, python for which "<candidate> -c pass" exits 0; else it throws. */
export function findPython(): Promise<string> {
  found ??= (async () => {
    for (const cmd of CANDIDATES) {
      if ((await exec(cmd, ["-c", "pass"])).code === 0) return cmd;
    }
    throw new Error("no Python found for the night guard tests");
  })();
  return found;
}

export interface Project {
  root: string;
  hook: string;
  stateDir: string;
  stateFile: string;
  settingsFile: string;
  /** The raw state file text, or undefined when there is none. */
  readState(): string | undefined;
  /** Names of the files in the state directory (empty when it does not exist). */
  stateEntries(): string[];
  cleanup(): void;
}

export interface ProjectOptions {
  /** Raw text of config/local/night-guard.json (a leading BOM may be part of it). */
  settings?: string | undefined;
  /** Raw text of .claude/state/night-guard.json. */
  state?: string;
  /** Make .claude/state a plain file, so the state directory cannot be created or read. */
  stateAsFile?: boolean;
}

/** A temporary project layout with a copy of the hook. Throws when the hook file is missing. */
export function makeProject(options: ProjectOptions = {}): Project {
  const root = mkdtempSync(join(tmpdir(), "night-guard-"));
  const hook = join(root, ".claude", "hooks", "night_guard.py");
  const stateDir = join(root, ".claude", "state");
  const stateFile = join(stateDir, "night-guard.json");
  const settingsFile = join(root, "config", "local", "night-guard.json");
  try {
    if (!existsSync(REAL_HOOK)) throw new Error("missing hook file .claude/hooks/night_guard.py");
    mkdirSync(join(root, ".claude", "hooks"), { recursive: true });
    copyFileSync(REAL_HOOK, hook);
    if (options.settings !== undefined) {
      mkdirSync(join(root, "config", "local"), { recursive: true });
      writeFileSync(settingsFile, options.settings, "utf8");
    }
    if (options.stateAsFile) writeFileSync(stateDir, "not a directory", "utf8");
    else if (options.state !== undefined) {
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(stateFile, options.state, "utf8");
    }
  } catch (e) {
    rmSync(root, { recursive: true, force: true });
    throw e;
  }
  return {
    root,
    hook,
    stateDir,
    stateFile,
    settingsFile,
    readState: () => (existsSync(stateFile) ? readFileSync(stateFile, "utf8") : undefined),
    stateEntries: () => {
      try {
        return readdirSync(stateDir);
      } catch {
        return [];
      }
    },
    cleanup: () => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }),
  };
}

export interface RunOptions {
  /** NIGHT_GUARD_NOW, a local date-time such as 2027-03-08T23:20 (any text is passed as is). */
  now?: string;
  /** Extra environment variables for the child (for example TZ). */
  env?: Record<string, string>;
}

/**
 * Starts the hook copy of the project with one argument (none when arg is undefined). The child
 * environment has no inherited NIGHT_GUARD_NOW or CLAUDE_PROJECT_DIR. A timeout or a failure to
 * start Python throws; a non-zero exit code is returned.
 */
export async function runHook(
  project: Project,
  arg: string | undefined,
  options: RunOptions = {},
): Promise<HookRun> {
  const python = await findPython();
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !DROPPED_ENV.includes(key.toUpperCase())),
  );
  if (options.now !== undefined) env.NIGHT_GUARD_NOW = options.now;
  Object.assign(env, options.env);
  const args = ["-I", project.hook, ...(arg === undefined ? [] : [arg])];
  const run = await exec(python, args, env);
  if (run.timedOut) throw new Error(`night guard hook timed out after ${HOOK_TIMEOUT_MS} ms`);
  if (run.spawnFailed) throw new Error(`could not start ${python}: ${run.stderr}`);
  return { stdout: run.stdout, stderr: run.stderr, code: run.code };
}

/** Runs the jobs with at most `limit` at a time. */
export async function runMany(jobs: (() => Promise<void>)[], limit = 8): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let job = jobs[next++]; job; job = jobs[next++]) await job();
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
}

/** Local calendar date as YYYY-MM-DD (the machine's time zone). */
export function isoLocal(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
