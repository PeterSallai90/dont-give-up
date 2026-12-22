import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SIDEWAYS } from "../src/game/box-layout";
import { parseCss, type Rule } from "./helpers/css";

// #139 AC 1, 3, 5, 7, 8, 9, 10: the rules of the low box, as strings (the browser run of the
// tool measures them). One marked block in theme.css, inside the sideways query whose width is
// SIDEWAYS.minWidth; the safe-area rules in ui.css without the width, so the fallback has them.
const root = resolve(__dirname, "..");
const read = (f: string): string => readFileSync(resolve(root, f), "utf8");
const theme = parseCss(read("src/ui/theme.css"));
const ui = parseCss(read("src/ui/ui.css"));
const sideways = (r: Rule): boolean =>
  /orientation:\s*landscape/u.test(r.media ?? "") &&
  /max-height:\s*480px/u.test(r.media ?? "") &&
  /min-width:\s*\d+px/u.test(r.media ?? "");
const block = theme.filter(sideways);
const flat = (r: Rule[]): string => r.flatMap((x) => x.entries.map((e) => e.join(":"))).join(";");
const sel = (r: Rule[]): string => r.flatMap((x) => x.selectors).join("\n");
const entry = (r: Rule[], pattern: RegExp, prop: string): string | undefined =>
  r
    .find((x) => x.selectors.some((s) => pattern.test(s)) && x.entries.some(([p]) => p === prop))
    ?.entries.find(([p]) => p === prop)?.[1];
const norm = (v: string | undefined): string => (v ?? "").replace(/\s+/gu, " ");

describe("#139 AC 7: the query is bound to the constant", () => {
  it("theme.css has the sideways block", () => {
    expect(block.length).toBeGreaterThan(5);
  });
  it("its width is SIDEWAYS.minWidth and its height 480 px, in every rule of the block", () => {
    for (const r of block) {
      expect(r.media, sel([r])).toMatch(
        new RegExp("min-width:\\s*" + SIDEWAYS.minWidth + "px", "u"),
      );
      expect(r.media, sel([r])).toMatch(
        new RegExp("max-height:\\s*" + SIDEWAYS.maxHeight + "px", "u"),
      );
    }
  });
});

describe("#139 AC 9: the new rules stay out of the intro, the card and the other screens", () => {
  it("every selector of the block excludes the intro", () => {
    for (const r of block)
      for (const s of r.selectors) {
        expect(s, s).toContain(".story-screen:not([data-intro])");
        expect(s.replaceAll(":not([data-intro])", ""), s).not.toContain("data-intro");
      }
  });
  it("no selector reaches the tutorial card or the stage", () => {
    expect(sel(block)).not.toMatch(/tutorial-card|story-screen__stage|minigame/u);
  });
  it("the block starts no rule from an attribute of the root (the variants switches)", () => {
    expect(sel(block)).not.toMatch(/:root|html/u);
  });
  it("the empty box (data-blank) is not given the grid or the padding", () => {
    const grid = block.filter((r) => r.entries.some(([p, v]) => p === "display" && v === "grid"));
    expect(grid.length).toBeGreaterThan(0);
    for (const r of grid) for (const s of r.selectors) expect(s, s).toContain(":not([data-blank])");
  });
});

