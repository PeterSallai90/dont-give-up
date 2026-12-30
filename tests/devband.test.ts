import { describe, expect, it } from "vitest";
import { installDevBand } from "../src/dev/devband";
import { createRegistry } from "../src/minigames/registry";
import { stubModule } from "./helpers/minigame-stubs";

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
  it("#21 AC 13: the picker also answers for an id that has a real module", () => {
    const r = createRegistry();
    const real = stubModule();
    r.register("fire", real);
    installDevBand("?devband=1", r);
    expect(r.get("fire")).toBeDefined();
    expect(r.get("fire")).not.toBe(real);
    expect(r.get("fire")).toBe(r.get("patch"));
  });
  it("#21 AC 13: also for a module registered after the picker", () => {
    const r = createRegistry();
    const real = stubModule();
    installDevBand("?devband=1", r);
    r.register("fire", real);
    expect(r.get("fire")).not.toBe(real);
  });
  it("#21 AC 13: without the parameter a real module answers", () => {
    const r = createRegistry();
    const real = stubModule();
    r.register("fire", real);
    installDevBand("?lang=en", r);
    expect(r.get("fire")).toBe(real);
  });
  it("the stub has no setPaused (does nothing on pause)", () => {
    const r = createRegistry();
    installDevBand("?devband=1", r);
    expect(r.get("fire")?.setPaused).toBeUndefined();
  });
});
