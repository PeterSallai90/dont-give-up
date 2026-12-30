import { describe, expect, it } from "vitest";
import { createRegistry } from "../src/minigames/registry";
import { stubModule } from "./helpers/minigame-stubs";

describe("#61: the minigame registry", () => {
  it("an empty registry knows no id (release M1: nothing registered)", () => {
    expect(createRegistry().get("fire")).toBeUndefined();
  });
  it("register(id, module) makes get(id) return that module only", () => {
    const r = createRegistry();
    const m = stubModule();
    r.register("fire", m);
    expect(r.get("fire")).toBe(m);
    expect(r.get("patch")).toBeUndefined();
  });
  it("the fallback answers for every id without its own module", () => {
    const r = createRegistry();
    const fb = stubModule();
    r.setFallback(fb);
    expect(r.get("anything")).toBe(fb);
    expect(r.get("fire")).toBe(fb);
  });
  it("#21 AC 13: an override answers for every id, before the real modules", () => {
    const r = createRegistry();
    const over = stubModule();
    r.register("fire", stubModule());
    r.setFallback(stubModule());
    r.setOverride(over);
    expect(r.get("fire")).toBe(over);
    expect(r.get("patch")).toBe(over);
  });
  it("a registered module wins over the fallback", () => {
    const r = createRegistry();
    const m = stubModule();
    r.setFallback(stubModule());
    r.register("fire", m);
    expect(r.get("fire")).toBe(m);
  });
});
