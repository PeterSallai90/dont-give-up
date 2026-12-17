// Builds the gaunt and mended looks of src/assets/characters/family_huddle.svg (#109) from worn.
// Usage: npx tsx tools/art/poses/family_huddle.ts (safe to run twice)
//
// Edit the worn art in the SVG and the differences of the other two looks here, then re-run. A
// worn path is named by its first point; a path that is not found stops the script. Mira's head
// and scarf are those of mira.svg, so they take their differences from character-looks.ts.
// The heads are split in two groups (head and face), so the hair is drawn only once.
import { LOOKS_BY_CHARACTER, type PartEdit } from "../character-looks";
import { runPose, type PoseLooks } from "./pose-file";

const path = (...pieces: string[]): string => pieces.join(" ");

const SKIN_GAUNT = { skin_worn: "skin_gaunt", blush_worn: "blush_gaunt" };
const SKIN_MENDED = { skin_worn: "skin_mended", blush_worn: "blush_mended" };
// Looser sleeves in gaunt, the same step as in character-looks.ts.
const LOOSE_SLEEVE: [string, string][] = [
  ['stroke-width="42"', 'stroke-width="46"'],
  ['stroke-width="36"', 'stroke-width="40"'],
  ['stroke-width="24"', 'stroke-width="28"'],
];

// Gaunt: the blanket hangs looser and more uneven; mended: it falls in neat, even folds. The
// highest and the lowest line stay, so the three looks have the same height.
const BLANKET_GAUNT = path(
  "M598 700 C610 712 632 738 668 739 C694 739 706 726 724 730 C740 731 750 701 774 699",
  "C790 698 794 711 802 711 C810 711 818 697 836 699 C858 702 866 734 884 741 C902 742",
  "914 734 934 741 C962 747 988 724 1002 710 C1022 732 1021 764 1026 792 C1014 807 994",
  "803 978 792 C966 804 944 805 928 794 C910 805 882 805 864 795 C850 805 822 805 806",
  "796 C786 805 750 804 732 795 C718 805 698 804 684 795 C666 805 634 803 618 792 C604",
  "804 586 806 574 792 C578 764 578 730 598 700 Z",
);
const BLANKET_MENDED = path(
  "M598 694 C612 702 634 725 668 727 C694 727 704 718 722 721 C738 721 748 694 772 692",
  "C788 691 794 701 802 701 C810 701 818 690 836 692 C858 695 866 723 884 729 C902 729",
  "914 723 934 729 C962 735 986 714 1002 704 C1016 730 1018 764 1023 794 C1012 804 996",
  "803 984 794 C968 804 940 805 924 796 C908 805 884 805 868 796 C852 805 820 805 802",
  "797 C784 805 752 805 736 796 C720 805 696 805 680 796 C664 805 636 804 620 794 C608",
  "803 588 804 577 794 C581 764 584 726 598 694 Z",
);
const HEM_GAUNT = path(
  "M577 776 C588 789 602 788 618 775 C636 790 668 789 684 777 C698 789 718 789 732 777",
  "C750 788 786 788 806 778 C822 788 850 788 864 777 C882 789 910 788 928 776 C944 789",
  "966 787 978 775 C994 789 1012 789 1023 776",
);
const HEM_MENDED = path(
  "M580 777 C592 786 606 786 620 777 C638 787 664 787 680 778 C696 787 720 787 736 778",
  "C752 786 784 787 802 779 C820 787 852 786 868 778 C884 787 908 787 924 778 C940 787",
  "968 786 984 777 C998 786 1010 786 1020 777",
);

// Coats: gaunt shoulders lower and sloping, mended shoulders square.
const MIRA_COAT_GAUNT = path(
  "M782 602 C764 608 749 618 744 630 C738 642 738 664 742 730 L900 730 C896 694 871 648",
  "856 630 C849 618 834 608 818 602 Z",
);
const MIRA_COAT_MENDED = path(
  "M782 602 C770 603 752 604 745 611 C736 622 737 652 742 730 L884 730 C880 690 870 630",
  "856 611 C848 604 830 603 818 602 Z",
);
const LILI_COAT_GAUNT = path(
  "M662 674 C632 680 606 700 600 726 C597 744 597 762 599 776 L742 776 L740 698 C726",
  "684 700 674 662 674 Z",
);
const LILI_COAT_MENDED = path(
  "M662 666 C636 667 614 680 604 708 C599 732 598 758 600 776 L742 776 L740 686 C726",
  "672 700 666 662 666 Z",
);
const DANI_COAT_GAUNT = path(
  "M924 696 C960 699 991 714 1000 738 C1003 754 1003 766 1001 776 L856 776 L857 718",
  "C873 702 898 696 924 696 Z",
);
const DANI_COAT_MENDED = path(
  "M924 688 C956 689 984 698 996 722 C1002 744 1002 764 1000 776 L856 776 L858 708 C874",
  "692 898 688 924 688 Z",
);

const button = (cx: number, cy: number, r: number): string => {
  const paint = 'fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"';
  return `<circle cx="${cx}" cy="${cy}" r="${r}" ${paint}/>`;
};

// A line of one tone (stitches, loose strands).
const line = (tone: string, width: number, d: string): string =>
  `<path d="${d}" fill="none" stroke="{${tone}}" stroke-width="${width}"/>`;

