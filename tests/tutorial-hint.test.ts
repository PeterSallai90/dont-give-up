import { afterEach, describe, expect, it, vi } from "vitest";
import { HINT_KEYS, TUTORIAL_IDS, hintKey } from "../src/game/tutorial-hint";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// Issue #17 AC 1, 6 and 7: the pure mapping from the tags of a line to a hint key.
// Fails until src/game/tutorial-hint.ts lands.

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

afterEach(() => vi.restoreAllMocks());

describe("#17 AC 1: each of the four ids gives its key", () => {
  it("the four ids of the story bible", () => {
    expect([...TUTORIAL_IDS]).toEqual(["slot_costs", "band_result", "night_cost", "leave_cost"]);
  });

  it.each(["slot_costs", "band_result", "night_cost", "leave_cost"])(
    "tutorial: %s gives tutorial.hint.%s",
    (id) => {
      expect(hintKey([`tutorial: ${id}`])).toBe(`tutorial.hint.${id}`);
    },
  );

  it("spacing variants of the tag give the same key", () => {
    expect(hintKey(["tutorial:slot_costs"])).toBe("tutorial.hint.slot_costs");
    expect(hintKey(["tutorial:   night_cost  "])).toBe("tutorial.hint.night_cost");
  });

  it("other tags next to it are ignored", () => {
    expect(hintKey(["scene: cabin", "pov: mira", "tutorial: leave_cost"])).toBe(
      "tutorial.hint.leave_cost",
    );
  });

  it("every HINT_KEYS value exists, non-empty, in en.json and hu.json", () => {
    for (const id of TUTORIAL_IDS) {
      const key = HINT_KEYS[id];
      expect(key).toBe(`tutorial.hint.${id}`);
      expect((EN[key] ?? "").trim(), key).not.toBe("");
      expect((HU[key] ?? "").trim(), key).not.toBe("");
    }
  });
});

describe("#17 AC 6: unknown or empty id shows nothing, console only", () => {
  it("an unknown id gives undefined and exactly one console.warn naming the tag", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(hintKey(["tutorial: nope"])).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("nope");
  });

  it("an empty id gives undefined and exactly one warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(hintKey(["tutorial:"])).toBeUndefined();
    expect(hintKey(["tutorial:   "])).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("an injected warn function is used instead of console.warn", () => {
    const console_ = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const warn = vi.fn();
    expect(hintKey(["tutorial: nope"], warn)).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(console_).not.toHaveBeenCalled();
  });

  it("no tag, or only other tags, gives undefined and no warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(hintKey([])).toBeUndefined();
    expect(hintKey(["scene: cabin", "minigame: fire"])).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it("a valid id never warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    hintKey(["tutorial: slot_costs"]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("#17 AC 7: only the first tutorial tag counts", () => {
  it("two valid tags give the first", () => {
    expect(hintKey(["tutorial: night_cost", "tutorial: slot_costs"])).toBe(
      "tutorial.hint.night_cost",
    );
  });

  it("a bad first tag followed by a valid one shows nothing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(hintKey(["tutorial: nope", "tutorial: slot_costs"])).toBeUndefined();
  });

  it("a valid first tag followed by a bad one shows the first, no warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(hintKey(["tutorial: slot_costs", "tutorial: nope"])).toBe("tutorial.hint.slot_costs");
    expect(warn).not.toHaveBeenCalled();
  });
});
