import { poseArtTests } from "./helpers/pose-art";

// #114: dog_sleep.svg, Patch asleep, one look, the colours of dog.svg.
poseArtTests({
  id: "dog_sleep",
  issue: 114,
  looks: false,
  groups: ["body", "head", "tail", "eyes_closed"],
  lookParts: [],
  face: "asleep",
  maxWidth: 300,
  maxHeight: 130,
});
