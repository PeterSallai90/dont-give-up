import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// #108 AC 9 (and the strings section): the eight sentences of the cast label in both languages.
// They never name the look and never say the family or Patch is asleep; the five of the family
// carry no Patch; the walk sentence is true on the footpath and at the gate, so it names neither;
// the Mira sentence mentions the basket. `npm run check:i18n` checks the keys, this the rules.

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;
const NAMES = [
  "trio",
  "huddle",
  "walk",
  "lili",
  "mira",
  "trio_patch",
  "walk_patch",
  "huddle_patch",
];
const KEYS = NAMES.map((n) => "scene.cast." + n);
const FAMILY = KEYS.slice(0, 5);
const PATCH = KEYS.slice(5);

describe("AC 9: the eight cast sentences exist in both languages", () => {
  it.each(KEYS)("%s is a non-empty sentence in en and hu", (key) => {
    expect(EN[key]?.trim().length, "en").toBeGreaterThan(10);
    expect(HU[key]?.trim().length, "hu").toBeGreaterThan(10);
    expect(HU[key]).not.toBe(EN[key]);
  });

  it("the eight sentences differ from each other in each language", () => {
    for (const d of [EN, HU]) expect(new Set(KEYS.map((k) => d[k])).size).toBe(8);
  });

  it("the existing place texts keep their keys", () => {
    for (const id of ["default", "cart_camp", "cabin", "wood_path", "manor_gate"]) {
      expect(EN["scene." + id + ".alt"], id).toBeTruthy();
      expect(HU["scene." + id + ".alt"], id).toBeTruthy();
    }
  });
});

describe("AC 9 and 10: no look, no asleep", () => {
  const LOOK = /\b(worn|gaunt|mended|ragged|shabby|thin|haggard)\b/iu;
  const LOOK_HU = /(megviselt|kopott|sovány|rongyos|rendbe|megerősödött|elhasznál)/iu;
  const ASLEEP = /(asleep|sleep|sleeping|slumber|alszik|alvó|alszanak|alvás|szunyó|aludni)/iu;
  it.each(KEYS)("%s", (key) => {
    expect(EN[key]).not.toMatch(LOOK);
    expect(HU[key]).not.toMatch(LOOK_HU);
    expect(EN[key]).not.toMatch(ASLEEP);
    expect(HU[key]).not.toMatch(ASLEEP);
  });
});

describe("the family sentences and the Patch sentences", () => {
  it.each(FAMILY)("%s does not mention Patch", (key) => {
    expect(EN[key]).not.toMatch(/patch/iu);
    expect(HU[key]).not.toMatch(/foltos/iu);
  });

  it.each(PATCH)("%s mentions Patch", (key) => {
    expect(EN[key]).toMatch(/Patch/u);
    expect(HU[key]).toMatch(/Foltos/u);
  });

  it("the Mira sentence mentions the basket", () => {
    expect(EN["scene.cast.mira"]).toMatch(/basket/iu);
    expect(HU["scene.cast.mira"]).toMatch(/kosár/iu);
  });

  it("the walk sentences name neither the footpath nor the gate for the family alone", () => {
    expect(EN["scene.cast.walk"]).not.toMatch(/footpath|path|trail|gate|pillar/iu);
    expect(HU["scene.cast.walk"]).not.toMatch(/ösvény|\bút\b|kapu|oszlop/iu);
  });

  it("the walk sentences do not say that all three hold hands (only Mira and Dani do)", () => {
    for (const key of ["scene.cast.walk", "scene.cast.walk_patch"]) {
      expect(EN[key], key).not.toMatch(/hand in hand|holding hands|hands/iu);
      expect(HU[key], key).not.toMatch(/kézen fogva|kézen|kéz/iu);
    }
  });

  it("the walk_patch sentence says Patch is at the gate, the trio_patch one that he sits", () => {
    expect(EN["scene.cast.walk_patch"]).toMatch(/gate/iu);
    expect(HU["scene.cast.walk_patch"]).toMatch(/kapu/iu);
    expect(EN["scene.cast.trio_patch"]).toMatch(/sits/iu);
    expect(HU["scene.cast.trio_patch"]).toMatch(/ül/iu);
  });

  it("the huddle_patch sentence says he lies at their feet", () => {
    expect(EN["scene.cast.huddle_patch"]).toMatch(/lies|curled/iu);
    expect(HU["scene.cast.huddle_patch"]).toMatch(/fekszik/iu);
  });

  it("every sentence names the family members it shows", () => {
    for (const key of [...FAMILY.slice(0, 3), ...PATCH]) {
      for (const name of ["Mira", "Lili", "Dani"]) {
        expect(EN[key], key).toContain(name);
        expect(HU[key], key).toContain(name);
      }
    }
  });
});