describe("#139 AC 1: the low box with Continue beside the text", () => {
  it("the box has less padding than today's 18px 16px and a 3 px frame", () => {
    const pad = norm(entry(block, /story-screen__box(?!\w)/u, "padding"));
    expect(pad).toMatch(/\d+px/u);
    const first = Number.parseFloat(pad);
    expect(first).toBeLessThan(18);
    const border = entry(block, /story-screen__box(?!\w)/u, "border-width");
    const shorthand = entry(block, /story-screen__box(?!\w)/u, "border");
    expect(border ?? shorthand).toMatch(/\b3px\b/u);
  });
  it("the line is tighter than today's 1.5", () => {
    const lh = Number(entry(block, /story-screen__line/u, "line-height"));
    expect(lh).toBeGreaterThan(1);
    expect(lh).toBeLessThan(1.5);
  });
  it("the box is a two-column grid: text, then Continue in its own column, one row", () => {
    const cols = norm(entry(block, /story-screen__box/u, "grid-template-columns"));
    expect(cols).toMatch(/^minmax\(0, 1fr\) (auto|min\(|\d)/u);
    expect(cols.split(" ").length).toBeGreaterThanOrEqual(3);
  });
  it("a menu box (data-choice) and the end line (data-end) are not that grid", () => {
    const grid = block.filter((r) => r.entries.some(([p]) => p === "grid-template-columns"));
    const boxGrid = grid.filter((r) => r.selectors.some((s) => /story-screen__box(?!\w)/u.test(s)));
    expect(boxGrid.length).toBeGreaterThan(0);
    for (const r of boxGrid)
      for (const s of r.selectors) {
        expect(s, s).toContain(":not([data-choice])");
        expect(s, s).toContain(":not([data-end])");
      }
  });
  it("no rule of the block reorders the content (DOM order is the reading order)", () => {
    expect(flat(block)).not.toMatch(/(^|;)order:/u);
    expect(flat(block)).not.toMatch(/flex-direction:\s*[a-z-]*reverse/u);
  });
  it("the Continue column is kept while a trigger with a text waits (data-wait)", () => {
    const rules = block.filter((r) => r.selectors.some((s) => s.includes("[data-wait]")));
    expect(rules.length).toBeGreaterThan(0);
    expect(flat(rules)).toMatch(/visibility:\s*hidden/u);
  });
});

describe("#139 AC 3: choices side by side in equal cells", () => {
  const cols = (n: number): Rule | undefined =>
    block.find((r) => r.selectors.some((s) => s.includes('[data-cols="' + n + '"]')));
  it("2 and 3 columns have a rule with equal cells and a gap of 12 px", () => {
    for (const n of [2, 3]) {
      const r = cols(n);
      expect(r, "data-cols " + n).toBeDefined();
      const c = norm(r?.entries.find(([p]) => p === "grid-template-columns")?.[1]);
      expect(c).toMatch(new RegExp("^repeat\\(" + n + ", minmax\\(0, 1fr\\)\\)$", "u"));
    }
    expect(entry(block, /story-screen__choices/u, "gap")).toBe("12px");
  });
  it("the last row is left-aligned: no centring, no stretching, no spanning, no child rule", () => {
    const rules = block.filter((r) =>
      r.selectors.some((s) => /story-(choice|screen__choices)/u.test(s)),
    );
    expect(sel(rules)).not.toMatch(/last-child|nth-|first-child|only-child/u);
    expect(flat(rules)).not.toMatch(/justify-(items|content|self):\s*(center|space-|stretch)/u);
    expect(flat(rules)).not.toMatch(/grid-column\s*:/u);
  });
  it("the data-cols rules are inside the query and never for the intro", () => {
    for (const n of [2, 3]) expect(cols(n)?.media).toBeDefined();
    expect(sel(theme.filter((r) => !sideways(r)))).not.toMatch(/data-cols/u);
  });
});

describe("#139 AC 8: forced colours keep the layout, the focus ring stays in the box", () => {
  it("no forced-colors rule undoes the layout of the box or the choices", () => {
    const forced = [...theme, ...ui].filter((r) => /forced-colors/u.test(r.media ?? ""));
    const mine = forced.filter((r) =>
      /story-screen__(box|choices|continue|line)|story-choice/u.test(sel([r])),
    );
    expect(flat(mine)).not.toMatch(
      /(^|;)(display|grid-template-columns|padding[a-z-]*|border-width|gap|max-height):/u,
    );
  });
  it("the focus ring of the low box stays inside: offset 1px and a dark edge", () => {
    const rules = block.filter((r) => r.selectors.some((s) => s.includes(":focus-visible")));
    expect(rules.length).toBeGreaterThan(0);
    expect(flat(rules)).toMatch(/outline-offset:\s*1px/u);
    expect(flat(rules)).toMatch(/box-shadow:[^;]*var\(--ui-focus-edge\)/u);
  });
});

/** A rough CSS specificity: ids, then classes, attributes and pseudo classes, then elements. */
const weight = (s: string): number => {
  const bare = s.replaceAll(":not(", " (");
  const ids = bare.match(/#[\w-]+/gu)?.length ?? 0;
  const classes = bare.match(/\.[\w-]+|\[[^\]]*\]|(?<!:):(?!:)[\w-]+/gu)?.length ?? 0;
  return ids * 100 + classes * 10;
};
const BOX = /story-screen__box(\[[^\]]*\]|:not\([^)]*\))*$/u;
const LINE = /story-screen__line$/u;
/** prop also matches its longhand `-color` (background and background-color are one thing here). */
const declares = (r: Rule, subject: RegExp, prop: string): string[] =>
  r.entries.some(([p]) => p === prop || p === prop + "-color")
    ? r.selectors.filter((s) => subject.test(s))
    : [];
