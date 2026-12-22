import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { devStubEnabled } from "../tools/build-flags";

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

describe("#150 AC 12: the variants page is gone and stays gone", () => {
  const root = resolve(__dirname, "..");
  const read = (f: string): string => readFileSync(resolve(root, f), "utf8");

  it("has no page, no page code, no data and no measuring tool of the page", () => {
    expect(existsSync(resolve(root, "variants.html"))).toBe(false);
    expect(existsSync(resolve(root, "tools/art/box-variants.ts"))).toBe(false);
    const dev = readdirSync(resolve(root, "src/dev"));
    expect(dev.filter((f) => f.startsWith("variants"))).toEqual([]);
    expect(dev).toContain("devband.ts");
    expect(existsSync(resolve(root, "tools/art/story-box.ts"))).toBe(true);
  });
  it("the build has no input for it", () => {
    for (const f of ["vite.config.ts", "tools/build-flags.ts"])
      expect(read(f), f).not.toMatch(/variants|buildInputs/u);
  });
  it("has no dev.variants string in either language", () => {
    for (const f of ["src/i18n/en.json", "src/i18n/hu.json"])
      expect(read(f), f).not.toContain("dev.variants");
  });
  it("the docs no longer point at the page", () => {
    for (const f of ["tools/art/README.md", "docs/architecture.md", "docs/art-style.md"])
      expect(read(f), f).not.toMatch(/variants\.html|box-variants|variants-(model|data|panel)/u);
  });
});
