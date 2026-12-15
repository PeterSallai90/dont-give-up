import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { all, byId, idsOf, parseSvg, type El } from "./svg-art";
import {
  ART_LOOKS,
  applyLook,
  checkLooks,
  extractHexes,
  groupBox,
  gzipBytes,
  PALETTE,
  darkerShade,
} from "../../tools/art/lib";
import { CHARACTER_SET } from "../../tools/art/palette";
import type { CastId } from "../../src/game/cast-tag";

// Shared checks for the one-file pose pictures of #103 (#109 and #110 to #114). Each pose has a
// short test file that calls poseArtTests(rule). The svg is read inside each it(), so a missing
// file fails the tests and not the collection.

export interface PoseRule {
  id: CastId; // from src/game/cast-tag.ts, also the file name
  issue: number;
  looks: boolean; // false: one look, palette scope "palette" (Patch)
  groups: readonly string[]; // must be there, direct children of the svg
  lookParts: readonly string[]; // must have all three variants (more are allowed)
  face: "open" | "none" | "asleep";
  maxWidth: number;
  maxHeight: number;
  sameSize?: { group: string; file: CastId; of: string }; // same height within 3 %
  centre?: "box" | "feet"; // default "box": the box is centred on x 800 within 10
}

const FORBIDDEN = ["defs", "image", "text", "filter", "mask", "linearGradient", "radialGradient"];
const FACE_IDS = ["eyes_open", "eyes_closed", "face_neutral", "face_happy", "face_worried"];

const read = (id: string): string => readFileSync(`src/assets/characters/${id}.svg`, "utf8");
const lookId = /^look_(gaunt|worn|mended)_/u;

type Box = { x0: number; y0: number; x1: number; y1: number };

function boxOf(svg: string, groups: readonly string[]): Box | null {
  let b: Box | null = null;
  for (const g of groups) {
    const x = groupBox(svg, g);
    if (!x) continue;
    b = b
      ? {
          x0: Math.min(b.x0, x.x0),
          y0: Math.min(b.y0, x.y0),
          x1: Math.max(b.x1, x.x1),
          y1: Math.max(b.y1, x.y1),
        }
      : x;
  }
  return b;
}

