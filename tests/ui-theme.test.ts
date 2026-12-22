import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allowedHexes } from "../tools/art/palette";
import {
  contrast,
  entriesFor,
  lastOf,
  loadCss,
  over,
  parseColour,
  parseCss,
  px,
  resolved,
  rootVars,
  type Rgba,
} from "./helpers/css";

// #54: the look of the DOM UI layer, read from the stylesheets (AC 3, 6, 8, 11, 12).
const theme = loadCss("src/ui/theme.css");
const ui = loadCss("src/ui/ui.css");
const all = [...theme, ...ui];
const vars = rootVars(theme);
const token = (name: string): string => {
  const v = resolved(theme, [":root"], [name]);
  if (v === undefined) throw new Error("missing token " + name);
  return v;
};
const col = (name: string): Rgba => parseColour(token(name));

const colorOf = (sels: string[], fallback: string[] = []): Rgba => {
  for (const s of [sels, ...fallback.map((f) => [f])]) {
    const v = resolved(theme, s, ["color"]);
    if (v !== undefined) return parseColour(v);
  }
  throw new Error("no colour declared for " + sels.join(", "));
};
const bgOf = (sels: string[], base: Rgba): Rgba => {
  const v = resolved(theme, sels, ["background", "background-color"]);
  if (v === undefined) throw new Error("no background declared for " + sels.join(", "));
  return over(parseColour(v), base);
};

const PRESSED = '.option-row__option[aria-pressed="true"]';
const CONTROLS = [".ui-button", ".mode-card", ".option-row__option", ".settings-button"];

function backdropColours(): Rgba[] {
  let svg: string;
  try {
    svg = readFileSync("src/assets/ui/start-backdrop.svg", "utf8");
  } catch {
    return [];
  }
  return [...svg.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/gu)].map((m) => parseColour(m[0]));
}

