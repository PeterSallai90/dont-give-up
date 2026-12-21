import type { IntroFrame, Beat } from "./intro-player";
import type { FrameClock, IntroPictures } from "./intro-session";
import { LATE_STILL_MS, MAX_TICK_MS, STILL_LEAVE_MS } from "./intro-timing";
import { guard } from "./picture-guard";

/** off: not at P0-1; open: at P0-1 but no picture (yet, or it failed); shown: picture 5 is up. */
export type OpeningState = "off" | "open" | "shown";

/** What the intro session gives away at its end (D44): picture 5 and the Pixi side. */
export interface StillHandover<T> {
  pictures: Promise<IntroPictures<T>>;
  art: T | undefined;
  /** The load of still 5, if it was ever asked for. */
  load: Promise<T> | undefined;
  /** 1 after a skip; the alpha last drawn after a full play. */
  alpha: number;
}

export interface OpeningStillDeps<T> {
  /** Called by restore() only. */
  pictures(): Promise<IntroPictures<T>>;
  clock: FrameClock;
  motion(): boolean;
  /** Once per change; "off" when the leaving starts. */
  onChange(state: OpeningState): void;
  /**
   * Called once, when picture 5 is gone for good: art released, pictures ended (or they never
   * came). Whichever way it went out (leave, destroy, a late or missing Pixi). The figures wait
   * for it (#108). A throw is caught.
   */
  onGone?(): void;
}

const FIVE: Beat = 5;
const REST = { beat: FIVE, t: Infinity } as const;

/**
 * The owner of picture 5 (the family over cart_camp) from the end of the intro until choice P0-1
 * is answered (D44, #19). One object per game. It owns the art and the pictures it was handed, and
 * lets go of both exactly once: on leave() after a fade, or at once on destroy(). Every picture
 * call goes through the guard; nothing here throws.
 */
export class OpeningStill<T> {
  private phase: "idle" | "waiting" | "in" | "on" | "out" | "gone" = "idle";
  private pictures: Promise<IntroPictures<T>> | undefined;
  private pics: IntroPictures<T> | undefined;
  private art: T | undefined;
  private alpha = 0;
  private fade: { from: number; to: number; total: number; elapsed: number } | undefined;
  private running = false;
  private ended = false;
  private emitted: OpeningState | undefined;
  private told = false;

  constructor(private readonly deps: OpeningStillDeps<T>) {}

  /** The intro ended (played or skipped): this object owns picture 5 and the pictures now. */
  take(h: StillHandover<T>): void {
    if (this.phase === "gone") {
      // A hand-over after destroy (a late next() of a dropped game): let go of it unseen.
      this.discard(h, h.pictures !== this.pictures);
      return;
    }
    if (this.phase !== "idle") {
      // An extra hand-over (after restore() or a second take()): release it, keep the current one.
      this.discard(h, h.pictures !== this.pictures);
      return;
    }
    this.phase = "waiting";
    this.adopt(h.pictures);
    this.emit("open");
    if (h.art !== undefined) {
      this.land(h.art, h.alpha);
    } else if (h.load !== undefined) {
      h.load.then(
        (art) => this.land(art, 0),
        (e: unknown) => console.warn("intro still 5 failed to load", e),
      );
    } else {
      this.whenPics((p) => this.fetch(p, { fadeMs: 0, flatIfLate: true }));
    }
  }

  /** A game restored at P0-1: no intro, so this object asks for everything itself. */
  restore(): void {
    if (this.phase !== "idle") return;
    this.phase = "waiting";
    try {
      this.adopt(this.deps.pictures());
    } catch (e) {
      console.warn("the pictures for the opening still are not available", e);
    }
    this.emit("open");
    this.whenPics((p) => this.fetch(p, undefined));
  }

  /** P0-1 is answered: the picture fades out and lets go; without a picture it is gone at once. */
  leave(): void {
    if (this.phase === "idle" || this.phase === "gone" || this.phase === "out") return;
    const drawn = this.phase === "in" || this.phase === "on";
    this.emit("off");
    if (!drawn) {
      this.retire();
      return;
    }
    this.phase = "out";
    if (!this.deps.motion() || this.alpha <= 0) {
      this.retire();
      return;
    }
    this.startFade(0, STILL_LEAVE_MS);
  }

  /** The game is dropped: gone at once, from any state, with no onChange. */
  destroy(): void {
    if (this.phase === "gone") return;
    this.retire();
  }

  private emit(state: OpeningState): void {
    if (this.emitted === state) return;
    this.emitted = state;
    try {
      this.deps.onChange(state);
    } catch (e) {
      console.warn("the opening still could not tell the screen", e);
    }
  }

  private adopt(pictures: Promise<IntroPictures<T>>): void {
    this.pictures = pictures;
    pictures.then(
      (p) => {
        this.pics = p;
      },
      (e: unknown) => console.warn("intro pictures are not available", e),
    );
  }

  /** Runs fn with the pictures, now or when they come; never if they never come. */
  private whenPics(fn: (p: IntroPictures<T>) => void): void {
    if (this.pics) {
      fn(this.pics);
      return;
    }
    this.pictures?.then(
      (p) => {
        this.pics = p;
        if (this.phase !== "gone") fn(p);
      },
      () => undefined,
    );
  }

