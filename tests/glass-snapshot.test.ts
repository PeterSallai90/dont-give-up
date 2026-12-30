import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { isCastId, type CastId } from "../src/game/cast-tag";
import { figurePlan } from "../src/game/figure-plan";
import { GLASS_OVERRIDES, wantsGlass } from "../src/game/box-glass";
import { storyScreens, type BoxScreen } from "../tools/art/story-box";

// #150 AC 3 and AC 6: tools/art/glass-snapshot.json, the one committed file. Format:
//   { head: { version, commit, browser, probe, windows, ratios, lights, kept },
//     rows: [{ scene, cast, kind: "line"|"menu", options (0 for a line), lang, window: "WxH",
//              dog: "none"|"ours", box: [x, y, w, h], screens, cover, bg: 50|90 }],
//     contrast: [{ scene, kind, window, lang, dog, look, light, ratio, lowest, single }] }
// light (#76 AC 12) = the hope band the screen was measured at; head.lights names all three.
// dog "none": every screen of the story walk with Patch taken out of the cast. dog "ours": the
// screens whose cast has Patch, with him. screens = how many walk screens the row stands for.
// The head proves a full run (AC 6): windows and ratios = what the run that wrote the file
// measured, commit = where it measured, kept = rows and contrast values taken over from an
// earlier file (0 in the committed file; a --windows or --boxes-only run leaves it above 0).

const root = resolve(__dirname, "..");
const PATH = resolve(root, "tools/art/glass-snapshot.json");
const WINDOWS = ["640x360", "667x375", "800x300", "800x360", "844x390", "844x340"];
const LANGS = ["en", "hu"] as const;
const RATIOS = [2, 2.25, 2.5, 2.625, 2.75, 3, 3.5];
const LOOKS = ["gaunt", "worn", "mended"];
const LIGHTS = ["low", "steady", "bright"];

interface Row {
  scene: string;
  cast: string;
  kind: "line" | "menu";
  options: number;
  lang: "en" | "hu";
  window: string;
  dog: "none" | "ours";
  box: [number, number, number, number];
  screens: number;
  bg: 50 | 90;
}
interface Contrast {
  scene: string;
  kind: "line" | "menu";
  window: string;
  lang: "en" | "hu";
  dog: "none" | "ours";
  look: string;
  light: string;
  ratio: number;
  lowest: number;
}
interface Snapshot {
  head: {
    version: string;
    commit: string;
    browser: string;
    probe: number;
    windows: string[];
    ratios: number[];
    lights: string[];
    kept: number;
  };
  rows: Row[];
  contrast: Contrast[];
}

const files = new Set<CastId>(
  readdirSync(resolve(root, "src/assets/characters"))
    .map((f) => f.replace(/\.svg$/u, ""))
    .filter(isCastId),
);
const isDog = (c: string): boolean => c === "dog" || c === "dog_sleep";
const noDog = (cast: string): string =>
  cast
    .split(" ")
    .filter((c) => !isDog(c))
    .join(" ");

/** The rule on a row of the file: its planned figures and its measured box. */
function rule(r: Row, cast = r.cast, overrides?: Parameters<typeof wantsGlass>[1]): boolean {
  const [w, h] = r.window.split("x").map(Number) as [number, number];
  const [x, y, bw, bh] = r.box;
  const figures = figurePlan(
    r.scene,
    { cast: cast.split(" ").filter(isCastId), look: "worn" },
    files,
  );
  return wantsGlass(
    { scene: r.scene, figures, kind: r.kind, view: { w, h }, box: { x, y, w: bw, h: bh } },
    overrides,
  );
}

let snap: Snapshot = { head: {} as Snapshot["head"], rows: [], contrast: [] };
beforeAll(() => {
  expect(existsSync(PATH), "tools/art/glass-snapshot.json is committed").toBe(true);
  snap = JSON.parse(readFileSync(PATH, "utf8")) as Snapshot;
});
const sum = (rows: Row[]): number => rows.reduce((n, r) => n + r.screens, 0);
const where = (r: Row): string =>
  [r.window, r.lang, r.scene, r.cast, r.kind, r.options, r.box[3]].join(" ");

