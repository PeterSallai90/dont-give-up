// Builds the gaunt and mended looks of src/assets/characters/lili_tag.svg (#113) from worn.
// Usage: npx tsx tools/art/poses/lili_tag.ts (safe to run twice)
//
// Edit the worn art in the SVG and the differences of the other two looks here, then re-run. A
// worn path is named by its first point; a path that is not found stops the script. The steps are
// those of lili.svg; the sleeves and the scarf take them from character-looks.ts.
import { LOOKS_BY_CHARACTER, type PartEdit } from "../character-looks";
import { runPose, type PoseLooks } from "./pose-file";

const standing = (look: "gaunt" | "mended", part: string): PartEdit => {
  const edit = LOOKS_BY_CHARACTER["lili"]?.edits[look][part];
  if (!edit) throw new Error(`lili has no ${look} ${part}`);
  return edit;
};

const line = (tone: string, width: number, d: string): string =>
  `<path d="${d}" fill="none" stroke="{${tone}}" stroke-width="${width}"/>`;

const button = (x: number, y: number): string =>
  `<circle cx="${x}" cy="${y}" r="4.5" fill="{snow}" stroke="{deep_shadow.shade}"` +
  ' stroke-width="2.5"/>';

// The shoulder of the raised arm stays up in every look; only the other shoulder changes.
const COAT_GAUNT = [
  "M786 536 C772 540 763 547 759 558 C754 572 756 592 758 614 C755 642 748 680 743 709",
  "C764 717 784 717 800 715 C816 717 837 716 858 707 C852 679 846 642 843 614",
  "C846 590 850 568 844 551 C839 541 828 538 814 536 Z",
].join(" ");
const COAT_MENDED = [
  "M786 536 C775 537 765 539 760 546 C753 557 755 586 758 612 C756 640 750 676 746 704",
  "C766 712 784 712 800 710 C816 712 834 711 855 702 C850 675 845 640 843 612",
  "C846 586 851 561 845 547 C840 538 827 537 814 536 Z",
].join(" ");

const CHEEKS_WORN = ['cx="783" cy="498" rx="8" ry="5"', 'cx="835" cy="497" rx="6" ry="5"'] as const;

export const LILI_TAG: PoseLooks = (worn) => ({
  parts: ["arm_right", "arm_left", "body", "head", "accent"],
  edits: {
    gaunt: {
      arm_right: standing("gaunt", "arm_right"),
      arm_left: standing("gaunt", "arm_left"),
      body: {
        replace: [
          [worn("M786 536"), COAT_GAUNT],
          // the waist seam sags a little (looser)
          [worn("M769 604"), "M768 611 C780 615 795 616 805 616 M810 616 C818 616 825 614 832 611"],
        ],
        // a second darned patch beside the worn one
        add: [
          '<path d="M823 670 L840 668 L843 689 L825 691 Z" fill="{cold_blue.shade}"' +
            ' stroke="{hair.shade}" stroke-width="3"/>',
          line(
            "hair",
            2.5,
            "M821 675 L827 674 M822 685 L828 684 M838 673 L844 672 M840 684 L846 683",
          ),
        ],
      },
      head: {
        recolour: { skin_worn: "skin_gaunt", blush_worn: "blush_gaunt" },
        remove: [worn("M782 488")],
        replace: [
          [CHEEKS_WORN[0], 'cx="783" cy="499" rx="6.5" ry="3.5"'],
          [CHEEKS_WORN[1], 'cx="835" cy="498" rx="5" ry="3.5"'],
        ],
        // the stronger shadow under the eyes and two more loose strands
        add: [
          '<path d="M781 486 C786 495 797 495 802 486 C797 491 786 491 781 486 Z' +
            ' M824 485 C827 493 835 493 839 485 C835 489 828 489 824 485 Z"' +
            ' fill="{skin_gaunt.shade}" stroke="{skin_gaunt.shade}" stroke-width="2"/>',
          line("hair", 5, "M843 460 C848 471 843 481 849 492 M770 456 C766 465 769 473 765 481"),
        ],
      },
      accent: standing("gaunt", "accent"),
    },
    mended: {
      arm_right: {},
      arm_left: {},
      body: {
        // tidier: no patch to see, the coat buttoned, the free shoulder square
        remove: [worn("M766 668"), worn("M764 672")],
        replace: [[worn("M786 536"), COAT_MENDED]],
        add: [button(817, 572), button(818, 630), button(816, 676)],
      },
      head: {
        recolour: { skin_worn: "skin_mended", blush_worn: "blush_mended" },
        // no shadow under the eyes, tidy hair, a bow of her own green on the braid
        remove: [worn("M782 488"), worn("M762 462"), worn("M738 586")],
        replace: [
          [CHEEKS_WORN[0], 'cx="783" cy="498" rx="10" ry="6"'],
          [CHEEKS_WORN[1], 'cx="835" cy="497" rx="7" ry="6"'],
        ],
        add: [
          '<path d="M747 587 C740 578 732 580 733 587 C732 594 740 596 747 587' +
            ' C754 578 762 580 761 587 C762 594 754 596 747 587 Z"' +
            ' fill="{friendly_green}" stroke="{friendly_green.shade}" stroke-width="3"/>',
        ],
      },
      accent: standing("mended", "accent"),
    },
  },
});

runPose(import.meta.url, "lili_tag", LILI_TAG);
