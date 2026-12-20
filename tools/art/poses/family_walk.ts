// Builds the gaunt and mended looks of src/assets/characters/family_walk.svg (#110) from worn.
// Usage: npx tsx tools/art/poses/family_walk.ts (safe to run twice)
//
// Edit the worn art in the SVG and the differences of the other two looks here, then re-run. A
// worn path is named by its first point; a path that is not found stops the script. Every person
// is drawn round x 800 like the standing file, so the coats, Mira's free arm and Dani's hanging arm
// take their differences from character-looks.ts.
import { LOOKS_BY_CHARACTER, type PartEdit } from "../character-looks";
import { runPose, type PoseLooks } from "./pose-file";

type Person = "mira" | "lili" | "dani";
type Look = "gaunt" | "mended";

const SKIN_GAUNT = { skin_worn: "skin_gaunt" };
const SKIN_MENDED = { skin_worn: "skin_mended" };

const standing = (who: Person, look: Look, part: string): PartEdit => {
  const edit = LOOKS_BY_CHARACTER[who]?.edits[look][part];
  if (!edit) throw new Error(`${who} has no ${look} ${part}`);
  return edit;
};

// The coat outline of a standing file: the first replacement of its body part.
const coat = (who: Person, look: Look): [from: string, to: string] => {
  const pair = standing(who, look, "body").replace?.[0];
  if (!pair) throw new Error(`${who} has no ${look} coat`);
  return pair;
};

// Dani's hanging arm: the hand is out of sight in front of him, so the standing file's hand goes.
const DANI_HAND = ["{skin_worn}", "{skin_mended}", "M887 748"];
const withoutHand = (edit: PartEdit): PartEdit => {
  const keep = (s: string): boolean => !DANI_HAND.some((h) => s.includes(h));
  return { ...edit, remove: (edit.remove ?? []).filter(keep), add: (edit.add ?? []).filter(keep) };
};

// A line of one tone (stitches, loose strands).
const line = (tone: string, width: number, d: string): string =>
  `<path d="${d}" fill="none" stroke="{${tone}}" stroke-width="${width}"/>`;

// A darned patch, 19 wide and 18 high, with its top left corner at x, y (as the worn patches).
const patch = (tone: string, x: number, y: number): string[] => [
  `<path d="M${x} ${y} L${x + 19} ${y - 1} L${x + 20} ${y + 17} L${x + 1} ${y + 18} Z"` +
    ` fill="{${tone}}" stroke="{hair.shade}" stroke-width="3"/>`,
  line(
    "hair",
    2.5,
    [
      `M${x - 2} ${y + 5} L${x + 3} ${y + 4}`,
      `M${x - 2} ${y + 13} L${x + 3} ${y + 12}`,
      `M${x + 17} ${y + 4} L${x + 22} ${y + 3}`,
      `M${x + 17} ${y + 12} L${x + 22} ${y + 11}`,
    ].join(" "),
  ),
];

// Mended, from behind: a neat half belt with two buttons across the middle of the back.
const halfBelt = (tone: string, half: number, y: number): string[] => {
  const button = (x: number): string =>
    `<circle cx="${x}" cy="${y}" r="4.5" fill="{snow}" stroke="{deep_shadow.shade}"` +
    ' stroke-width="2.5"/>';
  const [x0, x1] = [800 - half, 800 + half];
  return [
    `<path d="M${x0} ${y - 6} L${x1} ${y - 6} L${x1} ${y + 6} L${x0} ${y + 6} Z" fill="{${tone}}"` +
      ` stroke="{${tone}.shade}" stroke-width="4"/>`,
    button(x0 + 10),
    button(x1 - 10),
  ];
};

// The bow of Lili's mended braids (lili.svg), tied round the braid at x, y.
const bow = (x: number, y: number): string =>
  `<path d="M${x} ${y} C${x - 7} ${y - 9} ${x - 15} ${y - 7} ${x - 14} ${y}` +
  ` C${x - 15} ${y + 7} ${x - 7} ${y + 9} ${x} ${y}` +
  ` C${x + 7} ${y - 9} ${x + 15} ${y - 7} ${x + 14} ${y}` +
  ` C${x + 15} ${y + 7} ${x + 7} ${y + 9} ${x} ${y} Z"` +
  ' fill="{friendly_green}" stroke="{friendly_green.shade}" stroke-width="3"/>';

