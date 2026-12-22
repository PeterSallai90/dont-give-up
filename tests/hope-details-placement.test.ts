import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fixture from "./fixtures/detail-ids.json";
import {
  figuresOf,
  gearOnBoard,
  placementFaults,
  sceneOf,
  type Rect,
} from "./helpers/detail-geometry";
import { hopeGroups } from "./helpers/hope-details";

// #75 AC 6 (group T2): where the hope details stand. The checker is proved with made-up shapes,
// then run on the real pictures. Painted pixels on focal things (AC 5) are a tool check.

const TABLE: Record<string, string[]> = fixture.hopeDetails;
const FILES = Object.keys(TABLE);

const svg = (id: string, markup: string): string =>
  '<svg viewBox="0 0 1600 1200"><g id="details">' +
  `<g id="${id}" display="none">${markup}</g></g></svg>`;
const rect = (x0: number, y0: number, x1: number, y1: number, more = ""): string =>
  `<path d="M${x0} ${y0} H${x1} V${y1} H${x0} Z" ${more}/>`;
const faults = (file: string, id: string, markup: string): string[] =>
  placementFaults(file, svg(id, markup));
const STAR = "detail_bright_star";
const gate = (markup: string): string[] => faults("manor_gate", STAR, markup);
const none = (list: string[]): void => expect(list).toEqual([]);
const says = (list: string[], words: string): void => expect(list.join("\n")).toContain(words);

describe("AC 6 checker: the area x 0 to 1600, y 300 to 740", () => {
  it("accepts shapes that touch each limit", () => {
    none(gate(rect(0, 300, 40, 340)));
    none(gate(rect(100, 700, 140, 740)));
    none(gate(rect(1560, 412, 1600, 450)));
  });

  it.each([
    ["left", rect(-1, 400, 40, 440)],
    ["top", rect(100, 299, 140, 340)],
    ["bottom", rect(100, 700, 140, 741)],
    ["right", rect(1560, 500, 1601, 540)],
  ])("rejects a shape one unit over the %s limit", (_, markup) => {
    says(gate(markup), "outside the area");
  });

  it("checks every shape, not one box of the group", () => {
    says(gate(rect(100, 400, 140, 440) + rect(100, 800, 140, 840)), "outside the area");
  });

  it("counts half the stroke width, also a stroke set on a group", () => {
    const line = 'stroke="#FFD166" stroke-width="4"';
    none(gate(rect(100, 302, 140, 340, line)));
    says(gate(rect(100, 301, 140, 340, line)), "outside the area");
    says(gate(`<g ${line}>${rect(100, 301, 140, 340)}</g>`), "outside the area");
  });

  it("follows curves and arcs, not only their end points", () => {
    none(gate('<path d="M200 320 A50 50 0 0 0 300 320 Z"/>'));
    says(gate('<path d="M200 320 A50 50 0 0 1 300 320 Z"/>'), "outside the area");
    says(gate('<path d="M200 320 A50 50 0 01300 320 Z"/>'), "outside the area");
    none(gate('<path d="M200 320 Q250 280 300 320 Z"/>'));
    says(gate('<path d="M200 320 Q250 250 300 320 Z"/>'), "outside the area");
    says(gate('<path d="M200 320 C200 360 300 360 300 320 S400 250 400 320"/>'), "outside");
  });

  it("boxes rect, circle and ellipse too", () => {
    none(gate('<circle cx="100" cy="340" r="40"/><ellipse cx="200" cy="700" rx="9" ry="40"/>'));
    says(gate('<circle cx="100" cy="339" r="40"/>'), "outside the area");
    says(gate('<ellipse cx="200" cy="701" rx="9" ry="40"/>'), "outside the area");
    says(gate('<rect x="100" y="299" width="9" height="9"/>'), "outside the area");
  });

  it("skips defs inside a detail", () => {
    const defs = '<defs><linearGradient id="g_a"><stop offset="0"/></linearGradient></defs>';
    none(gate(defs + rect(100, 400, 140, 440)));
    says(gate(defs), "no drawn shape");
  });
});

