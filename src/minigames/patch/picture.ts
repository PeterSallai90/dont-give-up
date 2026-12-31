// What the patch round shows when (#165 AC 7, 11, 13 and 14). Pure: no DOM, no Pixi, no timer.
// Mira stands in every picture of the round; while it runs she is added by view.ts.
import type { Band } from "../../story/bands";
import type { LayerState } from "../round/board-view";
import { PATCH_HAMMER_MIRRORED_FROM, PATCH_SPOTS } from "./art-values";
import type { PatchRound } from "./round";
import { PATCH_VALUES, type Material } from "./values";

export type { LayerState };

/** The half-lifted shape at the start and the end of the billow, in ticks: the fall is seen coming. */
const HALF_TICKS = 12;
/** How long the hammer and the hit sign of a strike stay, in ticks (0.3 s). */
const STRIKE_TICKS = 18;
/** The hit sign grows to its size in these ticks. */
const POP_TICKS = 4;
const POP_FROM = 0.7;

function shown(id: string, change: Partial<LayerState> = {}): LayerState {
  return { id, x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true, ...change };
}

/** A group drawn round 0 0, moved to a spot. */
function onSpot(id: string, spot: number, change: Partial<LayerState> = {}): LayerState {
  const at = PATCH_SPOTS[spot];
  return shown(id, { x: at?.x ?? 0, y: at?.y ?? 0, ...change });
}

function hammer(id: string, spot: number): LayerState {
  return onSpot(id, spot, { scaleX: spot >= PATCH_HAMMER_MIRRORED_FROM ? -1 : 1 });
}

const wall = (): LayerState[] => [
  shown("wall_left"),
  shown("wall_right"),
  shown("wall_top"),
  shown("wall"),
];

function shape(round: PatchRound): "flat" | "half" | "billow" {
  // Before the start the material hangs still against the wall.
  if (round.tick === 0 || round.flat) return "flat";
  const { cycleTicks, flatTicks } = PATCH_VALUES[round.mode][round.material];
  const { phase } = round;
  return phase < HALF_TICKS || phase >= cycleTicks - flatTicks - HALF_TICKS ? "half" : "billow";
}

/** The picture of a round that runs. With motion off only the shapes change with time. */
export function patchPicture(round: PatchRound, motion: boolean): readonly LayerState[] {
  const { tick, lit, nails, strike, material } = round;
  const struck = strike && strike.ago < STRIKE_TICKS ? strike : undefined;
  const cloth = shape(round);

  const layers = [...wall(), shown("strips")];
  // The wind swirls behind the lifted cloth.
  if (motion && cloth === "billow") {
    layers.push(shown("gust", { x: 10 * Math.sin(tick / 7), y: 5 * Math.sin(tick / 5) }));
  }
  layers.push(shown(`${material}_${cloth}`), shown("spots"));
  nails.forEach((nail, i) => {
    if (i !== struck?.nail) layers.push(onSpot(`nail_${nail}_${i}`, i));
  });
  if (lit !== undefined) {
    layers.push(onSpot(round.flat ? "mark_flat" : "mark_lit", lit));
    // There is one hammer: it is raised again when the last strike is over.
    if (!struck) layers.push(hammer("hammer_up", lit));
  }
  if (struck) {
    const kind = struck.clean ? "clean" : "bent";
    const pop = motion ? Math.min(1, POP_FROM + ((1 - POP_FROM) * struck.ago) / POP_TICKS) : 1;
    layers.push(
      onSpot(`hit_${kind}`, struck.nail, { scaleX: pop, scaleY: pop }),
      hammer("hammer_down", struck.nail),
      onSpot(`struck_${kind}`, struck.nail),
    );
  }
  return layers;
}

/** The picture that stays with the result. */
export function finalPicture(band: Band, material: Material): readonly LayerState[] {
  return [...wall(), shown(`${material}_final_${band}`), shown("mira")];
}
