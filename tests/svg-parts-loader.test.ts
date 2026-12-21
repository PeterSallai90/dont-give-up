import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { drawInParts, type PartsDeps } from "../src/render/svg-parts-loader";
import { resetPixi } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #93 AC 1, 3, 6, 7: the two-part draw with fake decode, canvas and yield. The loader has no
// canvas until both parts are decoded, so a half picture cannot exist.

beforeEach(() => resetPixi());

const SVG = readFileSync("src/assets/scenes/wood_path.svg", "utf8");
const CUT = { before: "pines_left", inside: ["mid"] };
const DATA = { resolution: 1.25, width: 1600, height: 1200, cut: CUT };
const URL = "/assets/wood_path-Ab12.svg";

interface Canvas {
  id: number;
  w: number;
  h: number;
}
interface Img {
  part: string;
}
interface Gate {
  promise: Promise<void>;
  open(): void;
}
function gate(): Gate {
  let open = (): void => undefined;
  const promise = new Promise<void>((r) => (open = r));
  return { promise, open };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const markOf = (svg: string): string => /data-part="([^"]+)"/u.exec(svg)?.[1] ?? "whole";

interface Opts {
  /** Parts whose decode waits for the gate. */
  hold?: Record<string, Gate>;
  /** Parts whose decode rejects. */
  failDecode?: string[];
  failText?: boolean;
  /** Nth drawImage call (1-based) that throws. */
  failDraw?: number;
  text?: string;
}
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(o: Opts = {}) {
  const events: string[] = [];
  const created: Canvas[] = [];
  const freed: Canvas[] = [];
  const drawn: { part: string; w: number; h: number; canvas: Canvas }[] = [];
  const fetched: string[] = [];
  let draws = 0;
  const deps: PartsDeps<Canvas, Img> = {
    async text(url) {
      fetched.push(url);
      events.push("text");
      if (o.failText) throw new Error("HTTP 404");
      return o.text ?? SVG;
    },
    async decode(svg) {
      const part = markOf(svg);
      events.push("decode:" + part);
      await o.hold?.[part]?.promise;
      if (o.failDecode?.includes(part)) throw new Error("decode failed " + part);
      return { part };
    },
    canvas(w, h) {
      const c = { id: created.length + 1, w, h };
      created.push(c);
      events.push("canvas:" + w + "x" + h);
      return c;
    },
    draw(canvas, img, w, h) {
      draws++;
      if (o.failDraw === draws) throw new Error("draw failed");
      drawn.push({ part: img.part, w, h, canvas });
      events.push("draw:" + img.part);
    },
    free(canvas) {
      freed.push(canvas);
      events.push("free");
    },
    async nextTask() {
      events.push("nextTask");
      await new Promise((r) => setTimeout(r, 0));
    },
  };
  return { deps, events, created, freed, drawn, fetched };
}

describe("drawInParts: the order of the work (#93 AC 1)", () => {
  it("one fetch, then part 1, a task end, part 2, the canvas, both draws in file order", async () => {
    const r = rig();
    await drawInParts(URL, DATA, r.deps);
    expect(r.fetched).toEqual([URL]);
    expect(r.events).toEqual([
      "text",
      "decode:1/2",
      "nextTask",
      "decode:2/2",
      "canvas:2000x1500",
      "draw:1/2",
      "draw:2/2",
    ]);
  });

  it("decodes the two valid SVG texts of the split, not the whole file", async () => {
    const seen: string[] = [];
    const r = rig();
    const decode = r.deps.decode;
    r.deps.decode = async (svg) => {
      seen.push(svg);
      return await decode(svg);
    };
    await drawInParts(URL, DATA, r.deps);
    expect(seen).toHaveLength(2);
    expect(seen.every((s) => s.length < SVG.length)).toBe(true);
    expect(seen[0]).toContain('data-part="1/2"');
    expect(seen[1]).toContain('data-part="2/2"');
  });

  it("returns the one canvas with both parts drawn into it, and does not free it", async () => {
    const r = rig();
    const canvas = await drawInParts(URL, DATA, r.deps);
    expect(r.created).toEqual([canvas]);
    expect(r.drawn.map((d) => d.canvas)).toEqual([canvas, canvas]);
    expect(r.freed).toEqual([]);
  });

  it("the canvas is board size times resolution, rounded up, and drawn at the exact size", async () => {
    const r = rig();
    await drawInParts(URL, { ...DATA, width: 101, height: 51, resolution: 1.25 }, r.deps);
    expect(r.created.map((c) => [c.w, c.h])).toEqual([[127, 64]]);
    expect(r.drawn.map((d) => [d.w, d.h])).toEqual([
      [126.25, 63.75],
      [126.25, 63.75],
    ]);
  });

  it("uses the same resolution for both parts and for the draws", async () => {
    const r = rig();
    await drawInParts(URL, { ...DATA, resolution: 1 }, r.deps);
    expect(r.created.map((c) => [c.w, c.h])).toEqual([[1600, 1200]]);
    expect(r.drawn.map((d) => [d.w, d.h])).toEqual([
      [1600, 1200],
      [1600, 1200],
    ]);
  });
});

