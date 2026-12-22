import { describe, expect, it } from "vitest";
import {
  GLASS_GATE,
  buttonTextContrast,
  letterContrast,
  passesGate,
  ringEdgeContrast,
} from "../tools/art/letter-contrast";
import { contrast, type Rgba } from "./helpers/css";

// #150 AC 6: the letter contrast definition on small made-up pictures. API:
//   GLASS_GATE = { pass: 5.5, limit: 4.5 }
//   letterContrast({ mask, shot, dpr, letter, rects }) => { lowest, single, pixels }
//     mask, shot: { w, h, data } RGBA in device px; mask = the line white on black; shot = the
//     picture with the edge and transparent letters; letter = [r, g, b]; rects = the text line
//     boxes in css px; lowest = the gate value; single = lowest single device pixel;
//     pixels = number of background pixels measured
//   passesGate(lowest) => lowest >= 5.5 (unrounded)
//   ringEdgeContrast(), buttonTextContrast()

const N = 61;
const FROST = [0xec, 0xef, 0xf1] as const;
const DARK = 0x20;
const BRIGHT = 0xd0;
const MID = 30;

/** A grey N x N RGBA picture with some pixels set (x, y relative to the middle). */
function picture(base: number, set: [number, number, number][] = []): Uint8ClampedArray {
  const data = new Uint8ClampedArray(N * N * 4);
  const put = (i: number, v: number): void => data.set([v, v, v, 255], i * 4);
  for (let i = 0; i < N * N; i++) put(i, base);
  for (const [dx, dy, v] of set) put((MID + dy) * N + MID + dx, v);
  return data;
}

function measure(
  dpr: number,
  mask: [number, number, number][],
  shot: [number, number, number][],
): { lowest: number; single: number; pixels: number } {
  const side = N / dpr;
  return letterContrast({
    mask: { w: N, h: N, data: picture(0, mask) },
    shot: { w: N, h: N, data: picture(DARK, shot) },
    dpr,
    letter: FROST,
    rects: [{ x: 0, y: 0, w: side, h: side }],
  });
}

const against = (grey: number): number => contrast([...FROST, 1] as Rgba, [grey, grey, grey, 1]);
const LETTER: [number, number, number][] = [[0, 0, 255]];

describe("#150 AC 6: the gate numbers", () => {
  it("pass is 5.5, the limit 4.5", () => {
    expect(GLASS_GATE).toEqual({ pass: 5.5, limit: 4.5 });
  });
  it("5.49 fails and 5.5 passes, compared unrounded", () => {
    expect(passesGate(5.49)).toBe(false);
    expect(passesGate(5.4999999)).toBe(false);
    expect(passesGate(5.5)).toBe(true);
    expect(passesGate(7)).toBe(true);
  });
});

describe("#150 AC 6: the definition", () => {
  it("an even background gives the WCAG ratio of the letter colour against it", () => {
    const r = measure(1, LETTER, []);
    expect(r.pixels).toBeGreaterThan(0);
    expect(r.lowest).toBeCloseTo(against(DARK), 3);
    expect(r.single).toBeCloseTo(against(DARK), 3);
  });
  it("a bright pixel next to the letter sets the lowest value", () => {
    const r = measure(1, LETTER, [[1, 0, BRIGHT]]);
    expect(r.lowest).toBeCloseTo(against(BRIGHT), 3);
  });
  it("40 % coverage is a letter (102 of 255); under 40 % is not", () => {
    expect(measure(1, [[0, 0, 102]], []).pixels).toBeGreaterThan(0);
    expect(measure(1, [[0, 0, 99]], []).pixels).toBe(0);
  });
  it("a rim pixel of 2 to 40 % is neither letter nor background", () => {
    const r = measure(1, [...LETTER, [1, 0, 51]], [[1, 0, 255]]);
    expect(r.lowest).toBeCloseTo(against(DARK), 3);
  });
  it("a letter pixel is not background, whatever the picture shows there", () => {
    expect(measure(1, LETTER, [[0, 0, 255]]).lowest).toBeCloseTo(against(DARK), 3);
  });
  it("background ends 1.5 css px from the outline: 4 px away does not count", () => {
    expect(measure(1, LETTER, [[4, 0, BRIGHT]]).lowest).toBeCloseTo(against(DARK), 3);
    expect(measure(2, LETTER, [[7, 0, BRIGHT]]).lowest).toBeCloseTo(against(DARK), 3);
    expect(measure(2, LETTER, [[3, 0, BRIGHT]]).single).toBeCloseTo(against(BRIGHT), 3);
  });
  it("the value averages linear light over 1 css px; the single pixel is information", () => {
    const r = measure(3, LETTER, [[2, 0, BRIGHT]]);
    expect(r.single).toBeCloseTo(against(BRIGHT), 3);
    expect(r.lowest).toBeGreaterThan(r.single + 0.5);
    expect(r.lowest).toBeLessThan(against(DARK));
  });
});

describe("#150 AC 6: buttons keep their opaque fill, ring and text 3 : 1 or better", () => {
  it("focus ring against its dark edge, and button text against its fill", () => {
    expect(ringEdgeContrast()).toBeGreaterThanOrEqual(3);
    expect(buttonTextContrast()).toBeGreaterThanOrEqual(3);
  });
});
