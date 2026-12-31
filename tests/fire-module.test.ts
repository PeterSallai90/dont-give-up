// #21 AC 1 to 6, 10, 11, 21, 25, 26: the fire module on a fake DOM, a fake frame clock and fake
// art. Contract (src/minigames/fire/index.ts): createFireModule({ now, clock, seed, loadArt,
// reducedMotion }) and fireModule. loadArt(look, signal) gives the layers { id, box, img } in paint
// order (helpers/fire-view.ts); the view puts each img in the picture and shows or hides it.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../src/game/character-look";
import { t } from "../src/i18n";
import { draughtTicks } from "../src/minigames/fire/flame";
import { createFireRound } from "../src/minigames/fire/round";
import { FIRE_VALUES } from "../src/minigames/fire/values";
import { createSession } from "../src/minigames/session";
import type { MinigameResult } from "../src/minigames/types";
import type { Band } from "../src/story/bands";
import { all, focus } from "./helpers/fake-dom";
import {
  moduleApi,
  PAINT_ORDER,
  type ArtLayer,
  type FireDeps,
  type GameMode,
} from "./helpers/fire-view";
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

function makeArt(): ArtLayer[] {
  return PAINT_ORDER.map((id) => {
    const img = new RoundEl("img");
    img.dataset["layer"] = id;
    return { id, box: { x: 0, y: 0, w: 100, h: 100 }, img: img as unknown as HTMLImageElement };
  });
}

