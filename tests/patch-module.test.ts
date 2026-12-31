// #165 AC 1 (#21 AC 1 to 6, 10), 7, 10, 11, 12 and 14: the patch module on a fake DOM, a fake frame
// clock and fake art. Contract (src/minigames/patch/index.ts): createPatchModule({ now, clock,
// loadArt, reducedMotion }) and patchModule. loadArt(look, material, signal) gives the layers
// { id, box, img } in paint order (helpers/patch-view.ts); the view puts each img in the picture,
// places it with left, top, width, height, transform-origin and transform, and shows or hides it.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../src/game/character-look";
import { t } from "../src/i18n";
import { PATCH_BOARD, PATCH_MIRA, PATCH_SAFE } from "../src/minigames/patch/art-values";
import { createPatchRound, type PatchRound } from "../src/minigames/patch/round";
import type { Material } from "../src/minigames/patch/values";
import { placeBoard } from "../src/minigames/round/layout";
import { createSession } from "../src/minigames/session";
import type { MinigameResult } from "../src/minigames/types";
import { all, focus } from "./helpers/fake-dom";
import {
  boxOf,
  moduleApi,
  paintOrder,
  spot,
  WALL_IDS,
  type ArtLayer,
  type Box,
  type GameMode,
  type PatchDeps,
} from "./helpers/patch-view";
import { RoundEl, stubDom } from "./helpers/round-dom";

const TICK = 1000 / 60;
let body: RoundEl;