  /** cart_camp first, then one decode of still 5 when that has settled. */
  private fetch(
    p: IntroPictures<T>,
    opts: { fadeMs: number; flatIfLate: boolean } | undefined,
  ): void {
    this.drawRest(p, undefined, 0);
    const done = guard("backdrop", () => p.backdrop("cart_camp", opts));
    void done.then(() => {
      if (this.phase === "gone") return;
      let load: Promise<T>;
      try {
        load = p.loadStill(FIVE);
      } catch (e) {
        console.warn("intro still 5 failed to load", e);
        return;
      }
      load.then(
        (art) => this.land(art, 0),
        (e: unknown) => console.warn("intro still 5 failed to load", e),
      );
    });
  }

  /** The art is there: show it, as a cut, a fade in, or the rest of a fade that was running. */
  private land(art: T, alpha: number): void {
    if (this.phase === "gone" || this.art !== undefined) {
      this.release(art);
      return;
    }
    this.art = art;
    this.whenPics((p) => this.show(p, alpha));
  }

  private show(p: IntroPictures<T>, alpha: number): void {
    if (this.phase !== "waiting") return;
    const motion = this.deps.motion();
    this.phase = "in";
    this.emit("shown");
    if (!motion || alpha >= 1) {
      this.alpha = 1;
      this.phase = "on";
      this.drawRest(p, this.art, 1);
      return;
    }
    this.alpha = alpha;
    this.drawRest(p, this.art, alpha);
    this.startFade(1, LATE_STILL_MS * (1 - alpha));
  }

  private startFade(to: number, total: number): void {
    this.fade = { from: this.alpha, to, total: Math.max(1, total), elapsed: 0 };
    if (this.running) return;
    this.running = true;
    try {
      this.deps.clock.start((dt) => this.tick(dt));
    } catch (e) {
      console.warn("the opening still clock failed to start", e);
      this.running = false;
      this.finishFade();
    }
  }

  private tick(dtMs: number): void {
    const f = this.fade;
    const p = this.pics;
    if (!f || !p || this.phase === "gone") return;
    f.elapsed += Math.max(0, Math.min(dtMs, MAX_TICK_MS));
    const k = Math.min(1, f.elapsed / f.total);
    this.alpha = f.from + (f.to - f.from) * k;
    if (k < 1) {
      this.drawRest(p, this.art, this.alpha);
      return;
    }
    this.finishFade();
  }

  private finishFade(): void {
    this.fade = undefined;
    this.stopClock();
    if (this.phase === "out") {
      this.retire();
      return;
    }
    this.alpha = 1;
    this.phase = "on";
    if (this.pics) this.drawRest(this.pics, this.art, 1);
  }

  private stopClock(): void {
    if (!this.running) return;
    this.running = false;
    try {
      this.deps.clock.stop();
    } catch (e) {
      console.warn("the opening still clock failed to stop", e);
    }
  }

  /** Gone for good: clock stopped, art released, pictures ended, in that order, each once. */
  private retire(): void {
    this.phase = "gone";
    this.fade = undefined;
    this.stopClock();
    const art = this.art;
    this.art = undefined;
    const letGo = (p: IntroPictures<T>): void => {
      if (art !== undefined) void guard("releaseStill", () => p.releaseStill(art));
      this.endPictures(p);
      this.tellGone();
    };
    if (this.pics) letGo(this.pics);
    else if (this.pictures) this.pictures.then(letGo, () => this.tellGone());
    else this.tellGone();
  }

  /** Picture 5 is gone for good, told once. */
  private tellGone(): void {
    if (this.told) return;
    this.told = true;
    try {
      this.deps.onGone?.();
    } catch (e) {
      console.warn("the opening still could not tell that it is gone", e);
    }
  }

  /** Like whenPics, but also after the phase is gone (the pictures may come late). */
  private whenGone(fn: (p: IntroPictures<T>) => void): void {
    if (this.pics) fn(this.pics);
    else
      this.pictures?.then(
        (p) => fn(p),
        () => undefined,
      );
  }

  private endPictures(p: IntroPictures<T>): void {
    if (this.ended) return;
    this.ended = true;
    void guard("end", () => p.end());
  }

  private release(art: T): void {
    this.whenGone((p) => void guard("releaseStill", () => p.releaseStill(art)));
  }

  /** A hand-over after destroy: the art goes, the pictures end, nothing is drawn. */
  private discard(h: StillHandover<T>, ownEnd: boolean): void {
    const give = (art: T): void =>
      void h.pictures.then(
        (p) => void guard("releaseStill", () => p.releaseStill(art)),
        () => undefined,
      );
    if (h.art !== undefined && h.art !== this.art) give(h.art);
    h.load?.then(give, () => undefined);
    if (ownEnd) {
      h.pictures.then(
        (p) => void guard("end", () => p.end()),
        () => undefined,
      );
    }
  }

  /** The resting frame: picture 5 at this alpha, or none. */
  private drawRest(p: IntroPictures<T>, art: T | undefined, alpha: number): void {
    const frame: IntroFrame = {
      beat: FIVE,
      stills: art !== undefined && alpha > 0 ? [{ beat: FIVE, alpha }] : [],
      white: 0,
      motion: { from: REST, to: REST, mix: 0 },
    };
    void guard("draw", () => p.draw(frame, (b) => (b === FIVE ? art : undefined)));
  }
}
