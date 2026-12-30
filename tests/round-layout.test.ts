import { describe, expect, it } from "vitest";
import { HOST_GUARANTEE } from "../src/minigames/host-size";
import { pictureSize, placeBoard, roundSide } from "../src/minigames/round/layout";

// The board and safe box of the stills brief; the real art values come with part B.
const BOARD = { w: 1200, h: 800 };
const SAFE = { x: 600, y: 400, w: 600, h: 400 };
/** Row of 16 px text, and the button column beside the picture. */
const ROW = 22;
const BUTTON_COLUMN = 112;
const TARGET = 44;

describe("#21 AC 9: where the button stands", () => {
  it("beside the picture on low hosts, under it otherwise", () => {
    expect(roundSide({ w: 600, h: 260 })).toBe("beside");
    expect(roundSide({ w: 600, h: 261 })).toBe("under");
    for (const { window, host } of HOST_GUARANTEE) {
      const sideways = window.w > window.h && window.h <= 400;
      if (sideways) expect(roundSide(host), JSON.stringify(window)).toBe("beside");
    }
    expect(roundSide({ w: 340, h: 430 })).toBe("under");
  });
});

describe("#21 AC 9: the picture fits the guaranteed host", () => {
  for (const { window, host } of HOST_GUARANTEE) {
    it.each([1, 2])(`${window.w} x ${window.h}, %i text row(s)`, (rows) => {
      const p = pictureSize(host, rows);
      expect(p.w).toBeGreaterThan(0);
      if (roundSide(host) === "beside") {
        expect(p.w + BUTTON_COLUMN).toBeLessThanOrEqual(host.w);
        expect(p.h + rows * ROW).toBeLessThanOrEqual(host.h);
      } else {
        expect(p.w).toBeLessThanOrEqual(host.w);
        expect(p.h + rows * ROW + TARGET).toBeLessThanOrEqual(host.h);
      }
    });
  }
  it("with two text rows the picture is at least 110 px high at 640 x 360", () => {
    expect(pictureSize({ w: 600, h: 170 }, 2).h).toBeGreaterThanOrEqual(110);
  });
  it("and at least 70 px at 568 x 320", () => {
    expect(pictureSize({ w: 530, h: 130 }, 2).h).toBeGreaterThanOrEqual(70);
  });
  it("a second text row never makes the picture higher", () => {
    for (const { host } of HOST_GUARANTEE) {
      expect(pictureSize(host, 2).h).toBeLessThanOrEqual(pictureSize(host, 1).h);
    }
  });
});

describe("#21 AC 9: the close view is never cut off", () => {
  const pictures = HOST_GUARANTEE.flatMap(({ host }) => [1, 2].map((r) => [host, r] as const));
  it("the safe box lies wholly inside every picture", () => {
    for (const [host, rows] of pictures) {
      const p = pictureSize(host, rows);
      const { scale, x, y } = placeBoard(p, BOARD, SAFE);
      expect(scale).toBeGreaterThan(0);
      const e = 0.5;
      expect(x + SAFE.x * scale).toBeGreaterThanOrEqual(-e);
      expect(y + SAFE.y * scale).toBeGreaterThanOrEqual(-e);
      expect(x + (SAFE.x + SAFE.w) * scale).toBeLessThanOrEqual(p.w + e);
      expect(y + (SAFE.y + SAFE.h) * scale).toBeLessThanOrEqual(p.h + e);
    }
  });
  it("the safe box is not shown small: it takes most of the height or the width it could", () => {
    for (const [host, rows] of pictures) {
      const p = pictureSize(host, rows);
      const { scale } = placeBoard(p, BOARD, SAFE);
      expect(scale).toBeGreaterThanOrEqual(0.7 * Math.min(p.w / SAFE.w, p.h / SAFE.h));
    }
  });
});
