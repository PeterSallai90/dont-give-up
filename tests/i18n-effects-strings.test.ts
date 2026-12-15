import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// Issue #100 AC 1, "Strings and assets": the five keys of the extra effects row, final wording
// (the BA decision "Final English reduced-motion line" and the narrative-designer's Hungarian).
const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

const TABLE: Record<string, [string, string]> = {
  "settings.effects.title": ["Extra effects", "Látványeffektek"],
  "settings.effects.on": ["On", "Be"],
  "settings.effects.off": ["Off", "Ki"],
  "settings.effects.note": [
    "Decorations such as falling snow. They never change the story.",
    "Díszítő effektek, például hóesés. A történetet nem befolyásolják.",
  ],
  "settings.effects.reduced": [
    "Your device asks for less motion, so effects are not shown.",
    "Az eszközödön be van kapcsolva a mozgás csökkentése, ezért az effektek nem jelennek meg.",
  ],
};

describe("AC 1: the strings of the extra effects row", () => {
  it.each(Object.entries(TABLE))("%s has the final English and Hungarian text", (key, [e, h]) => {
    expect(EN[key]).toBe(e);
    expect(HU[key]).toBe(h);
  });

  it("the reduced-motion line does not say that the effects stay off (the switch may show On)", () => {
    expect(EN["settings.effects.reduced"]).not.toMatch(/stay off/iu);
  });

  it("the Hungarian row uses one word, effekt, and not the word hatás", () => {
    for (const key of Object.keys(TABLE)) expect(HU[key]).not.toMatch(/hatás/iu);
  });
});