export function poseArtTests(rule: PoseRule): void {
  const { id, issue } = rule;
  const lookNames = rule.looks ? ART_LOOKS : (["worn"] as const);
  const topIds = (root: El): string[] =>
    root.children.flatMap((c) => (c.attrs["id"] ? [c.attrs["id"]] : []));

  describe(`#${issue}: ${id}.svg pose picture`, () => {
    it("AC 6: the file exists, has the sheet viewBox and no forbidden element", () => {
      const svg = read(id);
      const root = parseSvg(svg);
      expect(root.name).toBe("svg");
      expect(root.attrs["viewBox"]).toBe("0 0 1600 1200");
      const names = new Set(all(root).map((e) => e.name));
      for (const n of FORBIDDEN) expect(names.has(n), n).toBe(false);
    });

    it("AC 4: the first comment starts with the id and names the issue", () => {
      const svg = read(id);
      const m = /^<svg\b[^>]*>\s*<!--([\s\S]*?)-->/u.exec(svg);
      expect(m, "a comment as the first child of the svg").not.toBeNull();
      const text = (m?.[1] ?? "").trimStart();
      expect(text.startsWith(`${id}: `)).toBe(true);
      expect(text).toContain(`#${issue}`);
      expect(text).not.toContain("--");
    });

    it("AC 1: ids are unique and the listed groups are direct children of the svg", () => {
      const root = parseSvg(read(id));
      const ids = idsOf(root);
      expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
      const direct = topIds(root);
      for (const g of rule.groups) expect(direct, g).toContain(g);
    });

    if (rule.looks) {
      it("AC 1, 3: checkLooks finds no problem", () => {
        expect(checkLooks(read(id), CHARACTER_SET).problems).toEqual([]);
      });

      it("AC 1: each listed part has all three look variants inside its group", () => {
        const root = parseSvg(read(id));
        for (const part of rule.lookParts) {
          for (const look of ART_LOOKS) {
            const el = byId(root, `look_${look}_${part}`);
            expect(el, `look_${look}_${part}`).toBeDefined();
            const parent = all(root).find((e) => el && e.children.includes(el));
            expect(parent?.attrs["id"], `parent of look_${look}_${part}`).toBe(part);
          }
        }
      });

      it("AC 1: applyLook shows only that look's groups and is idempotent", () => {
        const svg = read(id);
        for (const look of ART_LOOKS) {
          const out = applyLook(svg, look);
          expect(applyLook(out, look)).toBe(out);
          const root = parseSvg(out);
          for (const e of all(root)) {
            const m = lookId.exec(e.attrs["id"] ?? "");
            if (!m || e.attrs["id"] === "look_mended_smile") continue;
            if (m[1] === look) expect(e.attrs["display"], e.attrs["id"]).toBeUndefined();
            else expect(e.attrs["display"], e.attrs["id"]).toBe("none");
          }
        }
      });
    } else {
      it("AC 1: no look groups, palette scope is the palette", () => {
        const svg = read(id);
        expect(idsOf(parseSvg(svg)).filter((x) => lookId.test(x))).toEqual([]);
        const allowed = new Set(
          Object.values(PALETTE).flatMap((h) => [h.toUpperCase(), darkerShade(h)]),
        );
        for (const hex of extractHexes(svg)) expect(allowed.has(hex), hex).toBe(true);
      });
    }

    it(`AC 1, 3: face ${rule.face}`, () => {
      const root = parseSvg(read(id));
      const ids = idsOf(root);
      const visible = (x: string): boolean => byId(root, x)?.attrs["display"] !== "none";
      if (rule.face === "open") {
        expect(ids).toContain("eyes_open");
        expect(visible("eyes_open")).toBe(true);
        const neutral = byId(root, "face_neutral") as El;
        expect(neutral).toBeDefined();
        expect(neutral.children.map((c) => c.attrs["id"])).toContain("look_mended_smile");
        for (const x of ["eyes_closed", "face_happy", "face_worried"])
          expect(ids, x).not.toContain(x);
      } else if (rule.face === "none") {
        for (const x of FACE_IDS) expect(ids, x).not.toContain(x);
      } else {
        expect(ids).toContain("eyes_closed");
        expect(visible("eyes_closed")).toBe(true);
        for (const x of FACE_IDS.filter((f) => f !== "eyes_closed"))
          expect(ids, x).not.toContain(x);
      }
    });

    it("AC 2: in every look the figure stands on the ground, inside the size and centred", () => {
      const svg = read(id);
      const tops = topIds(parseSvg(svg));
      const heights: number[] = [];
      for (const look of lookNames) {
        const b = boxOf(rule.looks ? applyLook(svg, look) : svg, tops);
        expect(b, `${look} box`).not.toBeNull();
        if (!b) continue;
        expect(b.y1, `${look} bottom`).toBeGreaterThanOrEqual(800);
        expect(b.y1, `${look} bottom`).toBeLessThanOrEqual(806);
        expect(b.x1 - b.x0, `${look} width`).toBeLessThanOrEqual(rule.maxWidth);
        expect(b.y1 - b.y0, `${look} height`).toBeLessThanOrEqual(rule.maxHeight);
        if ((rule.centre ?? "box") === "box")
          expect(Math.abs((b.x0 + b.x1) / 2 - 800), `${look} centre`).toBeLessThanOrEqual(10);
        else expect(b.x0 <= 800 && 800 <= b.x1, `${look} feet on 800`).toBe(true);
        heights.push(b.y1 - b.y0);
      }
      expect((Math.max(...heights) - Math.min(...heights)) / Math.max(...heights)).toBeLessThan(
        0.011,
      );
    });

    if (rule.sameSize) {
      const s = rule.sameSize;
      it(`AC 2: ${s.group} is the size of ${s.of} in ${s.file}.svg (within 3 %)`, () => {
        const mine = groupBox(applyLook(read(id), "worn"), s.group);
        const theirs = groupBox(applyLook(read(s.file), "worn"), s.of);
        expect(mine, s.group).not.toBeNull();
        expect(theirs, s.of).not.toBeNull();
        if (!mine || !theirs) return;
        const h = mine.y1 - mine.y0;
        const ref = theirs.y1 - theirs.y0;
        expect(Math.abs(h - ref) / ref).toBeLessThanOrEqual(0.03);
      });
    }

    it("AC 4: the gzip size is under 60 KB", () => {
      expect(gzipBytes(read(id))).toBeLessThan(60 * 1024);
    });

    it("AC 6: docs/asset-licenses.md has the row", () => {
      const doc = readFileSync("docs/asset-licenses.md", "utf8");
      const row = doc.split("\n").find((l) => l.includes(`src/assets/characters/${id}.svg`));
      expect(row, "licence row").toBeDefined();
      for (const part of [
        "made in-house",
        "AI team (technical-artist)",
        "project-owned",
        `#${issue}`,
        "original drawing",
      ])
        expect(row, part).toContain(part);
    });
  });
}
