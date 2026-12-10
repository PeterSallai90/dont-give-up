import { describe, expect, it } from "vitest";
import { coverFit } from "../src/game/scene-fit";
import { SCENE_BOARD } from "../src/game/scene-art";
import { BEATS, mod, rig, type Beat, type IntroFrame, type Rig } from "./helpers/intro-api";

// Issue #19 AC 9 (no board edge ever shows, every move ends on the cover fit, the motion numbers).
// Expected to fail until src/game/intro-motion.ts and intro-motion-values.ts exist. The motion
// reference type is not fixed by the plan, so frames come from the real IntroPlayer.

interface View {
  scale: number;
  x: number;
  y: number;
}
interface MotionApi {
  boardView(w: number, h: number, motion: IntroFrame["motion"]): View;
}
interface ValuesApi {
  BEAT_MOTION: Record<
    Beat,
    {
      ms: number;
      zoom: number;
      cx: number;
      cy: number;
      slackX: number;
      slackY: number;
      shake?: { ms: number; amp: number; hz: number };
    }
  >;
  WHITE: { colour: number; inMs: number; holdMs: number; outMs: number };
}
const motionApi = (): Promise<MotionApi> =>
  mod<MotionApi>("src/game/intro-motion.ts", ["boardView"]);
const values = (): Promise<ValuesApi> =>
  mod<ValuesApi>("src/game/intro-motion-values.ts", ["BEAT_MOTION", "WHITE"]);

const VIEWPORTS: [number, number][] = [
  [360, 640],
  [640, 360],
  [844, 390],
  [1280, 720],
  [1024, 768],
  [390, 844],
];
const EPS = 0.75;

function coversBoard(v: View, w: number, h: number): string {
  const base = Math.max(w / SCENE_BOARD.w, h / SCENE_BOARD.h);
  if (v.scale < base - 1e-6) return `scale ${v.scale} below the cover scale ${base}`;
  if (v.x > EPS) return `left board edge shows (x ${v.x})`;
  if (v.y > EPS) return `top board edge shows (y ${v.y})`;
  if (v.x + SCENE_BOARD.w * v.scale < w - EPS) return `right board edge shows`;
  if (v.y + SCENE_BOARD.h * v.scale < h - EPS) return `bottom board edge shows`;
  return "";
}

/** Walks the whole intro in 16 ms frames and returns the first edge problem, or "". */
function walk(
  r: Rig,
  w: number,
  h: number,
  boardView: MotionApi["boardView"],
  tap: boolean,
): string {
  for (const n of BEATS) r.p.stillReady(n);
  for (let i = 0; i < 6000 && r.p.state.phase !== "done"; i++) {
    r.clock.t += 16;
    r.p.tick(16);
    if (tap && i % 40 === 0) r.p.advance();
    const bad = coversBoard(boardView(w, h, r.p.frame.motion), w, h);
    if (bad) return `beat ${r.p.state.beat} frame ${i}: ${bad}`;
  }
  return "";
}

describe("AC 9: the motion numbers", () => {
  it("every move is over within 5 s, starts zoomed in or with room, and the shake belongs to beat 2", async () => {
    const { BEAT_MOTION } = await values();
    for (const n of BEATS) {
      const m = BEAT_MOTION[n];
      expect(m.ms, `beat ${n}`).toBeGreaterThan(0);
      expect(m.ms, `beat ${n}`).toBeLessThanOrEqual(5000);
      expect(m.zoom, `beat ${n}`).toBeGreaterThanOrEqual(1);
      expect(Math.abs(m.slackX)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.slackY)).toBeLessThanOrEqual(1);
      expect(m.shake !== undefined, `shake in beat ${n}`).toBe(n === 2);
    }
    expect(BEAT_MOTION[2].shake?.ms).toBeLessThanOrEqual(600);
  });

  it("the white is 0.9 s in all (in, hold, out)", async () => {
    const { WHITE } = await values();
    expect(WHITE.inMs + WHITE.holdMs + WHITE.outMs).toBe(900);
    expect(WHITE.holdMs).toBeGreaterThan(0);
  });
});

describe("AC 9: no board edge shows, in any window, during any move, shake or early leave", () => {
  for (const [w, h] of VIEWPORTS) {
    it(`${w} x ${h}: a full run`, async () => {
      const { boardView } = await motionApi();
      expect(walk(await rig(), w, h, boardView, false)).toBe("");
    });
    it(`${w} x ${h}: a run with a tap on every beat (the move mixes into the next)`, async () => {
      const { boardView } = await motionApi();
      expect(walk(await rig(), w, h, boardView, true)).toBe("");
    });
  }
});

