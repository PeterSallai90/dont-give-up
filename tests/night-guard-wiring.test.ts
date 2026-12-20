import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Night guard wiring (#128, AC 10 and 11): settings.json, .gitignore and CLAUDE.md.
// Starts no Python.

const root = join(__dirname, "..");
const read = (path: string): string => readFileSync(join(root, path), "utf8");

interface HookObject {
  type: string;
  command: string;
  args: string[];
  timeout: number;
}
interface Group {
  matcher?: string;
  hooks: HookObject[];
}
const settings = JSON.parse(read(".claude/settings.json")) as { hooks: Record<string, Group[]> };

const guard = (event: string): HookObject => ({
  type: "command",
  command: "py",
  args: ["${CLAUDE_PROJECT_DIR}/.claude/hooks/night_guard.py", event],
  timeout: 30,
});

const argsOf = (group: Group): string[] => group.hooks.flatMap((h) => h.args);
const withGuard = (event: string): Group[] =>
  (settings.hooks[event] ?? []).filter((g) => argsOf(g).some((a) => a.endsWith("night_guard.py")));

describe("night guard wiring in .claude/settings.json (AC 10)", () => {
  it("SessionStart: a second hook object next to orchestrator_context.py", () => {
    const groups = settings.hooks.SessionStart ?? [];
    expect(groups).toHaveLength(1);
    const group = groups[0] as Group;
    expect(group.matcher).toBe("startup|resume|clear|compact");
    expect(group.hooks).toEqual([
      {
        type: "command",
        command: "py",
        args: ["${CLAUDE_PROJECT_DIR}/.claude/hooks/orchestrator_context.py"],
        timeout: 30,
      },
      guard("SessionStart"),
    ]);
  });

  for (const event of ["UserPromptSubmit", "PostToolUse"]) {
    it(`${event}: one entry for all tools with the matching argument`, () => {
      const groups = withGuard(event);
      expect(groups).toHaveLength(1);
      const group = groups[0] as Group;
      expect(group.matcher).toBeUndefined();
      expect(group.hooks).toEqual([guard(event)]);
    });
  }

  it("the guard is not run with -I in the settings", () => {
    for (const event of ["SessionStart", "UserPromptSubmit", "PostToolUse"]) {
      for (const group of withGuard(event)) {
        for (const h of group.hooks) expect(h.args).not.toContain("-I");
      }
    }
  });

  it("the existing require_review.py entry is unchanged", () => {
    expect(settings.hooks.PreToolUse).toEqual([
      {
        matcher: "Bash|PowerShell",
        hooks: [
          {
            type: "command",
            command: "py",
            args: ["${CLAUDE_PROJECT_DIR}/.claude/hooks/require_review.py"],
            timeout: 30,
          },
        ],
      },
    ]);
  });

  it(".gitignore contains config/local/", () => {
    const lines = read(".gitignore")
      .split("\n")
      .map((l) => l.trim());
    expect(lines).toContain("config/local/");
  });
});

describe("CLAUDE.md night rule (AC 11)", () => {
  const text = read("CLAUDE.md");
  const start = text.indexOf("\n## Night rule");
  const rest = start < 0 ? "" : text.slice(start + 1);
  const section = rest.split(/\n## /)[0] ?? "";

  it("has a Night rule section", () => {
    expect(start).toBeGreaterThanOrEqual(0);
  });

  it("names the hook and the settings file", () => {
    expect(section).toContain(".claude/hooks/night_guard.py");
    expect(section).toContain("config/local/night-guard.json");
    expect(section).toContain("Night guard");
  });

  it("is short and contains no clock time other than the four defaults", () => {
    expect(section.split("\n").filter((l) => l.trim() !== "").length).toBeLessThanOrEqual(15);
    const times = section.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
    const allowed = new Set(["22:00", "23:15", "23:40", "23:55"]);
    expect(times.filter((t) => !allowed.has(t))).toEqual([]);
  });

  it("contains no local path", () => {
    expect(section).not.toMatch(/[A-Za-z]:[\\/]/);
    expect(section).not.toMatch(/\/(home|Users)\//);
  });
});
