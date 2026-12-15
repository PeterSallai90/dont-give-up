import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  SCENE_BUDGET,
  boardFrame,
  boxToPixels,
  countInRect,
  cpuBusyShare,
  diffMask,
  encodePng,
  framesFor,
  isSceneAsset,
  listOpt,
  markDiff,
  meetsBudget,
  numberOpt,
  parseCli,
  parseViewport,
  sceneIds,
  sceneNameOf,
  sceneStats,
  screenFrame,
  sideBySide,
  shrink,
  spread,
  statsTable,
  taskOf,
  textureResolution,
  type LoadSample,
  type Rgba,
  type SceneStats,
} from "../tools/art/scene-metrics";

const img = (w: number, h: number, px: number[][]): Rgba => ({
  w,
  h,
  data: Uint8Array.from(px.flat()),
});
const solid = (w: number, h: number, c: number[]): Rgba =>
  img(
    w,
    h,
    Array.from({ length: w * h }, () => c),
  );

describe("scene gate tools: command line", () => {
  it("parseCli reads --name value, --name=value, bare flags and positionals", () => {
    const r = parseCli(["a", "--x", "1", "--y=2", "--flag", "--z", "b", "c"]);
    expect(r.opts).toEqual({ x: "1", y: "2", flag: "true", z: "b" });
    expect(r.rest).toEqual(["a", "c"]);
  });
  it("parseCli treats a flag followed by another option as a bare flag", () => {
    expect(parseCli(["--a", "--b", "v"]).opts).toEqual({ a: "true", b: "v" });
  });
  it("parseCli keeps = inside the value", () => {
    expect(parseCli(["--q=a=b"]).opts).toEqual({ q: "a=b" });
  });
  it("listOpt splits, trims, drops empties and falls back", () => {
    expect(listOpt(" a, b ,,c ", ["z"])).toEqual(["a", "b", "c"]);
    expect(listOpt(undefined, ["z"])).toEqual(["z"]);
    expect(listOpt("", ["z"])).toEqual([]);
  });
  it("listOpt returns a copy of the fallback", () => {
    const fb = ["z"];
    expect(listOpt(undefined, fb)).not.toBe(fb);
  });
  it("numberOpt returns the number, the fallback, or throws on non-positive input", () => {
    expect(numberOpt("2.5", 1, "n")).toBe(2.5);
    expect(numberOpt(undefined, 7, "n")).toBe(7);
    expect(() => numberOpt("0", 1, "runs")).toThrow("--runs");
    expect(() => numberOpt("-3", 1, "n")).toThrow();
    expect(() => numberOpt("abc", 1, "n")).toThrow();
    expect(() => numberOpt("Infinity", 1, "n")).toThrow();
  });
});