describe("AC 6 checker: the gear corner (x over 1460 with y under 412)", () => {
  it("accepts a shape that ends at x 1460 or starts at y 412", () => {
    none(gate(rect(1420, 300, 1460, 340)));
    none(gate(rect(1500, 412, 1540, 450)));
  });

  it("rejects a shape with a part over 1460 and under 412", () => {
    says(gate(rect(1420, 300, 1461, 340)), "in the gear corner");
    says(gate(rect(1500, 411, 1540, 450)), "in the gear corner");
  });
});

describe("AC 6 checker: no overlap with a figure box", () => {
  // cabin_loft: lili from y 430.45 (x 654.25 to 815.75), lili_reading from x 601.05, y 527.35.
  const loft = (markup: string): string[] => faults("cabin_loft", "detail_steady_x", markup);

  it("accepts shapes that stop just before a box", () => {
    none(loft(rect(700, 400, 740, 430)));
    none(loft(rect(560, 600, 601, 640)));
  });

  it("rejects shapes one unit into a box, and names the figure", () => {
    says(loft(rect(700, 400, 740, 431)), "on the figure lili ");
    says(loft(rect(560, 600, 602, 640)), "on the figure lili_reading");
  });

  it("uses the mirrored box of a flipped figure", () => {
    const dog = figuresOf("cart_camp").find((f) => f.name === "dog")?.rect as Rect;
    const y = dog.y0 + 100;
    const right = (x: number): string[] =>
      faults("cart_camp", "detail_steady_x", rect(x, y, x + 40, y + 10));
    none(right(Math.ceil(dog.x1)).filter((f) => f.includes("figure dog")));
    says(right(Math.floor(dog.x1) - 1), "on the figure dog");
  });

  it("knows the figures of every scene, and the Hungarian gate has the same", () => {
    for (const file of FILES) {
      expect(figuresOf(sceneOf(file)).length, file).toBeGreaterThan(0);
    }
    says(faults("manor_gate.hu", STAR, rect(780, 500, 820, 540)), "on the figure mira");
  });
});

describe("AC 6 checker: exception (a), the blue sky in the gable opening", () => {
  const SKY = "detail_bright_blue_sky";
  const sky = (markup: string): string[] => faults("cabin_loft", SKY, markup);

  it("accepts the whole box x 750 to 778, y 220 to 327", () => {
    none(sky(rect(750, 220, 778, 327)));
  });

  it.each([
    rect(749, 220, 778, 327),
    rect(750, 219, 778, 327),
    rect(750, 220, 779, 327),
    rect(750, 220, 778, 328),
    rect(400, 500, 440, 540),
  ])("rejects a shape outside that box: %s", (markup) => {
    says(sky(markup), "outside the blue sky box");
  });

  it("is only for that detail in that picture", () => {
    says(faults("cabin_loft", "detail_steady_x", rect(750, 220, 778, 327)), "outside the area");
    says(faults("cabin", SKY, rect(750, 220, 778, 327)), "outside the area");
  });
});