export const FAMILY_WALK: PoseLooks = (worn) => ({
  parts: [
    "lili_body",
    "lili_accent",
    "lili_ties",
    "lili_head",
    "mira_arm_left",
    "mira_body",
    "mira_accent",
    "mira_head",
    "mira_hand_right",
    "dani_arm_right",
    "dani_body",
    "dani_head",
  ],
  edits: {
    gaunt: {
      lili_body: {
        replace: [
          coat("lili", "gaunt"),
          // the waist seam sags a little (looser)
          [worn("M762 606"), "M761 612 C780 621 820 621 839 612"],
        ],
        add: patch("cold_blue.shade", 814, 640),
      },
      lili_accent: {
        // the scarf wound looser, its end hanging longer
        replace: [
          [
            worn("M790 540"),
            "M790 540 C786 566 785 590 787 612 L809 613 C812 588 813 564 810 540 Z",
          ],
          [worn("M793 592"), "M791 612 L790 622 M798 613 L798 623 M805 613 L806 623"],
        ],
      },
      lili_ties: {
        // hairs that slip out of the braids
        add: [
          line("hair", 5, "M756 540 C746 546 750 556 742 562 M844 552 C854 558 850 568 858 574"),
        ],
      },
      lili_head: {
        recolour: SKIN_GAUNT,
        add: [
          line("hair", 5, "M752 496 C742 504 748 514 740 524 M846 506 C852 516 846 526 850 536"),
        ],
      },
      mira_arm_left: standing("mira", "gaunt", "arm_right"),
      mira_body: {
        replace: [
          coat("mira", "gaunt"),
          // the belt sits lower and looser
          [
            worn("M752 602"),
            "M753 609 C784 617 816 617 847 609 L846 623 C816 630 784 630 754 623 Z",
          ],
        ],
        add: patch("deep_shadow.shade", 757, 672),
      },
      mira_accent: {
        // the faded scarf, its end hanging longer
        replace: [
          [
            worn("M776 500"),
            "M776 500 C769 530 771 560 763 592 L787 597 C796 562 796 530 800 502 Z",
          ],
          [worn("M769 576"), "M766 594 L763 605 M774 595 L772 607 M782 596 L781 607"],
        ],
      },
      mira_head: {
        recolour: SKIN_GAUNT,
        // two more loose strands
        add: [
          line("hair", 5, "M752 472 C742 482 750 494 741 506 M838 480 C844 490 838 500 843 512"),
        ],
      },
      mira_hand_right: { recolour: SKIN_GAUNT },
      dani_arm_right: withoutHand(standing("dani", "gaunt", "arm_left")),
      dani_body: {
        replace: [coat("dani", "gaunt")],
        add: patch("cold_blue.shade", 764, 684),
      },
      dani_head: {
        recolour: SKIN_GAUNT,
        add: [line("hair", 5, "M762 612 C752 618 757 626 750 632")],
      },
    },
    mended: {
      lili_body: {
        remove: [worn("M764 668"), worn("M762 672")],
        replace: [coat("lili", "mended")],
        add: halfBelt("cold_blue", 22, 609),
      },
      lili_accent: {
        // the scarf wound neatly, its end tucked short
        replace: [
          [
            worn("M790 540"),
            "M790 540 C788 552 787 562 788 572 L812 572 C813 562 812 552 810 540 Z",
          ],
          [worn("M793 592"), "M793 572 L793 581 M800 572 L800 581 M807 572 L807 581"],
        ],
      },
      // a small bow of her own green on each braid
      lili_ties: { remove: [worn("M751 591")], add: [bow(760, 591), bow(840, 591)] },
      lili_head: { recolour: SKIN_MENDED, remove: [worn("M848 496")] },
      mira_arm_left: { recolour: SKIN_MENDED },
      mira_body: {
        remove: [worn("M834 660"), worn("M832 665")],
        replace: [coat("mira", "mended")],
        add: halfBelt("deep_shadow", 30, 610),
      },
      mira_accent: { recolour: { scarf_muted: "scarf_full" } },
      mira_head: { recolour: SKIN_MENDED, remove: [worn("M848 470")] },
      mira_hand_right: { recolour: SKIN_MENDED },
      dani_arm_right: withoutHand(standing("dani", "mended", "arm_left")),
      dani_body: {
        remove: [worn("M816 712"), worn("M814 716")],
        replace: [coat("dani", "mended")],
        add: halfBelt("cold_blue", 36, 712),
      },
      dani_head: { recolour: SKIN_MENDED, remove: [worn("M838 614")] },
    },
  },
});

runPose(import.meta.url, "family_walk", FAMILY_WALK);
