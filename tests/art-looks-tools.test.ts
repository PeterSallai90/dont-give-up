import { describe, expect, it } from "vitest";
import { applyLook, checkLooks, isolateGroup, pixelDifference } from "../tools/art/lib";
import { CHARACTER_SET } from "../tools/art/palette";

// #74 AC 1, 2, 4, 18 (pure tool functions on synthetic input).

const WORN = CHARACTER_SET["skin_worn"]?.hex ?? "#E1C2A8";
const GOOD = `<svg viewBox="0 0 1600 1200">
<g id="body"><g id="look_worn_body"><path fill="${WORN}"/></g><g id="look_gaunt_body" display="none"><path fill="#2E2347"/></g><g id="look_mended_body" display="none"><path fill="#2E2347"/></g></g>
<g id="head" data-pivot="800 488"><g id="look_worn_head"><path fill="${WORN}"/></g><g id="look_gaunt_head" display="none"><path fill="#2E2347"/></g><g id="look_mended_head" display="none"><path fill="#2E2347"/></g></g>
<g id="eyes_open"><path fill="#2E2347"/></g>
</svg>`;

describe("AC 1: checkLooks rules", () => {
  it("accepts a well-formed file", () => {
    expect(checkLooks(GOOD, CHARACTER_SET).problems).toEqual([]);
  });
  it("rejects a variant that is not a direct child of its part", () => {
    const bad = GOOD.replace(
      '<g id="look_gaunt_body" display="none">',
      '<g id="look_gaunt_head2" display="none">',
    );
    expect(checkLooks(bad, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
  it("rejects a worn variant with display, a gaunt one without it", () => {
    expect(
      checkLooks(
        GOOD.replace('id="look_worn_body"', 'id="look_worn_body" display="none"'),
        CHARACTER_SET,
      ).problems.length,
    ).toBeGreaterThan(0);
    expect(
      checkLooks(
        GOOD.replace('id="look_gaunt_body" display="none"', 'id="look_gaunt_body"'),
        CHARACTER_SET,
      ).problems.length,
    ).toBeGreaterThan(0);
  });
  it("rejects a variant with a pivot or a transform", () => {
    expect(
      checkLooks(
        GOOD.replace('id="look_worn_head"', 'id="look_worn_head" data-pivot="1 1"'),
        CHARACTER_SET,
      ).problems.length,
    ).toBeGreaterThan(0);
    expect(
      checkLooks(
        GOOD.replace('id="look_worn_head"', 'id="look_worn_head" transform="translate(1 1)"'),
        CHARACTER_SET,
      ).problems.length,
    ).toBeGreaterThan(0);
  });
  it("rejects different part sets between looks", () => {
    const bad = GOOD.replace(/<g id="look_mended_head"[^]*?<\/g>/u, "");
    expect(checkLooks(bad, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
  it("rejects a variant on a face group", () => {
    const bad = GOOD.replace(
      '<g id="eyes_open"><path fill="#2E2347"/></g>',
      '<g id="eyes_open"><g id="look_worn_eyes_open"/><g id="look_gaunt_eyes_open" display="none"/><g id="look_mended_eyes_open" display="none"/></g>',
    );
    expect(checkLooks(bad, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
  it("rejects a nested look group", () => {
    const bad = GOOD.replace(
      `<g id="look_worn_body"><path fill="${WORN}"/></g>`,
      '<g id="look_worn_body"><g id="look_worn_head"/></g>',
    );
    expect(checkLooks(bad, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
});

describe("owner 1b: the mended-only smile", () => {
  const SMILE = (id: string, display = ' display="none"'): string =>
    `<g id="face_neutral"><path fill="#2E2347"/><g id="${id}"${display}><path fill="#2E2347"/></g></g>`;
  const withFace = (face: string): string => GOOD.replace("</svg>", face + "\n</svg>");
  it("accepts look_mended_smile hidden inside face_neutral", () => {
    expect(checkLooks(withFace(SMILE("look_mended_smile")), CHARACTER_SET).problems).toEqual([]);
  });
  it("rejects a smile for gaunt or worn, a visible mended smile, and a smile outside face_neutral", () => {
    for (const id of ["look_gaunt_smile", "look_worn_smile"])
      expect(checkLooks(withFace(SMILE(id)), CHARACTER_SET).problems.length, id).toBeGreaterThan(0);
    expect(
      checkLooks(withFace(SMILE("look_mended_smile", "")), CHARACTER_SET).problems.length,
    ).toBeGreaterThan(0);
    const outside = GOOD.replace(
      "</svg>",
      '<g id="eyes_open"><g id="look_mended_smile" display="none"/></g></svg>',
    );
    expect(checkLooks(outside, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
  it("applyLook shows the smile in mended only", () => {
    const svg = withFace(SMILE("look_mended_smile"));
    expect(applyLook(svg, "mended")).not.toMatch(/id="look_mended_smile" display="none"/u);
    for (const look of ["gaunt", "worn"] as const)
      expect(applyLook(svg, look)).toMatch(/id="look_mended_smile" display="none"/u);
  });
});

describe("AC 2: checkLooks palette rules", () => {
  it("rejects a per-look tone in the wrong look and black anywhere", () => {
    const wrong = GOOD.replace(
      '<g id="look_gaunt_body" display="none"><path fill="#2E2347"/>',
      `<g id="look_gaunt_body" display="none"><path fill="${WORN}"/>`,
    );
    expect(checkLooks(wrong, CHARACTER_SET).problems.length).toBeGreaterThan(0);
    expect(
      checkLooks(GOOD.replace("#2E2347", "#000000"), CHARACTER_SET).problems.length,
    ).toBeGreaterThan(0);
  });
  it("rejects the full scarf red outside a mended variant", () => {
    const bad = GOOD.replace(
      '<g id="eyes_open"><path fill="#2E2347"/>',
      '<g id="eyes_open"><path fill="#D62828"/>',
    );
    expect(checkLooks(bad, CHARACTER_SET).problems.length).toBeGreaterThan(0);
  });
});

describe("AC 10: applyLook", () => {
  it("shows exactly the chosen look and is idempotent", () => {
    for (const look of ["gaunt", "worn", "mended"] as const) {
      const out = applyLook(GOOD, look);
      for (const l of ["gaunt", "worn", "mended"]) {
        for (const part of ["body", "head"]) {
          const tag = new RegExp(`<g id="look_${l}_${part}"([^>]*)>`, "u").exec(out)?.[1] ?? "";
          expect(tag.includes('display="none"'), `${look} ${l} ${part}`).toBe(l !== look);
        }
      }
      expect(out).toContain('<g id="head" data-pivot="800 488">');
      expect(out).toContain('<g id="eyes_open">');
      expect(applyLook(out, look)).toBe(out);
    }
  });
});

describe("AC 18: isolateGroup keeps hidden children hidden", () => {
  const svg = `<svg viewBox="0 0 10 10"><g id="body" display="none"><g id="look_worn_body"/><g id="look_gaunt_body" display="none"/></g><g id="head"/></svg>`;
  it("isolating a parent keeps its hidden children hidden", () => {
    const out = isolateGroup(svg, "body");
    expect(out).toContain('<g id="look_gaunt_body" display="none"');
    expect(out).not.toMatch(/<g id="body"[^>]*display="none"/u);
    expect(out).not.toContain('id="head"');
  });
  it("isolating a hidden child shows it", () => {
    const out = isolateGroup(svg, "look_gaunt_body");
    expect(out).toContain('id="look_gaunt_body"');
    expect(out).not.toMatch(/id="look_gaunt_body"[^>]*display="none"/u);
  });
});

describe("AC 4: pixelDifference", () => {
  const px = (...p: [number, number, number, number][]): Uint8ClampedArray =>
    new Uint8ClampedArray(p.flat());
  const R: [number, number, number, number] = [200, 0, 0, 255];
  const T: [number, number, number, number] = [0, 0, 0, 0];

  it("identical images differ by 0", () => {
    expect(pixelDifference(px(R, R, T), px(R, R, T))).toBe(0);
  });
  it("two fully transparent images give 0, not NaN", () => {
    expect(pixelDifference(px(T, T), px(T, T))).toBe(0);
  });
  it("the denominator is the union of the non-transparent pixels", () => {
    // 4 pixels: one differs, one opaque in a only (also differs), one same, one transparent in both
    const a = px(R, [0, 200, 0, 255], R, T);
    const b = px(R, [0, 0, 200, 255], T, T);
    expect(pixelDifference(a, b)).toBeCloseTo(2 / 3, 6);
  });
  it("transparent padding does not dilute the result", () => {
    const a = px(R, [0, 200, 0, 255], T, T, T, T, T, T);
    const b = px(R, [0, 0, 200, 255], T, T, T, T, T, T);
    expect(pixelDifference(a, b)).toBeCloseTo(0.5, 6);
  });
  it("a channel difference of 8 is within tolerance, 9 is not", () => {
    expect(pixelDifference(px([100, 100, 100, 255]), px([108, 100, 100, 255]))).toBe(0);
    expect(pixelDifference(px([100, 100, 100, 255]), px([109, 100, 100, 255]))).toBe(1);
  });
  it("an alpha difference of 64 is within tolerance, 65 is not", () => {
    expect(pixelDifference(px([100, 100, 100, 255]), px([100, 100, 100, 191]))).toBe(0);
    expect(pixelDifference(px([100, 100, 100, 255]), px([100, 100, 100, 190]))).toBe(1);
  });
  it("takes a custom tolerance", () => {
    expect(
      pixelDifference(px([100, 0, 0, 255]), px([120, 0, 0, 255]), { channel: 30, alpha: 64 }),
    ).toBe(0);
  });
});
