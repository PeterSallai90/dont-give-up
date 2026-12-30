import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCss, type Rule } from "./helpers/css";

// #121 AC 1, 2, 6, 7: the layout rules of the minigame host, as strings, and the size contract of
// src/minigames/host-size.ts. The real sizes, scrollbars and overlaps are measured in a browser by
// tools/art/minigame-host.ts, not here. API:
//   HOST_GUARANTEE: readonly { window: { w, h }, host: { w, h } }[]   (css px, the AC 2 table)
//   HOST_FLOOR: number
const root = resolve(__dirname, "..");
const read = (f: string): string => readFileSync(resolve(root, f), "utf8");
const ui = parseCss(read("src/ui/ui.css"));
const all = [...ui, ...parseCss(read("src/ui/theme.css"))];

const STAGE = ".story-screen__stage";
const ROUND = ".story-screen__stage[data-round]";

interface Size {
  w: number;
  h: number;
}
interface HostSizes {
  HOST_GUARANTEE: readonly { window: Size; host: Size }[];
  HOST_FLOOR: number;
}
const MODULE = "../src/minigames/host-size";
const hostSizes = async (): Promise<HostSizes> => (await import(MODULE)) as HostSizes;

/** Every value of a property in rules whose selector list has a selector matching `sel`. */
function values(rules: Rule[], sel: RegExp, prop: string): string[] {
  return rules
    .filter((r) => r.selectors.some((s) => sel.test(s)))
    .flatMap((r) => r.entries.filter(([p]) => p === prop).map(([, v]) => v));
}
/** The last value of a property in the rules outside media with exactly this selector. */
function last(sel: string, prop: string): string | undefined {
  return ui
    .filter((r) => r.media === null && r.selectors.includes(sel))
    .flatMap((r) => r.entries.filter(([p]) => p === prop).map(([, v]) => v))
    .at(-1);
}

/** The top level tracks of a grid template ("minmax(a, b) minmax(c, d)"). */
function tracks(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value.trim()) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (/\s/u.test(ch) && depth === 0) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
/** The two arguments of minmax(). */
function minmax(track: string): [string, string] {
  const m = /^minmax\((.*)\)$/u.exec(track);
  if (!m) throw new Error("not a minmax() track: " + track);
  const inner = m[1] as string;
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === "(") depth++;
    if (inner[i] === ")") depth--;
    if (inner[i] === "," && depth === 0)
      return [inner.slice(0, i).trim(), inner.slice(i + 1).trim()];
  }
  throw new Error("minmax() without two arguments: " + track);
}
function rows(): [string, string][] {
  const value = last(ROUND, "grid-template-rows");
  expect(value, ROUND + " has grid-template-rows").toBeDefined();
  return tracks(value as string).map(minmax);
}

describe("#121 AC 2: the host takes its height from the window, not from a fixed number", () => {
  it("no rule gives the host a fixed height or minimum height", () => {
    for (const prop of ["min-height", "height"])
      for (const v of values(all, /\.minigame-host(?![\w-])/u, prop))
        expect(v, prop + ": " + v).toMatch(/^(0(px)?|auto|100%)$/u);
  });
  it("the host has min-height 0 and min-width 0: its content never sizes it", () => {
    expect(last(".minigame-host", "min-height")).toMatch(/^0(px)?$/u);
    expect(last(".minigame-host", "min-width")).toMatch(/^0(px)?$/u);
  });
  it("the host is a containing block for a canvas (position: relative)", () => {
    expect(last(".minigame-host", "position")).toBe("relative");
  });
});

describe("#121 AC 1, 3: the stage does not squeeze the story box", () => {
  it("the stage has a flex basis of 0, so its content takes no part in the box's size", () => {
    expect(last(STAGE, "flex")).toMatch(/^(1|1 1 0(px|%)?)$/u);
    expect(last(STAGE, "min-height")).toMatch(/^0(px)?$/u);
  });
});