describe("scene gate tools: viewports and frames", () => {
  it("parseViewport accepts 360x640@2, @2x and no dpr", () => {
    const want = { w: 360, h: 640, dpr: 2, tag: "360x640@2x" };
    expect(parseViewport("360x640@2")).toEqual(want);
    expect(parseViewport("360x640@2x")).toEqual(want);
    expect(parseViewport(" 360x640 ")).toEqual({ w: 360, h: 640, dpr: 1, tag: "360x640@1x" });
    expect(parseViewport("412x915@2.5").dpr).toBe(2.5);
  });
  it("parseViewport throws on other forms and zero sizes", () => {
    for (const bad of ["", "360", "360x", "axb", "360x640@", "360x640@x", "0x640", "360x0@2"])
      expect(() => parseViewport(bad)).toThrow();
  });
  it("textureResolution rounds the cover scale times dpr up to a quarter", () => {
    expect(textureResolution(parseViewport("360x640@2"))).toBe(1.25);
    expect(textureResolution(parseViewport("412x915@2"))).toBe(1.75);
    expect(textureResolution(parseViewport("1600x1200@1"))).toBe(1);
  });
  it("textureResolution is at most 2", () => {
    expect(textureResolution(parseViewport("1000x2000@3"))).toBe(2);
  });
  it("screenFrame is the device-px canvas with the board cover-fitted and centred", () => {
    const f = screenFrame(parseViewport("360x640@2"));
    expect(f.tag).toBe("360x640@2x");
    expect([f.W, f.H]).toEqual([720, 1280]);
    expect(f.scale).toBeCloseTo((640 / 1200) * 2, 6);
    expect(f.y).toBeCloseTo(0, 6);
    expect(f.x).toBeCloseTo((720 - 1600 * f.scale) / 2, 6);
    expect(f.x).toBeLessThan(0);
  });
  it("boardFrame is the whole board at the texture resolution", () => {
    const f = boardFrame(parseViewport("360x640@2"));
    expect(f).toEqual({ tag: "board-r1.25", W: 2000, H: 1500, scale: 1.25, x: 0, y: 0 });
  });
  it("boardFrame rounds the size up and takes another board", () => {
    const f = boardFrame(parseViewport("360x640@2"), { w: 101, h: 11 });
    expect([f.W, f.H]).toEqual([127, 14]);
  });
  it("framesFor lists each screen frame, then each distinct board frame once", () => {
    const a = parseViewport("360x640@2");
    const b = parseViewport("412x915@2");
    expect(framesFor([a, b]).map((f) => f.tag)).toEqual([
      "360x640@2x",
      "412x915@2x",
      "board-r1.25",
      "board-r1.75",
    ]);
    expect(framesFor([a, a]).map((f) => f.tag)).toEqual([
      "360x640@2x",
      "360x640@2x",
      "board-r1.25",
    ]);
    expect(framesFor([])).toEqual([]);
  });
});

