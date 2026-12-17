import { describe, expect, it } from "vitest";
import { needsWayBack, onStoryBox } from "../src/dev/variants-model";

describe("way back (#132 round 3)", () => {
  const none = { strip: false, show: false, panel: false, quiet: false };
  it("is needed when no button and no panel is on screen", () => {
    expect(needsWayBack(none)).toBe(true);
  });
  it("is not needed when any control is there", () => {
    expect(needsWayBack({ ...none, strip: true })).toBe(false);
    expect(needsWayBack({ ...none, show: true })).toBe(false);
    expect(needsWayBack({ ...none, panel: true })).toBe(false);
  });
  it("is not given to a picture the tool took on purpose", () => {
    expect(needsWayBack({ ...none, quiet: true })).toBe(false);
  });
  it("a tap on the story box belongs to the game", () => {
    const box = { x: 0, y: 200, w: 800, h: 100 };
    expect(onStoryBox({ x: 400, y: 250 }, box)).toBe(true);
    expect(onStoryBox({ x: 400, y: 197 }, box)).toBe(true);
    expect(onStoryBox({ x: 400, y: 150 }, box)).toBe(false);
  });
});
