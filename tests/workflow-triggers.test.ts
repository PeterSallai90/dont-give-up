import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(__dirname, "..", ".github", "workflows");
const files = readdirSync(dir).filter((n) => n.endsWith(".yml"));
const code = (text: string): string =>
  text
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

describe("workflow triggers", () => {
  it("no workflow uses pull_request_target outside comments", () => {
    for (const name of files) {
      expect(code(readFileSync(join(dir, name), "utf8")), name).not.toContain(
        "pull_request_target",
      );
    }
  });

  it("notify-owner recognises the labeler call by its input, not by the event name", () => {
    const text = code(readFileSync(join(dir, "notify-owner.yml"), "utf8"));
    const cond = text.slice(text.indexOf("if: >-"), text.indexOf("runs-on:"));
    expect(cond).toContain("inputs.label != ''");
    expect(cond).not.toMatch(/event_name\s*!=/);
  });
});

// #130 AC 13: every pull request into develop must raise the version.
describe("#130 AC 13: the version step in ci.yml", () => {
  const ci = code(readFileSync(join(dir, "ci.yml"), "utf8"));
  const lint = ci.slice(ci.indexOf("\n  lint:"), ci.indexOf("\n  test:"));
  const steps = lint.split(/\n {6}- /u);
  const raised = steps.find((s) => s.includes("check:version-raised")) ?? "";
  const run = raised.slice(raised.indexOf("run:"));

  it("is a step of the lint job, after check:i18n, next to a plain check:version step", () => {
    expect(raised).not.toBe("");
    const at = (needle: string): number => steps.findIndex((s) => s.includes(needle));
    expect(steps.some((s) => /run: npm run check:version\s*$/u.test(s))).toBe(true);
    expect(at("check:version-raised")).toBeGreaterThan(at("npm run check:i18n"));
  });

  it("runs only for pull requests with base develop", () => {
    expect(raised).toContain("github.event_name == 'pull_request'");
    expect(raised).toContain("github.base_ref == 'develop'");
  });

  it("gets the pull request number through env and never in the script text", () => {
    expect(raised).toMatch(
      /env:\s*\n\s*PR_NUMBER: \$\{\{ github\.event\.pull_request\.number \}\}/u,
    );
    expect(run).toContain("$PR_NUMBER");
    expect(run).not.toContain("${{");
  });

  it("leaves the checkout unchanged: no fetch-depth anywhere, permissions only contents: read", () => {
    expect(ci).not.toContain("fetch-depth");
    expect(ci).not.toMatch(/:\s*write\b/u);
    const perms = [...ci.matchAll(/^[ \t]*permissions:[ \t]*\n((?:[ \t]+\S.*\n?)+)/gmu)];
    expect(perms.length).toBeGreaterThan(0);
    for (const m of perms) expect((m[1] as string).trim()).toBe("contents: read");
  });
});
