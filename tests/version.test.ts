import { describe, expect, it } from "vitest";
import { compareVersions, isVersion, VERSION_PATTERN } from "../src/version";

// #130 criteria 1 and 13: one module holds the version pattern, isVersion and compareVersions.
describe("#130 AC 1: the version pattern", () => {
  it.each(["0.0.0", "0.1.0", "1.2.3", "10.20.30", "0.0.10", "0.0.57"])("accepts %s", (v) => {
    expect(VERSION_PATTERN.test(v)).toBe(true);
    expect(isVersion(v)).toBe(true);
  });

  it.each([
    "1.2.3-beta",
    "01.2.3",
    "1.02.3",
    "1.2.03",
    "1.2",
    "1",
    "v1.2.3",
    "1.2.3.4",
    "1.2.x",
    "-1.2.3",
    " 1.2.3",
    "1.2.3 ",
    "1.2.3\n",
    "",
  ])("rejects %j", (v) => {
    expect(VERSION_PATTERN.test(v)).toBe(false);
    expect(isVersion(v)).toBe(false);
  });

  it("rejects values that are not strings", () => {
    for (const v of [undefined, null, 1, 1.2, {}, [], ["1.2.3"], true])
      expect(isVersion(v)).toBe(false);
  });
});

describe("#130 AC 13: compareVersions compares the three parts as numbers", () => {
  it("higher by one, by many, a MAJOR raise: 1", () => {
    expect(compareVersions("0.0.5", "0.0.4")).toBe(1);
    expect(compareVersions("0.0.40", "0.0.4")).toBe(1);
    expect(compareVersions("1.0.0", "0.9.9")).toBe(1);
    expect(compareVersions("0.2.0", "0.1.9")).toBe(1);
  });

  it("equal: 0", () => {
    expect(compareVersions("0.0.4", "0.0.4")).toBe(0);
    expect(compareVersions("1.2.3", "1.2.3")).toBe(0);
  });

  it("lower: -1", () => {
    expect(compareVersions("0.0.4", "0.0.5")).toBe(-1);
    expect(compareVersions("0.9.9", "1.0.0")).toBe(-1);
  });

  it("0.0.10 is higher than 0.0.9 (numbers, not text)", () => {
    expect(compareVersions("0.0.10", "0.0.9")).toBe(1);
    expect(compareVersions("0.0.9", "0.0.10")).toBe(-1);
    expect(compareVersions("0.10.0", "0.9.0")).toBe(1);
  });

  it("0.1.0 is higher than 0.0.57", () => {
    expect(compareVersions("0.1.0", "0.0.57")).toBe(1);
    expect(compareVersions("0.0.57", "0.1.0")).toBe(-1);
  });

  it("throws when either side is not a version", () => {
    expect(() => compareVersions("1.2", "1.2.3")).toThrow();
    expect(() => compareVersions("1.2.3", "1.2.3-beta")).toThrow();
    expect(() => compareVersions("", "0.0.1")).toThrow();
    expect(() => compareVersions("v1.2.3", "v1.2.3")).toThrow();
  });
});