describe("scene gate tools: pixel diff", () => {
  it("diffMask finds no difference in equal pictures", () => {
    const r = diffMask(solid(2, 2, [1, 2, 3, 4]), solid(2, 2, [1, 2, 3, 4]));
    expect(r.count).toBe(0);
    expect(r.max).toBe(0);
    expect([...r.mask]).toEqual([0, 0, 0, 0]);
  });
  it("diffMask counts a one-step difference in any channel, alpha included", () => {
    const a = solid(2, 1, [10, 10, 10, 255]);
    const b = img(2, 1, [
      [10, 10, 10, 254],
      [11, 10, 10, 255],
    ]);
    const r = diffMask(a, b);
    expect(r.count).toBe(2);
    expect(r.max).toBe(1);
    expect([...r.mask]).toEqual([1, 1]);
  });
  it("diffMask reports the largest channel difference over all pixels", () => {
    const a = solid(3, 1, [0, 0, 0, 255]);
    const b = img(3, 1, [
      [5, 0, 0, 255],
      [0, 0, 0, 255],
      [0, 200, 9, 255],
    ]);
    const r = diffMask(a, b);
    expect(r.count).toBe(2);
    expect(r.max).toBe(200);
    expect([...r.mask]).toEqual([1, 0, 1]);
  });
  it("diffMask throws on different sizes and on data that is not w*h*4", () => {
    expect(() => diffMask(solid(2, 2, [0, 0, 0, 0]), solid(2, 1, [0, 0, 0, 0]))).toThrow("sizes");
    expect(() => diffMask(solid(1, 2, [0, 0, 0, 0]), solid(2, 1, [0, 0, 0, 0]))).toThrow("sizes");
    const bad = { w: 2, h: 2, data: new Uint8Array(4) };
    expect(() => diffMask(bad, bad)).toThrow("w*h*4");
  });
  it("boxToPixels scales and moves a board box like the board", () => {
    const f = { tag: "t", W: 100, H: 100, scale: 0.5, x: 10, y: 20 };
    expect(boxToPixels({ x0: 20, y0: 20, x1: 60, y1: 40 }, f)).toEqual({
      x0: 20,
      y0: 30,
      x1: 40,
      y1: 40,
    });
  });
  it("boxToPixels pads in board units and widens to whole pixels", () => {
    const f = { tag: "t", W: 100, H: 100, scale: 1, x: 0, y: 0 };
    expect(boxToPixels({ x0: 10.5, y0: 10.5, x1: 20.2, y1: 20.2 }, f, 2)).toEqual({
      x0: 8,
      y0: 8,
      x1: 23,
      y1: 23,
    });
  });
  it("boxToPixels clamps to the frame and returns null when nothing is left", () => {
    const f = { tag: "t", W: 50, H: 50, scale: 1, x: 0, y: 0 };
    expect(boxToPixels({ x0: -10, y0: -10, x1: 80, y1: 80 }, f)).toEqual({
      x0: 0,
      y0: 0,
      x1: 50,
      y1: 50,
    });
    expect(boxToPixels({ x0: 60, y0: 0, x1: 70, y1: 10 }, f)).toBeNull();
    expect(boxToPixels({ x0: -30, y0: 0, x1: -10, y1: 10 }, f)).toBeNull();
    expect(boxToPixels({ x0: 5, y0: 5, x1: 5, y1: 9 }, f)).toBeNull();
  });
  it("countInRect counts set mask pixels inside the rectangle only", () => {
    // 4x3 mask, row by row
    const mask = Uint8Array.from([1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1]);
    expect(countInRect(mask, 4, { x0: 0, y0: 0, x1: 4, y1: 3 })).toBe(7);
    expect(countInRect(mask, 4, { x0: 1, y0: 1, x1: 3, y1: 2 })).toBe(2);
    expect(countInRect(mask, 4, { x0: 2, y0: 0, x1: 3, y1: 1 })).toBe(0);
    expect(countInRect(mask, 4, { x0: 1, y0: 1, x1: 1, y1: 3 })).toBe(0);
  });
  it("markDiff dims the picture to grey and marks differing pixels magenta", () => {
    const base = solid(3, 3, [200, 100, 50, 255]);
    const out = markDiff(base, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0]), 1);
    const grey = Math.round((200 * 0.3 + 100 * 0.59 + 50 * 0.11) * 0.35);
    expect([...out.data.subarray(0, 4)]).toEqual([grey, grey, grey, 255]);
    expect(out.w).toBe(3);
    expect(out.h).toBe(3);
    const px = (i: number): number[] => [...out.data.subarray(i * 4, i * 4 + 4)];
    expect(px(4)).toEqual([grey, grey, grey, 255]);
  });
  it("markDiff grows a differing pixel by grow px and clips at the edges", () => {
    const base = solid(5, 5, [0, 0, 0, 255]);
    const mask = new Uint8Array(25);
    mask[0] = 1; // top left corner
    const out = markDiff(base, mask, 1);
    const isMagenta = (x: number, y: number): boolean => {
      const i = (y * 5 + x) * 4;
      return out.data[i] === 255 && out.data[i + 1] === 0 && out.data[i + 2] === 255;
    };
    const set = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (isMagenta(x, y)) set.push([x, y]);
    expect(set).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]);
    const none = markDiff(base, mask, 0);
    expect(none.data.filter((v, i) => i % 4 === 0 && v === 255).length).toBe(1);
  });
  it("sideBySide joins pictures with a gap in the fill colour", () => {
    const a = solid(2, 2, [1, 1, 1, 255]);
    const b = solid(1, 2, [2, 2, 2, 255]);
    const r = sideBySide([a, b], 3, [9, 8, 7, 6]);
    expect([r.w, r.h]).toEqual([2 + 3 + 1, 2]);
    const row0 = [...r.data.subarray(0, r.w * 4)];
    expect(row0).toEqual([
      ...[1, 1, 1, 255, 1, 1, 1, 255],
      ...[9, 8, 7, 6, 9, 8, 7, 6, 9, 8, 7, 6],
      ...[2, 2, 2, 255],
    ]);
  });
  it("sideBySide defaults to a 12 px magenta gap, handles one picture and no pictures", () => {
    const a = solid(1, 1, [0, 0, 0, 255]);
    const r = sideBySide([a, a]);
    expect(r.w).toBe(1 + 12 + 1);
    expect([...r.data.subarray(4, 8)]).toEqual([255, 0, 255, 255]);
    expect(sideBySide([a]).w).toBe(1);
    expect(sideBySide([]).w).toBe(0);
  });
  it("sideBySide throws when heights differ", () => {
    expect(() => sideBySide([solid(1, 1, [0, 0, 0, 0]), solid(1, 2, [0, 0, 0, 0])])).toThrow(
      "heights",
    );
  });
  it("shrink keeps every step-th pixel and rounds the size up", () => {
    const px = Array.from({ length: 25 }, (_, i) => [i, 0, 0, 255]);
    const r = shrink(img(5, 5, px), 2);
    expect([r.w, r.h]).toEqual([3, 3]);
    const reds = Array.from({ length: 9 }, (_, i) => r.data[i * 4]);
    expect(reds).toEqual([0, 2, 4, 10, 12, 14, 20, 22, 24]);
  });
  it("shrink returns the same picture for a step of 1 or less", () => {
    const a = solid(2, 2, [1, 2, 3, 4]);
    expect(shrink(a, 1)).toBe(a);
    expect(shrink(a, 0)).toBe(a);
  });
  it("encodePng writes a valid RGBA PNG that round-trips the pixels", () => {
    const a = img(2, 2, [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10, 11, 12],
      [13, 14, 15, 16],
    ]);
    const png = encodePng(a);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect(png.readUInt32BE(16)).toBe(2);
    expect(png.readUInt32BE(20)).toBe(2);
    expect([...png.subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
    expect(png.subarray(png.length - 8, png.length - 4).toString("ascii")).toBe("IEND");
    const idatLen = png.readUInt32BE(33);
    expect(png.subarray(37, 41).toString("ascii")).toBe("IDAT");
    const raw = inflateSync(png.subarray(41, 41 + idatLen));
    expect(raw.length).toBe((2 * 4 + 1) * 2);
    expect([...raw.subarray(0, 9)]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...raw.subarray(9, 18)]).toEqual([0, 9, 10, 11, 12, 13, 14, 15, 16]);
  });
});

