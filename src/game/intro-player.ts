import { WHITE } from "./intro-motion-values";
import { INTRO_GUARD_MS, LATE_STILL_MS, MAX_TICK_MS, TRANSITION_MS } from "./intro-timing";

export type Beat = 1 | 2 | 3 | 4 | 5;
const BEATS: readonly Beat[] = [1, 2, 3, 4, 5];

/** The move of one beat at one moment: t is the beat clock in ms, Infinity is at rest. */
export interface MotionRef {
  readonly beat: Beat;
  readonly t: number;
}

export interface IntroState {
  /** In a transition: the beat being entered. */
  readonly beat: Beat;
  readonly phase: "beat" | "transition" | "out" | "done";
  /** The text in the live region. */
  readonly line: string;
  /** False while a transition hides the old line (opacity only, the text stays). */
  readonly lineVisible: boolean;
  readonly paused: boolean;
  /** False with reduced motion: no timer, so no Pause button. */
  readonly canPause: boolean;
  /** The still of this beat is ready (drives the alt text). */
  readonly stillShown: boolean;
}

/** What the pictures look like now; the stage only draws it. */
export interface IntroFrame {
  readonly beat: Beat;
  /** Only stills that can be seen (alpha above 0), at most two. */
  readonly stills: readonly { beat: Beat; alpha: number }[];
  /** 0 to 1: the cut to white of beat 2. */
  readonly white: number;
  readonly motion: { from: MotionRef; to: MotionRef; mix: number };
}

export interface IntroPlayerDeps {
  lines: readonly string[];
  readingMs: readonly number[];
  /** False with reduced motion: no timer, no motion, no white, every transition 0 ms. */
  motion: boolean;
  startPaused: boolean;
  now(): number;
  onChange(state: IntroState): void;
  onEnd(how: "played" | "skipped"): void;
}

interface StillSlot {
  ready: boolean;
  /** Elapsed ms of a late fade; undefined: ready before its transition, it follows the transition. */
  late: number | undefined;
}