describe("#150 AC 3 (b): the committed snapshot", () => {
  it("has a head, the six sideways windows, both languages, and no 568 x 320", () => {
    for (const k of ["version", "commit", "browser"] as const) expect(snap.head[k], k).toBeTruthy();
    expect(typeof snap.head.probe).toBe("number");
    expect([...new Set(snap.rows.map((r) => r.window))].sort()).toEqual([...WINDOWS].sort());
    expect([...new Set(snap.rows.map((r) => r.lang))].sort()).toEqual([...LANGS]);
  });
  it("every row has a box, a screen count, and dog none rows have no Patch", () => {
    for (const r of snap.rows) {
      expect(r.box, where(r)).toHaveLength(4);
      expect(r.screens, where(r)).toBeGreaterThan(0);
      expect([50, 90], where(r)).toContain(r.bg);
      expect(r.cast.split(" ").some(isDog), where(r)).toBe(r.dog === "ours");
    }
  });
  it("the stored 50 or 90 is what the rule says for the stored box", () => {
    const wrong = snap.rows.filter((r) => (r.bg === 50) !== rule(r, r.cast, GLASS_OVERRIDES));
    expect(wrong.map(where)).toEqual([]);
  });
  it("a screen of the walk that is absent from the file is 90 %: the rule does not fire", () => {
    const key = (s: BoxScreen, cast: string, window: string, dog: string): string =>
      [s.scene, cast, s.options?.length ?? 0, s.lang, window, dog].join("|");
    const have = new Set(
      snap.rows.map((r) => [r.scene, r.cast, r.options, r.lang, r.window, r.dog].join("|")),
    );
    const fired: string[] = [];
    for (const s of storyScreens()) {
      if (s.scene === "" || s.cast === "") continue;
      const kind = s.options ? "menu" : "line";
      const variants: [string, "none" | "ours"][] = [[noDog(s.cast), "none"]];
      if (noDog(s.cast) !== s.cast) variants.push([s.cast, "ours"]);
      for (const window of WINDOWS)
        for (const [cast, dog] of variants) {
          if (cast === "" || have.has(key(s, cast, window, dog))) continue;
          // The highest stored box of this kind and window stands in for the unmeasured one.
          const high = snap.rows
            .filter((r) => r.window === window && r.kind === kind)
            .sort((a, b) => b.box[3] - a.box[3])[0];
          expect(high, "a box for " + window + " " + kind).toBeDefined();
          const probe: Row = { ...(high as Row), scene: s.scene, cast };
          if (rule(probe)) fired.push(key(s, cast, window, dog));
        }
    }
    expect([...new Set(fired)]).toEqual([]);
  }, 120_000);
});

// #150 AC 3 (a), by the BA decision on B1 (comment 7930600180): literal windows, box heights and
// counts. The expectation never asks the rule or reads the stored state.
describe("#150 AC 3 (a): without Patch, what is see-through, written by hand", () => {
  const is = (r: Row, scene: string, kind: "line" | "menu", options = 0): boolean =>
    r.scene === scene && r.kind === kind && r.options === options;
  const tall = (r: Row): boolean => Math.abs(r.box[3] - 197) < 1.5;
  const low = (r: Row): boolean => Math.abs(r.box[3] - 152) < 1.5;
  const huddle = (r: Row): boolean =>
    is(r, "cart_camp", "line") && r.cast.split(" ").includes("family_huddle");
  const expected: Record<string, (r: Row) => boolean> = {
    "640x360": (r) => is(r, "cabin", "menu", 5) && tall(r),
    "667x375": (r) => is(r, "cabin", "menu", 5) && tall(r),
    "800x300": (r) => is(r, "cabin", "menu", 5) || is(r, "cabin", "menu", 4) || huddle(r),
    "800x360": () => false,
    "844x390": () => false,
  };
  const none = (window: string, lang: string): Row[] =>
    snap.rows.filter((r) => r.dog === "none" && r.window === window && r.lang === lang);

  for (const [window, glass] of Object.entries(expected))
    for (const lang of LANGS)
      it(window + " " + lang + ": exactly the named screens are 50 %", () => {
        const rows = none(window, lang);
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows) {
          // The stored state may differ by a "solid" row; the test above binds it to the rule.
          expect(rule(r, r.cast, {}), where(r)).toBe(glass(r));
        }
      });

  for (const window of ["640x360", "667x375"]) {
    it(window + " hu: 5 cabin menus of 5, all on the 197 px box", () => {
      const menus = none(window, "hu").filter((r) => is(r, "cabin", "menu", 5));
      expect(sum(menus)).toBe(5);
      expect(sum(menus.filter(tall))).toBe(5);
    });
    it(window + " en: 3 cabin menus of 5 on 197 px, 2 on 152 px", () => {
      const menus = none(window, "en").filter((r) => is(r, "cabin", "menu", 5));
      expect(sum(menus)).toBe(5);
      expect(sum(menus.filter(tall))).toBe(3);
      expect(sum(menus.filter(low))).toBe(2);
    });
  }
  for (const lang of LANGS)
    it("800x300 " + lang + ": 5 menus of 5, 14 menus of 4, 3 huddle lines at the cart", () => {
      const rows = none("800x300", lang);
      const menus5 = rows.filter((r) => is(r, "cabin", "menu", 5));
      const menus4 = rows.filter((r) => is(r, "cabin", "menu", 4));
      expect(sum(menus5)).toBe(5);
      expect(sum(menus4)).toBe(14);
      for (const r of [...menus5, ...menus4]) expect(low(r), where(r)).toBe(true);
      expect(sum(rows.filter(huddle))).toBe(3);
    });
});