describe("scene gate tools: scene ids and names", () => {
  it("sceneIds lists ids outside defs in document order", () => {
    const svg =
      '<svg><defs><linearGradient id="sky"/></defs><g id="lantern"><path id="trunk" d="M0"/></g>' +
      '<rect class="a" id="door"/><g><circle/></g></svg>';
    expect(sceneIds(svg)).toEqual(["lantern", "trunk", "door"]);
  });
  it("sceneIds returns an empty list when there are none, and skips several defs blocks", () => {
    expect(sceneIds("<svg><g/></svg>")).toEqual([]);
    const svg = '<defs><g id="a"/></defs><g id="b"/><defs>\n<g id="c"/></defs><g id="d"/>';
    expect(sceneIds(svg)).toEqual(["b", "d"]);
  });
  it("sceneNameOf reads the name from the leading comment and keeps a language suffix", () => {
    expect(sceneNameOf("<!-- cart_camp: the cart at dusk -->")).toBe("cart_camp");
    expect(sceneNameOf("<!--wood_path.hu: x")).toBe("wood_path.hu");
    expect(sceneNameOf("<svg></svg>")).toBeNull();
    expect(sceneNameOf("<!-- Not A Name: x")).toBeNull();
  });
  it("sceneNameOf also reads the root id of an intro beat file (#19)", () => {
    expect(
      sceneNameOf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" id="beat_3">'),
    ).toBe("beat_3");
    expect(sceneNameOf('<svg id="beat_1" viewBox="0 0 1600 1200">')).toBe("beat_1");
    expect(sceneNameOf('<svg id="other" viewBox="0 0 1600 1200">')).toBeNull();
  });
});

