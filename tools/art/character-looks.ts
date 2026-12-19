// Builds the gaunt and mended look variants of a family character from its worn variant (#74).
// Usage: npx tsx tools/art/character-looks.ts <mira|lili|dani...>
//
// The worn variant is the hand-edited source: the first run moves the content of each listed part
// group into <g id="look_worn_<part>">; every run (re)writes <g id="look_gaunt_<part>"> and
// <g id="look_mended_<part>"> from it with the per-look edits below. So edit the worn art in the
// SVG, and the per-look differences here, then re-run. Rules: docs/art-style.md "Character looks
// (#74)". Colours are named tones of CHARACTER_SET (palette.ts), never a hex in this script.
// Elements of a part that carry an id of their own (Lili's mitten groups) stay shared, outside the
// variants. Every edit must match: an anchor that is not found stops the script.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { darkerShade, type ArtLook } from "./lib";
import { CHARACTER_SET } from "./palette";

/** One per-look edit of a part, applied to the worn text in this order. */
export type PartEdit = {
  /** tone name -> tone name (the shade follows the tone). */
  recolour?: Record<string, string>;
  /** translate the coordinates of every element whose text contains one of `match`. */
  move?: { match: string[]; dx: number; dy: number }[];
  /** element lines dropped from the variant: each entry must match at least one line (tones as {name}). */
  remove?: string[];
  /** exact replacements; every `from` must occur at least once (all occurrences are replaced).
   * Tones as {name} work in both `from` and `to`. */
  replace?: [from: string, to: string][];
  /** elements appended at the end of the variant (drawn last inside the part). Tones as {name}. */
  add?: string[];
};

export type CharacterLooks = {
  parts: string[];
  edits: Record<Exclude<ArtLook, "worn">, Record<string, PartEdit>>;
};

const SKIN_GAUNT = { skin_worn: "skin_gaunt", blush_worn: "blush_gaunt" };
const SKIN_MENDED = { skin_worn: "skin_mended", blush_worn: "blush_mended" };
// Looser sleeves in gaunt: each sleeve stroke (rim, outline, fill) 4 units wider.
const LOOSE_SLEEVE: [string, string][] = [
  ['stroke-width="42"', 'stroke-width="46"'],
  ['stroke-width="36"', 'stroke-width="40"'],
  ['stroke-width="24"', 'stroke-width="28"'],
];

// Mira's coat outline in the worn look (the rim path and the coat path share it).
const MIRA_COAT_WORN =
  "M782 494 C768 498 752 502 744 512 C736 522 738 540 742 560 C746 585 752 600 754 612 C744 640 730 680 724 706 C750 714 776 716 800 714 C824 716 850 714 876 706 C870 680 856 640 846 612 C848 600 854 585 858 560 C862 540 864 522 856 512 C848 502 832 498 818 494 Z";
// Gaunt: the shoulders drop and slope, the coat is wrapped tighter at the front and hangs a little
// lower and wider at the hem (looser), the face and the body inside stay the same.
const MIRA_COAT_GAUNT =
  "M782 494 C766 500 751 508 745 519 C738 531 739 547 742 565 C746 589 752 603 754 615 C743 643 728 685 721 713 C748 722 776 723 800 721 C824 723 852 722 879 713 C872 685 857 643 846 615 C848 603 854 589 858 565 C861 547 862 531 855 519 C849 508 834 500 818 494 Z";
// Mended: shoulders square and up (standing straight), hem as worn.
const MIRA_COAT_MENDED =
  "M782 494 C770 495 754 496 745 503 C735 512 736 534 742 556 C746 584 752 600 754 612 C744 640 730 680 724 706 C750 714 776 716 800 714 C824 716 850 714 876 706 C870 680 856 640 846 612 C848 600 854 584 858 556 C864 534 865 512 855 503 C846 496 830 495 818 494 Z";
