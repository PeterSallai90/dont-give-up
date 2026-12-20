import { describe, expect, it } from "vitest";
import { castsForLines } from "../src/game/cast-tag";
import { characterLook, LOOK_START } from "../src/game/character-look";
import {
  castLookApi,
  castTag,
  EMPTY,
  ln,
  VARS,
  type HeldCast,
  type Look,
  type VarLine,
} from "./helpers/figure-api";

// #107 AC 1, 2 and 10: the look of a line and the cast that is held, as pure functions
// (src/game/cast-look.ts, ADR 0009 decision 2 and 3). The replay of every path is in
// tests/story-look-paths.test.ts.

const own = (...ids: string[]): string[] => [castTag(...ids)];

describe("AC 1: LOOK_VARS and lineLook", () => {
  it(
    "LOOK_VARS are warmth, hope and trust, " + "the variables the runner reads with a line",
    async () => {
      const { LOOK_VARS } = await castLookApi();
      expect([...LOOK_VARS]).toEqual(["warmth", "hope", "trust"]);
    },
  );

  it("the look is the one of the values on the line: gaunt up to 7, mended from 14", async () => {
    const { lineLook } = await castLookApi();
    const at = (w: number, h: number, t: number): Look =>
      lineLook({ text: "x", tags: [], vars: { warmth: w, hope: h, trust: t } } as VarLine);
    expect(at(3, 2, 2)).toBe("gaunt"); // 7
    expect(at(3, 2, 3)).toBe("worn"); // 8
    expect(at(4, 4, 5)).toBe("worn"); // 13
    expect(at(5, 4, 5)).toBe("mended"); // 14
    expect(at(0, 0, 0)).toBe("gaunt");
    expect(at(10, 10, 10)).toBe("mended");
  });

  it("agrees with characterLook for the three looks of the fixtures", async () => {
    const { lineLook } = await castLookApi();
    for (const look of ["gaunt", "worn", "mended"] as const) {
      const v = VARS[look];
      expect(characterLook(v.warmth, v.hope, v.trust)).toBe(look);
      expect(lineLook(ln("x", [], look))).toBe(look);
    }
  });

  it("reads the vars of the line and nothing else: tags and text do not change it", async () => {
    const { lineLook } = await castLookApi();
    const a = lineLook(ln("Warm words, mended hearts.", ["cast: mira", "look: mended"], "gaunt"));
    expect(a).toBe("gaunt");
  });

  it("a line without vars never throws and gives the look of the start values", async () => {
    const { lineLook } = await castLookApi();
    const start = characterLook(LOOK_START.warmth, LOOK_START.hope, LOOK_START.trust);
    expect(lineLook({ text: "x", tags: [] } as VarLine)).toBe(start);
    expect(lineLook({ text: "x", tags: [], vars: { warmth: "no" } } as VarLine)).toBe(start);
  });
});