describe("scene gate tools: timing", () => {
  it("spread gives min, median and max; the median of an even count is the middle mean", () => {
    expect(spread([5, 1, 3])).toEqual({ n: 3, min: 1, median: 3, max: 5 });
    expect(spread([4, 1, 2, 10])).toEqual({ n: 4, min: 1, median: 3, max: 10 });
    expect(spread([7])).toEqual({ n: 1, min: 7, median: 7, max: 7 });
  });
  it("spread does not change its input and throws on an empty list", () => {
    const v = [3, 1, 2];
    spread(v);
    expect(v).toEqual([3, 1, 2]);
    expect(() => spread([])).toThrow();
  });
  it("taskOf returns the longest long task that overlaps the load window", () => {
    const tasks: [number, number][] = [
      [0, 60],
      [100, 70],
      [110, 90],
      [500, 55],
    ];
    expect(taskOf(tasks, 105, 120)).toBe(90);
    expect(taskOf(tasks, 400, 450)).toBeNull();
    expect(taskOf(tasks, 495, 505)).toBe(55);
  });
  it("taskOf counts a task that only touches the window edges, and none for no tasks", () => {
    expect(taskOf([[0, 50]], 50, 60)).toBe(50);
    expect(taskOf([[60, 10]], 50, 60)).toBe(10);
    expect(taskOf([[61, 10]], 50, 60)).toBeNull();
    expect(taskOf([], 0, 100)).toBeNull();
  });
});

const sample = (o: Partial<LoadSample>): LoadSample => ({
  run: 1,
  build: "new",
  name: "cart_camp",
  decode: 30,
  draw: 5,
  t0: 0,
  end: 40,
  task: null,
  ...o,
});