// Worn details that the looks change (the worn art in mira.svg holds them).
const MIRA_EYE_SHADOW_WORN = "M772 445 C777 448 785 448 790 445 M811 445 C816 448 823 448 828 445";
const MIRA_STRAND_WORN = "M752 414 C746 426 749 438 743 450";
const MIRA_PATCH_WORN = [
  "M762 684 L781 683 L782 701 L763 702 Z",
  "M760 689 L765 688 M760 697 L765 696 M779 688 L784 687 M779 696 L784 695",
];
const MIRA_CHEEKS_WORN = ['cx="771" cy="456" rx="9" ry="5"', 'cx="829" cy="456" rx="9" ry="5"'];

// Lili (#74, after the Mira gate was approved 2026-12-07): the same rules as Mira. Her hands are the
// green mittens (shared, no skin), her accent the green scarf (the same tone in every look).
const LILI_COAT_WORN =
  "M786 536 C774 538 764 542 760 552 C754 566 756 590 758 612 C756 640 750 676 746 704 C766 712 784 712 800 710 C816 712 834 712 854 704 C850 676 844 640 842 612 C844 590 846 566 840 552 C836 542 826 538 814 536 Z";
// Gaunt: shoulders lower and sloping, the coat hangs a little lower and wider at the hem (looser).
const LILI_COAT_GAUNT =
  "M786 536 C772 540 763 547 759 558 C754 572 756 592 758 614 C755 642 748 680 743 709 C764 717 784 717 800 715 C816 717 836 717 857 709 C852 680 845 642 842 614 C844 592 846 572 841 558 C837 547 828 540 814 536 Z";
// Mended: shoulders square and up, hem as worn.
const LILI_COAT_MENDED =
  "M786 536 C775 537 765 539 760 546 C753 557 755 586 758 612 C756 640 750 676 746 704 C766 712 784 712 800 710 C816 712 834 712 854 704 C850 676 844 640 842 612 C845 586 847 557 840 546 C835 539 825 537 814 536 Z";
const LILI_EYE_SHADOW_WORN = "M772 489 C777 492 786 492 791 489 M809 489 C814 492 823 492 828 489";
const LILI_STRAND_WORN = "M760 462 C754 474 758 486 752 498";
const LILI_PATCH_WORN = [
  "M764 668 L781 667 L782 684 L765 685 Z",
  "M762 672 L767 671 M762 680 L767 679 M779 671 L784 670 M779 679 L784 678",
];
const LILI_BRAID_BANDS = "M737 586 L755 586 M845 586 L863 586";
const LILI_CHEEKS_WORN = ['cx="774" cy="498" rx="8" ry="5"', 'cx="826" cy="498" rx="8" ry="5"'];
// Looser sleeves in gaunt (Lili's thinner sleeve strokes, 4 units wider).
const LILI_LOOSE_SLEEVE: [string, string][] = [
  ['stroke-width="30"', 'stroke-width="34"'],
  ['stroke-width="18"', 'stroke-width="22"'],
];

// Dani: his coat is a size too big already; his accent is the #FFD166 hat (shared, unchanged).
const DANI_COAT_WORN =
  "M786 638 C772 640 760 646 756 656 C748 676 744 710 742 740 C740 756 740 768 742 776 C760 782 780 784 800 782 C820 784 840 782 858 776 C860 768 860 756 858 740 C856 710 852 676 844 656 C840 646 828 640 814 638 Z";
const DANI_COAT_GAUNT =
  "M786 638 C771 642 760 650 757 661 C749 680 744 712 741 742 C739 758 739 770 741 779 C760 785 780 787 800 785 C820 787 840 785 859 779 C861 770 861 758 859 742 C856 712 851 680 843 661 C840 650 829 642 814 638 Z";
const DANI_COAT_MENDED =
  "M786 638 C774 639 762 641 757 649 C748 670 744 708 742 740 C740 756 740 768 742 776 C760 782 780 784 800 782 C820 784 840 782 858 776 C860 768 860 756 858 740 C856 708 852 670 843 649 C838 641 826 639 814 638 Z";