describe("#54 AC 12: the role tokens and the bleak palette", () => {
  it("defines every role token, and the plate token", () => {
    for (const n of ["bg", "surface", "text", "accent", "lip", "focus", "scrim", "plate"])
      expect(vars.has("--ui-" + n), "--ui-" + n).toBe(true);
  });

  it("every --pal-* hex is in the bleak set (the focus blue is the one exception)", () => {
    const allowed = new Set([...allowedHexes("base")].map((h) => h.toLowerCase()));
    const focus = token("--ui-focus").toLowerCase();
    const bad = [...vars.entries()]
      .filter(([k]) => k.startsWith("--pal-"))
      .map(([k, v]) => [k, v.toLowerCase()] as const)
      .filter(([, v]) => /^#[0-9a-f]{6}$/u.test(v) && !allowed.has(v) && v !== focus);
    expect(bad).toEqual([]);
  });

  it("no old purple or warm value is left, and no #000000, in the UI files", () => {
    const old = ["#1b1430", "#2e2347", "#f4e9d8", "#ffd166", "#f77f00", "#d62828", "#5fad56"];
    for (const f of ["src/ui/theme.css", "src/ui/ui.css", "src/main.ts", "index.html"]) {
      const text = readFileSync(f, "utf8").toLowerCase();
      for (const h of old) expect(text, f + " " + h).not.toContain(h);
      expect(text, f).not.toMatch(/#000000\b|#000\b/u);
    }
  });

  it("the theme-color meta and the Pixi background use the new --ui-bg", () => {
    const bg = token("--ui-bg").toLowerCase();
    const html = readFileSync("index.html", "utf8").toLowerCase();
    expect(html).toMatch(new RegExp('name="theme-color"[^>]*content="' + bg + '"', "u"));
    expect(readFileSync("src/main.ts", "utf8").toLowerCase()).not.toContain("#1b1430");
  });

  it("the tutorial card and the story box still use the role tokens", () => {
    const card = entriesFor(theme, [".tutorial-card"]);
    expect(lastOf(card, ["background"])).toBe("var(--ui-surface)");
    expect(lastOf(card, ["color"])).toBe("var(--ui-text)");
    const box = entriesFor(theme, [".story-screen__box"]);
    expect(lastOf(box, ["background"])).toBe("var(--ui-surface)");
  });
});

describe("#54 AC 3 a, 11: targets of at least 44 px", () => {
  it.each(CONTROLS)("%s has min-width and min-height of at least 44 px", (sel) => {
    expect(px(resolved(theme, [sel], ["min-width"]))).toBeGreaterThanOrEqual(44);
    expect(px(resolved(theme, [sel], ["min-height"]))).toBeGreaterThanOrEqual(44);
  });
});

describe("#54 AC 3 b: text contrast of at least 4.5:1, the gear 3:1", () => {
  const bg = col("--ui-bg");
  it("a mode card: name and hint on the card", () => {
    const card = bgOf([".mode-card"], bg);
    for (const s of [".mode-card__name", ".mode-card__hint"])
      expect(contrast(colorOf([s], [".mode-card"]), card), s).toBeGreaterThanOrEqual(4.5);
  });
  it("a button: its text on its background", () => {
    expect(contrast(colorOf([".ui-button"]), bgOf([".ui-button"], bg))).toBeGreaterThanOrEqual(4.5);
  });
  it("an option button, unpressed and pressed", () => {
    const base = [".option-row__option"];
    expect(contrast(colorOf(base), bgOf(base, bg))).toBeGreaterThanOrEqual(4.5);
    const both = [".option-row__option", PRESSED];
    expect(contrast(colorOf(both), bgOf(both, bg))).toBeGreaterThanOrEqual(4.5);
  });
  it("the settings dialog: title and body on the surface", () => {
    const surface = bgOf([".settings-dialog"], bg);
    for (const s of [".settings-dialog__title", ".settings-dialog__body"])
      expect(contrast(colorOf([s], [".settings-dialog"]), surface), s).toBeGreaterThanOrEqual(4.5);
  });
  it("the story line on the story box, the tutorial text on the card", () => {
    const box = bgOf([".story-screen__box"], bg);
    expect(
      contrast(colorOf([".story-screen__line"], [".story-screen__box"]), box),
    ).toBeGreaterThanOrEqual(4.5);
    const card = bgOf([".tutorial-card"], bg);
    expect(
      contrast(colorOf([".tutorial-card__text"], [".tutorial-card"]), card),
    ).toBeGreaterThanOrEqual(4.5);
    const got = [".ui-button", ".tutorial-card__close"];
    expect(contrast(colorOf(got), bgOf(got, bg))).toBeGreaterThanOrEqual(4.5);
  });
  it("the gear: at least 3:1 against its button and against --ui-bg", () => {
    const gear = colorOf([".settings-button"], ["#ui-root"]);
    expect(contrast(gear, bgOf([".settings-button"], bg))).toBeGreaterThanOrEqual(3);
    expect(contrast(gear, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe("#54 AC 3 c: text on the picture sits on a plate", () => {
  const plate = (): Rgba => col("--ui-plate");
  it("--ui-plate is at least 85 percent opaque", () => {
    expect(plate()[3]).toBeGreaterThanOrEqual(0.85);
  });
  it("title, heading and note reach 4.5:1 over the plate on the lightest picture colour", () => {
    const lightest = [col("--ui-bg"), ...backdropColours()].sort(
      (a, b) => contrast(b, [0, 0, 0, 1]) - contrast(a, [0, 0, 0, 1]),
    )[0] as Rgba;
    for (const under of [col("--ui-bg"), lightest]) {
      const p = over(plate(), under);
      for (const s of [
        ".start-screen__title",
        ".start-screen__heading",
        ".start-screen__note",
        ".start-screen__version",
      ])
        expect(contrast(colorOf([s], [".start-screen"]), p), s).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("#54 AC 3 d: the focus ring is at least 3:1 on both sides", () => {
  // One ring colour, or two (--ui-focus and the optional --ui-focus-edge): one of them must pass.
  it("against every control, the surface, the background and the plate", () => {
    const bg = col("--ui-bg");
    const rings = [
      col("--ui-focus"),
      ...(vars.has("--ui-focus-edge") ? [col("--ui-focus-edge")] : []),
    ];
    const backs: Rgba[] = [bg, col("--ui-surface"), over(col("--ui-plate"), bg)];
    for (const l of backdropColours()) backs.push(over(col("--ui-plate"), l), l);
    for (const sel of [...CONTROLS, ".settings-dialog", ".story-screen__box"])
      backs.push(bgOf([sel], bg));
    const bad = backs.filter((b) => Math.max(...rings.map((r) => contrast(r, b))) < 3);
    expect(bad).toEqual([]);
  });
});

describe("#54 AC 3 e: the pressed state is not colour alone", () => {
  const width = (sels: string[]): number => {
    const e = entriesFor(theme, sels);
    const v = vars;
    const raw = lastOf(e, ["border-width", "border"]);
    if (raw === undefined) return Number.NaN;
    const local = new Map(v);
    for (const [k, val] of e) if (k.startsWith("--")) local.set(k, val);
    const text = raw.replace(/var\(\s*(--[\w-]+)\s*\)/gu, (_m, n: string) => local.get(n) ?? "");
    const m = /(\d*\.?\d+)px/u.exec(text.replace(/var\([^)]*\)/gu, ""));
    return m ? Number(m[1]) : Number.NaN;
  };
  it("the pressed option has a thicker border than the unpressed one", () => {
    const base = width([".option-row__option"]);
    const pressed = width([".option-row__option", PRESSED]);
    expect(base).toBeGreaterThan(0);
    expect(pressed).toBeGreaterThan(base);
  });
  it("the pressed option has a mark drawn in CSS with a size", () => {
    const marks = theme.filter(
      (r) =>
        r.media === null &&
        r.selectors.some((s) => s.includes(".option-row__option") && /::(before|after)$/u.test(s)),
    );
    const pressedMark = marks.filter((r) => r.selectors.some((s) => s.includes("aria-pressed")));
    expect(pressedMark.length).toBeGreaterThan(0);
    const entries = marks.flatMap((r) => r.entries);
    expect(lastOf(entries, ["content"])).toBeDefined();
    expect(px(lastOf(entries, ["width"]))).toBeGreaterThan(0);
    expect(px(lastOf(entries, ["height"]))).toBeGreaterThan(0);
  });
});

describe("#54 AC 3 f: forced colours", () => {
  const forced = theme.filter((r) => r.media?.includes("forced-colors: active"));
  const text = forced
    .map((r) => r.selectors.join(",") + "{" + r.entries.map((e) => e.join(":")).join(";") + "}")
    .join("\n");
  it("has a forced-colors block naming every control", () => {
    expect(forced.length).toBeGreaterThan(0);
    for (const c of [
      ".ui-button",
      ".mode-card",
      ".option-row__option",
      ".settings-button",
      ".settings-dialog",
    ])
      expect(text, c).toContain(c);
  });
  it("gives the controls a solid border and the focus ring a system colour", () => {
    expect(text).toContain("ButtonText");
    expect(text).toContain("Highlight");
    expect(text).toMatch(/focus-visible[^{]*\{[^}]*outline/u);
    expect(text).toMatch(/border[^:]*:[^;}]*solid|border-style:\s*solid/u);
  });
});

describe("#54 AC 6: motion", () => {
  it("a press shifts a control by at most 2 px and the lip is at most 2 px", () => {
    const shifts = theme
      .filter((r) => r.media === null && r.selectors.some((s) => s.includes(":active")))
      .flatMap((r) => r.entries)
      .filter(([k]) => k === "transform")
      .map(([, v]) => /translate[YX]?\(\s*(-?[\d.]+)px/u.exec(resolved2(v))?.[1])
      .filter((x) => x !== undefined)
      .map((x) => Math.abs(Number(x)));
    for (const s of shifts) expect(s).toBeLessThanOrEqual(2);
    expect(px(token("--ui-lip-size"))).toBeLessThanOrEqual(2);
  });
  // #150 AC 8: the one 200 ms fade, the background of the story box on a sideways phone.
  const BOX_FADE = {
    media: "(orientation: landscape) and (max-height: 480px) and (min-width: 640px)",
    selector: ".story-screen:not([data-intro]) .story-screen__box:not([data-blank])",
    value: "background-color 200ms",
  };
  it("every transition lasts at most 160 ms (only the gear and the story box fade may differ), nothing loops", () => {
    const bad: string[] = [];
    for (const r of theme) {
      const gear = r.selectors.some((s) => s.includes("settings-button"));
      for (const [k, v] of r.entries) {
        if (k === "transition" || k === "transition-duration") {
          if (gear) continue;
          const boxFade =
            k === "transition" &&
            v === BOX_FADE.value &&
            r.media === BOX_FADE.media &&
            r.selectors.join() === BOX_FADE.selector;
          if (boxFade) continue;
          for (const m of resolved2(v).matchAll(/(\d*\.?\d+)(ms|s)\b/gu)) {
            const ms = Number(m[1]) * (m[2] === "s" ? 1000 : 1);
            if (ms > 160) bad.push(r.selectors[0] + " " + v);
          }
        }
        if (k.startsWith("animation") && /infinite/u.test(v)) bad.push(r.selectors[0] + " loops");
      }
    }
    expect(bad).toEqual([]);
  });
  it("the bounce curve is not used on controls", () => {
    const bad = theme
      .filter((r) => r.selectors.some((s) => /ui-button|mode-card|option-row__option/u.test(s)))
      .filter((r) => r.entries.some(([, v]) => v.includes("--ui-bounce")))
      .map((r) => r.selectors[0]);
    expect(bad).toEqual([]);
  });
  it("the reduced-motion blocks remove transitions and press transforms of every control", () => {
    const rm = all.filter((r) => r.media?.includes("prefers-reduced-motion"));
    const sels = rm.flatMap((r) => r.selectors).join(" ");
    for (const c of CONTROLS) expect(sels, c).toContain(c);
    const entries = rm.flatMap((r) => r.entries);
    expect(entries).toContainEqual(["transition", "none"]);
    expect(entries).toContainEqual(["transform", "none"]);
  });
});

describe("#54 AC 8, 9: the start picture is requested only under .start-screen--art", () => {
  const withUrl = all.filter((r) => r.entries.some(([, v]) => v.includes("start-backdrop")));
  it("start-backdrop.svg is referenced, and only under a selector with .start-screen--art", () => {
    expect(withUrl.length).toBeGreaterThan(0);
    for (const r of withUrl)
      expect(
        r.selectors.every((s) => s.includes(".start-screen--art")),
        r.selectors.join(", "),
      ).toBe(true);
  });
  it("a plain .start-screen rule has no url( and keeps the plain background colour", () => {
    const plain = theme.filter((r) => r.selectors.some((s) => s.trim() === ".start-screen"));
    expect(plain.length).toBeGreaterThan(0);
    for (const r of plain) for (const [k, v] of r.entries) expect(v, k).not.toMatch(/url\(/u);
    const bg = lastOf(entriesFor(theme, [".start-screen"]), ["background", "background-color"]);
    expect(bg).toBeDefined();
    expect(resolved2(bg ?? "")).toMatch(/#|rgb|hsl/u);
  });
  it("the picture layer does not catch taps (pointer-events: none)", () => {
    const art = withUrl.flatMap((r) => r.entries);
    const layer = theme.filter((r) => r.selectors.some((s) => s.includes(".start-screen--art")));
    const pe = layer.flatMap((r) => r.entries).filter(([k]) => k === "pointer-events");
    expect([...art, ...pe]).toContainEqual(["pointer-events", "none"]);
  });
  it("the picture fade is off under prefers-reduced-motion: reduce", () => {
    const rm = all.filter(
      (r) =>
        r.media?.includes("prefers-reduced-motion") &&
        r.selectors.some((s) => s.includes(".start-screen--art")),
    );
    expect(rm.length).toBeGreaterThan(0);
    const entries = rm.flatMap((r) => r.entries);
    expect(entries.some(([k, v]) => k.startsWith("transition") && v.trim() === "none")).toBe(true);
  });
});

function resolved2(v: string): string {
  try {
    return parseCssValue(v);
  } catch {
    return v;
  }
}
function parseCssValue(v: string): string {
  return v.replace(/var\(\s*(--[\w-]+)\s*\)/gu, (_m, n: string) => {
    const r = vars.get(n);
    return r === undefined ? _m : parseCssValue(r);
  });
}

describe("#54 AC 5: the story box metrics stay (tests/scene-fit.test.ts models them)", () => {
  it("font 16 px, line height 1.5, padding 18 / 16, border 4, gap 16, Continue 44, outer 8", () => {
    const box = entriesFor(theme, [".story-screen__box"]);
    expect(lastOf(box, ["padding"])).toBe("18px 16px");
    expect(lastOf(box, ["border"])).toMatch(/^4px solid/u);
    expect(px(resolved(theme, [".story-screen__box"], ["gap"]))).toBe(16);
    expect(px(resolved(theme, [".story-screen__line"], ["font-size"]))).toBe(16);
    expect(lastOf(entriesFor(theme, [".story-screen__line"]), ["line-height"])).toBe("1.5");
    expect(px(resolved(theme, [".ui-button"], ["min-height"]))).toBeGreaterThanOrEqual(44);
    expect(lastOf(entriesFor(ui, ["#ui-root > .story-screen"]), ["padding"])).toBe("8px");
  });
});

it("the parser itself reads a nested @media block", () => {
  const r = parseCss("@media (a) { .x, .y { color: red; } } .z { top: 1px }");
  expect(r.map((x) => [x.media, x.selectors])).toEqual([
    ["(a)", [".x", ".y"]],
    [null, [".z"]],
  ]);
});

// #130 AC 8, 12: the version line on the start screen and in the settings panel.
describe("#130 AC 12: .start-screen__version", () => {
  const SEL = ".start-screen__version";
  const hits = (media: boolean): ReturnType<typeof parseCss> =>
    all.filter((r) => (r.media !== null) === media && r.selectors.some((s) => s.trim() === SEL));
  const landscape = (r: { media: string | null }): boolean =>
    (r.media ?? "").includes("max-height: 480px");
  const rem = (v: string): number => (v.endsWith("rem") ? Number.parseFloat(v) : px(v) / 16);
  const sizes = (rules: ReturnType<typeof parseCss>): number[] =>
    rules.flatMap((r) =>
      r.entries.filter(([k]) => k === "font-size").map(([, v]) => rem(v.trim())),
    );

  it("a base rule exists and it sits at the bottom of the column", () => {
    const base = hits(false);
    expect(base.length).toBeGreaterThan(0);
    expect(
      lastOf(
        base.flatMap((r) => r.entries),
        ["margin-top"],
      ),
    ).toBe("auto");
  });

  it("the font size is at least 0.75rem in the base rule and in the landscape block", () => {
    const base = sizes(hits(false));
    expect(base.length).toBeGreaterThan(0);
    for (const s of [...base, ...sizes(hits(true))]) expect(s).toBeGreaterThanOrEqual(0.75);
  });

  it("it has the plate as background and the UI text colour, like the other start-screen texts", () => {
    const entries = hits(false).flatMap((r) => r.entries);
    expect(lastOf(entries, ["background", "background-color"])).toBe("var(--ui-plate)");
    expect(lastOf(entries, ["color"]) ?? "var(--ui-text)").toBe("var(--ui-text)");
  });

  it("it is never fixed, absolute or hidden, at any size", () => {
    const bad = all
      .filter((r) => r.selectors.some((s) => s.includes(SEL)))
      .flatMap((r) => r.entries)
      .filter(
        ([k, v]) =>
          (k === "position" && /fixed|absolute/u.test(v)) ||
          (k === "display" && v.trim() === "none") ||
          (k === "visibility" && v.trim() === "hidden"),
      );
    expect(bad).toEqual([]);
  });

  it("the landscape phone block tightens the row gap to 8px and the line padding to 2px 10px", () => {
    const block = theme.filter(landscape);
    const gap = lastOf(
      block
        .filter((r) => r.selectors.some((s) => s.trim() === ".start-screen"))
        .flatMap((r) => r.entries),
      ["gap", "row-gap"],
    );
    expect(gap).toBe("8px");
    const pad = lastOf(
      block.filter((r) => r.selectors.some((s) => s.trim() === SEL)).flatMap((r) => r.entries),
      ["padding"],
    );
    expect(pad).toBe("2px 10px");
  });

  it("the comment at the top of theme.css lists both new classes", () => {
    const head = readFileSync("src/ui/theme.css", "utf8").split("*/")[0] ?? "";
    expect(head).toContain("start-screen__version");
    expect(head).toContain("settings-dialog__version");
  });
});

describe("#130 AC 8: .settings-dialog__version", () => {
  const SEL = ".settings-dialog__version";
  const rules = all.filter((r) => r.selectors.some((s) => s.trim() === SEL));

  it("a rule exists, with a font size of at least 0.75rem", () => {
    expect(rules.length).toBeGreaterThan(0);
    const sizes = rules.flatMap((r) => r.entries.filter(([k]) => k === "font-size"));
    expect(sizes.length).toBeGreaterThan(0);
    for (const [, v] of sizes) {
      const rem = v.trim().endsWith("rem") ? Number.parseFloat(v) : px(v) / 16;
      expect(rem).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("its text reaches 4.5:1 on the dialog surface", () => {
    const bg = col("--ui-bg");
    const surface = bgOf([".settings-dialog"], bg);
    expect(contrast(colorOf([SEL], [".settings-dialog"]), surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("it is never hidden", () => {
    const bad = rules
      .flatMap((r) => r.entries)
      .filter(([k, v]) => k === "display" && v.trim() === "none");
    expect(bad).toEqual([]);
  });
});
