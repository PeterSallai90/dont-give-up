import { SCENE_BOARD, SCENE_FOCUS } from "./scene-art";

export interface CoverFit {
  scale: number;
  x: number;
  y: number;
  /** The part of the board on screen, in board px. */
  visible: { x: number; y: number; w: number; h: number };
}

/** Cover fit of the board into the view, centred. */
export function coverFit(viewW: number, viewH: number): CoverFit {
  const scale = Math.max(viewW / SCENE_BOARD.w, viewH / SCENE_BOARD.h);
  const x = (viewW - SCENE_BOARD.w * scale) / 2;
  const y = (viewH - SCENE_BOARD.h * scale) / 2;
  return {
    scale,
    x,
    y,
    visible: { x: -x / scale, y: -y / scale, w: viewW / scale, h: viewH / scale },
  };
}

/** The screen y where the focus ends. */
export function focusBottom(viewW: number, viewH: number): number {
  const f = coverFit(viewW, viewH);
  return f.y + (SCENE_FOCUS.y + SCENE_FOCUS.h) * f.scale;
}

/** The highest text box (with its outer padding) that leaves the focus uncovered. */
export function textBoxBudget(viewW: number, viewH: number): number {
  return viewH - focusBottom(viewW, viewH);
}
