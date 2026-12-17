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

describe("#112: where her face is in lili_reading.svg", () => {
  for (const look of ART_LOOKS) {
    it(`AC 2: ${look}: the head is above sheet y 645, so the story box does not cover it`, () => {
      const svg = applyLook(readFileSync("src/assets/characters/lili_reading.svg", "utf8"), look);
      const head = groupBox(svg, "head");
      expect(head?.y1 ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(645);
    });
  }
});
