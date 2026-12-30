// What the fire round shows when (#21 AC 10, 21, 22, 25, 26). Pure: no DOM, no Pixi, no timer.
import type { Band } from "../../story/bands";
import { FIRE_FLAME_DRAWN_AT, FIRE_FLAME_Y } from "./art-values";
import type { FireRound } from "./round";
import { FIRE_VALUES } from "./values";

/**
 * One group of the drawing (or Mira). x and y are offsets in board units from where it is drawn;
 * scaleX and scaleY are about its own anchor, for a flame its foot.
 */
export interface LayerState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly opacity: number;
  readonly visible: boolean;
}

type FlameId = keyof typeof FIRE_FLAME_DRAWN_AT;

/** A weaker flame is drawn at this strength, so its glow always shows above the wood. */
const GLOW_STRENGTH = 12;
/** The size of the breath puff at her mouth while she draws breath. */
const DRAWING_SCALE = 0.45;
/** Ticks the draught sign takes to come in from the door. */
const DRAUGHT_IN_TICKS = 15;
const SMOKE = ["smoke_1", "smoke_2", "smoke_3"] as const;

/** The height on the board of a flame strength. */
export function flameY(strength: number): number {
  return FIRE_FLAME_Y.at0 - ((FIRE_FLAME_Y.at0 - FIRE_FLAME_Y.at100) * strength) / 100;
}

function shown(id: string, change: Partial<LayerState> = {}): LayerState {
  return { id, x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true, ...change };
}

const room = (): LayerState[] => [shown("wall_left"), shown("wall_right"), shown("stove")];

/** The picture of a round that runs. With motion off nothing changes with time alone. */
export function firePicture(round: FireRound, motion: boolean): readonly LayerState[] {
  const { flame, blow } = round;
  const { lo, hi } = FIRE_VALUES[round.mode];
  const { strength, tick } = flame;
  const breath = blow.breath;
  const id: FlameId = strength < lo ? "flame_low" : strength <= hi ? "flame_right" : "flame_high";
  // Rubber hose: it flickers, and it is thinner while she blows. Its tip does not move by this.
  const squash = motion ? 0.04 * Math.sin(tick * 0.45) - (breath === "blow" ? 0.07 : 0) : 0;

  const layers = room();
  layers.push(
    shown(id, {
      scaleX: 1 + squash,
      scaleY: Math.max(strength, GLOW_STRENGTH) / FIRE_FLAME_DRAWN_AT[id],
    }),
    shown(flame.caught === 2 ? "wood_good" : flame.caught === 1 ? "wood_fair" : "wood_dry"),
    // A mark is drawn at height 0.
    shown("mark_low", { y: flameY(lo) }),
    shown("mark_high", { y: flameY(hi) }),
  );
  if (strength > hi) {
    SMOKE.forEach((smoke, i) => {
      layers.push(
        shown(
          smoke,
          motion ? { x: 6 * Math.sin(tick / 19 + i * 2), y: 8 * Math.sin(tick / 13 + i * 2) } : {},
        ),
      );
    });
  }
  layers.push(shown("mira"));
  if (flame.draught) {
    const coming = 1 - Math.min(1, flame.draught.shown / DRAUGHT_IN_TICKS);
    layers.push(shown("draught", motion ? { x: 80 * coming } : {}));
  }
  if (breath === "draw") {
    layers.push(shown("breath_blow", { scaleX: DRAWING_SCALE, scaleY: DRAWING_SCALE }));
  } else if (breath === "blow") {
    layers.push(shown("breath_blow", motion ? { x: -6 * (1 + Math.sin(tick * 0.3)) } : {}));
  } else if (breath === "catch") {
    layers.push(shown("breath_catch"));
  }
  return layers;
}

/** The picture that stays with the result. */
export function finalPicture(band: Band): readonly LayerState[] {
  const layers = [...room(), shown(`final_${band}`), shown("mira")];
  if (band === "poor") layers.push(shown("soot_face"));
  return layers;
}
