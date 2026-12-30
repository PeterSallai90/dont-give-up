import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

// Issue #21, "UI texts of the fire round": verbatim.
const TABLE: Record<string, [string, string]> = {
  "minigame.fire.hint": [
    "Hold to blow, or press to start, press to stop. Keep the flame between the marks.",
    "Nyomva tartva fújsz, vagy egy nyomás indít, egy leállít. A láng legyen a jelek közt.",
  ],
  "minigame.fire.action": ["Blow", "Fújás"],
  "minigame.fire.result.good": ["The fire burns bright and merry.", "Vidáman lobog a tűz."],
  "minigame.fire.result.fair": [
    "A small fire with a big appetite.",
    "Kicsi a tűz, de nagy az étvágya.",
  ],
  "minigame.fire.result.poor": ["More smoke than fire.", "Több a füst, mint a láng."],
};

describe("#21: the fire round texts in both languages", () => {
  it.each(Object.entries(TABLE))("%s has the confirmed text in en and hu", (key, [e, h]) => {
    expect(EN[key]).toBe(e);
    expect(HU[key]).toBe(h);
  });
  it("there is no other fire string", () => {
    for (const table of [EN, HU]) {
      const keys = Object.keys(table).filter((k) => k.startsWith("minigame.fire."));
      expect(keys.sort()).toEqual(Object.keys(TABLE).sort());
    }
  });
});