describe("scene gate tools: stats and budget", () => {
  it("sceneStats groups by build and scene and gives decode and decode plus draw spreads", () => {
    const s = sceneStats([
      sample({ run: 1, decode: 30, draw: 5 }),
      sample({ run: 2, decode: 40, draw: 6 }),
      sample({ run: 3, decode: 20, draw: 4 }),
      sample({ run: 1, build: "old", decode: 60, draw: 8 }),
    ]);
    expect(s).toHaveLength(2);
    const n = s.find((x) => x.build === "new");
    expect(n?.runs).toBe(3);
    expect(n?.decode).toEqual({ n: 3, min: 20, median: 30, max: 40 });
    expect(n?.decodeDraw).toEqual({ n: 3, min: 24, median: 35, max: 46 });
    expect(s.find((x) => x.build === "old")?.runs).toBe(1);
  });
  it("sceneStats keeps scenes apart", () => {
    const s = sceneStats([sample({ name: "a" }), sample({ name: "b" })]);
    expect(s.map((x) => x.name).sort()).toEqual(["a", "b"]);
  });
  it("sceneStats counts only the first load of a scene in each run", () => {
    const s = sceneStats([
      sample({ run: 1, decode: 30, draw: 0 }),
      sample({ run: 1, decode: 1, draw: 0 }),
      sample({ run: 2, decode: 50, draw: 0 }),
    ]);
    expect(s[0]?.runs).toBe(2);
    expect(s[0]?.decode.min).toBe(30);
    expect(s[0]?.decode.max).toBe(50);
  });
  it("sceneStats counts runs with a long task and reports the longest", () => {
    const s = sceneStats([
      sample({ run: 1, task: null }),
      sample({ run: 2, task: 62 }),
      sample({ run: 3, task: 80 }),
    ]);
    expect(s[0]?.task).toEqual({ over50: 2, max: 80 });
    expect(sceneStats([sample({})])[0]?.task).toEqual({ over50: 0, max: null });
  });
  it("sceneStats of no samples is empty", () => {
    expect(sceneStats([])).toEqual([]);
  });

  const stat = (decode: number[], dd: number[]): SceneStats => ({
    build: "new",
    name: "s",
    runs: decode.length,
    decode: spread(decode),
    decodeDraw: spread(dd),
    task: { over50: 0, max: null },
  });
  it(
    "SCENE_BUDGET is the owner-revised one: " +
      "median under 40, each run at most 45, sum under 50",
    () => {
      expect(SCENE_BUDGET).toEqual({ decodeMedian: 40, decodeMax: 45, decodeDrawMax: 50 });
    },
  );
  it("meetsBudget passes when AC 1 and AC 2 are met", () => {
    expect(meetsBudget(stat([30, 35, 39, 40, 45], [40, 42, 44, 45, 49.9]))).toEqual({
      decode: true,
      decodeDraw: true,
    });
  });
  it("meetsBudget AC 1: a median of 40 fails, a median under 40 passes", () => {
    expect(meetsBudget(stat([40, 40, 40], [41, 41, 41])).decode).toBe(false);
    expect(meetsBudget(stat([39.9, 39.9, 39.9], [41, 41, 41])).decode).toBe(true);
  });
  it("meetsBudget AC 1: one run over 45 fails, a run at exactly 45 passes", () => {
    expect(meetsBudget(stat([30, 30, 30, 30, 45.1], [31, 31, 31, 31, 46])).decode).toBe(false);
    expect(meetsBudget(stat([30, 30, 30, 30, 45], [31, 31, 31, 31, 46])).decode).toBe(true);
  });
  it("meetsBudget AC 2: every run must be under 50 ms for decode plus drawImage", () => {
    expect(meetsBudget(stat([30, 30, 30, 30, 30], [40, 40, 40, 40, 50])).decodeDraw).toBe(false);
    expect(meetsBudget(stat([30, 30, 30, 30, 30], [40, 40, 40, 40, 49.9])).decodeDraw).toBe(true);
  });
  it("meetsBudget AC 2: one slow run is not forgiven as noise", () => {
    expect(meetsBudget(stat([30, 30, 30, 30, 30], [30, 30, 30, 30, 55])).decodeDraw).toBe(false);
  });
  it("meetsBudget takes another budget", () => {
    const b = { decodeMedian: 10, decodeMax: 12, decodeDrawMax: 20 };
    expect(meetsBudget(stat([11, 11], [15, 15]), b)).toEqual({ decode: false, decodeDraw: true });
  });
});

describe("scene gate tools: statsTable", () => {
  const mk = (build: string, name: string, extra: Partial<SceneStats> = {}): SceneStats => ({
    build,
    name,
    runs: 3,
    decode: spread([30, 31, 32]),
    decodeDraw: spread([35, 36, 37]),
    task: { over50: 0, max: null },
    ...extra,
  });
  const rows = (t: string): string[] => t.split("\n").slice(2);
  it("statsTable has a Markdown header, a separator and one row per stat", () => {
    const t = statsTable([mk("new", "a")]);
    const lines = t.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("decode + drawImage");
    expect(lines[1]).toBe("| --- | --- | --- | --- | --- | --- | --- |");
    expect(lines[2]).toBe(
      "| a | new | 3 | 30.0 / 31.0 / 32.0 | 35.0 / 36.0 / 37.0 | 0, - | " +
        "decode ok, decode + drawImage ok |",
    );
  });
  it("statsTable orders scenes as given, others after by name, builds by name", () => {
    const t = statsTable(
      [mk("old", "z"), mk("new", "b"), mk("old", "a"), mk("new", "a"), mk("new", "c")],
      ["c", "b"],
    );
    const keys = rows(t).map((r) => r.split(" | ").slice(0, 2).join("/"));
    expect(keys).toEqual(["| c/new", "| b/new", "| a/new", "| a/old", "| z/old"]);
  });
  it("statsTable shows over-budget verdicts and long-task counts", () => {
    const s = mk("new", "a", {
      decode: spread([46, 46, 46]),
      decodeDraw: spread([55, 55, 55]),
      task: { over50: 2, max: 61.26 },
    });
    const r = rows(statsTable([s]))[0] ?? "";
    expect(r).toContain("| 2, 61.3 |");
    expect(r).toContain("decode over, decode + drawImage over");
  });
  it("statsTable uses the budget it is given", () => {
    const b = { decodeMedian: 5, decodeMax: 5, decodeDrawMax: 5 };
    expect(rows(statsTable([mk("new", "a")], [], b))[0]).toContain("decode over");
  });
});