interface Move {
  from: Beat | undefined;
  elapsed: number;
  total: number;
  /** The clock of a move starts with its first frame: the first tick only arms it. */
  armed: boolean;
  /** The beat clock of the beat that is left, and how visible its still was. */
  leftClock: number;
  leftAlpha: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * The intro as a state machine (#19): five beats, a reading time per beat, transitions, the
 * input guard, Pause, interruptions and Skip. No DOM, no Pixi and no timer: it is fed tick(dtMs)
 * and an injected now(). The pictures read frame; they never decide anything.
 */
export class IntroPlayer {
  private phase: IntroState["phase"] = "beat";
  private beat: Beat = 1;
  private line: string;
  private lineVisible = true;
  private paused = false;
  private beatClock = 0;
  private readLeft: number;
  private visibleAt = 0;
  private move: Move | undefined;
  private destroyed = false;
  private started = false;
  private readonly slots: Record<Beat, StillSlot> = {
    1: { ready: false, late: undefined },
    2: { ready: false, late: undefined },
    3: { ready: false, late: undefined },
    4: { ready: false, late: undefined },
    5: { ready: false, late: undefined },
  };
  private emitted = "";

  constructor(private readonly deps: IntroPlayerDeps) {
    this.line = deps.lines[0] ?? "";
    this.readLeft = deps.readingMs[0] ?? 0;
  }

  get state(): IntroState {
    return {
      beat: this.beat,
      phase: this.phase,
      line: this.line,
      lineVisible: this.lineVisible,
      paused: this.paused,
      canPause: this.deps.motion,
      stillShown: this.phase !== "done" && this.slots[this.beat].ready,
    };
  }

  get frame(): IntroFrame {
    const rest = (b: Beat): MotionRef => ({ beat: b, t: Infinity });
    if (this.phase === "done") {
      return {
        beat: this.beat,
        stills: [],
        white: 0,
        motion: { from: rest(5), to: rest(5), mix: 0 },
      };
    }
    const own: MotionRef = {
      beat: this.beat,
      t: this.deps.motion ? this.beatClock : Infinity,
    };
    const stills: { beat: Beat; alpha: number }[] = [];
    let white = 0;
    let motion: IntroFrame["motion"] = { from: own, to: own, mix: 0 };
    const mv = this.move;
    if (this.phase === "transition" && mv?.from !== undefined) {
      const p = clamp01(mv.elapsed / mv.total);
      const swap = this.beat === 3;
      const cross = swap ? (mv.elapsed >= WHITE.inMs + WHITE.holdMs / 2 ? 1 : 0) : p;
      const inAlpha = this.slotAlpha(this.beat);
      const into = this.slots[this.beat].late === undefined ? inAlpha * cross : inAlpha;
      stills.push({ beat: mv.from, alpha: mv.leftAlpha * (1 - cross) });
      stills.push({ beat: this.beat, alpha: into });
      if (swap) white = this.whiteAt(mv.elapsed);
      motion = {
        from: { beat: mv.from, t: mv.leftClock },
        to: { beat: this.beat, t: 0 },
        mix: cross,
      };
    } else if (this.phase === "out" && mv) {
      const p = clamp01(mv.elapsed / mv.total);
      stills.push({ beat: this.beat, alpha: this.slotAlpha(this.beat) * (1 - p) });
    } else {
      stills.push({ beat: this.beat, alpha: this.slotAlpha(this.beat) });
    }
    return {
      beat: this.beat,
      stills: stills.filter((s) => s.alpha > 0),
      white,
      motion,
    };
  }

  /** True while the clock has something to do: time, a transition or a late fade. */
  get needsFrames(): boolean {
    if (this.destroyed || this.phase === "done") return false;
    if (this.phase !== "beat") return true;
    if (this.deps.motion && !this.paused) return true;
    return BEATS.some((b) => {
      const l = this.slots[b].late;
      return l !== undefined && l < LATE_STILL_MS;
    });
  }

  start(): void {
    if (this.started || this.destroyed) return;
    this.started = true;
    this.paused = this.deps.startPaused && this.deps.motion;
    this.visibleAt = this.deps.now();
    this.emit();
  }

  tick(dtMs: number): void {
    if (this.destroyed || this.phase === "done") return;
    const dt = Math.max(0, Math.min(dtMs, MAX_TICK_MS));
    for (const b of BEATS) {
      const s = this.slots[b];
      if (s.late !== undefined && s.late < LATE_STILL_MS)
        s.late = Math.min(LATE_STILL_MS, s.late + dt);
    }
    if (this.phase === "beat") {
      if (this.deps.motion && !this.paused) {
        this.beatClock += dt;
        this.readLeft -= dt;
        if (this.readLeft <= 0) {
          this.leave();
          return;
        }
      }
    } else if (this.move) {
      if (!this.move.armed) {
        this.move.armed = true;
        return;
      }
      this.move.elapsed += dt;
      if (this.move.elapsed >= this.move.total) {
        if (this.phase === "out") this.finish("played");
        else this.arrive();
        return;
      }
    }
    this.emit();
  }

  /** A tap, click or key. Ignored on a held key, in a transition and inside the guard. */
  advance(repeat = false): void {
    if (this.destroyed || repeat || this.phase !== "beat") return;
    if (this.deps.now() - this.visibleAt < INTRO_GUARD_MS) return;
    this.leave();
  }

  togglePause(): void {
    if (this.destroyed || this.phase === "done" || !this.deps.motion) return;
    this.paused = !this.paused;
    this.emit();
  }

  skip(): void {
    if (this.destroyed || this.phase === "done") return;
    this.finish("skipped");
  }

  /** The tab is hidden or the settings panel opened: pause at the same frame, nothing is missed. */
  interrupt(): void {
    if (this.destroyed || this.phase === "done" || !this.deps.motion) return;
    for (const b of BEATS) if (this.slots[b].late !== undefined) this.slots[b].late = LATE_STILL_MS;
    this.paused = true;
    if (this.phase === "out") {
      this.finish("played");
      return;
    }
    if (this.phase === "transition") {
      this.arrive();
      return;
    }
    this.emit();
  }

  /** A still file is ready. Only the beat on show, or one still to come, can use it. */
  stillReady(beat: Beat): void {
    if (this.destroyed || this.phase === "done") return;
    const slot = this.slots[beat];
    if (slot.ready || beat < this.beat) return;
    slot.ready = true;
    if (beat === this.beat) slot.late = this.deps.motion ? 0 : LATE_STILL_MS;
    this.emit();
  }

  destroy(): void {
    this.destroyed = true;
  }

  private slotAlpha(beat: Beat): number {
    const s = this.slots[beat];
    if (!s.ready) return 0;
    return s.late === undefined ? 1 : clamp01(s.late / LATE_STILL_MS);
  }

  private whiteAt(t: number): number {
    const { inMs, holdMs, outMs } = WHITE;
    if (t < inMs) return clamp01(t / inMs);
    if (t < inMs + holdMs) return 1;
    return clamp01(1 - (t - inMs - holdMs) / outMs);
  }

  private transitionMs(to: Beat): number {
    return TRANSITION_MS[`to${to}` as "to2" | "to3" | "to4" | "to5"];
  }

  /** Leaves the beat on show: the next beat, or the end after the last. */
  private leave(): void {
    const from = this.beat;
    const leftAlpha = this.slotAlpha(from);
    const leftClock = this.beatClock;
    if (from === 5) {
      if (!this.deps.motion) {
        this.finish("played");
        return;
      }
      this.phase = "out";
      this.move = {
        from: undefined,
        elapsed: 0,
        total: TRANSITION_MS.out,
        armed: false,
        leftClock,
        leftAlpha,
      };
      this.emit();
      return;
    }
    const to = (from + 1) as Beat;
    this.beat = to;
    this.move = {
      from,
      elapsed: 0,
      total: this.transitionMs(to),
      armed: false,
      leftClock,
      leftAlpha,
    };
    if (!this.deps.motion) {
      this.arrive();
      return;
    }
    this.phase = "transition";
    this.lineVisible = false;
    this.emit();
  }

  /** The new beat is on: its line shows, its clocks start from 0. */
  private arrive(): void {
    this.move = undefined;
    this.phase = "beat";
    this.line = this.deps.lines[this.beat - 1] ?? "";
    this.lineVisible = true;
    this.beatClock = 0;
    this.readLeft = this.deps.readingMs[this.beat - 1] ?? 0;
    this.visibleAt = this.deps.now();
    for (const b of BEATS) if (b < this.beat) this.slots[b].ready = false;
    this.emit();
  }

  private finish(how: "played" | "skipped"): void {
    this.phase = "done";
    this.move = undefined;
    this.lineVisible = true;
    this.emit();
    this.deps.onEnd(how);
  }

  /** Tells the view about a changed state, once per change. */
  private emit(): void {
    if (this.destroyed) return;
    const s = this.state;
    const key = JSON.stringify(s);
    if (key === this.emitted) return;
    this.emitted = key;
    this.deps.onChange(s);
  }
}
