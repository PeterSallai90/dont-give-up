import { beforeAll, describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";
import { walkStory, type Lang, type Walk } from "./helpers/story-walk";

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

// #165, "UI texts of the patch round": verbatim. AC 12 puts " n / 6" after the progress label.
const TABLE: Record<string, [string, string]> = {
  "minigame.patch.hint": [
    "Strike the nail when the patch lies flat against the wall.",
    "Akkor üss a szögre, amikor a folt a falhoz simul.",
  ],
  "minigame.patch.action": ["Strike", "Ütés"],
  "minigame.patch.progress": ["Nails", "Szögek"],
  "minigame.patch.result.good": ["The wind finds no way in.", "A szél nem talál rajta rést."],
  "minigame.patch.result.fair": [
    "The patch is up, with a little belly.",
    "Fent van a folt, csak egy kicsit pocakos.",
  ],
  "minigame.patch.result.poor": [
    "The patch hangs on in its own way.",
    "A folt a maga módján tartja magát.",
  ],
};

describe("#165 AC 12: the patch round texts in both languages", () => {
  it.each(Object.entries(TABLE))("%s has the confirmed text in en and hu", (key, [e, h]) => {
    expect(EN[key]).toBe(e);
    expect(HU[key]).toBe(h);
  });
  it("there is no other patch string", () => {
    for (const table of [EN, HU]) {
      const keys = Object.keys(table).filter((k) => k.startsWith("minigame.patch."));
      expect(keys.sort()).toEqual(Object.keys(TABLE).sort());
    }
  });
});

// #165 AC 15, the Narrative table: verbatim.
const LINES: Record<Lang, { tarp: string; sack: string; chest: string }> = {
  en: {
    tarp: "Mira takes the cart tarp, a hammer and nails from the trunk.",
    sack: "Mira ties pine boughs and moss into a mat. In the bench chest she finds a hammer, nails and an old sack to nail over it.",
    chest: "She pulls the bench chest under the hole and climbs up.",
  },
  hu: {
    tarp: "Mira előveszi az utazóládából a szekérponyvát, egy kalapácsot és néhány szöget.",
    sack: "Mira fenyőágakat köt össze, és mohával tömi ki. A padládában talál egy kalapácsot, szögeket és egy régi zsákot, amit rászögezhet.",
    chest: "A padládát a lyuk alá húzza, és felmászik rá.",
  },
};

describe("#165 AC 15: the lead-in line of slot.patch", () => {
  let walk: Walk;
  beforeAll(() => {
    walk = walkStory({ scope: "day1" });
  }, 120_000);

  it.each([
    ["en", true],
    ["en", false],
    ["hu", true],
    ["hu", false],
  ] as const)("%s, trunk %s: one line, then the line with the minigame tag", (lang, trunk) => {
    const arrivals = walk.edges.filter(
      (e) => e.steps.en.minigame === "patch" && walk.nodes[e.to]?.vars.trunk === trunk,
    );
    expect(arrivals.length).toBeGreaterThan(0);
    const text = LINES[lang];
    const want = [
      [trunk ? text.tarp : text.sack, []],
      [text.chest, ["minigame: patch"]],
    ];
    for (const edge of arrivals) {
      const got = edge.steps[lang].lines
        .slice(-2)
        .map((l) => [l.text.trim(), l.tags.filter((t) => t.startsWith("minigame:"))]);
      expect(got).toEqual(want);
    }
  });
});
