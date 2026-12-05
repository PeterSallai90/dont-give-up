import { describe, expect, it } from "vitest";
import { SCENE_BOARD, sceneLoadData } from "../src/game/scene-art";
import { readFileSync } from "node:fs";

describe("scene load options (#18)", () => {
  it("rasterises at board size times resolution", () => {
    expect(sceneLoadData(1.5)).toEqual({
      resolution: 1.5,
      width: SCENE_BOARD.w,
      height: SCENE_BOARD.h,
    });
  });
  it("the scene layer loads with those options", () => {
    const src = readFileSync("src/render/scene-layer.ts", "utf8");
    expect(src).toMatch(/parser: "loadSvg",\s*data: sceneLoadData\(resolution\)/);
  });
});
