import { BEAT_MOTION } from "./intro-motion-values";
import type { IntroFrame, MotionRef } from "./intro-player";
import { SCENE_BOARD } from "./scene-art";
import { coverFit } from "./scene-fit";

/** Where the board sits on screen: its scale and the screen position of its top left corner. */
export interface BoardView {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** One beat's view at beat clock t, clamped so that no board edge shows. At rest: the cover fit. */
function viewOf(w: number, h: number, ref: MotionRef): BoardView {
  const fit = coverFit(w, h);
  const m = BEAT_MOTION[ref.beat];
  const t = Math.max(0, ref.t);
  const k = t >= m.ms ? 0 : (1 + Math.cos((Math.PI * t) / m.ms)) / 2;
  const scale = fit.scale * (1 + (m.zoom - 1) * k);
  // The zoom keeps the board point (cx, cy) where the rest frame has it on screen.
  let x = fit.x + m.cx * (fit.scale - scale);
  let y = fit.y + m.cy * (fit.scale - scale);
  // The window slides inside the free room beside the rest frame; no room, no move.
  const roomX = Math.max(0, (SCENE_BOARD.w * fit.scale - w) / 2);
  const roomY = Math.max(0, (SCENE_BOARD.h * fit.scale - h) / 2);
  x -= m.slackX * k * roomX;
  y -= m.slackY * k * roomY;
  const s = m.shake;
  if (s && t < s.ms) {
    const left = 1 - t / s.ms;
    y += s.amp * left * left * Math.sin((2 * Math.PI * s.hz * t) / 1000) * scale;
  }
  return {
    scale,
    x: clamp(x, w - SCENE_BOARD.w * scale, 0),
    y: clamp(y, h - SCENE_BOARD.h * scale, 0),
  };
}

/**
 * The view of the board for a frame: the move of the beat on show, or a mix of the beat that is
 * left and the one that is entered. Backdrop and still take the same view (ADR 0007 point 6).
 */
export function boardView(viewW: number, viewH: number, motion: IntroFrame["motion"]): BoardView {
  const a = viewOf(viewW, viewH, motion.from);
  if (motion.mix <= 0) return a;
  const b = viewOf(viewW, viewH, motion.to);
  if (motion.mix >= 1) return b;
  const m = motion.mix;
  return {
    scale: a.scale + (b.scale - a.scale) * m,
    x: a.x + (b.x - a.x) * m,
    y: a.y + (b.y - a.y) * m,
  };
}