describe("AC 2: the held cast of a step", () => {
  it("a tagged line has its cast, its look from its own values and its scene", async () => {
    const { heldForLines } = await castLookApi();
    const { held, end } = heldForLines(
      [ln("Hello.", ["scene: cabin", ...own("mira", "lili", "dani")], "mended")],
      EMPTY,
    );
    expect(held).toHaveLength(1);
    expect(held[0]).toEqual({ cast: ["mira", "lili", "dani"], look: "mended", scene: "cabin" });
    expect(end).toEqual(held[0]);
  });

  it(
    "every line has an entry, text-less lines " + "too, and the cast equals castsForLines",
    async () => {
      const { heldForLines } = await castLookApi();
      const lines = [
        ln("", ["scene: cabin", ...own("mira")], "worn"),
        ln("One.", [], "mended"),
        ln("", own("mira", "lili")),
        ln("Two.", [], "gaunt"),
        ln("Elsewhere.", ["scene: wood_path"], "worn"),
        ln("Three.", [], "worn"),
      ];
      const { held, end } = heldForLines(lines, EMPTY);
      expect(held).toHaveLength(lines.length);
      const ref = castsForLines(lines);
      expect(held.map((h) => h.cast)).toEqual(ref.casts);
      expect(end.cast).toEqual(ref.end);
    },
  );

  it("a line without a tag keeps the cast and the look, whatever its values are", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines(
      [
        ln("A.", ["scene: cabin", ...own("mira", "lili", "dani")], "worn"),
        ln("B.", [], "mended"),
        ln("C.", [], "gaunt"),
      ],
      EMPTY,
    );
    for (const h of held)
      expect(h).toEqual({ cast: ["mira", "lili", "dani"], look: "worn", scene: "cabin" });
  });

  it("a scene tag without a cast tag clears the cast", async () => {
    const { heldForLines } = await castLookApi();
    const { held, end } = heldForLines(
      [ln("A.", ["scene: cabin", ...own("mira")], "worn"), ln("B.", ["scene: wood_path"], "worn")],
      EMPTY,
    );
    expect(held[1]?.cast).toEqual([]);
    expect(held[1]?.scene).toBe("wood_path");
    expect(end.cast).toEqual([]);
  });

  it("the carry comes into the first line and the empty carry gives an empty cast", async () => {
    const { heldForLines } = await castLookApi();
    const carry: HeldCast = { cast: ["mira"], look: "gaunt", scene: "cabin" };
    expect(heldForLines([ln("A.", [], "mended")], carry).held[0]).toEqual(carry);
    expect(heldForLines([ln("A.", [], "mended")], EMPTY).held[0]?.cast).toEqual([]);
    expect(heldForLines([], carry).end).toEqual(carry);
  });

  it("does not change its input", async () => {
    const { heldForLines } = await castLookApi();
    const lines = Object.freeze([ln("A.", own("mira"), "worn")]);
    const carry = Object.freeze({ ...EMPTY });
    expect(() => heldForLines(lines, carry)).not.toThrow();
  });
});

describe("AC 2 and 10: when the look is read again", () => {
  it("a tag with a family entry that stays in the same scene keeps the held look", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines(
      [
        ln("A.", ["scene: cart_camp", ...own("mira", "lili", "dani")], "worn"),
        ln("B.", own("mira", "lili_tag", "dani"), "mended"),
      ],
      EMPTY,
    );
    expect(held[1]).toEqual({
      cast: ["mira", "lili_tag", "dani"],
      look: "worn",
      scene: "cart_camp",
    });
  });

  it("a new scene reads the look again, also for the same people", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines(
      [
        ln("A.", ["scene: cabin", ...own("mira", "lili", "dani")], "worn"),
        ln("B.", ["scene: wood_path", ...own("mira", "lili", "dani")], "mended"),
      ],
      EMPTY,
    );
    expect(held[1]).toEqual({
      cast: ["mira", "lili", "dani"],
      look: "mended",
      scene: "wood_path",
    });
  });

  it(
    "a cast without any entry of the old one " + "reads the look again (the huddle, the D53 case)",
    async () => {
      const { heldForLines } = await castLookApi();
      const { held } = heldForLines(
        [
          ln("A.", ["scene: cabin", ...own("mira", "lili", "dani")], "worn"),
          ln("B.", own("family_huddle"), "mended"),
        ],
        EMPTY,
      );
      expect(held[1]?.look).toBe("mended");
    },
  );

  it("the first tag after an empty cast reads the look (nobody to keep it for)", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines(
      [
        ln("A.", ["scene: cabin", ...own("mira")], "worn"),
        ln("B.", ["scene: cabin"], "gaunt"),
        ln("C.", own("lili"), "mended"),
      ],
      EMPTY,
    );
    expect(held[2]?.cast).toEqual(["lili"]);
    expect(held[2]?.look).toBe("mended");
  });

  const casesPatch: { name: string; before: string[]; after: string[] }[] = [
    {
      name: "Patch named",
      before: ["mira", "lili", "dani"],
      after: ["mira", "lili", "dani", "dog"],
    },
    { name: "Patch at the gate", before: ["family_walk"], after: ["family_walk", "dog"] },
    { name: "Patch asleep", before: ["family_huddle"], after: ["family_huddle", "dog_sleep"] },
    {
      name: "Patch removed",
      before: ["mira", "lili", "dani", "dog"],
      after: ["mira", "lili", "dani"],
    },
    {
      name: "Patch swapped",
      before: ["family_huddle", "dog"],
      after: ["family_huddle", "dog_sleep"],
    },
    {
      name: "Patch added to a new pose of Lili",
      before: ["mira", "lili_tag", "dani"],
      after: ["mira", "lili_tag", "dani", "dog"],
    },
  ];
  for (const c of casesPatch) {
    for (const [from, to] of [
      ["worn", "mended"],
      ["gaunt", "worn"],
      ["mended", "gaunt"],
    ] as const) {
      it(`AC 10: ${c.name}, ${from} then values for ${to}: the family keeps ${from}`, async () => {
        const { heldForLines } = await castLookApi();
        const { held } = heldForLines(
          [
            ln("Before.", ["scene: cabin", ...own(...c.before)], from),
            ln("Now.", own(...c.after), to),
          ],
          EMPTY,
        );
        expect(held[1]?.cast).toEqual(c.after);
        expect(held[1]?.look).toBe(from);
        expect(held[1]?.scene).toBe("cabin");
      });
    }
  }

  it("AC 10: Patch alone in a new scene does not keep a look he never had", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines(
      [
        ln("A.", ["scene: cabin", ...own("mira", "lili", "dani", "dog")], "worn"),
        ln("B.", ["scene: wood_path", ...own("mira", "lili", "dani", "dog")], "mended"),
      ],
      EMPTY,
    );
    expect(held[1]?.look).toBe("mended");
  });
});