const DANI_EYE_SHADOW_WORN = "M775 621 C779 624 787 624 791 621 M809 621 C813 624 821 624 825 621";
const DANI_STRAND_WORN = "M769 582 C765 591 769 599 764 607";
const DANI_PATCH_WORN = [
  "M758 716 L775 715 L776 732 L759 733 Z",
  "M756 720 L761 719 M756 728 L761 727 M773 719 L778 718 M773 727 L778 726",
];
const DANI_CHEEKS_WORN = ['cx="770" cy="620" rx="8" ry="5"', 'cx="830" cy="620" rx="8" ry="5"'];
const DANI_LOOSE_SLEEVE: [string, string][] = [
  ['stroke-width="36"', 'stroke-width="40"'],
  ['stroke-width="24"', 'stroke-width="28"'],
];
// Mended: the sleeve ends higher, its rolled cuff (drawn before the hand) and the whole small hand.
const DANI_MENDED_ARM = (
  sleeveWorn: string,
  sleeveMended: string,
  cuffWorn: string,
  cuff: string[],
  fingersWorn: string,
  hand: string,
): PartEdit => ({
  remove: [fingersWorn, cuffWorn],
  replace: [[sleeveWorn, sleeveMended]],
  add: [...cuff, hand],
});
// Gaunt: the hands pulled into the sleeves against the cold (the fingertips are gone), the cuffs wider.
const DANI_GAUNT_ARM = (cuffWorn: string, cuffGaunt: string): PartEdit => ({
  remove: ["{skin_worn}"],
  replace: [...DANI_LOOSE_SLEEVE, [cuffWorn, cuffGaunt]],
});

