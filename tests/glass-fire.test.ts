import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { coverFit } from "../src/game/scene-fit";
import { flagConflict, type Contrast, type Row } from "../tools/art/glass-rows";
import { mod } from "./helpers/intro-api";

// #166 AC 12: the rules of the contrast gate with a lit stove (technical plan section 4,
// amendment 1 section 4).
//
// The names the developer provides in tools/art/glass-rows.ts (pure); glass-contrast.ts calls them:
//   cabinBoxes(svg): { id, x, y, w, h }[] in board px, strokes included (lib.ts groupBox), for
//     detail_patch_poor/fair/good, stove and detail_fire_poor/fair/good, each hidden group shown
//     first; a missing group or one that draws nothing throws, with its id.
//   detailsBehind(boxes, rows): string[]  one message per box behind a cabin story box of a
//     sideways window, naming the id and the window. A patch may lie behind no box; the stove and
//     the fire groups may lie behind a menu, never behind a line. A box of no size throws.
//   Contrast gets fire?: "cold" | "poor" | "fair" | "good"
//   notMeasured(rows, contrast, ratios, looks, lights?, fires?): with fires, every see-through
//     cabin menu needs a value of each fire; other rows do not ask for a fire.
//   withOneReload(work, reload, log): runs work; on an error logs it, reloads once and runs work
//     again; the second error is thrown.

interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Api {
  cabinBoxes(svg: string): Box[];
  detailsBehind(boxes: readonly Box[], rows: readonly Row[]): string[];
  notMeasured(
    rows: readonly Row[],
    contrast: readonly (Contrast & { fire?: string })[],
    ratios: readonly number[],
    looks: readonly string[],
    lights?: readonly string[],
    fires?: readonly string[],
  ): string[];
  withOneReload<T>(
    work: () => Promise<T>,
    reload: () => Promise<void>,
    log: (text: string) => void,
  ): Promise<T>;
}
const api = <K extends keyof Api>(name: K): Promise<Pick<Api, K>> =>
  mod<Pick<Api, K>>("tools/art/glass-rows.ts", [name]);

const cabin = readFileSync("src/assets/scenes/cabin.svg", "utf8");
const PATCHES = ["detail_patch_poor", "detail_patch_fair", "detail_patch_good"];
const STOVE = ["stove", "detail_fire_poor", "detail_fire_fair", "detail_fire_good"];

describe("AC 12: the boxes the gate proves", () => {
  it("are the patches, the stove and the three fires, with their strokes", async () => {
    const { cabinBoxes } = await api("cabinBoxes");
    const boxes = cabinBoxes(cabin);
    expect(boxes.map((b) => b.id).sort()).toEqual([...PATCHES, ...STOVE].sort());
    for (const b of boxes) expect(b.w > 0 && b.h > 0, b.id).toBe(true);
    const good = boxes.find((b) => b.id === "detail_fire_good") as Box;
    expect([good.x, good.y, good.x + good.w, good.y + good.h]).toEqual([546, 543, 714, 714]);
  });

  it.each(["stove", "detail_fire_fair"])("a missing %s is an error, never a pass", async (id) => {
    const { cabinBoxes } = await api("cabinBoxes");
    expect(() => cabinBoxes(cabin.replace('id="' + id + '"', 'id="gone"'))).toThrow(id);
  });

  it("a group that draws nothing is an error, never a pass", async () => {
    const { cabinBoxes } = await api("cabinBoxes");
    const empty = cabin.replace(
      /<g id="detail_fire_fair" display="none">/u,
      '<g id="detail_fire_fair" display="none"></g><g id="rest" display="none">',
    );
    expect(() => cabinBoxes(empty)).toThrow("detail_fire_fair");
  });
});

/** A story box in css px that covers this board rectangle, or lies right below it. */
function row(kind: "line" | "menu", at: "over" | "below", window = "800x300"): Row {
  const [w, h] = window.split("x").map(Number) as [number, number];
  const f = coverFit(w, h);
  const y = at === "over" ? f.y + 600 * f.scale : f.y + 750 * f.scale;
  return {
    scene: "cabin",
    cast: "mira",
    kind,
    options: kind === "menu" ? 4 : 0,
    lang: "hu",
    window,
    dog: "none",
    box: [0, y, w, 100],
    screens: 1,
    cover: {},
    bg: kind === "menu" ? 50 : 90,
  };
}
const detail = (id: string): Box => ({ id, x: 560, y: 560, w: 120, h: 150 });

