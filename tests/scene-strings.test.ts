import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sceneAltKey } from "../src/game/scene-art";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// #18 AC 14 and 16: the eight picture descriptions. Fails until sceneAltKey exists.

const ids = readdirSync(fileURLToPath(new URL("../src/assets/scenes", import.meta.url)))
  .filter((f) => f.endsWith(".svg") && f.split(".").length === 2)
  .map((f) => f.replace(/\.svg$/u, ""));
const E = en as Record<string, string>;
const H = hu as Record<string, string>;

describe("AC 14: eight scene.<id>.alt keys in both languages", () => {
  it("there are eight scene ids with a file, default among them", () => {
    expect(ids).toHaveLength(8);
    expect(ids).toContain("default");
  });
  it("each key exists and is non-empty in en and hu", () => {
    for (const id of ids) {
      expect(E[`scene.${id}.alt`]?.trim(), `en ${id}`).toBeTruthy();
      expect(H[`scene.${id}.alt`]?.trim(), `hu ${id}`).toBeTruthy();
    }
  });
  it("no other scene.*.alt key exists", () => {
    const keys = Object.keys(E).filter((k) => /^scene\..*\.alt$/u.test(k));
    expect(keys.sort()).toEqual(ids.map((i) => `scene.${i}.alt`).sort());
  });
});

describe("sceneAltKey", () => {
  it("covers every id that has a file", () => {
    for (const id of ids) expect(sceneAltKey(id)).toBe(`scene.${id}.alt`);
  });
  it("an unknown id, a failed picture or the flat colour gives the default key", () => {
    for (const id of ["wood_crash", "", "../x", "flat", "Cabin"]) {
      expect(sceneAltKey(id), id).toBe("scene.default.alt");
    }
  });
});
