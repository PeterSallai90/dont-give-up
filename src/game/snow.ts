import type { IntroFrame } from "./intro-player";
import { MAX_TICK_MS } from "./intro-timing";
import {
  SNOW_ALPHA_MAX,
  SNOW_ALPHA_MIN,
  SNOW_BEAT5_MAX,
  SNOW_DRIFT_MAX_PX_S,
  SNOW_FALL_MAX_PX_S,
  SNOW_FALL_MIN_PX_S,
  SNOW_MAX_FLAKES,
  SNOW_MAX_SIZE_PX,
  SNOW_MIN_SIZE_PX,
  SNOW_OUT_MS,
  SNOW_SPAWN_PER_S,
} from "./snow-values";

/** One flake in CSS px of the screen (y down). */
export interface Flake {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

/** What the intro needs to show the snow; the Pixi side implements it (src/render/snow-layer.ts). */
export interface SnowView {
  set(flakes: readonly Flake[], alpha: number): void;
  /** Draws the layer if only the snow changed since the last draw. */
  render(): void;
  /** Final: no sprite, texture or container is left. */
  end(): void;
  /** The screen in CSS px; without it the model uses a phone-sized default. */
  size?(): { width: number; height: number };
}

/** A surplus flake (the limit dropped) fades out over this long instead of vanishing at once. */
const LEAVE_MS = 300;

interface Live extends Flake {
  vx: number;
  vy: number;
  base: number;
  /** 1 while it stays; counts down to 0 once the limit asked it to go. */
  fade: number;
  leaving: boolean;
}

/**
 * The falling snow of the intro (#100): a pure model, no Pixi, no timer. It starts empty, new
 * flakes enter above the top edge, and they never outnumber the limit it is stepped with.
 */
export class SnowField {
  private live: Live[] = [];
  private owed = 0;
  private elapsedOut = 0;
  private w = Infinity;
  private h = Infinity;

  constructor(private readonly deps: { rand: () => number }) {}

  get flakes(): readonly Flake[] {
    return this.live;
  }

  /** The whole field's opacity: 1, then down to 0 over SNOW_OUT_MS once fadeOut runs. */
  get alpha(): number {
    return Math.max(0, 1 - this.elapsedOut / SNOW_OUT_MS);
  }

  get over(): boolean {
    return this.elapsedOut >= SNOW_OUT_MS;
  }

  step(dtMs: number, w: number, h: number, limit: number): void {
    const dt = Math.max(0, Math.min(dtMs, MAX_TICK_MS)) / 1000;
    this.w = w;
    this.h = h;
    this.move(dt);
    this.mark(limit);
    this.spawn(dt, limit);
  }

  /** The field keeps falling without new flakes while its opacity goes down. */
  fadeOut(dtMs: number): void {
    const dt = Math.max(0, Math.min(dtMs, MAX_TICK_MS));
    this.elapsedOut += dt;
    this.move(dt / 1000);
  }

  private move(dt: number): void {
    const next: Live[] = [];
    for (const f of this.live) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const span = this.w + 2 * f.size;
      if ((f.x < -f.size || f.x > this.w + f.size) && Number.isFinite(span)) {
        f.x = ((((f.x + f.size) % span) + span) % span) - f.size;
      }
      if (f.leaving) {
        f.fade -= (dt * 1000) / LEAVE_MS;
        if (f.fade <= 0) continue;
      }
      if (f.y > this.h + f.size) continue;
      f.alpha = f.base * f.fade;
      next.push(f);
    }
    this.live = next;
  }

  /** Flakes above the limit start to fade, the lowest on the screen first. */
  private mark(limit: number): void {
    const active = this.live.filter((f) => !f.leaving);
    const excess = active.length - limit;
    if (excess <= 0) return;
    active.sort((a, b) => b.y - a.y);
    for (const f of active.slice(0, excess)) f.leaving = true;
  }

  private spawn(dt: number, limit: number): void {
    this.owed += SNOW_SPAWN_PER_S * dt;
    while (this.owed >= 1) {
      this.owed -= 1;
      const active = this.live.filter((f) => !f.leaving).length;
      if (active >= limit || this.live.length >= SNOW_MAX_FLAKES) {
        this.owed = Math.min(this.owed, 1);
        break;
      }
      this.live.push(this.make());
    }
  }

  private make(): Live {
    const r = this.deps.rand;
    const near = r();
    const size = SNOW_MIN_SIZE_PX + near * (SNOW_MAX_SIZE_PX - SNOW_MIN_SIZE_PX);
    // A bigger flake is nearer, so it falls a little faster.
    const speed = 0.7 * near + 0.3 * r();
    const base = SNOW_ALPHA_MIN + r() * (SNOW_ALPHA_MAX - SNOW_ALPHA_MIN);
    return {
      x: r() * (Number.isFinite(this.w) ? this.w : 0),
      y: -size,
      size,
      alpha: base,
      base,
      fade: 1,
      leaving: false,
      vx: (r() * 2 - 1) * SNOW_DRIFT_MAX_PX_S,
      vy: SNOW_FALL_MIN_PX_S + speed * (SNOW_FALL_MAX_PX_S - SNOW_FALL_MIN_PX_S),
    };
  }
}

/**
 * How many flakes may be alive in this frame: the full limit in beats 1 to 4, the sparser beat 5
 * limit in beat 5, and an easing between them over the 4 to 5 dissolve.
 */
export function snowLimit(frame: IntroFrame): number {
  if (frame.beat !== 5) return SNOW_MAX_FLAKES;
  if (frame.motion.from.beat !== 4) return SNOW_BEAT5_MAX;
  const mix = Math.min(1, Math.max(0, frame.motion.mix));
  return Math.round(SNOW_MAX_FLAKES + (SNOW_BEAT5_MAX - SNOW_MAX_FLAKES) * mix);
}
