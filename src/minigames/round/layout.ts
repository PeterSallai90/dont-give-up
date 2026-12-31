// Where the parts of a round stand (#21). Pure arithmetic; round.css lays out the same numbers.

export interface Size {
  readonly w: number;
  readonly h: number;
}

/** A text row at 16 px text. */
const ROW = 22;
const PADDING = 4;
const GAP = 4;
const BUTTON_COLUMN = 112;
const BUTTON_ROW = 44;
/** A host this low has the button beside the picture. */
const BESIDE_MAX_HEIGHT = 260;

export function roundSide(host: Size): "beside" | "under" {
  return host.h <= BESIDE_MAX_HEIGHT ? "beside" : "under";
}

export function pictureSize(host: Size, textRows: number): { w: number; h: number } {
  const beside = roundSide(host) === "beside";
  const w = host.w - 2 * PADDING - (beside ? BUTTON_COLUMN + GAP : 0);
  const h = host.h - 2 * PADDING - textRows * ROW - GAP - (beside ? 0 : BUTTON_ROW + GAP);
  return { w, h };
}

/**
 * The board in the picture: as large as the safe box allows, the safe box in the middle from
 * side to side, and the foot of the board at the foot of the picture where that keeps the safe box
 * inside.
 * The drawing goes on beyond the board where the picture is wider or higher than it.
 */
export function placeBoard(
  picture: Size,
  board: Size,
  safe: { x: number; y: number; w: number; h: number },
): { scale: number; x: number; y: number } {
  const scale = Math.min(picture.w / safe.w, picture.h / safe.h);
  const x = (picture.w - safe.w * scale) / 2 - safe.x * scale;
  const y = Math.max(-safe.y * scale, picture.h - board.h * scale);
  return { scale, x, y };
}