describe("#150 AC 3: the Patch column differs on the sleeping Patch night lines only", () => {
  const differing = (): Row[] =>
    snap.rows.filter((r) => r.dog === "ours" && rule(r, r.cast, {}) !== rule(r, noDog(r.cast), {}));
  it("only cabin lines with dog_sleep, and only on the two short windows", () => {
    const rows = differing();
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect([r.scene, r.kind], where(r)).toEqual(["cabin", "line"]);
      expect(r.cast.split(" "), where(r)).toContain("dog_sleep");
      expect(["800x300", "844x340"], where(r)).toContain(r.window);
      expect(rule(r, r.cast, {}), where(r)).toBe(true);
    }
  });
  for (const lang of LANGS)
    it("31 lines in " + lang + " at 800 x 300", () => {
      expect(sum(differing().filter((r) => r.window === "800x300" && r.lang === lang))).toBe(31);
    });
  it("844 x 340 has some too (the count is the tool's)", () => {
    expect(differing().some((r) => r.window === "844x340")).toBe(true);
  });
});

describe("#150 AC 6: the committed numbers are one full run", () => {
  it("the head names the six windows measured by the run", () => {
    expect([...(snap.head.windows ?? [])].sort()).toEqual([...WINDOWS].sort());
  });
  it("the head names the seven gated ratios, and ratio 1 is not among them", () => {
    expect(snap.head.ratios).toEqual(RATIOS);
  });
  it("no row and no value is kept from an earlier run", () => {
    expect(snap.head.kept).toBe(0);
  });
  it("every value is at one of the seven ratios, and every window has values or no 50 %", () => {
    expect(snap.contrast.filter((c) => !RATIOS.includes(c.ratio))).toEqual([]);
    for (const window of WINDOWS)
      expect(
        snap.contrast.some((c) => c.window === window),
        window,
      ).toBe(snap.rows.some((r) => r.window === window && r.bg === 50));
  });
  it("the head names the three hope bands measured by the run (#76 AC 12)", () => {
    expect(snap.head.lights).toEqual(LIGHTS);
  });
  it("every value is at one of the three hope bands (#76 AC 12)", () => {
    expect(snap.contrast.filter((c) => !LIGHTS.includes(c.light))).toEqual([]);
  });
  it("every see-through row is measured at all seven ratios, three looks and three bands", () => {
    const key = (x: Row | Contrast, ratio: number, look: string, light: string): string =>
      [x.scene, x.kind, x.window, x.lang, x.dog, look, light, ratio].join(" ");
    const have = new Set(snap.contrast.map((c) => key(c, c.ratio, c.look, c.light)));
    const missing = snap.rows
      .filter((r) => r.bg === 50)
      .flatMap((r) =>
        RATIOS.flatMap((ratio) =>
          LOOKS.flatMap((look) => LIGHTS.map((light) => key(r, ratio, look, light))),
        ),
      )
      .filter((k) => !have.has(k));
    expect([...new Set(missing)]).toEqual([]);
  });
  it("a value under 5.5 (unrounded) has a solid row for its scene and kind", () => {
    expect(snap.contrast.length).toBeGreaterThan(0);
    const low = snap.contrast.filter((c) => !(c.lowest >= 5.5));
    expect(low.filter((c) => GLASS_OVERRIDES[c.scene]?.[c.kind] !== "solid")).toEqual([]);
  });
});

// #166 AC 12: red until the full contrast run with --write (step 10 of the technical plan).
describe("#166 AC 12: every see-through cabin menu is measured with every stove state", () => {
  const FIRES = ["cold", "poor", "fair", "good"];

  it("the head names the four stove states of the run", () => {
    expect((snap.head as { fires?: string[] }).fires).toEqual(FIRES);
  });

  it("all seven ratios, three looks, three bands, cold, poor, fair and good", () => {
    const key = (x: Row | Contrast, rest: unknown[]): string =>
      [x.kind, x.window, x.lang, x.dog, ...rest].join(" ");
    const have = new Set(
      snap.contrast
        .filter((c) => c.scene === "cabin")
        .map((c) => key(c, [c.look, c.light, c.ratio, (c as { fire?: string }).fire])),
    );
    const menus = snap.rows.filter((r) => r.scene === "cabin" && r.kind === "menu" && r.bg === 50);
    expect(menus.length).toBeGreaterThan(0);
    const missing = menus.flatMap((r) =>
      RATIOS.flatMap((ratio) =>
        LOOKS.flatMap((look) =>
          LIGHTS.flatMap((light) => FIRES.map((fire) => key(r, [look, light, ratio, fire]))),
        ),
      ).filter((k) => !have.has(k)),
    );
    expect([...new Set(missing)].slice(0, 8)).toEqual([]);
  });
});