describe("AC 1 and 2: the result does not depend on how the lines are cut into steps", () => {
  const lines: VarLine[] = [
    ln("", ["scene: cart_camp", ...own("mira", "lili", "dani")], "worn"),
    ln("One.", [], "mended"),
    ln("Two.", own("mira", "lili_tag", "dani"), "gaunt"),
    ln("Three.", [], "mended"),
    ln("Four.", own("family_huddle"), "mended"),
    ln("", own("family_huddle", "dog_sleep"), "gaunt"),
    ln("Five.", [], "worn"),
    ln("Six.", ["scene: wood_path", ...own("family_walk")], "gaunt"),
    ln("Seven.", own("family_walk", "dog"), "mended"),
    ln("Eight.", ["scene: cabin_loft"], "mended"),
    ln("Nine.", own("lili"), "worn"),
  ];

  it(
    "two and three pieces, with the end of one " + "as the carry of the next, equal one piece",
    async () => {
      const { heldForLines } = await castLookApi();
      const whole = heldForLines(lines, EMPTY);
      for (let i = 0; i <= lines.length; i++) {
        const a = heldForLines(lines.slice(0, i), EMPTY);
        const b = heldForLines(lines.slice(i), a.end);
        expect([...a.held, ...b.held], `cut at ${i}`).toEqual(whole.held);
        expect(b.end, `cut at ${i}`).toEqual(whole.end);
        for (let j = i; j <= lines.length; j++) {
          const m = heldForLines(lines.slice(i, j), a.end);
          const c = heldForLines(lines.slice(j), m.end);
          expect([...a.held, ...m.held, ...c.held], `cuts at ${i} and ${j}`).toEqual(whole.held);
          expect(c.end).toEqual(whole.end);
        }
      }
    },
  );

  it(
    "the hand-made path has the looks the " + "rule gives: the supper re-reads, Patch keeps",
    async () => {
      const { heldForLines } = await castLookApi();
      const { held } = heldForLines(lines, EMPTY);
      const looks = held.filter((_, i) => i !== 9).map((h) => h.look); // 9: no cast
      expect(looks).toEqual([
        "worn", // tag read
        "worn", // untagged
        "worn", // mira stays
        "worn",
        "mended", // huddle: nobody stays, read again
        "mended", // sleeping Patch: the family keeps
        "mended",
        "gaunt", // new scene
        "gaunt", // Patch at the gate
        "worn", // Lili alone in the loft
      ]);
    },
  );
});