describe("drawInParts: a real task end between the parts (#93 AC 1)", () => {
  it("part 2 is decoded only after another task has run, not after a microtask", async () => {
    const r = rig();
    const order: string[] = [];
    const deps = { ...r.deps } as Partial<PartsDeps<Canvas, Img>>;
    delete deps.nextTask; // the default yield of the loader
    const decode = r.deps.decode;
    deps.decode = async (svg) => {
      if (markOf(svg) === "1/2") setTimeout(() => order.push("another task"), 0);
      if (markOf(svg) === "2/2") order.push("decode 2");
      return await decode(svg);
    };
    await drawInParts(URL, DATA, deps as PartsDeps<Canvas, Img>);
    expect(order).toEqual(["another task", "decode 2"]);
  });

  it("asks for the yield exactly once", async () => {
    const r = rig();
    await drawInParts(URL, DATA, r.deps);
    expect(r.events.filter((e) => e === "nextTask")).toHaveLength(1);
  });
});

describe("drawInParts: nothing is drawn before both parts are decoded (#93 AC 3)", () => {
  it("while part 2 decodes there is no canvas and no draw, and nothing has resolved", async () => {
    const hold = { "2/2": gate() };
    const r = rig({ hold });
    let done = false;
    const p = drawInParts(URL, DATA, r.deps).then((c) => ((done = true), c));
    await flush();
    expect(r.events).toEqual(["text", "decode:1/2", "nextTask", "decode:2/2"]);
    expect(r.created).toEqual([]);
    expect(done).toBe(false);
    hold["2/2"].open();
    const canvas = await p;
    expect(done).toBe(true);
    expect(r.drawn.map((d) => d.part)).toEqual(["1/2", "2/2"]);
    expect(r.created).toEqual([canvas]);
  });

  it("while part 1 decodes, part 2 is not started and the yield is not asked", async () => {
    const hold = { "1/2": gate() };
    const r = rig({ hold });
    const p = drawInParts(URL, DATA, r.deps);
    await flush();
    expect(r.events).toEqual(["text", "decode:1/2"]);
    hold["1/2"].open();
    await p;
    expect(r.events.at(-1)).toBe("draw:2/2");
  });

  it("a slow part 2 does not add a retry, a second fetch or a second canvas", async () => {
    const hold = { "2/2": gate() };
    const r = rig({ hold });
    const p = drawInParts(URL, DATA, r.deps);
    await flush();
    await flush();
    hold["2/2"].open();
    await p;
    expect(r.fetched).toHaveLength(1);
    expect(r.created).toHaveLength(1);
    expect(r.events.filter((e) => e.startsWith("decode"))).toHaveLength(2);
  });
});

describe("drawInParts: a part that fails (#93 AC 6, 7)", () => {
  it("part 2 fails to decode: it rejects, nothing is drawn, no canvas is left, no retry", async () => {
    const r = rig({ failDecode: ["2/2"] });
    await expect(drawInParts(URL, DATA, r.deps)).rejects.toThrow(/decode failed 2\/2/u);
    expect(r.drawn).toEqual([]);
    expect(r.created.length).toBe(r.freed.length);
    expect(r.fetched).toHaveLength(1);
    expect(r.events.filter((e) => e.startsWith("decode"))).toEqual(["decode:1/2", "decode:2/2"]);
  });

  it("part 1 fails to decode: it rejects and part 2 is not started or drawn alone", async () => {
    const r = rig({ failDecode: ["1/2"] });
    await expect(drawInParts(URL, DATA, r.deps)).rejects.toThrow(/decode failed 1\/2/u);
    expect(r.events).not.toContain("decode:2/2");
    expect(r.drawn).toEqual([]);
    expect(r.created).toEqual([]);
  });

  it("an HTTP error on the one fetch rejects before any decode", async () => {
    const r = rig({ failText: true });
    await expect(drawInParts(URL, DATA, r.deps)).rejects.toThrow(/404/u);
    expect(r.events).toEqual(["text"]);
  });

  it("a draw that throws frees the canvas it made, and rejects", async () => {
    const r = rig({ failDraw: 2 });
    await expect(drawInParts(URL, DATA, r.deps)).rejects.toThrow(/draw failed/u);
    expect(r.created).toHaveLength(1);
    expect(r.freed).toEqual(r.created);
  });

  it("the first draw throws: the canvas is freed too, and part 2 is never drawn", async () => {
    const r = rig({ failDraw: 1 });
    await expect(drawInParts(URL, DATA, r.deps)).rejects.toThrow(/draw failed/u);
    expect(r.freed).toEqual(r.created);
    expect(r.drawn).toEqual([]);
  });

  it("a failed load can be asked for again and then succeeds: nothing is remembered", async () => {
    const failing = rig({ failDecode: ["2/2"] });
    await expect(drawInParts(URL, DATA, failing.deps)).rejects.toThrow();
    const again = rig();
    await expect(drawInParts(URL, DATA, again.deps)).resolves.toBeTruthy();
    expect(again.drawn.map((d) => d.part)).toEqual(["1/2", "2/2"]);
  });
});

describe("drawInParts: a file with no cut takes one part (#93 AC 10)", () => {
  it("a cut that is not found gives one decode, one canvas and one draw", async () => {
    const r = rig();
    await drawInParts(URL, { ...DATA, cut: { before: "nope", inside: [] } }, r.deps);
    expect(r.events.filter((e) => e.startsWith("decode"))).toEqual(["decode:whole"]);
    expect(r.created).toHaveLength(1);
    expect(r.drawn.map((d) => d.part)).toEqual(["whole"]);
  });
});
