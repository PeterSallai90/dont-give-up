import { describe, expect, it } from "vitest";
import { installDevBand } from "../src/dev/devband";
import { createRegistry } from "../src/minigames/registry";

describe("#61 AC 12: the dev stub is registered only with ?devband=1", () => {
  it("with the parameter every id has a module", () => {
    const r = createRegistry();
    installDevBand("?devband=1", r);
    expect(r.get("fire")).toBeDefined();
    expect(r.get("patch")).toBeDefined();
  });
  it("without the parameter nothing is registered", () => {
    for (const s of ["", "?lang=en", "?devband=0", "?devband="]) {
      const r = createRegistry();
      installDevBand(s, r);
      expect(r.get("fire")).toBeUndefined();
    }
  });
  it("works next to other parameters", () => {
    const r = createRegistry();
    installDevBand("?lang=hu&devband=1", r);
    expect(r.get("fire")).toBeDefined();
  });
  it("the stub has no setPaused (does nothing on pause)", () => {
    const r = createRegistry();
    installDevBand("?devband=1", r);
    expect(r.get("fire")?.setPaused).toBeUndefined();
  });
});
