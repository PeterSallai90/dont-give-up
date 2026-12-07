import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { all, byId, idsOf, parseSvg, type El } from "./helpers/svg-art";
import { applyLook, checkLooks, darkerShade, extractHexes, gzipBytes } from "../tools/art/lib";
import { BLEAK_ACCENT, BLEAK_SET, CHARACTER_SET, allowedHexes } from "../tools/art/palette";
import { LOOKS, lookGroupVisibility } from "../src/game/character-look";

// #74 AC 1, 2, 3, 10 (real files): the three looks live as variant groups inside the #20 files.

type Id = { pivot: string | null; hidden: boolean };
// The pre-#74 ids of develop 4204cf4: id, data-pivot, hidden (display="none").
const BASE_GROUPS: Record<string, Record<string, Id>> = {
  mira: {
    leg_right: { pivot: "782 690", hidden: false },
    leg_left: { pivot: "818 690", hidden: false },
    arm_right: { pivot: "750 522", hidden: false },
    arm_left: { pivot: "846 524", hidden: false },
    body: { pivot: null, hidden: false },
    head: { pivot: "800 488", hidden: false },
    accent: { pivot: null, hidden: false },
    eyes_open: { pivot: null, hidden: false },
    eyes_closed: { pivot: null, hidden: true },
    face_neutral: { pivot: null, hidden: false },
    face_happy: { pivot: null, hidden: true },
    face_worried: { pivot: null, hidden: true },
  },
  lili: {
    leg_right: { pivot: "788 690", hidden: false },
    leg_left: { pivot: "812 690", hidden: false },
    arm_right: { pivot: "770 548", hidden: false },
    accent_arm_right: { pivot: null, hidden: false },
    arm_left: { pivot: "830 548", hidden: false },
    accent_arm_left: { pivot: null, hidden: false },
    body: { pivot: null, hidden: false },
    head: { pivot: "800 528", hidden: false },
    accent: { pivot: null, hidden: false },
    eyes_open: { pivot: null, hidden: false },
    eyes_closed: { pivot: null, hidden: true },
    face_neutral: { pivot: null, hidden: false },
    face_happy: { pivot: null, hidden: true },
    face_worried: { pivot: null, hidden: true },
  },
  dani: {
    leg_right: { pivot: "788 750", hidden: false },
    leg_left: { pivot: "812 750", hidden: false },
    arm_right: { pivot: "770 652", hidden: false },
    arm_left: { pivot: "830 652", hidden: false },
    body: { pivot: null, hidden: false },
    head: { pivot: "800 640", hidden: false },
    accent: { pivot: null, hidden: false },
    eyes_open: { pivot: null, hidden: false },
    eyes_closed: { pivot: null, hidden: true },
    face_neutral: { pivot: null, hidden: false },
    face_happy: { pivot: null, hidden: true },
    face_worried: { pivot: null, hidden: true },
  },
};
const FACE = ["eyes_open", "eyes_closed", "face_neutral", "face_happy", "face_worried"];
const FILES = Object.keys(BASE_GROUPS);
const LOOK_ID = /^look_(gaunt|worn|mended)_(.+)$/u;

const read = (name: string): string => readFileSync(`src/assets/characters/${name}.svg`, "utf8");
const allLookEls = (root: El): El[] => all(root).filter((e) => LOOK_ID.test(e.attrs["id"] ?? ""));
// Owner decision 2026-12-07 (round 2, 1b): mended alone gets a soft smile. The ONE allowed look group
// that is not a variant of a pre-existing part: id look_mended_smile, a direct child of face_neutral.
const SMILE_ID = "look_mended_smile";
const IS_SMILE = /^look_(gaunt|worn|mended)_(smile|mouth|mouth_.+|smile_.+)$/u;
const lookEls = (root: El): El[] =>
  allLookEls(root).filter((e) => !IS_SMILE.test(e.attrs["id"] ?? ""));
const smileEls = (root: El): El[] =>
  allLookEls(root).filter((e) => IS_SMILE.test(e.attrs["id"] ?? ""));
const lookOf = (e: El): string => LOOK_ID.exec(e.attrs["id"] ?? "")?.[1] ?? "";
const partOf = (e: El): string => LOOK_ID.exec(e.attrs["id"] ?? "")?.[2] ?? "";