interface RigOptions {
  seeds?: number[];
  reduced?: boolean;
  /** "hold": the art arrives only at landArt(). "fail": it does not load. */
  art?: "hold" | "fail";
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function rig(o: RigOptions = {}) {
  const { createFireModule } = await moduleApi();
  const state = { time: 1000, broken: false, stops: 0, seeds: 0, ready: 0 };
  let tick: ((dt: number) => void) | undefined;
  let landArt: (() => void) | undefined;
  const loads: { look: string; signal: AbortSignal; art: ArtLayer[] }[] = [];
  const deps: FireDeps = {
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
        state.stops++;
      },
    },
    seed: () => (o.seeds ?? [1])[state.seeds++ % (o.seeds ?? [1]).length] as number,
    loadArt: (look, signal) => {
      const art = makeArt();
      loads.push({ look, signal, art });
      if (o.art === "fail") return Promise.reject(new Error("blocked"));
      if (o.art === "hold")
        return new Promise((resolve) => {
          landArt = () => resolve(art);
        });
      return Promise.resolve(art);
    },
    reducedMotion: () => o.reduced ?? false,
  };
  const module = createFireModule(deps);
  const host = new RoundEl("div");
  let ctl = new AbortController();
  let outcome: { result?: MinigameResult; error?: unknown } = {};

  const r = {
    module,
    host,
    state,
    loads,
    landArt: () => landArt?.(),
    running: () => tick !== undefined,
    ctl: () => ctl,
    outcome: () => outcome,
    async play(mode: GameMode = "normal", params: Record<string, string> = { look: "worn" }) {
      ctl = new AbortController();
      const mine: typeof outcome = {};
      outcome = mine;
      module
        .play({ id: "fire", params }, mode, () => state.ready++, {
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
    pressed: (): string | null => r.button().getAttribute("aria-pressed"),
    img(id: string): RoundEl {
      const found = r.elements().find((x) => x.tagName === "IMG" && x.dataset["layer"] === id);
      if (!found) throw new Error("no img for " + id);
      return found;
    },
    /** The layers on show. */
    shown(): string[] {
      const out = (x: RoundEl): boolean =>
        !x.hidden &&
        x.style["visibility"] !== "hidden" &&
        x.style["display"] !== "none" &&
        String(x.style["opacity"] ?? "1") !== "0";
      return r
        .elements()
        .filter((x) => x.tagName === "IMG")
        .filter((x) => {
          for (let n: RoundEl | undefined = x; n && n !== host; n = n.parent as RoundEl | undefined)
            if (!out(n)) return false;
          return true;
        })
        .map((x) => x.dataset["layer"] as string);
    },
    down(): void {
      r.button().fire("pointerdown", { button: 0, isPrimary: true, pointerId: 1 });
    },
    up(): void {
      r.button().fire("pointerup", { button: 0, isPrimary: true, pointerId: 1 });
    },
    tap(): void {
      r.down();
      r.frames(2);
      r.up();
    },
    result: (): RoundEl =>
      r.elements().find((x) => x.getAttribute("aria-live") === "polite") as RoundEl,
  };
  return r;
}

type Rig = Awaited<ReturnType<typeof rig>>;

/** Frames of a whole round that nobody plays: 5 s to the start, then 25 s. */
const IDLE_ROUND = 300 + 1500 + 2;

interface Step {
  tick: number;
  down: boolean;
}

/**
 * Presses found on the pure round for this seed: aim at the middle of the marks, and stop playing
 * once the time inside reaches stopAt.
 */
function script(mode: GameMode, seed: number, stopAt: number): { steps: Step[]; band: Band } {
  const sim = createFireRound(mode, seed);
  const { lo, hi } = FIRE_VALUES[mode];
  const mid = (lo + hi) / 2;
  const steps: Step[] = [];
  let down = false;
  for (let tick = 0; !sim.done; tick++) {
    const playing = sim.flame.inBand < stopAt;
    const want: boolean = playing && sim.flame.strength < (down ? mid + 3 : mid - 3);
    if (want !== down) {
      down = want;
      if (down) sim.press();
      else sim.release();
      steps.push({ tick, down });
    }
    sim.step();
  }
  return { steps, band: sim.band };
}

function playScript(r: Rig, steps: readonly Step[]): void {
  let done = 0;
  for (const s of steps) {
    r.frames(s.tick - done);
    done = s.tick;
    if (s.down) r.down();
    else r.up();
  }
  r.frames(1502 - done);
}

describe("#21 AC 1: the round starts", () => {
  it("calls ready once, only after the art, and draws only inside the host", async () => {
    const r = await rig({ art: "hold" });
    await r.play();
    expect(r.state.ready).toBe(0);
    r.landArt();
    await flush();
    expect(r.state.ready).toBe(1);
    r.frames(IDLE_ROUND);
    await flush();
    expect(r.state.ready).toBe(1);
    expect(body.children).toHaveLength(0);
    const imgs = r.elements().filter((x) => x.tagName === "IMG");
    expect(imgs.map((x) => x.dataset["layer"])).toEqual(PAINT_ORDER);
    expect(r.elements().some((x) => x.tagName === "CANVAS")).toBe(false);
  });
  it("asks for the art only when the round starts, once", async () => {
    const r = await rig();
    expect(r.loads).toHaveLength(0);
    await r.play();
    r.frames(100);
    expect(r.loads).toHaveLength(1);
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
  it.each(["load", "frame"])(
    "a %s failure ends in D26: fair, and the story goes on",
    async (how) => {
      const r = await rig(how === "load" ? { art: "fail" } : {});
      const complete = vi.fn();
      createSession({
        id: "fire",
        input: { id: "fire", params: { look: "worn" } },
        registry: { get: () => r.module },
        modeSource: { getMode: () => "normal" },
        host: r.host as unknown as HTMLElement,
        complete,
      });
      for (let round = 0; round < 2; round++) {
        await flush();
        if (how === "frame") {
          r.state.broken = false;
          r.frames(1);
          r.state.broken = true;
          r.frames(1);
          r.state.broken = false;
        }
      }
      await flush();
      expect(complete).toHaveBeenCalledExactlyOnceWith("fair");
    },
  );
  it("fireModule exists and needs no DOM to be imported", async () => {
    vi.unstubAllGlobals();
    expect(typeof (await moduleApi()).fireModule.play).toBe("function");
  });
});

describe("#21 AC 2 and 4: the round ends by itself", () => {
  it("no input: one result, poor, and no skip control", async () => {
    const r = await rig();
    await r.play();
    r.frames(IDLE_ROUND - 100);
    await flush();
    expect(r.outcome().result).toBeUndefined();
    r.button();
    r.frames(100);
    await flush();
    expect(r.outcome().result).toEqual({ band: "poor" });
    expect(r.outcome().error).toBeUndefined();
  });
  it.each([
    ["good", 2000],
    ["fair", 500],
    ["poor", 0],
  ] as const)(
    "%s: text announced once, final picture stays, host has focus",
    async (band, stopAt) => {
      const mode: GameMode = "easy";
      const planned = script(mode, 1, stopAt);
      expect(planned.band, "the script itself").toBe(band);
      const r = await rig();
      await r.play(mode);
      const region = r.result();
      const writes = region.writes;
      if (planned.steps.length) playScript(r, planned.steps);
      else r.frames(IDLE_ROUND);
      await flush();
      expect(r.outcome().result).toEqual({ band });
      expect(region.textContent).toBe(t(("minigame.fire.result." + band) as never));
      expect(region.writes - writes).toBe(1);
      expect(focus.el).toBe(r.host);
      const final = ["wall_left", "wall_right", "stove", "final_" + band, "mira"];
      if (band === "poor") final.push("soot_face");
      expect(r.shown().sort()).toEqual(final.sort());
      expect(r.running(), "the frame loop has stopped").toBe(false);
    },
  );
});

describe("#21 AC 3: a pause", () => {
  it("stops clock and picture, counts no press, and goes on 5 s after it ends", async () => {
    const r = await rig();
    await r.play();
    r.tap();
    r.frames(60);
    expect(r.pressed()).toBe("true");
    r.module.setPaused?.(true);
    r.frames(1);
    expect(r.pressed()).toBe("false");
    const picture = (): string =>
      JSON.stringify(r.elements().map((x) => [x.dataset["layer"], x.style]));
    const before = picture();
    r.tap();
    r.frames(3000);
    expect(picture()).toBe(before);
    expect(r.pressed()).toBe("false");
    expect(r.outcome().result).toBeUndefined();
    r.module.setPaused?.(false);
    // 5 s to go on, then what is left of the 25 s (about 24 s).
    r.frames(300 + 1300);
    await flush();
    expect(r.outcome().result).toBeUndefined();
    r.frames(200);
    await flush();
    expect(r.outcome().result).toBeDefined();
  });
  it("drops a held press, so the next one counts (cancel of the press input)", async () => {
    const r = await rig();
    await r.play();
    r.down();
    r.frames(60);
    expect(r.pressed()).toBe("true");
    r.module.setPaused?.(true);
    r.module.setPaused?.(false);
    // The release of the first press never came.
    r.host.fire("keydown", { key: " ", code: "Space", repeat: false });
    r.frames(20);
    expect(r.pressed()).toBe("true");
  });
  it("the late release of the dropped press chooses no way: the round stays waiting", async () => {
    const r = await rig();
    await r.play();
    r.down();
    r.frames(10);
    r.module.setPaused?.(true);
    r.frames(60);
    r.module.setPaused?.(false);
    r.up();
    r.button().fire("click", { detail: 1 });
    r.frames(60);
    expect(r.pressed()).toBe("false");
    // No way was chosen: the next press, a long one, is still a hold.
    r.down();
    r.frames(60);
    expect(r.pressed()).toBe("true");
    r.up();
    r.frames(2);
    expect(r.pressed()).toBe("false");
  });
  it("leaves no breath wait", async () => {
    const r = await rig();
    await r.play();
    r.tap();
    r.frames(30);
    r.tap();
    r.module.setPaused?.(true);
    r.module.setPaused?.(false);
    r.tap();
    r.frames(12);
    expect(r.pressed()).toBe("true");
  });
});

describe("#21 AC 25 and 26: blowing and catching her breath", () => {
  it("tap way: pressed while blowing; after the stop the catch sign until 1.2 s", async () => {
    const r = await rig();
    await r.play();
    expect(r.pressed()).toBe("false");
    r.tap();
    r.frames(30);
    expect(r.pressed()).toBe("true");
    expect(r.shown()).toContain("breath_blow");
    r.down();
    r.frames(1);
    r.up();
    expect(r.pressed()).toBe("false");
    expect(r.shown()).toContain("breath_catch");
    expect(r.shown()).not.toContain("breath_blow");
    r.frames(65);
    expect(r.shown()).toContain("breath_catch");
    r.frames(10);
    expect(r.shown()).not.toContain("breath_catch");
  });
  it("hold way: the waiting press shows the catch sign until she blows", async () => {
    const r = await rig();
    await r.play();
    r.down();
    r.frames(40);
    r.up();
    for (let i = 0; i < 2; i++) {
      r.frames(10);
      r.down();
      r.frames(10);
      r.up();
    }
    r.frames(10);
    r.down();
    r.frames(12);
    expect(r.shown()).toContain("breath_catch");
    expect(r.pressed()).toBe("false");
    r.frames(25);
    expect(r.shown()).not.toContain("breath_catch");
    expect(r.shown()).toContain("breath_blow");
    expect(r.pressed()).toBe("true");
  });
});

describe("#21 AC 5 and 21: each round has its own seed", () => {
  it("a second round asks for a new seed and its draught follows it", async () => {
    const seeds = [1, 2];
    const warn = FIRE_VALUES.easy.warnTicks;
    const [a, b] = seeds.map((s) => draughtTicks("easy", s)[0] as number) as [number, number];
    expect(a).not.toBe(b);
    const r = await rig({ seeds });
    for (const hit of [a, b]) {
      await r.play("easy");
      // The round starts by itself after 5 s.
      r.frames(300 + hit - warn - 5);
      expect(r.shown()).not.toContain("draught");
      r.frames(10);
      expect(r.shown()).toContain("draught");
      r.frames(warn - 10);
      expect(r.shown()).toContain("draught");
      r.frames(10);
      expect(r.shown()).not.toContain("draught");
      r.ctl().abort();
    }
    expect(r.state.seeds).toBe(2);
  });
});

describe("#21 AC 10: reduced motion", () => {
  it("the draught sign is a still mark", async () => {
    const warn = FIRE_VALUES.easy.warnTicks;
    const hit = draughtTicks("easy", 1)[0] as number;
    const r = await rig({ reduced: true });
    await r.play("easy");
    r.frames(300 + hit - warn + 3);
    const look = (): string => JSON.stringify(r.img("draught").style);
    const first = look();
    for (let i = 0; i < warn - 10; i++) {
      r.frames(1);
      expect(look()).toBe(first);
    }
  });
});

describe("#21 AC 11: the look of the story", () => {
  it.each(LOOKS)("%s is what the art is asked in", async (look) => {
    const r = await rig();
    await r.play("easy", { look });
    expect(r.loads[0]?.look).toBe(look);
  });
  it("without a look she is worn", async () => {
    const r = await rig();
    await r.play("easy", {});
    expect(r.loads[0]?.look).toBe("worn");
  });
  it("the fire module reads neither the story runner nor the numbers behind the look", () => {
    const dir = "src/minigames/fire";
    const files = readdirSync(dir);
    expect(files).toContain("index.ts");
    for (const f of files) {
      const code = readFileSync(join(dir, f), "utf8");
      expect(code, f).not.toMatch(/story\/runner|characterLook|inkjs|pixi\.js|canvas["'(]/u);
    }
  });
});

describe("#21 AC 6: the round is left", () => {
  it.each(["while playing", "at the result"])("%s: loop, nodes and listeners go", async (when) => {
    const r = await rig();
    await r.play();
    r.tap();
    r.frames(when === "while playing" ? 100 : 1600);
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
    expect(r.outcome().result).toBeUndefined();
  });
});
