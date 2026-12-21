/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSceneLayer } from "../src/render/scene-layer";
import { makeApp, parsersAdded, resetPixi } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #93 AC 8: when Pixi unloads a picture that was loaded in two parts, the parser destroys the
// texture and gives the canvas back (width and height 0), so no memory stays on a phone.

beforeEach(() => resetPixi());

describe("the svgParts parser unloads (#93 AC 8)", () => {
  it("destroys the texture with its source and frees the canvas", () => {
    createSceneLayer(makeApp(), new Map([["wood_path.svg", "/assets/wood_path-Qq77.svg"]]));
    const parser = parsersAdded.find((p: any) => p.name === "svgParts");
    const canvas = { width: 2000, height: 1500 };
    const calls: unknown[] = [];
    const texture = {
      source: { resource: canvas },
      destroy: (withSource?: boolean) => calls.push(withSource),
    };
    parser.unload(texture);
    expect(calls).toEqual([true]);
    expect(canvas).toEqual({ width: 0, height: 0 });
  });
});