/** The svg text without the variants of the given looks. */
function without(svg: string, root: El, looks: string[]): string {
  const spans = allLookEls(root)
    .filter((e) => looks.includes(lookOf(e)))
    .map((e) => [e.start, e.end] as const)
    .sort((a, b) => b[0] - a[0]);
  let out = svg;
  for (const [s, e] of spans) out = out.slice(0, s) + out.slice(e);
  return out;
}

function variantText(svg: string, root: El, look: string): string {
  return allLookEls(root)
    .filter((e) => lookOf(e) === look)
    .map((e) => svg.slice(e.start, e.end))
    .join("\n");
}

describe.each(FILES)("AC 1: %s.svg keeps every pre-#74 id and carries three looks", (name) => {
  const svg = read(name);
  const root = parseSvg(svg);
  const ids = idsOf(root);

  it("every pre-#74 id exists exactly once with the same pivot and display state", () => {
    for (const [id, want] of Object.entries(BASE_GROUPS[name] ?? {})) {
      expect(
        ids.filter((i) => i === id),
        id,
      ).toHaveLength(1);
      const el = byId(root, id) as El;
      expect(el.attrs["data-pivot"] ?? null, `${id} pivot`).toBe(want.pivot);
      expect(el.attrs["display"] === "none", `${id} hidden`).toBe(want.hidden);
    }
  });

  it("no id is duplicated", () => {
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it("the contract groups are still direct children of the root svg", () => {
    const direct = root.children.map((c) => c.attrs["id"]);
    for (const id of Object.keys(BASE_GROUPS[name] ?? {})) {
      if (id.startsWith("accent_arm_")) continue;
      expect(direct, id).toContain(id);
    }
  });

  it("every look id is look_<look>_<part>, a direct child of the pre-existing part group", () => {
    const variants = lookEls(root);
    expect(variants.length).toBeGreaterThan(0);
    for (const v of variants) {
      const part = partOf(v);
      expect(Object.keys(BASE_GROUPS[name] ?? {}), v.attrs["id"]).toContain(part);
      const parent = all(root).find((e) => e.children.includes(v)) as El;
      expect(parent.attrs["id"], v.attrs["id"]).toBe(part);
      expect(v.name).toBe("g");
      expect(v.attrs["data-pivot"], v.attrs["id"]).toBeUndefined();
      expect(v.attrs["transform"], v.attrs["id"]).toBeUndefined();
      expect(
        lookEls(v).filter((x) => x !== v),
        v.attrs["id"],
      ).toEqual([]);
    }
  });

  it("the face groups have no variants; per-look tones have variants", () => {
    const parts = new Set(lookEls(root).map(partOf));
    for (const f of FACE) expect(parts.has(f), f).toBe(false);
    for (const p of ["body", "head"]) expect(parts.has(p), p).toBe(true);
  });

  it("all three looks cover the same set of parts", () => {
    const sets = LOOKS.map((l) =>
      lookEls(root)
        .filter((e) => lookOf(e) === l)
        .map(partOf)
        .sort(),
    );
    expect(sets[0]?.length).toBeGreaterThan(0);
    expect(sets[1]).toEqual(sets[0]);
    expect(sets[2]).toEqual(sets[0]);
  });

  it("worn is visible as authored, gaunt and mended are hidden", () => {
    for (const v of lookEls(root)) {
      if (lookOf(v) === "worn") expect(v.attrs["display"], v.attrs["id"]).toBeUndefined();
      else expect(v.attrs["display"], v.attrs["id"]).toBe("none");
    }
  });

  it("a pre-existing nested id stays shared, outside every variant, exactly once", () => {
    for (const id of Object.keys(BASE_GROUPS[name] ?? {})) {
      if (!id.startsWith("accent_arm_")) continue;
      const el = byId(root, id) as El;
      for (const v of lookEls(root)) expect(all(v), id).not.toContain(el);
    }
  });

  it("owner 1b: only mended has a smile: exactly look_mended_smile in face_neutral, hidden, never in gaunt or worn", () => {
    const smiles = smileEls(root);
    if (name === "mira") expect(smiles.map((s) => s.attrs["id"])).toEqual([SMILE_ID]);
    expect(smiles.length).toBeLessThanOrEqual(1);
    for (const s of smiles) {
      expect(s.attrs["id"]).toBe(SMILE_ID);
      expect(s.name).toBe("g");
      expect(s.attrs["display"]).toBe("none");
      expect(s.attrs["data-pivot"]).toBeUndefined();
      expect(s.attrs["transform"]).toBeUndefined();
      const parent = all(root).find((e) => e.children.includes(s)) as El;
      expect(parent.attrs["id"]).toBe("face_neutral");
      expect(allLookEls(s).filter((x) => x !== s)).toEqual([]);
      // applyLook: shown in mended only
      for (const look of LOOKS) {
        const shown = (byId(parseSvg(applyLook(svg, look)), SMILE_ID) as El).attrs["display"];
        if (look === "mended") expect(shown).toBeUndefined();
        else expect(shown).toBe("none");
      }
    }
    for (const id of ids) expect(id, id).not.toMatch(/^look_(gaunt|worn)_(smile|mouth)/u);
  });

  it("checkLooks finds no problem", () => {
    expect(checkLooks(svg, CHARACTER_SET).problems).toEqual([]);
  });

  it("AC 10: applyLook agrees with lookGroupVisibility and touches nothing else", () => {
    const variantIds = lookEls(root).map((e) => e.attrs["id"] as string);
    for (const look of LOOKS) {
      const out = applyLook(svg, look);
      const outRoot = parseSvg(out);
      const { show, hide } = lookGroupVisibility(variantIds, look);
      for (const id of show) expect((byId(outRoot, id) as El).attrs["display"], id).toBeUndefined();
      for (const id of hide) expect((byId(outRoot, id) as El).attrs["display"], id).toBe("none");
      expect(applyLook(out, look)).toBe(out);
      // every non-variant element keeps its display attribute
      for (const e of all(root)) {
        const id = e.attrs["id"];
        if (!id || LOOK_ID.test(id)) continue;
        expect((byId(outRoot, id) as El).attrs["display"], id).toBe(e.attrs["display"]);
      }
    }
  });

  it("AC 3: the gzip size is under 60 KB", () => {
    const bytes = gzipBytes(svg);
    expect(bytes).toBeLessThan(60 * 1024);
  });
});

describe("AC 2: the palette of the three family files", () => {
  const allowed = allowedHexes("characters");
  const files = FILES.map((n) => ({ n, svg: read(n) }));

  it("every hex is in the characters scope, no black, no #F77F00 or #B25B00", () => {
    for (const { n, svg } of files) {
      for (const hex of extractHexes(svg)) {
        expect(allowed.has(hex), `${n}.svg ${hex}`).toBe(true);
        expect(hex, n).not.toBe("#000000");
        expect(["#F77F00", "#B25B00"], `${n}.svg ${hex}`).not.toContain(hex);
      }
    }
  });

  it("#D62828 and #9A1D1D only inside look_mended_* of mira.svg, absent from lili and dani", () => {
    const mira = read("mira");
    const root = parseSvg(mira);
    const outside = without(mira, root, ["mended"]);
    for (const hex of ["#D62828", "#9A1D1D"]) {
      expect(extractHexes(outside), hex).not.toContain(hex);
      expect(extractHexes(variantText(mira, root, "mended")), hex).toContain(hex);
    }
    for (const n of ["lili", "dani"]) {
      for (const hex of ["#D62828", "#9A1D1D"])
        expect(extractHexes(read(n)), `${n} ${hex}`).not.toContain(hex);
    }
  });

  it("skin and blush appear only in their own look", () => {
    for (const { n, svg } of files) {
      const root = parseSvg(svg);
      for (const [name, tone] of Object.entries(CHARACTER_SET)) {
        if (!tone.looks) continue;
        for (const hex of [tone.hex.toUpperCase(), darkerShade(tone.hex)]) {
          const notAllowed = LOOKS.filter((l) => !(tone.looks as readonly string[]).includes(l));
          for (const l of notAllowed) {
            expect(
              extractHexes(variantText(svg, root, l)),
              `${n} ${name} ${hex} in ${l}`,
            ).not.toContain(hex);
          }
          expect(
            extractHexes(without(svg, root, [...tone.looks])),
            `${n} ${name} ${hex} outside`,
          ).not.toContain(hex);
        }
      }
    }
  });

  it("owner 5a: the worn tones are #E1C2A8 skin and #D7A49D blush; the #20 tones #E8B98F and #E8877A left the worn look", () => {
    expect(CHARACTER_SET["skin_worn"]?.hex.toUpperCase()).toBe("#E1C2A8");
    expect(CHARACTER_SET["blush_worn"]?.hex.toUpperCase()).toBe("#D7A49D");
    for (const hex of ["#E8B98F", "#E8877A"])
      expect(Object.values(CHARACTER_SET).map((x) => x.hex.toUpperCase())).not.toContain(hex);
    for (const n of FILES)
      for (const hex of ["#E8B98F", "#E8877A"])
        expect(extractHexes(read(n)), n + hex).not.toContain(hex);
    expect(CHARACTER_SET["skin_worn"]?.looks).toEqual(["worn"]);
    expect(CHARACTER_SET["scarf_full"]?.hex.toUpperCase()).toBe("#D62828");
    expect(CHARACTER_SET["scarf_full"]?.looks).toEqual(["mended"]);
  });

  it("hair, eyes, clothes, Lili's green and the hat have no looks", () => {
    for (const name of ["skin_gaunt", "skin_mended", "blush_gaunt", "blush_mended"]) {
      expect(CHARACTER_SET[name]?.looks?.length, name).toBe(1);
    }
    const shared = Object.entries(CHARACTER_SET).filter(([, t]) => !t.looks);
    expect(shared.map(([, t]) => t.hex.toUpperCase())).toEqual(
      expect.arrayContaining(["#2E2347", "#8E4B2C", "#5FAD56", "#FFD166"]),
    );
  });

  it("the muted scarf and muffler differ from the bleak rust and every bleak hex", () => {
    const bleak = new Set(
      Object.values(BLEAK_SET).flatMap((h) => [h.toUpperCase(), darkerShade(h)]),
    );
    const rust = (BLEAK_SET[BLEAK_ACCENT] ?? "").toUpperCase();
    for (const name of ["scarf_muted", "muffler_muted"]) {
      const hex = CHARACTER_SET[name]?.hex.toUpperCase() ?? "";
      expect(hex, name).toMatch(/^#[0-9A-F]{6}$/u);
      expect(hex, name).not.toBe(rust);
      expect(hex, name).not.toBe(darkerShade(rust));
      expect(bleak.has(hex), name).toBe(false);
      expect(bleak.has(darkerShade(hex)), name).toBe(false);
    }
    expect(CHARACTER_SET["scarf_muted"]?.looks).toEqual(expect.arrayContaining(["worn", "gaunt"]));
    expect(CHARACTER_SET["muffler_muted"]?.family).toBe(false);
  });

  it("the muffler is not allowed in the family files", () => {
    const muffler = CHARACTER_SET["muffler_muted"]?.hex.toUpperCase() ?? "#";
    expect(allowed.has(muffler)).toBe(false);
    for (const { n, svg } of files) expect(extractHexes(svg), n).not.toContain(muffler);
  });

  it("CHARACTER_SET is frozen", () => {
    expect(Object.isFrozen(CHARACTER_SET)).toBe(true);
  });

  it("the Character looks table in docs/art-style.md matches CHARACTER_SET", () => {
    const doc = readFileSync("docs/art-style.md", "utf8").replace(/\r\n/gu, "\n");
    const start = doc.search(/^#+\s+Character looks \(#74\)/mu);
    expect(start, "section 'Character looks (#74)'").toBeGreaterThanOrEqual(0);
    const rest = doc.slice(start + 1);
    const next = rest.search(/^#+\s/mu);
    const section = next < 0 ? rest : rest.slice(0, next);
    const rows = section.split("\n").filter((l) => l.trim().startsWith("|"));
    for (const [name, tone] of Object.entries(CHARACTER_SET)) {
      const hex = tone.hex.toUpperCase();
      const row = rows.find((r) => r.includes(name) && r.toUpperCase().includes(hex));
      expect(row, `table row for ${name} ${hex}`).toBeDefined();
      expect((row ?? "").toUpperCase(), `${name} shade`).toContain(darkerShade(tone.hex));
      for (const l of tone.looks ?? []) expect(row, `${name} look ${l}`).toContain(l);
    }
  });
});
