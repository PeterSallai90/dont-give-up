// Builds the gaunt and mended looks of src/assets/characters/mira_basket.svg (#111) from worn.
// Usage: npx tsx tools/art/poses/mira_basket.ts (safe to run twice)
//
// Edit the worn art in the SVG and the differences of the other two looks here, then re-run. A
// worn path is named by its first point; a path that is not found stops the script. Body, head and
// scarf are those of mira.svg and take their steps from character-looks.ts.
import { LOOKS_BY_CHARACTER, type PartEdit } from "../character-looks";
import { runPose, type PoseLooks } from "./pose-file";

const standing = (look: "gaunt" | "mended", part: string): PartEdit => {
  const edit = LOOKS_BY_CHARACTER["mira"]?.edits[look][part];
  if (!edit) throw new Error(`mira has no ${look} ${part}`);
  return edit;
};

// Gaunt sleeves hang lower at the elbow and are 4 units wider, as in mira.svg. The hands stay
// where they are in every look: one holds the basket, which is the same drawing in all three.
const gauntArm = (from: string, to: string): PartEdit => ({
  recolour: { skin_worn: "skin_gaunt" },
  replace: [
    [from, to],
    ['stroke-width="42"', 'stroke-width="46"'],
    ['stroke-width="36"', 'stroke-width="40"'],
    ['stroke-width="24"', 'stroke-width="28"'],
  ],
});

export const MIRA_BASKET: PoseLooks = (worn) => ({
  parts: ["arm_right", "arm_left", "body", "head", "accent"],
  edits: {
    gaunt: {
      arm_right: gauntArm(
        worn("M750 522"),
        "M750 522 C730 546 705 567 704 587 C703 603 690 602 668 606",
      ),
      arm_left: gauntArm(worn("M850 522"), "M850 522 C873 548 887.5 582 886 614"),
      body: standing("gaunt", "body"),
      head: standing("gaunt", "head"),
      accent: standing("gaunt", "accent"),
    },
    mended: {
      arm_right: standing("mended", "arm_right"),
      arm_left: standing("mended", "arm_left"),
      body: standing("mended", "body"),
      head: standing("mended", "head"),
      accent: standing("mended", "accent"),
    },
  },
});

runPose(import.meta.url, "mira_basket", MIRA_BASKET);