describe("#121 AC 1, 2: during a round the stage is a grid of host and result row", () => {
  it("only under [data-round] is the stage a grid", () => {
    expect(last(ROUND, "display")).toBe("grid");
    for (const r of all)
      for (const s of r.selectors)
        if (/\.story-screen__stage(?![\w-])/u.test(s) && !s.includes("[data-round]"))
          for (const [p, v] of r.entries) {
            expect(p, s + " " + p).not.toMatch(/^grid/u);
            if (p === "display") expect(v, s).not.toBe("grid");
          }
  });
  it("one column that the content cannot widen", () => {
    const value = last(ROUND, "grid-template-columns") ?? "";
    expect(value).toMatch(/^minmax\(\s*0(px)?\s*,\s*1fr\s*\)$/u);
  });
  it("two rows: the host takes the free height, never under 130 px", () => {
    const r = rows();
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual(["130px", "1fr"]);
  });
  it("the result row is set aside: a minimum of at least one 44 px button, growing with text", () => {
    const [min, max] = rows()[1] as [string, string];
    expect(max).toBe("auto");
    expect(min, "grows with the root text size").toContain("rem");
    const expression = min
      .replace(/(\d*\.?\d+)rem/gu, "($1*16)")
      .replace(/px/gu, "")
      .replace(/calc\(/gu, "(")
      .replace(/max\(/gu, "Math.max(");
    expect(expression).toMatch(/^(Math\.max|[\d\s.+*(),-])+$/u);
    const height = new Function("return " + expression)() as number;
    expect(height).toBeGreaterThanOrEqual(46);
    expect(height).toBeLessThanOrEqual(52);
  });
  it("the result buttons keep a 44 px target", () => {
    expect(last(".minigame-actions__button", "min-height")).toBe("44px");
    expect(last(".minigame-actions__button", "min-width")).toBe("44px");
  });
});

describe("#121 AC 6: below the floor everything can be scrolled to", () => {
  it("the stage keeps overflow-y auto, also during a round", () => {
    expect(last(STAGE, "overflow-y")).toBe("auto");
    for (const v of values(all, /\.story-screen__stage(?![\w-])/u, "overflow-y"))
      expect(v).toBe("auto");
    expect(values(all, /\.story-screen__stage(?![\w-])/u, "overflow")).toEqual([]);
  });
});

describe("#121 AC 7: the stage without a round is as before", () => {
  it.each([
    ["order", "-1"],
    ["display", "flex"],
    ["flex-direction", "column"],
    ["justify-content", "flex-start"],
    ["gap", "8px"],
    ["padding-top", "calc(48px + env(safe-area-inset-top))"],
    ["pointer-events", "none"],
  ])("%s: %s", (prop, value) => {
    expect(last(STAGE, prop)).toBe(value);
  });
});

describe("#121 AC 2: the size contract in code (#21 and #165 lay out against it)", () => {
  const row = (w: number, h: number, hw: number, hh: number): object => ({
    window: { w, h },
    host: { w: hw, h: hh },
  });
  it("HOST_GUARANTEE is the table of AC 2", async () => {
    const { HOST_GUARANTEE } = await hostSizes();
    expect(HOST_GUARANTEE).toHaveLength(7);
    expect(HOST_GUARANTEE).toEqual(
      expect.arrayContaining([
        row(568, 320, 530, 130),
        row(640, 360, 600, 170),
        row(800, 360, 600, 170),
        row(844, 390, 600, 200),
        row(360, 640, 340, 430),
        row(390, 844, 360, 600),
        row(1280, 720, 900, 500),
      ]),
    );
  });
  it("HOST_FLOOR is 130 and is the floor of the CSS grid", async () => {
    const { HOST_FLOOR, HOST_GUARANTEE } = await hostSizes();
    expect(HOST_FLOOR).toBe(130);
    expect(rows()[0]?.[0]).toBe(HOST_FLOOR + "px");
    for (const g of HOST_GUARANTEE) expect(g.host.h).toBeGreaterThanOrEqual(HOST_FLOOR);
  });
  it("is pure data: the file imports nothing", () => {
    expect(read("src/minigames/host-size.ts")).not.toMatch(/\bimport\b|\brequire\(/u);
  });
});
