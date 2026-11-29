import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

const TABLE: Record<string, [string, string]> = {
  "minigame.retry": ["Try again", "Még egyszer"],
  "minigame.host.label": ["Minigame", "Minijáték"],
  "story.continue": ["Continue", "Tovább"],
  "dev.band.poor": ["Poor", "Gyenge"],
  "dev.band.fair": ["Fair", "Közepes"],
  "dev.band.good": ["Good", "Jó"],
};

describe("#61 AC 13 and 12: hand-off strings in both languages", () => {
  it.each(Object.entries(TABLE))("%s has the confirmed text in en and hu", (key, [e, h]) => {
    expect(EN[key]).toBe(e);
    expect(HU[key]).toBe(h);
  });
});
