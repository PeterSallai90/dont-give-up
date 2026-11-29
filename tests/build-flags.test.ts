import { describe, expect, it } from "vitest";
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