// The bow of Lili's mended braids (lili.svg), tied round the braid at x, y.
const bow = (x: number, y: number): string => {
  const at = (points: [number, number][]): string =>
    points.map(([dx, dy]) => `${x + dx} ${y + dy}`).join(" ");
  const d = [
    `M${x} ${y}`,
    `C${at([
      [-7, -9],
      [-15, -7],
      [-14, 0],
    ])}`,
    `C${at([
      [-15, 7],
      [-7, 9],
      [0, 0],
    ])}`,
    `C${at([
      [7, -9],
      [15, -7],
      [14, 0],
    ])}`,
    `C${at([
      [15, 7],
      [7, 9],
      [0, 0],
    ])}`,
    "Z",
  ].join(" ");
  const paint = 'fill="{friendly_green}" stroke="{friendly_green.shade}" stroke-width="3"';
  return `<path d="${d}" ${paint}/>`;
};

const mira = (look: "gaunt" | "mended", part: string): PartEdit => {
  const edit = LOOKS_BY_CHARACTER["mira"]?.edits[look][part];
  if (!edit) throw new Error(`mira has no ${look} ${part}`);
  return edit;
};

export const FAMILY_HUDDLE: PoseLooks = (worn) => ({
  parts: [
    "mira_body",
    "mira_accent",
    "lili_body",
    "dani_body",
    "blanket",
    "mira_arm_right",
    "mira_arm_left",
    "lili_accent",
    "lili_head",
    "lili_face",
    "dani_head",
    "mira_head",
    "mira_face",
  ],
  edits: {
    gaunt: {
      mira_body: {
        replace: [
          [worn("M782 602 C766"), MIRA_COAT_GAUNT],
          // the front edge wraps further over (coat pulled tight)
          [worn("M806 614"), "M806 614 C811 650 813 690 815 726"],
        ],
      },
      mira_accent: mira("gaunt", "accent"),
      lili_body: { replace: [[worn("M662 668"), LILI_COAT_GAUNT]] },
      dani_body: { replace: [[worn("M924 690"), DANI_COAT_GAUNT]] },
      blanket: {
        replace: [
          [worn("M598 696"), BLANKET_GAUNT],
          [worn("M579 777"), HEM_GAUNT],
        ],
        // a second darned patch, on Lili's side
        add: [
          '<path d="M642 753 L665 749 L668 769 L645 773 Z" fill="{cold_blue.shade}"' +
            ' stroke="{hair.shade}" stroke-width="3"/>',
          line(
            "snow",
            2.5,
            "M638 760 L647 759 M640 769 L649 768 M661 754 L670 753 M663 764 L672 763",
          ),
        ],
      },
      mira_arm_right: { recolour: SKIN_GAUNT, replace: LOOSE_SLEEVE },
      mira_arm_left: { recolour: SKIN_GAUNT, replace: LOOSE_SLEEVE },
      lili_accent: {
        // the scarf wound looser
        replace: [
          [
            worn("M768 521"),
            path(
              "M768 519 C788 531 812 531 833 519 C841 531 841 546 834 554",
              "C814 561 792 561 774 554 C764 546 762 528 768 519 Z",
            ),
          ],
          [
            worn("M784 530"),
            "M784 532 L784 555 M797 535 L796 558 M811 535 L811 558 M823 532 L824 555",
          ],
        ],
      },
      lili_head: { recolour: SKIN_GAUNT },
      lili_face: {
        recolour: SKIN_GAUNT,
        replace: [['rx="8" ry="5"', 'rx="6.5" ry="3.5"']],
        // two more loose strands; her eyes are hidden, so there is no eye shadow to draw
        add: [
          line("hair", 5, "M820 481 C819 487 821 492 818 497 M752 508 C746 519 750 530 744 541"),
        ],
      },
      dani_head: {
        recolour: SKIN_GAUNT,
        replace: [['rx="8" ry="5"', 'rx="6.5" ry="3.5"']],
        add: [line("hair", 5, "M830 598 C834 606 830 612 835 620")],
      },
      mira_head: { recolour: SKIN_GAUNT },
      mira_face: mira("gaunt", "head"),
    },
    mended: {
      mira_body: {
        // no patch to see, the coat buttoned
        remove: [worn("M764 660"), worn("M762 665")],
        replace: [[worn("M782 602 C766"), MIRA_COAT_MENDED]],
        add: [button(797, 644, 5), button(797, 678, 5)],
      },
      mira_accent: mira("mended", "accent"),
      lili_body: {
        replace: [[worn("M662 668"), LILI_COAT_MENDED]],
        add: [button(700, 714, 4.5)],
      },
      dani_body: {
        replace: [[worn("M924 690"), DANI_COAT_MENDED]],
        add: [button(915, 714, 4)],
      },
      blanket: {
        remove: [worn("M762 738"), worn("M758 743")],
        replace: [
          [worn("M598 696"), BLANKET_MENDED],
          [worn("M579 777"), HEM_MENDED],
        ],
      },
      mira_arm_right: { recolour: SKIN_MENDED },
      mira_arm_left: { recolour: SKIN_MENDED },
      lili_accent: {},
      lili_head: { recolour: SKIN_MENDED },
      lili_face: {
        recolour: SKIN_MENDED,
        // tidy hair, a soft smile and a bow of her own green on each braid
        remove: [worn("M809 484")],
        replace: [
          ['rx="8" ry="5"', 'rx="10" ry="6"'],
          [worn("M823 509"), "M821 506 C824 512 831 511 833 506"],
        ],
        add: [bow(788, 574), bow(859, 551)],
      },
      dani_head: {
        recolour: SKIN_MENDED,
        remove: [worn("M845 600")],
        replace: [
          ['rx="8" ry="5"', 'rx="10" ry="6"'],
          [worn("M787 628"), "M786 625 C790 631 797 631 801 625"],
        ],
      },
      mira_head: { recolour: SKIN_MENDED },
      mira_face: mira("mended", "head"),
    },
  },
});

runPose(import.meta.url, "family_huddle", FAMILY_HUDDLE);
