import { describe, expect, it } from "vitest";
import { bandModule } from "./helpers/light";

// #76 AC 27 and the failure case of AC 10: one constant for the limits, one pure function.

describe("AC 27: HOPE_BANDS and hopeBand", () => {
  it.each([
    [0, "low"],
    [2, "low"],
    [3, "steady"],
    [5, "steady"],
    [6, "bright"],
    [10, "bright"],
  ])("hope %s gives %s", async (hope, band) => {
    expect((await bandModule()).hopeBand(hope)).toBe(band);
  });

  it("HOPE_BANDS names the three bands", async () => {
    const text = JSON.stringify((await bandModule()).HOPE_BANDS);
    for (const b of ["low", "steady", "bright"]) expect(text).toContain(b);
  });
});

describe("AC 10 and 27: a missing, non-number or out-of-range hope is steady, with no error", () => {
  it.each([
    ["missing", undefined],
    ["null", null],
    ["NaN", Number.NaN],
    ["a string", "8"],
    ["a boolean", true],
    ["an object", {}],
    ["below 0", -1],
    ["above 10", 11],
    ["infinity", Number.POSITIVE_INFINITY],
    ["minus infinity", Number.NEGATIVE_INFINITY],
  ])("%s", async (_name, hope) => {
    expect((await bandModule()).hopeBand(hope)).toBe("steady");
  });
});
