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
  return [...text.split("\n"), ...(edit.add ?? []).map(named)];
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
    if (variant) {
      worn = (variant[1] ?? "")
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => l.trim());
      shared = body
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
    out = out.slice(0, bodyStart) + rebuilt + out.slice(close);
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
