import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRaised, versionProblems } from "../tools/version-check";

// #130 criteria 1 and 13: the pure logic behind check:version and check:version-raised.
const pkg = (version: unknown): string => JSON.stringify({ name: "x", version });
const lock = (top: unknown, inner: unknown): string =>
  JSON.stringify({
    name: "x",
    version: top,
    lockfileVersion: 3,
    packages: { "": { version: inner } },
  });

describe("#130 AC 1: versionProblems", () => {
  it.each(["0.0.0", "0.1.0", "1.2.3", "0.0.10"])("%s in all three places passes", (v) => {
    expect(versionProblems(pkg(v), lock(v, v))).toEqual([]);
  });

  it.each(["1.2.3-beta", "01.2.3", "1.2", "v1.2.3", "", 123])(
    "package.json with %j fails and names package.json",
    (v) => {
      const problems = versionProblems(pkg(v), lock(String(v), String(v)));
      expect(problems.length).toBeGreaterThan(0);
      expect(problems.join("\n")).toContain("package.json");
    },
  );

  it("a missing version fails and names package.json", () => {
    const problems = versionProblems(JSON.stringify({ name: "x" }), lock("0.0.1", "0.0.1"));
    expect(problems.join("\n")).toContain("package.json");
  });

  it("text that is not JSON fails and names package.json", () => {
    expect(versionProblems("{ nope", lock("0.0.1", "0.0.1")).join("\n")).toContain("package.json");
  });

  it("the lock file's top-level version differing alone fails and names package-lock.json", () => {
    const problems = versionProblems(pkg("0.0.2"), lock("0.0.1", "0.0.2"));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("package-lock.json");
    expect(problems[0]).not.toContain("packages");
  });

  it('the lock file\'s packages[""] version differing alone fails and names that field', () => {
    const problems = versionProblems(pkg("0.0.2"), lock("0.0.2", "0.0.1"));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("package-lock.json");
    expect(problems[0]).toContain('packages[""]');
  });

  it("both lock fields differing give two problems", () => {
    expect(versionProblems(pkg("0.0.2"), lock("0.0.1", "0.0.1"))).toHaveLength(2);
  });

  it("the real package.json and package-lock.json pass", () => {
    const p = readFileSync("package.json", "utf8");
    const l = readFileSync("package-lock.json", "utf8");
    expect(versionProblems(p, l)).toEqual([]);
  });
});

describe("#130 AC 13: checkRaised", () => {
  const HEAD = "origin/pr-head";
  const BASE = "origin/develop";
  const showing =
    (head: string | Error, base: string | Error) =>
    (ref: string): string => {
      const v = ref === HEAD ? head : base;
      if (v instanceof Error) throw v;
      return v;
    };

  it("a higher head version passes", () => {
    expect(checkRaised(showing(pkg("0.0.5"), pkg("0.0.4")), HEAD, BASE).ok).toBe(true);
    expect(checkRaised(showing(pkg("0.0.10"), pkg("0.0.9")), HEAD, BASE).ok).toBe(true);
    expect(checkRaised(showing(pkg("0.1.0"), pkg("0.0.57")), HEAD, BASE).ok).toBe(true);
    expect(checkRaised(showing(pkg("1.0.0"), pkg("0.9.9")), HEAD, BASE).ok).toBe(true);
  });

  it("the same version fails; the message names both numbers and the fix command", () => {
    const r = checkRaised(showing(pkg("0.0.4"), pkg("0.0.4")), HEAD, BASE);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("0.0.4");
    expect(r.message).toContain("npm version patch --no-git-tag-version");
  });

  it("a lower version fails and names both numbers", () => {
    const r = checkRaised(showing(pkg("0.0.3"), pkg("0.0.8")), HEAD, BASE);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("0.0.3");
    expect(r.message).toContain("0.0.8");
  });

  it("0.0.9 against develop's 0.0.10 fails (numbers, not text)", () => {
    expect(checkRaised(showing(pkg("0.0.9"), pkg("0.0.10")), HEAD, BASE).ok).toBe(false);
  });

  it("show throwing for the head fails, names the head ref, and does not throw", () => {
    const run = (): ReturnType<typeof checkRaised> =>
      checkRaised(showing(new Error("bad ref"), pkg("0.0.4")), HEAD, BASE);
    expect(run).not.toThrow();
    const r = run();
    expect(r.ok).toBe(false);
    expect(r.message).toContain(HEAD);
  });

  it("show throwing for develop fails, names the base ref and says to fetch it", () => {
    const run = (): ReturnType<typeof checkRaised> =>
      checkRaised(showing(pkg("0.0.5"), new Error("bad ref")), HEAD, BASE);
    expect(run).not.toThrow();
    const r = run();
    expect(r.ok).toBe(false);
    expect(r.message).toContain(BASE);
    expect(r.message).toContain("git fetch");
  });

  it("broken JSON on either side fails and names that ref", () => {
    const a = checkRaised(showing("{ nope", pkg("0.0.4")), HEAD, BASE);
    expect(a.ok).toBe(false);
    expect(a.message).toContain(HEAD);
    const b = checkRaised(showing(pkg("0.0.5"), "{ nope"), HEAD, BASE);
    expect(b.ok).toBe(false);
    expect(b.message).toContain(BASE);
  });

  it("a value that is not a version, or a missing one, fails and names the ref", () => {
    for (const bad of [pkg("1.2"), pkg("1.2.3-beta"), pkg(5), JSON.stringify({ name: "x" })]) {
      const a = checkRaised(showing(bad, pkg("0.0.4")), HEAD, BASE);
      expect(a.ok).toBe(false);
      expect(a.message).toContain(HEAD);
      const b = checkRaised(showing(pkg("0.0.5"), bad), HEAD, BASE);
      expect(b.ok).toBe(false);
      expect(b.message).toContain(BASE);
    }
  });
});

describe("#130 AC 1, 13: the scripts in package.json", () => {
  const scripts = (
    JSON.parse(readFileSync("package.json", "utf8")) as {
      scripts: Record<string, string>;
    }
  ).scripts;

  it("check:version and check:version-raised exist", () => {
    expect(scripts["check:version"]).toBeDefined();
    expect(scripts["check:version-raised"]).toBeDefined();
  });

  it("check runs check:version after check:i18n, and not check:version-raised", () => {
    const steps = (scripts["check"] ?? "").split("&&").map((s) => s.trim());
    expect(steps).toContain("npm run check:version");
    expect(steps.indexOf("npm run check:version")).toBeGreaterThan(
      steps.indexOf("npm run check:i18n"),
    );
    expect(steps).not.toContain("npm run check:version-raised");
  });
});