describe("AC 9: boardView on a motion reference { beat, t } (t = beat clock in ms, Infinity at rest)", () => {
  const ref = (beat: Beat, t: number): { beat: Beat; t: number } => ({ beat, t });
  const motion = (
    from: { beat: Beat; t: number },
    to: { beat: Beat; t: number },
    mix: number,
  ): IntroFrame["motion"] => ({
    from,
    to,
    mix,
  });

  it("at rest (t = Infinity) every beat is exactly the cover fit, in every window", async () => {
    const { boardView } = await motionApi();
    for (const [w, h] of VIEWPORTS) {
      const f = coverFit(w, h);
      for (const n of BEATS) {
        const v = boardView(w, h, motion(ref(n, Infinity), ref(n, Infinity), 0));
        expect(v.scale).toBeCloseTo(f.scale, 6);
        expect(v.x).toBeCloseTo(f.x, 3);
        expect(v.y).toBeCloseTo(f.y, 3);
      }
    }
  });

  it("no board edge at the start view of any beat, at any t on a fine grid, mixed or not", async () => {
    const { boardView } = await motionApi();
    for (const [w, h] of VIEWPORTS)
      for (const n of BEATS)
        for (let t = 0; t <= 5200; t += 20)
          for (const mix of [0, 0.5, 1]) {
            const next = ((n % 5) + 1) as Beat;
            const v = boardView(w, h, motion(ref(n, t), ref(next, 0), mix));
            expect(coversBoard(v, w, h), `${w}x${h} beat ${n} t ${t} mix ${mix}`).toBe("");
          }
  });

  it("the move is a real move: at least one beat starts off the cover fit in a 16:9 or a 9:16 window", async () => {
    const { boardView } = await motionApi();
    let moved = false;
    for (const [w, h] of [VIEWPORTS[3], VIEWPORTS[5]] as [number, number][]) {
      const f = coverFit(w, h);
      for (const n of BEATS) {
        const v = boardView(w, h, motion(ref(n, 0), ref(n, 0), 0));
        if (
          Math.abs(v.scale - f.scale) > 1e-6 ||
          Math.abs(v.x - f.x) > 0.5 ||
          Math.abs(v.y - f.y) > 0.5
        )
          moved = true;
      }
    }
    expect(moved).toBe(true);
  });

  it("the move is smooth: no jump larger than 3 percent of the window between 16 ms steps", async () => {
    const { boardView } = await motionApi();
    const [w, h] = [1280, 720];
    for (const n of BEATS) {
      let prev = boardView(w, h, motion(ref(n, 0), ref(n, 0), 0));
      for (let t = 16; t <= 5200; t += 16) {
        const v = boardView(w, h, motion(ref(n, t), ref(n, t), 0));
        if (n !== 2 || t > 600) {
          expect(Math.abs(v.x - prev.x), `beat ${n} t ${t}`).toBeLessThan(w * 0.03);
          expect(Math.abs(v.y - prev.y), `beat ${n} t ${t}`).toBeLessThan(h * 0.03);
        }
        prev = v;
      }
    }
  });
});

describe("AC 9: every move ends exactly on the cover fit", () => {
  for (const [w, h] of VIEWPORTS) {
    it(`${w} x ${h}: 5.1 s into each beat the view equals coverFit`, async () => {
      const { boardView } = await motionApi();
      const r = await rig();
      const f = coverFit(w, h);
      for (const n of BEATS) {
        expect(
          r.until(() => r.p.state.phase === "beat" && r.p.state.beat === n),
        ).toBeGreaterThanOrEqual(0);
        r.wait(5100);
        const v = boardView(w, h, r.p.frame.motion);
        expect(v.scale, `beat ${n}`).toBeCloseTo(f.scale, 6);
        expect(v.x, `beat ${n}`).toBeCloseTo(f.x, 3);
        expect(v.y, `beat ${n}`).toBeCloseTo(f.y, 3);
        r.until(() => r.p.state.beat !== n || r.p.state.phase !== "beat");
      }
    });
  }

  it("while paused the view holds still, and after a pause it still ends on the cover fit", async () => {
    const { boardView } = await motionApi();
    const r = await rig();
    r.wait(700);
    r.p.togglePause();
    const a = boardView(1280, 720, r.p.frame.motion);
    r.wait(10_000);
    expect(boardView(1280, 720, r.p.frame.motion)).toEqual(a);
    r.p.togglePause();
    r.wait(5100);
    const f = coverFit(1280, 720);
    expect(boardView(1280, 720, r.p.frame.motion).y).toBeCloseTo(f.y, 3);
  });
});

describe("AC 7: reduced motion has no move", () => {
  it("the view is the plain cover fit for the whole intro", async () => {
    const { boardView } = await motionApi();
    const r = await rig({ motion: false });
    for (const [w, h] of VIEWPORTS) {
      const f = coverFit(w, h);
      const v = boardView(w, h, r.p.frame.motion);
      expect(v.scale).toBeCloseTo(f.scale, 6);
      expect(v.x).toBeCloseTo(f.x, 3);
      expect(v.y).toBeCloseTo(f.y, 3);
    }
    for (let i = 0; i < 3; i++) {
      r.pastGuard();
      r.p.advance();
      expect(r.p.frame.white).toBe(0);
    }
  });
});
