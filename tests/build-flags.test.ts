import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { buildInputs, devStubEnabled } from "../tools/build-flags";

describe("#61 AC 12: when the dev stub is compiled in", () => {
  it("the dev server always has it", () => {
    expect(devStubEnabled("serve", {})).toBe(true);
  });
  it("a plain release build (develop publish, local build) does not", () => {
    expect(devStubEnabled("build", {})).toBe(false);
    expect(devStubEnabled("build", { GITHUB_EVENT_NAME: "push" })).toBe(false);
    expect(devStubEnabled("build", { GITHUB_EVENT_NAME: "workflow_dispatch" })).toBe(false);
  });
  it("a pull request build (preview) has it", () => {
    expect(devStubEnabled("build", { GITHUB_EVENT_NAME: "pull_request" })).toBe(true);
  });
  it("DGU_DEV_STUB=1 forces it on; other values do not", () => {
    expect(devStubEnabled("build", { DGU_DEV_STUB: "1" })).toBe(true);
    expect(devStubEnabled("build", { DGU_DEV_STUB: "0" })).toBe(false);
    expect(devStubEnabled("build", { DGU_DEV_STUB: "" })).toBe(false);
  });
});

describe("#132: the build inputs of the preview-only variants page", () => {
  const root = resolve(__dirname, "..");
  const names = (): string[] => {
    const i = buildInputs(true);
    const list = i === undefined ? [] : typeof i === "string" ? [i] : Object.values(i);
    return list.map((p) => (isAbsolute(p) ? p : resolve(root, p)).replace(/\\/gu, "/"));
  };
  it("with the flag off Vite's default is kept: no input is set", () => {
    expect(buildInputs(false)).toBeUndefined();
  });
  it("with the flag on both pages are inputs: index.html and variants.html", () => {
    const n = names();
    expect(n).toHaveLength(2);
    expect(n.some((p) => p.endsWith("/index.html"))).toBe(true);
    expect(n.some((p) => p.endsWith("/variants.html"))).toBe(true);
    for (const p of n) expect(existsSync(p), p).toBe(true);
  });
  it("the flag follows the same rule as the dev stub", () => {
    expect(buildInputs(devStubEnabled("build", {}))).toBeUndefined();
    expect(
      buildInputs(devStubEnabled("build", { GITHUB_EVENT_NAME: "pull_request" })),
    ).toBeDefined();
    expect(buildInputs(devStubEnabled("serve", {}))).toBeDefined();
  });
});
