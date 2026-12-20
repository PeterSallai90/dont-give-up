import { poseArtTests } from "./helpers/pose-art";

// #110 drawing part: family_walk.svg, the family from behind on the footpath and at the gate, in
// three looks. No faces (no eye or face group), no blanket. Placement, fallback and load wait for
// #107 and are tested after it is merged.
poseArtTests({
  id: "family_walk",
  issue: 110,
  looks: true,
  groups: ["mira_body", "mira_head", "lili_body", "lili_head", "dani_body", "dani_head"],
  lookParts: ["mira_head", "lili_head", "dani_head", "mira_body", "lili_body", "dani_body"],
  face: "none",
  maxWidth: 500,
  maxHeight: 467,
});