beforeEach(() => {
  body = stubDom().body;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

function makeArt(material: Material): ArtLayer[] {
  return paintOrder(material).map((id) => {
    const img = new RoundEl("img");
    img.dataset["layer"] = id;
    return { id, box: { ...boxOf(id) }, img: img as unknown as HTMLImageElement };
  });
}

interface RigOptions {
  reduced?: boolean;
  /** "hold": the art arrives only at landArt(). "fail": it does not load. */
  art?: "hold" | "fail";
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function rig(o: RigOptions = {}) {
  const { createPatchModule } = await moduleApi();
  const state = { time: 1000, broken: false, ready: 0 };
  let tick: ((dt: number) => void) | undefined;
  let landArt: (() => void) | undefined;
  const loads: { look: string; material: Material; signal: AbortSignal }[] = [];
  const deps: PatchDeps = {
    now: () => {
      if (state.broken) throw new Error("broken frame");
      return state.time;
    },
    clock: {
      start: (f) => {
        tick = f;
      },
      stop: () => {
        tick = undefined;
      },
    },
    loadArt: (look, material, signal) => {
      loads.push({ look, material, signal });
      const art = makeArt(material);
      if (o.art === "fail") return Promise.reject(new Error("blocked"));
      if (o.art === "hold")
        return new Promise((resolve) => {
          landArt = () => resolve(art);
        });
      return Promise.resolve(art);
    },
    reducedMotion: () => o.reduced ?? true,
  };
  const module = createPatchModule(deps);
  const host = new RoundEl("div");
  let ctl = new AbortController();
  let outcome: { result?: MinigameResult; error?: unknown } = {};
  /** The same round on the rules alone, stepped with the frames. */
  let mirror: PatchRound;

  const r = {
    module,
    host,
    state,
    loads,
    landArt: () => landArt?.(),
    running: () => tick !== undefined,
    ctl: () => ctl,
    outcome: () => outcome,
    mirror: () => mirror,
    async play(mode: GameMode = "normal", params: Record<string, string | boolean> = {}) {
      ctl = new AbortController();
      mirror = createPatchRound(mode, params["trunk"] === false ? "sack" : "tarp");
      const mine: typeof outcome = {};
      outcome = mine;
      module
        .play({ id: "patch", params }, mode, () => state.ready++, {
          element: host as unknown as HTMLElement,
          signal: ctl.signal,
        })
        .then(
          (result) => (mine.result = result),
          (error: unknown) => (mine.error = error),
        );
      await flush();
    },
    /** n frames of one tick each. */
    frames(n: number): void {
      for (let i = 0; i < n; i++) {
        state.time += TICK;
        tick?.(TICK);
      }
    },
    elements: (): RoundEl[] => all(host).slice(1) as RoundEl[],
    button(): RoundEl {
      const found = r.elements().filter((x) => x.tagName === "BUTTON");
      expect(found).toHaveLength(1);
      return found[0] as RoundEl;
    },
    img(id: string): RoundEl {
      const found = r.elements().find((x) => x.tagName === "IMG" && x.dataset["layer"] === id);
      if (!found) throw new Error("no img for " + id);
      return found;
    },
    /** The layers on show. */
    shown(): string[] {
      return r
        .elements()
        .filter((x) => x.tagName === "IMG" && x.style["visibility"] !== "hidden")
        .map((x) => x.dataset["layer"] as string);
    },
    press(): void {
      r.button().fire("pointerdown", { button: 0, isPrimary: true, pointerId: 1 });
      r.button().fire("pointerup", { button: 0, isPrimary: true, pointerId: 1 });
    },
    /** The starting press: it strikes nothing. */
    start(): void {
      r.press();
    },
    /** Frames in step with the mirror. */
    go(n: number): void {
      for (let i = 0; i < n; i++) {
        r.frames(1);
        mirror.step();
      }
    },
    strike(clean: boolean): void {
      const count = mirror.nails.length;
      for (let i = 0; i < 2000 && mirror.nails.length === count; i++) {
        r.go(1);
        const locked = mirror.strike !== undefined && mirror.strike.ago < 15;
        if (mirror.lit !== undefined && !locked && mirror.flat === clean) {
          r.press();
          mirror.press();
        }
      }
      expect(mirror.nails).toHaveLength(count + 1);
    },
    /** Strikes all six, "c" clean and "b" bent, and lets the round end. */
    all(pattern: string): void {
      for (const nail of pattern) r.strike(nail === "c");
      for (let i = 0; i < 500 && !mirror.done; i++) r.go(1);
      r.go(2);
    },
    progress(): string {
      const found = r.elements().find((x) => x.className === "round__progress");
      expect(found, "progress label").toBeDefined();
      return (found as RoundEl).textContent;
    },
    result: (): RoundEl =>
      r.elements().find((x) => x.getAttribute("aria-live") === "polite") as RoundEl,
    /** Where a shown layer lands, in board units. */
    at(id: string): Box {
      const s = r.img(id).style as Record<string, string>;
      const px = (name: string): number => parseFloat(s[name] as string);
      const [ox, oy] = (s["transformOrigin"] ?? "50% 50%")
        .split(" ")
        .map((v) => parseFloat(v) / 100);
      const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+), ([-\d.]+)\)/u.exec(
        s["transform"] ?? "",
      );
      expect(m, id + " transform: " + s["transform"]).not.toBeNull();
      const [tx, ty, sx, sy] = (m as RegExpExecArray).slice(1).map(Number) as [
        number,
        number,
        number,
        number,
      ];
      // The picture element of the fake DOM is 600 x 170.
      const board = placeBoard({ w: 600, h: 170 }, PATCH_BOARD, PATCH_SAFE);
      const span = (
        start: number,
        size: number,
        o2: number,
        move: number,
        scale: number,
      ): { from: number; size: number } => {
        const origin = start + o2 * size;
        const ends = [start, start + size].map((p) => origin + move + scale * (p - origin));
        return {
          from: Math.min(...ends),
          size: Math.abs((ends[1] as number) - (ends[0] as number)),
        };
      };
      const x = span(px("left"), px("width"), ox as number, tx, sx);
      const y = span(px("top"), px("height"), oy as number, ty, sy);
      return {
        x: (x.from - board.x) / board.scale,
        y: (y.from - board.y) / board.scale,
        w: x.size / board.scale,
        h: y.size / board.scale,
      };
    },
  };
  return r;
}

type Rig = Awaited<ReturnType<typeof rig>>;

function lands(r: Rig, id: string, want: Box): void {
  expect(r.shown()).toContain(id);
  const got = r.at(id);
  for (const k of ["x", "y", "w", "h"] as const)
    expect(Math.abs(got[k] - want[k]), `${id} ${k}: ${got[k]} for ${want[k]}`).toBeLessThan(1.5);
}
/** A group drawn round 0 0, moved to a spot. */
function onSpot(id: string, i: number, mirrored = false): Box {
  const b = boxOf(id);
  const { x, y } = spot(i);
  return { x: mirrored ? x - b.x - b.w : x + b.x, y: y + b.y, w: b.w, h: b.h };
}
const miraBox: Box = {
  x: PATCH_MIRA.box.x * PATCH_MIRA.scale + PATCH_MIRA.x,
  y: PATCH_MIRA.box.y * PATCH_MIRA.scale + PATCH_MIRA.y,
  w: PATCH_MIRA.box.w * PATCH_MIRA.scale,
  h: PATCH_MIRA.box.h * PATCH_MIRA.scale,
};
/** Frames of a round nobody plays: 5 s to the start, then at most 4 x 6 cycles of 108 ticks. */
const IDLE = 300 + 24 * 108 + 30;

describe("#165 AC 1 (#21 AC 1): the round starts", () => {
  it("calls ready once, only after the art, and draws only inside the host", async () => {
    const r = await rig({ art: "hold" });
    expect(r.loads).toHaveLength(0);
    await r.play();
    expect(r.state.ready).toBe(0);
    r.landArt();
    await flush();
    expect(r.state.ready).toBe(1);
    r.frames(IDLE);
    await flush();
    expect(r.state.ready).toBe(1);
    expect(r.loads).toHaveLength(1);
    expect(body.children).toHaveLength(0);
    const imgs = r.elements().filter((x) => x.tagName === "IMG");
    expect(imgs.map((x) => x.dataset["layer"])).toEqual(paintOrder("tarp"));
    expect(r.elements().some((x) => x.tagName === "CANVAS")).toBe(false);
  });
  it("shows the hint and a Strike button that is no on/off button", async () => {
    const r = await rig();
    await r.play();
    expect(r.button().textContent).toBe(t("minigame.patch.action" as never));
    expect(r.button().getAttribute("aria-pressed")).toBeNull();
    r.start();
    r.strike(true);
    expect(r.button().getAttribute("aria-pressed")).toBeNull();
    const texts = r.elements().map((x) => x.textContent);
    expect(texts).toContain(t("minigame.patch.hint" as never));
  });
  it("art that does not load rejects the round without ready", async () => {
    const r = await rig({ art: "fail" });
    await r.play();
    expect(r.state.ready).toBe(0);
    expect(r.outcome().error).toBeDefined();
    expect(r.outcome().result).toBeUndefined();
  });
  it("a throw in a frame rejects the round and stops the frame loop", async () => {
    const r = await rig();
    await r.play();
    r.frames(10);
    r.state.broken = true;
    r.frames(1);
    await flush();
    expect(r.outcome().error).toBeDefined();
    expect(r.running()).toBe(false);
  });
  it("a load failure ends in D26: fair, and the story goes on", async () => {
    const r = await rig({ art: "fail" });
    const complete = vi.fn();
    createSession({
      id: "patch",
      input: { id: "patch", params: {} },
      registry: { get: () => r.module },
      modeSource: { getMode: () => "normal" },
      host: r.host as unknown as HTMLElement,
      complete,
    });
    await flush();
    await flush();
    expect(complete).toHaveBeenCalledExactlyOnceWith("fair");
  });
  it("patchModule exists and needs no DOM to be imported", async () => {
    vi.unstubAllGlobals();
    expect(typeof (await moduleApi()).patchModule.play).toBe("function");
  });
  it("reads neither the story runner nor state, and draws without a canvas", () => {
    const dir = "src/minigames/patch";
    const files = readdirSync(dir);
    expect(files).toContain("index.ts");
    for (const f of files) {
      const code = readFileSync(join(dir, f), "utf8");
      expect(code, f).not.toMatch(/story\/runner|characterLook|inkjs|pixi\.js|canvas["'(]/u);
    }
  });
});

describe("#165 AC 7 and 14: what the round is asked to draw", () => {
  it.each([
    ["trunk true, the tarp", { trunk: true }, "tarp"],
    ["trunk false, the sack", { trunk: false }, "sack"],
    ["trunk missing, the tarp", {}, "tarp"],
  ] as const)("%s", async (_name, params, material) => {
    const r = await rig();
    await r.play("easy", { ...params });
    expect(r.loads[0]?.material).toBe(material);
    expect(r.shown()).toContain(material + "_flat");
    expect(r.outcome().error).toBeUndefined();
  });
  it.each(LOOKS)("Mira %s is what the art is asked in", async (look) => {
    const r = await rig();
    await r.play("easy", { look });
    expect(r.loads[0]?.look).toBe(look);
  });
  it("without a look she is worn", async () => {
    const r = await rig();
    await r.play("easy");
    expect(r.loads[0]?.look).toBe("worn");
  });
  it("the values of the sack are used without the trunk", async () => {
    const r = await rig();
    await r.play("normal", { trunk: false });
    r.start();
    // Sack, Normal: 77 ticks a cycle, flat from tick 59.
    r.go(58);
    expect(r.shown()).not.toContain("sack_flat");
    r.go(1);
    expect(r.shown()).toContain("sack_flat");
    expect(r.shown()).toContain("mark_flat");
  });
});

describe("#165 AC 14: where the pictures land on the board", () => {
  it("the hole, the spots, the nails, the marks and the hammer", async () => {
    const r = await rig();
    await r.play("easy");
    lands(r, "wall", boxOf("wall"));
    lands(r, "tarp_flat", boxOf("tarp_flat"));
    lands(r, "spots", boxOf("spots"));
    r.start();
    for (let i = 0; i < 6; i++) {
      for (let n = 0; n < 500 && (r.mirror().lit !== i || r.mirror().flat); n++) r.go(1);
      lands(r, "mark_lit", onSpot("mark_lit", i));
      lands(r, "hammer_up", onSpot("hammer_up", i, i >= 3));
      r.strike(true);
      lands(r, "hammer_down", onSpot("hammer_down", i, i >= 3));
      lands(r, "hit_clean", onSpot("hit_clean", i));
      lands(r, "struck_clean", onSpot("struck_clean", i));
    }
  });
  it("each nail that stays is at its own spot, and Mira is where the drawing was approved", async () => {
    const r = await rig();
    await r.play();
    r.start();
    for (const clean of [true, false, true, false, true]) r.strike(clean);
    r.go(100);
    for (const [i, id] of ["clean", "bent", "clean", "bent", "clean"].entries())
      lands(r, `nail_${id}_${i}`, onSpot(`nail_${id}_${i}`, i));
    r.strike(false);
    for (let i = 0; i < 500 && !r.mirror().done; i++) r.go(1);
    r.go(2);
    await flush();
    lands(r, "mira", miraBox);
  });
});

describe("#165 AC 14: Mira stands in every picture of the round", () => {
  it.each([
    ["the tarp", true],
    ["the sack", false],
  ] as const)("%s: before the start, in play and in the end picture", async (_name, trunk) => {
    const r = await rig({ reduced: false });
    await r.play("easy", { trunk });
    const visible = (when: string): void => {
      expect(r.shown(), when).toContain("mira");
      lands(r, "mira", miraBox);
    };
    visible("before the start");
    r.start();
    visible("at the start");
    for (let i = 0; i < 300; i++) {
      r.go(1);
      visible("tick " + i);
    }
    r.strike(true);
    visible("at a clean strike");
    r.strike(false);
    visible("at a bent strike");
    for (let i = 0; i < 2000 && !r.mirror().done; i++) r.go(1);
    r.go(2);
    await flush();
    expect(r.outcome().result).toBeDefined();
    visible("in the end picture");
  });
});

describe("#165 AC 12: the progress reads Nails n / 6, straight or bent", () => {
  const label = (n: number): string => t("minigame.patch.progress" as never) + " " + n + " / 6";
  it("counts clean, bent and timed-out nails and stays at the result", async () => {
    const r = await rig();
    await r.play();
    expect(r.progress()).toBe(label(0));
    r.start();
    expect(r.progress()).toBe(label(0));
    r.strike(true);
    expect(r.progress()).toBe(label(1));
    r.strike(false);
    expect(r.progress()).toBe(label(2));
    for (let i = 0; i < 1000 && r.mirror().nails.length < 3; i++) r.go(1);
    expect(r.progress()).toBe(label(3));
    r.strike(true);
    r.strike(true);
    r.strike(true);
    for (let i = 0; i < 500 && !r.mirror().done; i++) r.go(1);
    r.go(2);
    await flush();
    expect(r.outcome().result).toBeDefined();
    expect(r.progress()).toBe(label(6));
  });
});

describe("#165 AC 1 (#21 AC 2 and 4): the round ends by itself", () => {
  it("no input: one result, poor, and no skip control", async () => {
    const r = await rig();
    await r.play();
    r.frames(600);
    await flush();
    expect(r.outcome().result).toBeUndefined();
    r.button();
    r.frames(IDLE);
    await flush();
    expect(r.outcome().result).toEqual({ band: "poor" });
    expect(r.outcome().error).toBeUndefined();
  });
  it.each([
    ["good", "cccccb", true],
    ["fair", "cccbbb", false],
    ["poor", "ccbbbb", true],
  ] as const)(
    "%s: text announced once, the final picture stays, host has focus",
    async (band, pattern, trunk) => {
      const material = trunk ? "tarp" : "sack";
      const r = await rig();
      await r.play("easy", { trunk });
      const region = r.result();
      const writes = region.writes;
      r.start();
      r.all(pattern);
      await flush();
      expect(r.outcome().result).toEqual({ band });
      expect(region.textContent).toBe(t(("minigame.patch.result." + band) as never));
      expect(region.writes - writes).toBe(1);
      expect(focus.el).toBe(r.host);
      expect(r.shown().sort()).toEqual([...WALL_IDS, material + "_final_" + band, "mira"].sort());
      expect(r.running(), "the frame loop has stopped").toBe(false);
    },
  );
});

describe("#165 AC 10: a pause", () => {
  const picture = (r: Rig): string =>
    JSON.stringify(r.elements().map((x) => [x.dataset["layer"], x.style, x.textContent]));
  it("stands still, goes on from the same point, and the ending press strikes nothing", async () => {
    const r = await rig();
    await r.play();
    r.start();
    r.go(40);
    r.module.setPaused?.(true);
    const before = picture(r);
    r.press();
    r.frames(3000);
    expect(picture(r)).toBe(before);
    r.module.setPaused?.(false);
    r.press();
    expect(picture(r), "the press that ends the pause").toBe(before);
    expect(r.progress()).toBe(t("minigame.patch.progress" as never) + " 0 / 6");
    // Normal tarp: 90 ticks a cycle, flat from tick 69; 40 are done.
    r.go(28);
    expect(r.shown()).not.toContain("tarp_flat");
    r.go(1);
    expect(r.shown()).toContain("tarp_flat");
  });
});

describe("#165 AC 1 (#21 AC 1): one press, one nail, also from the keyboard", () => {
  it("Space strikes at the press; holding and repeating do nothing more", async () => {
    const r = await rig();
    await r.play("easy");
    const key = (type: string, repeat: boolean): void => {
      r.host.fire(type, { key: " ", code: "Space", repeat });
    };
    key("keydown", false);
    key("keyup", false);
    r.go(2);
    expect(r.progress()).toBe(t("minigame.patch.progress" as never) + " 0 / 6");
    key("keydown", false);
    expect(r.progress()).toBe(t("minigame.patch.progress" as never) + " 1 / 6");
    for (let i = 0; i < 250; i++) {
      r.go(1);
      key("keydown", true);
    }
    expect(r.progress()).toBe(t("minigame.patch.progress" as never) + " 1 / 6");
  });
});

describe("#165 AC 1 (#21 AC 6): the round is left", () => {
  it.each(["while playing", "at the result"])("%s: loop, nodes and listeners go", async (when) => {
    const r = await rig();
    await r.play();
    r.start();
    r.frames(when === "while playing" ? 100 : IDLE);
    await flush();
    const button = r.button();
    r.ctl().abort();
    expect(r.running()).toBe(false);
    expect(r.host.children).toHaveLength(0);
    const listening = [r.host, button].flatMap((x) => [...x.handlers.values()].flat());
    expect(listening).toHaveLength(0);
  });
  it("a load that lands after the abort does nothing", async () => {
    const r = await rig({ art: "hold" });
    await r.play();
    r.ctl().abort();
    expect(r.loads[0]?.signal.aborted).toBe(true);
    r.landArt();
    await flush();
    expect(r.state.ready).toBe(0);
    expect(r.host.children).toHaveLength(0);
    expect(r.running()).toBe(false);
  });
});
