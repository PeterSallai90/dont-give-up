import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ART_LOOKS, applyLook, groupBox } from "../tools/art/lib";
import { poseArtTests } from "./helpers/pose-art";

// #112 Part A: lili_reading.svg, Lili kneeling beside the open guest book, in three looks. The ids
// are the ids of lili.svg. The book is not in the file. Size 320 by 320 (plan of #109). She faces
// the viewer's right, where the book is. The sameSize rule keeps her head as big as standing Lili.
poseArtTests({
  id: "lili_reading",
  issue: 112,
  looks: true,
  groups: ["body", "head", "accent", "eyes_open", "face_neutral"],
  lookParts: ["body", "head", "accent"],
  face: "open",
  maxWidth: 320,
  maxHeight: 320,
  sameSize: { group: "head", file: "lili", of: "head" },
});

// The plan says "her face above sheet y 645". The head group (braids included) is 197.9 to 210.1
// high (sameSize) and starts at sheet y 480 or lower (320 high, ending at y 800 to 806), so it
// ends at y 677.9 or lower; the head group cannot be tested against 645. The face groups are.
// The chin has no group of its own; whether it is above 645 is left to the review.
describe("#112: where her face is in lili_reading.svg", () => {
  for (const look of ART_LOOKS) {
    for (const id of ["eyes_open", "face_neutral"]) {
      it(`AC 2: ${look}: ${id} is above sheet y 645, so the story box does not cover it`, () => {
        const svg = applyLook(readFileSync("src/assets/characters/lili_reading.svg", "utf8"), look);
        const box = groupBox(svg, id);
        expect(box?.y1 ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(645);
      });
    }
  }
});