/** The rules of `media` must come later and weigh at least as much as every rule they undo. */
function beats(media: RegExp, subject: RegExp, prop: string): string[] {
  const mine = theme.filter((r) => media.test(r.media ?? ""));
  const win = mine.flatMap((r) => declares(r, subject, prop).map((s) => ({ s, r })));
  expect(win.length, "a rule for " + prop + " in " + media.source).toBeGreaterThan(0);
  const top = Math.max(...win.map((w) => weight(w.s)));
  const lost: string[] = [];
  theme.forEach((r, i) => {
    if (media.test(r.media ?? "") || !sideways(r)) return;
    for (const s of declares(r, subject, prop))
      if (weight(s) > top || (weight(s) === top && i > theme.indexOf(win[0]?.r as Rule)))
        lost.push(s);
  });
  return lost;
}
const bg = (glass: boolean): string | undefined =>
  norm(
    block
      .filter((r) => r.selectors.some((s) => BOX.test(s) && s.includes("[data-glass]") === glass))
      .flatMap((r) => r.entries)
      .find(([p]) => p === "background" || p === "background-color")?.[1],
  );
const mix = (n: number): string => "color-mix(in srgb, var(--ui-surface) " + n + "%, transparent)";

describe("#150 AC 1: the box is 90 %, and 50 % with data-glass", () => {
  it("90 % of the box colour without the mark", () => {
    expect(bg(false)).toBe(mix(90));
  });
  it("50 % with it", () => {
    expect(bg(true)).toBe(mix(50));
  });
  it("no backdrop-filter and no variants attribute in the game stylesheets", () => {
    for (const f of ["src/ui/theme.css", "src/ui/ui.css"])
      expect(read(f), f).not.toMatch(/data-(box|button|bg|choices|faces)\b|backdrop-filter/u);
  });
  it("data-glass is not used outside the sideways block and its media fallbacks", () => {
    const outside = theme.filter(
      (r) => !sideways(r) && !/forced-colors|prefers-reduced/u.test(r.media ?? ""),
    );
    expect(sel(outside)).not.toMatch(/data-glass/u);
  });
});

describe("#150 AC 1: the letter edge", () => {
  const shadow = norm(entry(block, LINE, "text-shadow"));
  const layers = shadow.split(",").map((s) => s.trim());
  // The offset "x,y" of a hard layer (no blur) in night slate; anything else stays as written.
  const offset = (l: string): string => {
    const m = /^(-?\d*\.?\d+)(?:px)? (-?\d*\.?\d+)(?:px)? var\(--ui-ink\)$/u.exec(l);
    return m ? Number(m[1]) + "," + Number(m[2]) : l;
  };
  const signs = (x: number, y: number): string[] =>
    [-1, 1].flatMap((i) => [-1, 1].map((j) => i * x + "," + j * y));
  const disc: string[] = [];
  for (let x = -2; x <= 2; x++)
    for (let y = -2; y <= 2; y++)
      if ((x !== 0 || y !== 0) && !(Math.abs(x) === 2 && Math.abs(y) === 2)) disc.push(x + "," + y);
  // The order of AC 1 is the order of these groups; inside a group the order is free.
  const groups: [string, number, string[]][] = [
    ["the 20 whole-pixel offsets of the 2 px disc", 0, disc],
    ["(+-1.5px, +-1.5px)", 20, signs(1.5, 1.5)],
    ["(+-2px, +-0.5px)", 24, signs(2, 0.5)],
    ["(+-0.5px, +-2px)", 28, signs(0.5, 2)],
  ];
  for (const [name, at, want] of groups)
    it("layers " + (at + 1) + " to " + (at + want.length) + " are " + name, () => {
      const got = layers.slice(at, at + want.length).map(offset);
      expect(got.sort()).toEqual([...want].sort());
    });
  it("then two soft 4 px layers in night slate: 34 layers in all", () => {
    for (const l of layers.slice(32)) expect(l).toMatch(/^0(px)? 0(px)? 4px var\(--ui-ink\)$/u);
    expect(layers).toHaveLength(34);
  });
  it("is on at 90 % too: the rule does not ask for data-glass", () => {
    const rules = block.filter((r) => r.entries.some(([p]) => p === "text-shadow"));
    expect(sel(rules)).not.toMatch(/data-glass/u);
  });
});

