import { describe, expect, it } from "vitest";
import { saveKey } from "../src/platform/save-key";
import { mod } from "./helpers/intro-api";

// Issue #100 AC 2 and ADR 0008 point 1: the key of the device preferences, per base path like the
// save key, so a preview never changes the value on develop.
const ORIGIN = "https://petersallai90.github.io";
const load = (): Promise<{ prefsKey(url: string): string }> =>
  mod("src/platform/prefs-key.ts", ["prefsKey"]);

describe("AC 2: the preferences key per base path", () => {
  it("is namespaced and versioned, with the base path folder", async () => {
    const { prefsKey } = await load();
    expect(prefsKey(`${ORIGIN}/dont-give-up/`)).toBe("dontgiveup.prefs.1:/dont-give-up/");
  });

  it("uses the folder when the page is index.html and ignores query and hash", async () => {
    const { prefsKey } = await load();
    const base = prefsKey(`${ORIGIN}/dont-give-up/`);
    expect(prefsKey(`${ORIGIN}/dont-give-up/index.html`)).toBe(base);
    expect(prefsKey(`${ORIGIN}/dont-give-up/?lang=hu#x`)).toBe(base);
  });

  it("gives develop, a pull request preview and Capacitor distinct keys", async () => {
    const { prefsKey } = await load();
    const keys = [
      prefsKey(`${ORIGIN}/dont-give-up/`),
      prefsKey(`${ORIGIN}/dont-give-up/pr-preview/pr-16/?lang=hu`),
      prefsKey(`${ORIGIN}/dont-give-up/pr-preview/pr-17/`),
      prefsKey("https://localhost/"),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[1]).toBe("dontgiveup.prefs.1:/dont-give-up/pr-preview/pr-16/");
    expect(keys[3]).toBe("dontgiveup.prefs.1:/");
  });

  it("is never the key of the save (the save is deleted on New game, the preference is not)", async () => {
    const { prefsKey } = await load();
    for (const url of [`${ORIGIN}/dont-give-up/`, "https://localhost/"]) {
      expect(prefsKey(url)).not.toBe(saveKey(url));
    }
  });
});