describe("scene gate tools: cpuBusyShare", () => {
  const cpu = (idle: number, user: number, sys = 0): { times: Record<string, number> } => ({
    times: { idle, user, sys },
  });
  it("is the busy share of the time between two samples", () => {
    expect(cpuBusyShare([cpu(0, 0)], [cpu(90, 10)])).toBeCloseTo(0.1, 6);
    expect(cpuBusyShare([cpu(100, 100, 0)], [cpu(150, 130, 20)])).toBeCloseTo(0.5, 6);
  });
  it("adds up all cores", () => {
    const before = [cpu(0, 0), cpu(0, 0)];
    const after = [cpu(100, 0), cpu(0, 100)];
    expect(cpuBusyShare(before, after)).toBeCloseTo(0.5, 6);
  });
  it("is 0 when no time passed or there are no cores", () => {
    expect(cpuBusyShare([cpu(5, 5)], [cpu(5, 5)])).toBe(0);
    expect(cpuBusyShare([], [])).toBe(0);
  });
  it("skips a core missing from the first sample", () => {
    expect(cpuBusyShare([cpu(0, 0)], [cpu(50, 50), cpu(0, 1000)])).toBeCloseTo(0.5, 6);
  });
});

describe("isSceneAsset (#90, --fail option)", () => {
  const scenes = ["wood_road", "default"];

  it("matches a scene's hashed file", () => {
    expect(isSceneAsset("/assets/wood_road-Ab12Cd.svg", scenes)).toBe(true);
    expect(isSceneAsset("/assets/default-x9.svg", scenes)).toBe(true);
  });

  it("matches a language-suffixed file", () => {
    expect(isSceneAsset("/assets/wood_road.hu-Ab12Cd.svg", scenes)).toBe(true);
    expect(isSceneAsset("/assets/wood_road.en-Ab12Cd.svg", scenes)).toBe(true);
  });

  it("matches a hash that holds - or _", () => {
    expect(isSceneAsset("/assets/wood_road-Ab_12-Cd.svg", scenes)).toBe(true);
    expect(isSceneAsset("/assets/wood_road.hu-_a-b_.svg", scenes)).toBe(true);
  });

  it("does not match a scene whose name only starts the same", () => {
    expect(isSceneAsset("/assets/cabin_loft-Ab12Cd.svg", ["cabin"])).toBe(false);
    expect(isSceneAsset("/assets/cabin-Ab12Cd.svg", ["cabin"])).toBe(true);
    expect(isSceneAsset("/assets/wood_road-Ab12Cd.svg", ["wood_path"])).toBe(false);
    expect(isSceneAsset("/assets/wood_path-Ab12Cd.svg", ["wood_road"])).toBe(false);
  });

  it("matches nothing for an empty list, a script file or the root", () => {
    expect(isSceneAsset("/assets/wood_road-Ab12Cd.svg", [])).toBe(false);
    expect(isSceneAsset("/assets/wood_road-Ab12Cd.js", scenes)).toBe(false);
    expect(isSceneAsset("/", scenes)).toBe(false);
    expect(isSceneAsset("", scenes)).toBe(false);
  });

  it("matches nothing outside /assets/", () => {
    expect(isSceneAsset("/wood_road-Ab12Cd.svg", scenes)).toBe(false);
    expect(isSceneAsset("/other/wood_road-Ab12Cd.svg", scenes)).toBe(false);
  });
});
