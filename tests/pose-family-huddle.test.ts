import { poseArtTests } from "./helpers/pose-art";

// #109 Part A: family_huddle.svg, Mira, Lili and Dani under one blanket, in three looks.
poseArtTests({
  id: "family_huddle",
  issue: 109,
  looks: true,
  groups: [
    "mira_body",
    "mira_head",
    "lili_body",
    "lili_head",
    "dani_body",
    "dani_head",
    "blanket",
    "eyes_open",
    "face_neutral",
  ],
  lookParts: ["mira_head", "lili_head", "dani_head", "mira_body", "blanket"],
  face: "open",
  maxWidth: 460,
  maxHeight: 360,
  sameSize: { group: "mira_head", file: "mira", of: "head" },
});