describe("AC 12: what may lie behind the story box", () => {
  it.each(STOVE)("%s behind a menu passes", async (id) => {
    const { detailsBehind } = await api("detailsBehind");
    expect(detailsBehind([detail(id)], [row("menu", "over")])).toEqual([]);
  });

  it.each(STOVE)("%s behind a story line is a miss that names it and the window", async (id) => {
    const { detailsBehind } = await api("detailsBehind");
    for (const window of ["640x360", "844x340"]) {
      const out = detailsBehind([detail(id)], [row("line", "over", window)]);
      expect(out).toHaveLength(1);
      expect(out[0]).toContain(id);
      expect(out[0]).toContain(window);
    }
  });

  it.each(PATCHES)("%s behind any box is a miss", async (id) => {
    const { detailsBehind } = await api("detailsBehind");
    for (const kind of ["line", "menu"] as const)
      expect(detailsBehind([detail(id)], [row(kind, "over")]), kind).toHaveLength(1);
  });

  it("a box below, another scene or an upright window is no miss", async () => {
    const { detailsBehind } = await api("detailsBehind");
    const boxes = [...STOVE, ...PATCHES].map(detail);
    const other = { ...row("line", "over"), scene: "cart_camp" };
    const upright: Row = { ...row("line", "over"), window: "360x640", box: [0, 0, 360, 640] };
    expect(detailsBehind(boxes, [row("line", "below"), other, upright])).toEqual([]);
  });

  it("an empty box is an error, never a pass", async () => {
    const { detailsBehind } = await api("detailsBehind");
    const empty = { ...detail("stove"), w: 0, h: 0 };
    expect(() => detailsBehind([empty], [row("line", "over")])).toThrow("stove");
  });

  it.each(STOVE)("the real %s is behind no measured story line box", async (id) => {
    const { cabinBoxes, detailsBehind } = {
      ...(await api("cabinBoxes")),
      ...(await api("detailsBehind")),
    };
    const rows = (
      JSON.parse(readFileSync("tools/art/glass-snapshot.json", "utf8")) as { rows: Row[] }
    ).rows.filter((r) => r.kind === "line");
    expect(
      detailsBehind(
        cabinBoxes(cabin).filter((b) => b.id === id),
        rows,
      ),
    ).toEqual([]);
  });
});

const FIRES = ["cold", "poor", "fair", "good"];
const value = (fire?: string, over: Partial<Contrast> = {}): Contrast & { fire?: string } => ({
  scene: "cabin",
  kind: "menu",
  window: "800x300",
  lang: "hu",
  dog: "none",
  look: "worn",
  light: "low",
  ratio: 2,
  lowest: 7,
  single: 6,
  ...(fire ? { fire } : {}),
  ...over,
});
const menu = row("menu", "over");

describe("AC 12: every see-through cabin menu is measured with every stove state", () => {
  it("cold, poor, fair and good measured: no miss", async () => {
    const { notMeasured } = await api("notMeasured");
    const all = FIRES.map((f) => value(f));
    expect(notMeasured([menu], all, [2], ["worn"], ["low"], FIRES)).toEqual([]);
  });

  it.each(FIRES)("a missing fire %s is named", async (missing) => {
    const { notMeasured } = await api("notMeasured");
    const some = FIRES.filter((f) => f !== missing).map((f) => value(f));
    const out = notMeasured([menu], some, [2], ["worn"], ["low"], FIRES);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("fire " + missing);
  });

  it("a see-through menu of another place asks for no fire", async () => {
    const { notMeasured } = await api("notMeasured");
    const cart = { ...menu, scene: "cart_camp" };
    const got = [value(undefined, { scene: "cart_camp" })];
    expect(notMeasured([cart], got, [2], ["worn"], ["low"], FIRES)).toEqual([]);
  });
});

describe("AC 13 and amendment: the tool", () => {
  it("--cabin together with --write is refused", () => {
    const message = flagConflict({ write: true, fault: false, cabin: true });
    expect(message).toContain("--cabin");
    expect(message).toContain("--write");
    expect(flagConflict({ write: false, fault: false, cabin: true })).toBeUndefined();
  });

  interface Attempt {
    result: string;
    tries: number;
    reloads: number;
    lines: string[];
  }
  const attempt = async (failures: number): Promise<Attempt> => {
    const { withOneReload } = await api("withOneReload");
    let tries = 0;
    let reloads = 0;
    const lines: string[] = [];
    const got = withOneReload(
      () =>
        ++tries <= failures
          ? Promise.reject(new Error("no picture for cabin, try " + tries))
          : Promise.resolve("measured"),
      () => Promise.resolve(void reloads++),
      (text) => lines.push(text),
    );
    const result = await got.catch((e: unknown) => (e as Error).message);
    return { result, tries, reloads, lines };
  };

  it("no failure: no reload and nothing printed", async () => {
    expect(await attempt(0)).toEqual({ result: "measured", tries: 1, reloads: 0, lines: [] });
  });

  it("one failure: reloads once, says so, and goes on", async () => {
    const got = await attempt(1);
    expect([got.result, got.tries, got.reloads]).toEqual(["measured", 2, 1]);
    expect(got.lines).toHaveLength(1);
    expect(got.lines[0]).toMatch(/reload/iu);
    expect(got.lines[0]).toContain("no picture for cabin");
  });

  it("stops at the second failure", async () => {
    const got = await attempt(5);
    expect([got.result, got.tries, got.reloads]).toEqual(["no picture for cabin, try 2", 2, 1]);
  });

  it("glass-contrast.ts uses these rules", () => {
    const tool = readFileSync("tools/art/glass-contrast.ts", "utf8");
    for (const name of ["cabinBoxes", "detailsBehind", "withOneReload"])
      expect(tool, name).toMatch(new RegExp("\\b" + name + "\\(", "u"));
    expect(tool, "the pure rule is used, not a local one").not.toMatch(/function detailsBehind/u);
  });
});
