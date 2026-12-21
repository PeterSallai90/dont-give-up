// Builds the gaunt and mended looks of src/assets/characters/lili_reading.svg (#112) from worn.
// Usage: npx tsx tools/art/poses/lili_reading.ts (safe to run twice)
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

// Gaunt: shoulders lower, the back and the hem looser. Mended: shoulders square, hem as worn.
const COAT_GAUNT = [
  "M800 640 C784 644 771 653 763 667 C749 690 731 710 715 729 C701 745 694 760 692 776",
  "C718 785 760 787 800 786 C828 786 852 785 870 777 C874 760 870 745 857 735",
  "C855 727 857 715 857 703 C857 688 857 672 852 660 C848 648 840 641 826 640 Z",
].join(" ");
const COAT_MENDED = [
  "M800 640 C786 641 771 644 764 654 C752 678 736 705 720 726 C706 742 698 758 696 774",
  "C720 782 760 784 800 783 C826 783 848 782 866 775 C870 758 866 744 854 734",
  "C852 726 854 714 855 702 C857 684 858 662 852 649 C848 642 838 640 826 640 Z",
].join(" ");

const CHEEKS_WORN = ['cx="783" cy="498" rx="8" ry="5"', 'cx="835" cy="497" rx="6" ry="5"'] as const;

export const LILI_READING: PoseLooks = (worn) => ({
  parts: ["arm_left", "body", "arm_right", "head", "accent"],
  edits: {
    gaunt: {
      arm_left: standing("gaunt", "arm_left"),
      arm_right: standing("gaunt", "arm_right"),
      body: {
        replace: [
          [worn("M800 640"), COAT_GAUNT],
          // the waist seam sags a little (looser)
          [worn("M736 713"), "M731 717 C760 731 806 734 852 725"],
        ],
        // a second darned patch, on the knee
        add: [
          '<path d="M840 749 L857 747 L859 765 L842 767 Z" fill="{cold_blue.shade}"' +
            ' stroke="{hair.shade}" stroke-width="3"/>',
          line(
            "hair",
            2.5,
            "M838 754 L843 753 M839 762 L844 761 M855 751 L860 750 M856 760 L861 759",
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
      arm_left: {},
      arm_right: {},
      body: {
        // tidier: no patch to see, the coat buttoned, the shoulders square
        remove: [worn("M722 746"), worn("M720 750")],
        replace: [[worn("M800 640"), COAT_MENDED]],
        add: [button(841, 672), button(845, 703)],
      },
      head: {
        recolour: { skin_worn: "skin_mended", blush_worn: "blush_mended" },
        // no shadow under the eyes, tidy hair, a bow of her own green on the braid
        remove: [worn("M782 488"), worn("M762 462"), worn("M750 588")],
        replace: [
          [CHEEKS_WORN[0], 'cx="783" cy="498" rx="10" ry="6"'],
          [CHEEKS_WORN[1], 'cx="835" cy="497" rx="7" ry="6"'],
        ],
        add: [
          '<path d="M759 588 C752 579 744 581 745 588 C744 595 752 597 759 588' +
            ' C766 579 774 581 773 588 C774 595 766 597 759 588 Z"' +
            ' fill="{friendly_green}" stroke="{friendly_green.shade}" stroke-width="3"/>',
        ],
      },
      accent: standing("mended", "accent"),
    },
  },
});

runPose(import.meta.url, "lili_reading", LILI_READING);
