import type { Beat } from "./intro-player";

export interface IntroStillsDeps<T> {
  load(beat: Beat): Promise<T>;
  release(art: T): void;
  onReady(beat: Beat): void;
  warn(beat: Beat, error: unknown): void;
}

/**
 * Loads the stills one at a time, in order, the beat on show first and the next one ahead. A
 * load that hangs costs only its own picture: leaving its beat frees the queue. A picture that
 * lands after its beat was left, or after destroy, is released unseen.
 */
export class IntroStills<T> {
  private readonly art = new Map<Beat, T>();
  private readonly wanted = new Set<Beat>();
  /** Beats that were asked for once (loading, loaded or failed): never loaded twice. */
  private readonly asked = new Set<Beat>();
  private readonly left = new Set<Beat>();
  /** The load that is running for a beat (gone once it lands or fails). */
  private readonly pending = new Map<Beat, Promise<T>>();
  /** Beats given to a new owner: this queue never releases their art. */
  private readonly taken = new Set<Beat>();
  private loading: Beat | undefined;
  private destroyed = false;

  constructor(private readonly deps: IntroStillsDeps<T>) {}

  /** Beat n is on: it and the one after it are wanted. */
  enter(beat: Beat): void {
    if (this.destroyed) return;
    for (const b of [beat, beat + 1] as number[]) {
      if (b >= 1 && b <= 5 && !this.left.has(b as Beat)) this.wanted.add(b as Beat);
    }
    this.pump();
  }

  /** Beat n is over: its still is released and a load of it is dropped. */
  leave(beat: Beat): void {
    this.left.add(beat);
    this.wanted.delete(beat);
    const art = this.art.get(beat);
    if (art !== undefined) {
      this.art.delete(beat);
      this.deps.release(art);
    }
    if (this.loading === beat) this.loading = undefined;
    this.pump();
  }

  get(beat: Beat): T | undefined {
    return this.art.get(beat);
  }

  /**
   * Gives the art of a beat, or its running load, to a new owner (#19, D44). The queue then never
   * releases it and never loads that beat again: one owner, one load, one user per file.
   */
  take(beat: Beat): { art: T | undefined; load: Promise<T> | undefined } {
    this.taken.add(beat);
    this.asked.add(beat);
    this.wanted.delete(beat);
    const art = this.art.get(beat);
    this.art.delete(beat);
    return { art, load: this.pending.get(beat) };
  }

  destroy(): void {
    this.destroyed = true;
    this.wanted.clear();
    this.loading = undefined;
    for (const art of this.art.values()) this.deps.release(art);
    this.art.clear();
  }

  private pump(): void {
    if (this.destroyed || this.loading !== undefined) return;
    const next = ([1, 2, 3, 4, 5] as const).find((b) => this.wanted.has(b) && !this.asked.has(b));
    if (next === undefined) return;
    this.asked.add(next);
    this.loading = next;
    let p: Promise<T>;
    try {
      p = this.deps.load(next);
    } catch (e) {
      p = Promise.reject(e instanceof Error ? e : new Error(String(e)));
    }
    this.pending.set(next, p);
    p.then(
      (art) => this.landed(next, art),
      (e: unknown) => {
        this.pending.delete(next);
        this.deps.warn(next, e);
        this.settled(next);
      },
    );
  }

  private landed(beat: Beat, art: T): void {
    this.pending.delete(beat);
    // A taken beat: the new owner got the art through the load itself.
    if (!this.taken.has(beat)) {
      if (this.destroyed || this.left.has(beat)) {
        this.deps.release(art);
      } else {
        this.art.set(beat, art);
        this.deps.onReady(beat);
      }
    }
    this.settled(beat);
  }

  private settled(beat: Beat): void {
    if (this.loading === beat) this.loading = undefined;
    this.pump();
  }
}