export const LOOKS_BY_CHARACTER: Record<string, CharacterLooks> = {
  mira: {
    parts: ["arm_right", "arm_left", "body", "head", "accent"],
    edits: {
      gaunt: {
        arm_right: {
          recolour: SKIN_GAUNT,
          // the arm hangs closer to the body, the sleeve longer and looser
          replace: [
            ["M750 522 C724 548 704 596 704 642", "M750 522 C730 552 716 600 714 648"],
            ...LOOSE_SLEEVE,
          ],
          move: [{ match: ["{skin_worn}", "{skin_worn.shade}"], dx: 10, dy: 5 }],
        },
        arm_left: {
          recolour: SKIN_GAUNT,
          // the hand holds the coat close at the side (coat pulled tight)
          replace: [
            [
              "M846 524 C880 548 900 586 884 612 C877 622 866 626 856 626",
              "M846 524 C872 548 886 586 874 612 C868 622 858 628 848 630",
            ],
            ...LOOSE_SLEEVE,
          ],
          move: [{ match: ["{skin_worn}", "{skin_worn.shade}"], dx: -10, dy: 4 }],
        },
        body: {
          replace: [
            [MIRA_COAT_WORN, MIRA_COAT_GAUNT],
            // the front edge wraps further over (coat pulled tight)
            ["M806 506 C804 560 810 640 815 712", "M806 506 C812 560 817 640 819 719"],
            // the belt sits lower and looser
            [
              "M752 602 C784 609 816 609 848 602 L847 617 C816 623 784 623 753 617 Z",
              "M753 609 C784 617 816 617 847 609 L846 623 C816 630 784 630 754 623 Z",
            ],
            [
              "M814 618 C810 636 806 650 802 660 M818 618 C824 634 828 646 830 656",
              "M814 625 C810 644 805 659 800 670 M818 625 C824 642 828 655 829 666",
            ],
          ],
          // a darned patch low on the coat (tones already in the table)
          add: [
            '<path d="M827 664 L851 662 L853 688 L829 690 Z" fill="{deep_shadow.shade}" stroke="{hair.shade}" stroke-width="3"/>',
            '<path d="M825 670 L831 669 M825 680 L831 679 M849 668 L855 667 M850 679 L856 678 M835 660 L835 666 M845 659 L845 665" fill="none" stroke="{hair}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_GAUNT,
          // the cheeks barely there; the faint worn eye shadow becomes a strong one
          remove: [MIRA_EYE_SHADOW_WORN],
          replace: [
            [MIRA_CHEEKS_WORN[0] as string, 'cx="771" cy="457" rx="7" ry="3.5"'],
            [MIRA_CHEEKS_WORN[1] as string, 'cx="829" cy="457" rx="7" ry="3.5"'],
          ],
          // strong shadow under the eyes (under the eye groups in paint order) and a second and third
          // loose strand beside the worn one
          add: [
            '<path d="M769 443 C775 454 788 454 793 443 C787 449 775 449 769 443 Z M810 443 C815 454 828 454 833 443 C827 449 815 449 810 443 Z" fill="{skin_gaunt.shade}" stroke="{skin_gaunt.shade}" stroke-width="2"/>',
            '<path d="M846 410 C853 420 851 431 857 441 M762 404 C757 414 760 424 755 434" fill="none" stroke="{hair}" stroke-width="5"/>',
          ],
        },
        accent: {
          // the faded scarf, wound looser, its end hanging longer
          replace: [
            [
              "M818 502 C826 526 828 548 823 572 L846 569 C848 546 844 522 836 500 Z",
              "M818 502 C826 530 828 558 822 586 L845 583 C849 556 845 524 836 500 Z",
            ],
            [
              "M827 572 L827 582 M835 571 L836 581 M843 570 L844 580",
              "M826 586 L825 597 M834 585 L834 596 M842 584 L843 594",
            ],
          ],
        },
      },
      mended: {
        arm_right: { recolour: SKIN_MENDED },
        arm_left: { recolour: SKIN_MENDED },
        body: {
          // tidier: no patch to see, the coat buttoned
          remove: MIRA_PATCH_WORN,
          replace: [[MIRA_COAT_WORN, MIRA_COAT_MENDED]],
          add: [
            '<circle cx="811" cy="534" r="5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
            '<circle cx="813" cy="572" r="5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
            '<circle cx="815" cy="646" r="5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_MENDED,
          // rested: no shadow under the eyes, the hair tidy; soft rosy cheeks, a little larger than
          // worn (owner answer round 2, 4b: softer and smaller than round 2). The mended smile is
          // not a part edit: it is look_mended_smile, hand-drawn in face_neutral of the SVG.
          remove: [MIRA_EYE_SHADOW_WORN, MIRA_STRAND_WORN],
          replace: [
            [MIRA_CHEEKS_WORN[0] as string, 'cx="771" cy="456" rx="11" ry="6.5"'],
            [MIRA_CHEEKS_WORN[1] as string, 'cx="829" cy="456" rx="11" ry="6.5"'],
          ],
        },
        // the full brick-red scarf, neat as worn
        accent: { recolour: { scarf_muted: "scarf_full" } },
      },
    },
  },
  lili: {
    parts: ["arm_right", "arm_left", "body", "head", "accent"],
    edits: {
      gaunt: {
        arm_right: { replace: LILI_LOOSE_SLEEVE },
        arm_left: { replace: LILI_LOOSE_SLEEVE },
        body: {
          replace: [
            [LILI_COAT_WORN, LILI_COAT_GAUNT],
            // the waist seam sags a little (looser)
            [
              "M770 604 C780 607 790 608 798 608 M802 608 C810 608 820 607 830 604",
              "M769 611 C779 615 790 616 798 616 M802 616 C810 616 821 615 831 611",
            ],
          ],
          // a second darned patch beside the worn one
          add: [
            '<path d="M819 668 L838 666 L840 688 L821 690 Z" fill="{cold_blue.shade}" stroke="{hair.shade}" stroke-width="3"/>',
            '<path d="M817 673 L823 672 M817 683 L823 682 M836 671 L842 670 M837 682 L843 681 M827 664 L827 670" fill="none" stroke="{hair}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_GAUNT,
          remove: [LILI_EYE_SHADOW_WORN],
          replace: [
            [LILI_CHEEKS_WORN[0] as string, 'cx="774" cy="499" rx="6.5" ry="3.5"'],
            [LILI_CHEEKS_WORN[1] as string, 'cx="826" cy="499" rx="6.5" ry="3.5"'],
          ],
          // a stronger shadow under the eyes, gentler than Mira's (a child), and two more strands
          add: [
            '<path d="M771 487 C776 496 787 496 792 487 C787 492 776 492 771 487 Z M808 487 C813 496 824 496 829 487 C824 492 813 492 808 487 Z" fill="{skin_gaunt.shade}" stroke="{skin_gaunt.shade}" stroke-width="2"/>',
            '<path d="M840 462 C846 474 842 486 848 498 M768 456 C764 466 767 474 763 482" fill="none" stroke="{hair}" stroke-width="5"/>',
          ],
        },
        accent: {
          // the scarf wound looser, its end hanging longer
          replace: [
            [
              "M768 540 C764 560 762 584 766 604 L787 602 C785 582 785 560 789 542 Z",
              "M768 540 C763 566 761 594 765 616 L786 614 C784 592 784 562 789 542 Z",
            ],
            [
              "M771 603 L771 612 M778 603 L778 612 M785 602 L785 611",
              "M770 615 L770 624 M777 615 L777 624 M784 614 L784 623",
            ],
          ],
        },
      },
      mended: {
        arm_right: {},
        arm_left: {},
        body: {
          // tidier: no patch to see, the coat buttoned, shoulders square
          remove: LILI_PATCH_WORN,
          replace: [[LILI_COAT_WORN, LILI_COAT_MENDED]],
          add: [
            '<circle cx="806" cy="570" r="4.5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
            '<circle cx="806" cy="630" r="4.5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
            '<circle cx="806" cy="676" r="4.5" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_MENDED,
          // rested: no shadow under the eyes, the hair tidy, soft cheeks (Mira's approved step); the
          // braids tied with small bows of her own green instead of the plain hair bands
          remove: [LILI_EYE_SHADOW_WORN, LILI_STRAND_WORN, LILI_BRAID_BANDS],
          replace: [
            [LILI_CHEEKS_WORN[0] as string, 'cx="774" cy="498" rx="10" ry="6"'],
            [LILI_CHEEKS_WORN[1] as string, 'cx="826" cy="498" rx="10" ry="6"'],
          ],
          add: [
            '<path d="M746 587 C739 578 731 580 732 587 C731 594 739 596 746 587 C753 578 761 580 760 587 C761 594 753 596 746 587 Z M854 587 C847 578 839 580 840 587 C839 594 847 596 854 587 C861 578 869 580 868 587 C869 594 861 596 854 587 Z" fill="{friendly_green}" stroke="{friendly_green.shade}" stroke-width="3"/>',
          ],
        },
        // the scarf wound neatly, its end tucked short
        accent: {
          replace: [
            [
              "M768 540 C764 560 762 584 766 604 L787 602 C785 582 785 560 789 542 Z",
              "M768 540 C765 553 764 566 766 578 L787 577 C785 565 786 553 789 542 Z",
            ],
            [
              "M771 603 L771 612 M778 603 L778 612 M785 602 L785 611",
              "M771 578 L771 587 M778 578 L778 587 M785 577 L785 586",
            ],
          ],
        },
      },
    },
  },
  dani: {
    parts: ["arm_right", "arm_left", "body", "head"],
    edits: {
      gaunt: {
        arm_right: DANI_GAUNT_ARM(
          "M741 738 C741 743.5 733.4 748 724 748 C714.6 748 707 743.5 707 738 C707 732.5 714.6 728 724 728 C733.4 728 741 732.5 741 738 Z",
          "M743 739 C743 745 734.5 750 724 750 C713.5 750 705 745 705 739 C705 733 713.5 728 724 728 C734.5 728 743 733 743 739 Z",
        ),
        arm_left: DANI_GAUNT_ARM(
          "M859 738 C859 743.5 866.6 748 876 748 C885.4 748 893 743.5 893 738 C893 732.5 885.4 728 876 728 C866.6 728 859 732.5 859 738 Z",
          "M857 739 C857 745 865.5 750 876 750 C886.5 750 895 745 895 739 C895 733 886.5 728 876 728 C865.5 728 857 733 857 739 Z",
        ),
        body: {
          replace: [[DANI_COAT_WORN, DANI_COAT_GAUNT]],
          add: [
            '<path d="M818 734 L836 733 L837 751 L819 752 Z" fill="{cold_blue.shade}" stroke="{hair.shade}" stroke-width="3"/>',
            '<path d="M816 738 L821 737 M816 746 L821 745 M834 737 L839 736 M834 745 L839 744" fill="none" stroke="{hair}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_GAUNT,
          remove: [DANI_EYE_SHADOW_WORN],
          replace: [
            [DANI_CHEEKS_WORN[0] as string, 'cx="770" cy="621" rx="6.5" ry="3.5"'],
            [DANI_CHEEKS_WORN[1] as string, 'cx="830" cy="621" rx="6.5" ry="3.5"'],
          ],
          add: [
            '<path d="M774 619 C778 627 788 627 792 619 C788 623 778 623 774 619 Z M808 619 C812 627 822 627 826 619 C822 623 812 623 808 619 Z" fill="{skin_gaunt.shade}" stroke="{skin_gaunt.shade}" stroke-width="2"/>',
            '<path d="M831 582 C835 591 831 599 836 607" fill="none" stroke="{hair}" stroke-width="5"/>',
          ],
        },
      },
      mended: {
        // the too-big sleeves rolled up neatly, the small hands out of them
        arm_right: DANI_MENDED_ARM(
          "M768 652 C744 672 726 700 724 730",
          "M768 652 C748 670 733 692 729 716",
          "M741 738 C741 743.5 733.4 748 724 748 C714.6 748 707 743.5 707 738 C707 732.5 714.6 728 724 728 C733.4 728 741 732.5 741 738 Z",
          [
            '<path d="M744 723 C744 730 736 735 728 735 C719 735 712 730 712 723 C712 716 719 711 728 711 C736 711 744 716 744 723 Z" fill="{cold_blue}" stroke="{cold_blue.shade}"/>',
            '<path d="M714 721 C722 725 734 725 742 721" fill="none" stroke="{cold_blue.shade}" stroke-width="3"/>',
          ],
          "M713 748 C712 758 720 761 724 754 C727 761 735 759 735 749 Z",
          '<path d="M718 735 C712 744 713 756 722 759 C731 761 739 754 738 744 C737 739 736 737 735 735 Z" fill="{skin_mended}" stroke="{skin_mended.shade}" stroke-width="4"/>',
        ),
        arm_left: DANI_MENDED_ARM(
          "M832 652 C856 672 874 700 876 730",
          "M832 652 C852 670 867 692 871 716",
          "M859 738 C859 743.5 866.6 748 876 748 C885.4 748 893 743.5 893 738 C893 732.5 885.4 728 876 728 C866.6 728 859 732.5 859 738 Z",
          [
            '<path d="M856 723 C856 730 864 735 872 735 C881 735 888 730 888 723 C888 716 881 711 872 711 C864 711 856 716 856 723 Z" fill="{cold_blue}" stroke="{cold_blue.shade}"/>',
            '<path d="M886 721 C878 725 866 725 858 721" fill="none" stroke="{cold_blue.shade}" stroke-width="3"/>',
          ],
          "M887 748 C888 758 880 761 876 754 C873 761 865 759 865 749 Z",
          '<path d="M882 735 C888 744 887 756 878 759 C869 761 861 754 862 744 C863 739 864 737 865 735 Z" fill="{skin_mended}" stroke="{skin_mended.shade}" stroke-width="4"/>',
        ),
        body: {
          remove: DANI_PATCH_WORN,
          replace: [[DANI_COAT_WORN, DANI_COAT_MENDED]],
          add: [
            '<circle cx="806" cy="672" r="4" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
            '<circle cx="806" cy="740" r="4" fill="{snow}" stroke="{deep_shadow.shade}" stroke-width="2.5"/>',
          ],
        },
        head: {
          recolour: SKIN_MENDED,
          remove: [DANI_EYE_SHADOW_WORN, DANI_STRAND_WORN],
          replace: [
            [DANI_CHEEKS_WORN[0] as string, 'cx="770" cy="620" rx="10" ry="6"'],
            [DANI_CHEEKS_WORN[1] as string, 'cx="830" cy="620" rx="10" ry="6"'],
          ],
        },
      },
    },
  },
};

const toneHex = (name: string): string => {
  const t = CHARACTER_SET[name];
  if (!t) throw new Error(`unknown tone ${name}`);
  return t.hex.toUpperCase();
};

/** {name} -> the tone's hex, {name.shade} -> its darker shade. */
export function fillTones(text: string): string {
  return text.replace(/\{([a-z_]+)(\.shade)?\}/g, (_, name: string, shade?: string) =>
    shade ? darkerShade(toneHex(name)) : toneHex(name),
  );
}

/** Translates every coordinate pair of an absolute path, and cx/cy, x/y of an element. */
export function moveElement(el: string, dx: number, dy: number): string {
  const num = (v: number): string => String(Math.round(v * 100) / 100);
  return el
    .replace(/\bd="([^"]*)"/, (_, d: string) => {
      if (/[a-ln-yA]|[^\d\s.,MLCQSTHVZmz-]/.test(d.replace(/[MLCQSTHVZ]/g, "")))
        throw new Error(`only absolute M, L, C, Q, S, T, H, V, Z paths can move: ${d}`);
      return `d="${d
        .replace(/([MLCQSTHVZ])([^MLCQSTHVZ]*)/g, (_m, cmd: string, args: string) => {
          const n = args.trim()
            ? args
                .trim()
                .split(/[\s,]+/)
                .map(Number)
            : [];
          const out =
            cmd === "H"
              ? n.map((v) => v + dx)
              : cmd === "V"
                ? n.map((v) => v + dy)
                : n.map((v, i) => (i % 2 === 0 ? v + dx : v + dy));
          return cmd + out.map(num).join(" ") + (cmd === "Z" ? "" : " ");
        })
        .trim()}"`;
    })
    .replace(/\b(cx|x)="([-\d.]+)"/g, (_, k: string, v: string) => `${k}="${num(Number(v) + dx)}"`)
    .replace(/\b(cy|y)="([-\d.]+)"/g, (_, k: string, v: string) => `${k}="${num(Number(v) + dy)}"`);
}

/** Applies one look's edit to the worn text of a part (element lines, no indentation). */
export function applyEdit(worn: string[], edit: PartEdit = {}): string[] {
  const named = (s: string): string => fillTones(s);
  let lines = [...worn];
  for (const m of edit.move ?? []) {
    const keys = m.match.map(named);
    let hit = 0;
    lines = lines.map((l) => {
      if (!keys.some((k) => l.toUpperCase().includes(k.toUpperCase()))) return l;
      hit++;
      return moveElement(l, m.dx, m.dy);
    });
    if (!hit) throw new Error(`move: no element matches ${m.match.join(", ")}`);
  }
  for (const r of edit.remove ?? []) {
    const key = named(r);
    const kept = lines.filter((l) => !l.includes(key));
    if (kept.length === lines.length) throw new Error(`remove: not found: ${r}`);
    lines = kept;
  }
  let text = lines.join("\n");
  for (const [rawFrom, to] of edit.replace ?? []) {
    const from = named(rawFrom);
    if (!text.includes(from)) throw new Error(`replace: not found: ${rawFrom}`);
    text = text.split(from).join(named(to));
  }
  for (const [fromName, toName] of Object.entries(edit.recolour ?? {})) {
    const pairs: [string, string][] = [
      [toneHex(fromName), toneHex(toName)],
      [darkerShade(toneHex(fromName)), darkerShade(toneHex(toName))],
    ];
    for (const [from, to] of pairs) text = text.replace(new RegExp(from, "gi"), to);
  }
  // no kept line gives no line, not an empty one
  return [...(text ? text.split("\n") : []), ...(edit.add ?? []).map(named)];
}

/** Rebuilds the look variants of the listed parts in one character file. */
export function buildLooks(svg: string, spec: CharacterLooks): string {
  let out = svg;
  for (const part of spec.parts) {
    const open = new RegExp(`^( *)<g id="${part}"[^>]*>\\n`, "m").exec(out);
    if (!open) throw new Error(`part group not found: ${part}`);
    const indent = open[1] ?? "";
    const bodyStart = open.index + open[0].length;
    const close = out.indexOf(`\n${indent}</g>`, bodyStart);
    if (close < 0) throw new Error(`end of part not found: ${part}`);
    const body = out.slice(bodyStart, close + 1);
    const inner = indent + "  ";
    const variant = new RegExp(
      `^${inner}<g id="look_worn_${part}">\\n([\\s\\S]*?)^${inner}</g>\\n`,
      "m",
    ).exec(body);
    let worn: string[];
    let shared: string[];
    // Shared shapes that stand before the look groups stay there: they are painted under them.
    let under = "";
    if (variant) {
      worn = (variant[1] ?? "")
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => l.trim());
      under = body.slice(0, body.search(new RegExp(`^${inner}<g id="look_`, "m")));
      shared = body
        .slice(under.length)
        .replace(
          new RegExp(
            `^${inner}<g id="look_(gaunt|worn|mended)_${part}"[\\s\\S]*?^${inner}</g>\\n`,
            "gm",
          ),
          "",
        )
        .split("\n")
        .filter((l) => l.trim());
    } else {
      // First run: elements with an id of their own (one-line or multi-line groups) stay shared.
      const lines = body.split("\n").filter((l) => l.trim());
      worn = [];
      shared = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i] as string;
        if (/\bid="/.test(l) && l.startsWith(inner + "<")) {
          const block = [l];
          if (!/\/>\s*$|<\/g>\s*$/.test(l)) {
            while (i + 1 < lines.length && !(lines[i] as string).startsWith(inner + "</g>")) {
              i++;
              block.push(lines[i] as string);
            }
          }
          shared.push(...block);
        } else worn.push(l.trim());
      }
    }
    const v = (look: ArtLook, lines: string[]): string =>
      [
        `${inner}<g id="look_${look}_${part}"${look === "worn" ? "" : ' display="none"'}>`,
        ...lines.map((l) => inner + "  " + l),
        `${inner}</g>`,
      ].join("\n");
    const rebuilt = [
      v("worn", worn),
      v("gaunt", applyEdit(worn, spec.edits.gaunt[part])),
      v("mended", applyEdit(worn, spec.edits.mended[part])),
      ...shared,
    ].join("\n");
    out = out.slice(0, bodyStart) + under + rebuilt + out.slice(close);
  }
  return out;
}

function main(names: string[]): void {
  if (names.length === 0) {
    console.log("usage: tsx tools/art/character-looks.ts <mira|lili|dani...>");
    process.exit(1);
  }
  for (const name of names) {
    const spec = LOOKS_BY_CHARACTER[name];
    if (!spec) throw new Error(`no looks defined for ${name}`);
    const path = `src/assets/characters/${name}.svg`;
    const before = readFileSync(path, "utf8");
    const after = buildLooks(before, spec);
    writeFileSync(path, after, "utf8");
    console.log(`${path}: ${before === after ? "unchanged" : "written"} (${after.length} bytes)`);
  }
}

const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2));
}