describe("AC 6 checker: exception (b), a second part above the roof", () => {
  const BREAK = "detail_bright_fog_break";
  const BIRDS = "detail_steady_birds";
  const main = rect(100, 400, 140, 440);
  const path = (markup: string): string[] => faults("wood_path", BREAK, main + markup);

  it("accepts a second part up to the limits of x 530 to 1070, y 0 to 110", () => {
    none(path(rect(530, 0, 600, 110)));
    none(path(rect(900, 100, 1070, 110)));
    for (const file of ["manor_gate", "manor_gate.hu"]) {
      none(faults(file, BIRDS, main + rect(700, 40, 740, 60)));
    }
  });

  it.each([
    rect(529, 40, 600, 60),
    rect(1000, 100, 1071, 110),
    rect(700, -1, 740, 60),
    rect(700, 40, 740, 111),
    rect(700, 200, 740, 240),
  ])("rejects a part above the area but outside the roof box: %s", (markup) => {
    says(path(markup), "outside the roof box");
  });

  it("rejects a second part under the gear of the 360 x 800 still", () => {
    const g = gearOnBoard();
    expect([g.x0, g.y0, g.x1, g.y1].map(Math.round)).toEqual([986, 12, 1058, 87]);
    none(path(rect(940, 20, 985, 60)));
    none(path(rect(990, 88, 1040, 100)));
    says(path(rect(940, 20, 988, 60)), "under the gear");
    says(path(rect(990, 85, 1040, 100)), "under the gear");
  });

  it("is optional, but is never the only part", () => {
    none(path(""));
    says(faults("wood_path", BREAK, rect(700, 40, 740, 60)), "no part inside the area");
  });

  it("is only for the gate birds and the wood_path fog break", () => {
    const roof = main + rect(700, 40, 740, 60);
    for (const [file, id] of [
      ["cart_camp", BREAK],
      ["wood_path", BIRDS],
      ["manor_gate", STAR],
      ["wood_clearing", BIRDS],
    ] as const) {
      says(faults(file, id, roof), "outside the area");
    }
  });
});

describe("AC 6 checker: a bird is at least 35 board units wide", () => {
  const birds = (id: string, markup: string): string[] => faults("wood_clearing", id, markup);
  const wide = rect(100, 400, 135, 420);
  const narrow = rect(200, 400, 234.9, 420);

  it.each(["detail_steady_birds", "detail_steady_sparrow"])("%s: 35 passes, 34.9 not", (id) => {
    none(birds(id, wide + `<g>${wide}</g>`));
    says(birds(id, wide + narrow), "bird too narrow");
  });

  it("measures each direct child as one bird, its parts together", () => {
    const halves = rect(100, 400, 118, 420) + rect(118, 400, 135, 420);
    none(birds("detail_steady_birds", `<g>${halves}</g>`));
    says(birds("detail_steady_birds", halves), "bird too narrow");
  });

  it("measures the curve, not its control points", () => {
    // Control points 40 wide, the curve itself 32 wide.
    says(birds("detail_steady_birds", '<path d="M100 400 Q140 390 130 400 Z"/>'), "narrow");
    none(birds("detail_steady_birds", '<path d="M100 400 Q180 390 130 400 Z"/>'));
  });

  it("does not ask other details for a width", () => {
    none(birds("detail_bright_green", narrow));
  });
});

describe("AC 6 checker: only shapes that can be boxed in Node", () => {
  it.each([
    ["a relative command", '<path d="M100 400 l40 0 0 40 Z"/>', "cannot box path"],
    ["a transform on a shape", rect(100, 400, 140, 440, 'transform="scale(1)"'), "transform"],
    ["a transform on a group", `<g transform="scale(1)">${rect(1, 400, 9, 440)}</g>`, "transform"],
    ["a polygon", '<polygon points="100,400 140,400 120,440"/>', "cannot box polygon"],
    ["a use element", '<use x="1"/>', "cannot box use"],
  ])("rejects %s", (_, markup, words) => {
    says(gate(markup), words);
  });

  it("accepts a lower case z, which has no coordinates", () => {
    none(gate('<path d="M100 400 L140 400 L120 440 z"/>'));
  });
});

const CASES = FILES.flatMap((file) => (TABLE[file] as string[]).map((id) => [file, id] as const));

describe.each(CASES)("AC 6: %s %s", (file, id) => {
  it("lies in the allowed places, clear of the figures", () => {
    const s = readFileSync(`src/assets/scenes/${file}.svg`, "utf8");
    expect(hopeGroups(s).map((g) => g.attrs["id"])).toContain(id);
    expect(placementFaults(file, s).filter((f) => f.startsWith(id + ":"))).toEqual([]);
  });
});
