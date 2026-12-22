import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCss } from "./helpers/css";

// #132 plan decision 6: the variant rules are active only on sideways phones, only through
// attributes on the root, and never on the intro box. Without the attributes the box is today's.
const root = resolve(__dirname, "..");
const file = resolve(root, "src/dev/variants.css");
const src = existsSync(file) ? readFileSync(file, "utf8") : "";
const rules = parseCss(src);
const ATTR = /^(?::root|html)?\[data-(box|button|bg|choices|faces)(=|\])/u;

describe("#132: variants.css", () => {
  it("exists and has rules", () => {
    expect(existsSync(file)).toBe(true);
    expect(rules.length).toBeGreaterThan(3);
  });
  it("every rule is inside the sideways-phone media query, none outside", () => {
    for (const r of rules) {
      expect(r.media, r.selectors.join(", ")).not.toBeNull();
      expect(r.media).toMatch(/orientation:\s*landscape/u);
      expect(r.media).toMatch(/max-height:\s*480px/u);
    }
  });
  it("every selector starts with an attribute on the root", () => {
    for (const r of rules) for (const s of r.selectors) expect(s, s).toMatch(ATTR);
  });
  it("every selector stays out of the intro box and the other screens", () => {
    for (const r of rules)
      for (const s of r.selectors) expect(s, s).toContain(".story-screen:not([data-intro])");
  });
  it("the background switch has a rule for each non-default value", () => {
    // #139: the rules of the low box, the Continue column and the side-by-side choices moved into
    // theme.css (tests/story-box-css.test.ts); the background and face rules stay until #150.
    const all = rules.flatMap((r) => r.selectors).join("\n");
    expect(all).not.toMatch(/\[data-(box|button|choices)=/u);
    for (const bg of [90, 80, 75, 70, 50])
      expect(all, "bg " + bg).toMatch(new RegExp("\\[data-bg=[\"']?" + bg + "[\"']?\\]", "u"));
  });
  it("a background rule mixes the box colour at the percent in its attribute", () => {
    for (const bg of [90, 80, 75, 70, 50]) {
      const hit = rules.filter((r) =>
        r.selectors.some((s) => new RegExp("\\[data-bg=[\"']?" + bg + "[\"']?\\]", "u").test(s)),
      );
      expect(hit.length, "bg " + bg).toBeGreaterThan(0);
      const text = hit.flatMap((r) => r.entries.map((e) => e.join(":"))).join(";");
      expect(text, "bg " + bg).toMatch(new RegExp("\\b" + bg + "%"));
    }
  });
  it("a background rule at 100 % does not exist (solid is the default)", () => {
    const all = rules.flatMap((r) => r.selectors).join("\n");
    expect(all).not.toMatch(/\[data-bg=["']?100["']?\]/u);
  });
  it("no backdrop-filter (cost on weak phones)", () => {
    expect(src).not.toContain("backdrop-filter");
  });
  it("the game's own css does not know the variant attributes", () => {
    for (const f of ["src/ui/theme.css", "src/ui/ui.css"]) {
      const text = readFileSync(resolve(root, f), "utf8");
      // #150: a bare [data-glass] is the game's own mark; the page's form has a value.
      expect(text, f).not.toMatch(/data-(box|button|bg|choices|faces)\b|data-glass\s*[~|^$*]?=/u);
    }
  });
});

// #132 bundle E (architect's addendum): the glass rule, the letter edge, the solid fallback and
// the cut with reduced motion, all in variants.css, all inside the sideways-phone query.
describe("#132 bundle E: variants.css", () => {
  const sel = (r: { selectors: string[] }): string => r.selectors.join(", ");
  const glassRules = rules.filter((r) =>
    r.selectors.some((s) => /\[data-glass=["']?glass["']?\]/u.test(s)),
  );
  const plainGlass = glassRules.filter(
    (r) => !/forced-colors|prefers-reduced-transparency/u.test(r.media ?? ""),
  );

  it("the faces switch has a rule for glass, on the root", () => {
    const all = rules.flatMap((r) => r.selectors).join("\n");
    expect(all).toMatch(/\[data-faces=["']?glass["']?\]/u);
  });
  it("the box is 50 % only where the page marks it with data-glass, and only with the faces switch on", () => {
    expect(plainGlass.length).toBeGreaterThan(0);
    for (const r of plainGlass) {
      for (const s of r.selectors) {
        expect(s, s).toMatch(/\[data-faces=["']?glass["']?\]/u);
        expect(s, s).toContain(".story-screen__box");
      }
      const bg = r.entries.find(([p]) => p === "background" || p === "background-color");
      expect(bg?.[1], sel(r)).toMatch(
        /color-mix\(.*var\(--ui-surface\)\s*50%\s*,\s*transparent\)/u,
      );
    }
  });
  it("the glass rule comes after every background rule, so it wins at any bg value", () => {
    const at = (r: unknown): number => rules.indexOf(r as never);
    const lastBg = Math.max(
      ...rules.filter((r) => r.selectors.some((s) => /\[data-bg=/u.test(s))).map(at),
    );
    for (const r of plainGlass) expect(at(r)).toBeGreaterThan(lastBg);
  });
  it("the story text has an edge of 20 whole-pixel offsets (a 2 px disc), two 0 0 4px layers, one solid colour", () => {
    const edge = rules.filter(
      (r) =>
        r.selectors.some((s) => /\[data-faces=["']?glass["']?\]/u.test(s)) &&
        r.selectors.some((s) => s.includes(".story-screen__line")) &&
        r.entries.some(([p]) => p === "text-shadow"),
    );
    expect(edge.length).toBeGreaterThan(0);
    const value = edge[0]?.entries.find(([p]) => p === "text-shadow")?.[1] ?? "";
    const parts: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of value) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        parts.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    parts.push(cur.trim());
    const hard: string[] = [];
    const soft: string[] = [];
    const colours = new Set<string>();
    for (const p of parts) {
      const m = /^(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?\s+(?:(-?[\d.]+)(?:px)?\s+)?(.+)$/u.exec(p);
      expect(m, p).not.toBeNull();
      const [x, y] = [Number(m?.[1]), Number(m?.[2])];
      const blur = m?.[3];
      if (blur === undefined) {
        expect(Number.isInteger(x) && Number.isInteger(y), "whole px: " + p).toBe(true);
        hard.push(x + "," + y);
      } else {
        expect([x, y, Number(blur)], p).toEqual([0, 0, 4]);
        soft.push(p);
      }
      colours.add((m?.[4] ?? "").trim());
    }
    const want: string[] = [];
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
        want.push(dx + "," + dy);
      }
    expect(want).toHaveLength(20);
    expect([...hard].sort()).toEqual([...want].sort());
    expect(new Set(hard).size).toBe(20);
    expect(soft).toHaveLength(2);
    expect(colours.size).toBe(1);
    const colour = [...colours][0] as string;
    expect(colour === "var(--ui-ink)" || colour.toLowerCase() === "#1d222b", colour).toBe(true);
  });
  it("the glass note says a dark edge, not a thin one, in English and Hungarian", () => {
    const en = JSON.parse(readFileSync(resolve(root, "src/i18n/en.json"), "utf8")) as Record<
      string,
      string
    >;
    const hu = JSON.parse(readFileSync(resolve(root, "src/i18n/hu.json"), "utf8")) as Record<
      string,
      string
    >;
    const n = "dev.variants.glass.note";
    expect(en[n]).toContain("dark edge");
    expect(en[n]).not.toMatch(/thin/iu);
    expect(hu[n]).toContain("sötét szegélyt");
    expect(hu[n]).not.toMatch(/vékony/iu);
  });
  it("the edge is on with the faces switch, not only on the glass box (it stays on at 90 %)", () => {
    const edge = rules.filter((r) => r.entries.some(([p]) => p === "text-shadow"));
    expect(edge.length).toBeGreaterThan(0);
    for (const r of edge) for (const s of r.selectors) expect(s, s).not.toMatch(/\[data-glass/u);
  });
  it("forced colours and reduced transparency put the glass box back to the solid colour", () => {
    for (const q of ["forced-colors", "prefers-reduced-transparency"]) {
      const fb = rules.filter(
        (r) =>
          (r.media ?? "").includes(q) &&
          r.selectors.some((s) => /\[data-glass=["']?glass["']?\]/u.test(s)),
      );
      expect(fb.length, q).toBeGreaterThan(0);
      for (const r of fb) {
        const bg = r.entries.find(([p]) => p === "background" || p === "background-color");
        expect(bg?.[1], q).toBe("var(--ui-surface)");
      }
      // after the glass rule in the source, so that it wins at the same specificity
      const first = rules.indexOf(fb[0] as never);
      for (const r of plainGlass) expect(first, q).toBeGreaterThan(rules.indexOf(r));
    }
  });
  it("a fade, if the page declares one, is 200 ms and has a cut under reduced motion", () => {
    const withTransition = rules.filter((r) => r.entries.some(([p]) => p === "transition"));
    for (const r of withTransition) {
      const v = r.entries.find(([p]) => p === "transition")?.[1] ?? "";
      if (/reduce/u.test(r.media ?? "") || /^none$/u.test(v.trim())) continue;
      expect(v, sel(r)).toMatch(/\b200ms\b/u);
      const cut = rules.some(
        (x) =>
          /prefers-reduced-motion:\s*reduce/u.test(x.media ?? "") &&
          x.entries.some(([p, val]) => p === "transition" && /none|\b0(ms|s)?\b/u.test(val)),
      );
      expect(cut, "a cut with reduced motion for " + sel(r)).toBe(true);
    }
  });
  it("the glass rule has no backdrop-filter and no blur", () => {
    for (const r of glassRules) for (const [p] of r.entries) expect(p).not.toMatch(/filter/u);
  });
});