describe("#150 AC 8: a 200 ms fade, a cut with reduced motion", () => {
  it("the box background has a 200 ms transition", () => {
    const t = norm(entry(block, BOX, "transition"));
    expect(t).toMatch(/background(-color)? (200ms|0?\.2s)/u);
  });
  it("reduced motion switches it off", () => {
    const media = /prefers-reduced-motion:\s*reduce/u;
    expect(beats(media, BOX, "transition")).toEqual([]);
    for (const r of theme.filter((x) => media.test(x.media ?? "")))
      for (const s of declares(r, BOX, "transition")) {
        expect(s, s).toContain(":not([data-intro])");
        expect(norm(r.entries.find(([p]) => p === "transition")?.[1])).toBe("none");
      }
  });
});

describe("#150 AC 9: forced colours and reduced transparency give the solid box, no edge", () => {
  for (const [name, media] of [
    ["forced colours", /forced-colors:\s*active/u],
    ["reduced transparency", /prefers-reduced-transparency:\s*reduce/u],
  ] as const) {
    const mine = theme.filter(
      (r) => media.test(r.media ?? "") && r.selectors.some((s) => /story-screen__/u.test(s)),
    );
    it(name + ": the box is solid, also with data-glass", () => {
      expect(beats(media, BOX, "background")).toEqual([]);
      for (const r of mine)
        for (const [p, v] of r.entries)
          if (/^background(-color)?$/u.test(p)) expect(v).not.toMatch(/transparent|color-mix/u);
    });
    it(name + ": the letter edge is off", () => {
      expect(beats(media, LINE, "text-shadow")).toEqual([]);
      expect(norm(entry(mine, LINE, "text-shadow"))).toBe("none");
    });
    it(name + ": the low layout stays, and the intro is left alone", () => {
      expect(flat(mine)).not.toMatch(/(^|;)(display|grid-[a-z-]+|padding[a-z-]*|gap|width):/u);
      for (const r of mine)
        for (const s of r.selectors) expect(s, s).toContain(":not([data-intro])");
    });
  }
});

describe("#139: the variants page keeps its own rules (deleted with the page, #150 AC 12)", () => {
  it("the rules of the low box left variants.css, the background and face rules stay", () => {
    const v = sel(parseCss(read("src/dev/variants.css")));
    expect(v).not.toMatch(/data-(box|button|choices)=/u);
    expect(v).not.toMatch(/data-layout|choice-cols/u);
    expect(v).toMatch(/data-bg=/u);
    expect(v).toMatch(/data-faces=/u);
  });
});

describe("#139 AC 7: safe area and the gear corner, also in the stacked fallback", () => {
  const safe = ui.filter(
    (r) =>
      /orientation:\s*landscape/u.test(r.media ?? "") &&
      /max-height:\s*480px/u.test(r.media ?? "") &&
      !/min-width/u.test(r.media ?? ""),
  );
  const text = norm(flat(safe));
  it("ui.css has rules for sideways heights that do not depend on the width", () => {
    expect(safe.length).toBeGreaterThan(0);
  });
  it("left, right and bottom padding use max(8px, env(safe-area-inset-...))", () => {
    for (const side of ["left", "right", "bottom"])
      expect(text, side).toMatch(
        new RegExp("max\\(\\s*8px\\s*,\\s*env\\(safe-area-inset-" + side + "\\)\\s*\\)", "u"),
      );
  });
  it("those rules leave the intro alone", () => {
    for (const r of safe.filter((x) => /safe-area/u.test(flat([x]))))
      for (const s of r.selectors) expect(s, s).toContain(":not([data-intro])");
  });
  it("the box max-height takes off the bottom inset (the gear corner stays free)", () => {
    const mh = safe.filter((r) => r.selectors.some((s) => /story-screen__box/u.test(s)));
    expect(mh.map((r) => r.entries.find(([p]) => p === "max-height")?.[1]).join(" ")).toContain(
      "safe-area-inset-bottom",
    );
  });
  it("the gear corner rule is unchanged: top and right inset, 8 px floor", () => {
    expect(read("src/ui/ui.css")).toMatch(/top:\s*max\(8px, env\(safe-area-inset-top\)\)/u);
    expect(read("src/ui/ui.css")).toMatch(/right:\s*max\(8px, env\(safe-area-inset-right\)\)/u);
  });
});

describe("#139 AC 7: 44 x 44 buttons and 16 px text stay in the low layout", () => {
  it("no rule of the block makes a button or the text smaller", () => {
    const f = flat(block);
    expect(f).not.toMatch(/(^|;)font-size:\s*(\d+(\.\d+)?)px/u);
    expect(f).not.toMatch(/(^|;)(min-)?(height|width):\s*([0-9]|[1-3][0-9]|4[0-3])px/u);
  });
});
