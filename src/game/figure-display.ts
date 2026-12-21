import type { ShownCast } from "./cast-look";
import type { CastId } from "./cast-tag";
import { figurePlan, type FigureSpec } from "./figure-plan";
import type { FrameClock } from "./intro-session";

/** The fade of a group of figures that join, leave or come back after a round. */
export const FIGURE_FADE_MS = 300;

/** One figure as the layer draws it: the loaded art, what it is, and its alpha. */
export interface DrawnFigure<T> {
  art: T;
  spec: FigureSpec;
  alpha: number;
}

export interface FigureDisplayDeps<T> {
  /** The character files there are (src/render/figure-files.ts). */
  files: ReadonlySet<CastId>;
  load(spec: FigureSpec): Promise<T>;
  /** The art has left for good: its sprite goes, then its texture. */
  release(art: T): void;
  /** Shows exactly these figures, in paint order. */
  draw(figures: readonly DrawnFigure<T>[]): void;
  clock: FrameClock;
  /** Resolves in a later task, so one figure is made per task. */
  nextTask(): Promise<void>;
  reducedMotion(): boolean;
  /** The figures that stay or join, when that list changes; empty when none (#108, the label). */
  onShown?(specs: readonly FigureSpec[]): void;
}

interface Staged<T> {
  scene: string | undefined;
  plan: FigureSpec[];
  staged: Map<string, { art: T; spec: FigureSpec }>;
  cut: boolean;
}

interface Entry<T> {
  key: string;
  art: T;
  spec: FigureSpec;
  alpha: number;
  from: number;
  /** 1 for a figure that stays or joins, 0 for one that leaves. */
  to: number;
}

const specKey = (s: FigureSpec): string =>
  `${s.file}|${s.look}|${s.place.x},${s.place.y},${s.place.scale},${s.place.flip ? 1 : 0}`;

/**
 * Decides which figures are on screen (#107, docs/adr/0009-cast-figures.md). No Pixi: it loads
 * through deps, fades on the frame clock and tells the layer exactly what to draw. Never blocks
 * the story: the latest want wins, a figure that lands late is released unseen.
 */
export class FigureDisplay<T> {
  private token = 0;
  private wantKey: string | undefined;
  /** Paint order; the figures on their way out come first, behind the others. */
  private entries: Entry<T>[] = [];
  private covered = false;
  private fade: { elapsed: number } | undefined;
  private clockOn = false;
  /** The scene the entries belong to. */
  private shownScene: string | undefined;
  /** The hand-over from picture 5 (#108): figures load but do not show until released. */
  private held = false;
  /** Loaded and waiting for the release. */
  private waiting: Staged<T> | undefined;
  /** The files last reported to onShown, as one string. */
  private reported = "";

  constructor(private readonly deps: FigureDisplayDeps<T>) {}

  /**
   * The cast of a scene. The figures wait for ownBackdrop (false: the scene has no picture of its
   * own, so no figure); the old ones stay until then. The same plan again does nothing.
   */
  want(
    scene: string | undefined,
    shown: ShownCast | undefined,
    ownBackdrop: Promise<boolean>,
    cut = false,
  ): void {
    const plan = figurePlan(scene, shown, this.deps.files);
    const key = `${scene ?? ""}#${plan.map(specKey).join(";")}`;
    if (key === this.wantKey) return;
    this.wantKey = key;
    this.dropWaiting();
    void this.run(++this.token, scene, shown, ownBackdrop, cut);
  }

  /**
   * The hand-over from picture 5 (#108). While held, figures load as usual but do not show; the
   * release brings them in with the normal fade (a cut with reduced motion). A newer want drops
   * the ones that wait, and reset() ends the hold.
   */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    const w = this.waiting;
    if (on || !w) return;
    this.waiting = undefined;
    this.commit(w.scene, w.plan, w.staged, w.cut);
  }

  /** A round is on screen: draw nothing, keep the textures; off fades the held cast in. */
  cover(on: boolean): void {
    if (on === this.covered) return;
    this.covered = on;
    if (!on) {
      this.begin();
      this.report();
      return;
    }
    this.stopClock();
    const gone = this.entries.filter((e) => e.to === 0);
    this.entries = this.entries.filter((e) => e.to !== 0);
    for (const e of this.entries) Object.assign(e, { alpha: 0, from: 0, to: 1 });
    if (gone.length > 0 || this.entries.length > 0) this.deps.draw([]);
    for (const g of gone) this.deps.release(g.art);
    this.report();
  }

  /** New game: everything goes at once; loads that land later are released unseen. */
  reset(): void {
    this.token++;
    this.wantKey = undefined;
    this.shownScene = undefined;
    this.held = false;
    this.dropWaiting();
    this.stopClock();
    const all = this.entries;
    this.entries = [];
    if (all.length > 0) this.deps.draw([]);
    for (const e of all) this.deps.release(e.art);
    this.report();
  }

  /** The figures that wait for the release go, unseen. */
  private dropWaiting(): void {
    const w = this.waiting;
    this.waiting = undefined;
    if (w) for (const s of w.staged.values()) this.deps.release(s.art);
  }

  /** Tells onShown which files stay or join; only when the list changed. */
  private report(): void {
    const specs = this.covered ? [] : this.entries.filter((e) => e.to === 1).map((e) => e.spec);
    const key = specs.map((s) => s.file).join(",");
    if (key === this.reported) return;
    this.reported = key;
    try {
      this.deps.onShown?.(specs);
    } catch (e) {
      console.warn("the figure list could not be reported", e);
    }
  }

  private has(spec: FigureSpec): boolean {
    const key = specKey(spec);
    return this.entries.some((e) => e.key === key);
  }

  private async run(
    mine: number,
    scene: string | undefined,
    shown: ShownCast | undefined,
    own: Promise<boolean>,
    cut: boolean,
  ): Promise<void> {
    let ok: boolean;
    try {
      ok = await own;
    } catch {
      ok = false;
    }
    if (mine !== this.token) return;
    if (ok && scene !== this.shownScene) this.sendAway(scene, shown, cut);
    const staged = new Map<string, { art: T; spec: FigureSpec }>();
    const failed = new Set<CastId>();
    const dropStaged = (): void => {
      for (const s of staged.values()) this.deps.release(s.art);
      staged.clear();
    };
    let plan: FigureSpec[] = [];
    let first = true;
    while (ok) {
      const files = new Set([...this.deps.files].filter((f) => !failed.has(f)));
      plan = figurePlan(scene, shown, files);
      const next = plan.find((s) => !this.has(s) && !staged.has(specKey(s)));
      if (!next) break;
      if (!first) {
        await this.deps.nextTask();
        if (mine !== this.token) return dropStaged();
      }
      first = false;
      let art: T;
      try {
        art = await this.deps.load(next);
      } catch (e) {
        if (mine !== this.token) return dropStaged();
        console.warn("figure failed to load", next.file, e);
        failed.add(next.file);
        continue;
      }
      if (mine !== this.token) {
        this.deps.release(art);
        return dropStaged();
      }
      staged.set(specKey(next), { art, spec: next });
    }
    const done = ok ? plan : [];
    if (this.held && ok) {
      this.waiting = { scene, plan: done, staged, cut };
      return;
    }
    this.commit(scene, done, staged, cut);
  }

  /** The new picture shows: the old scene's figures start to leave, loaded or not. */
  private sendAway(scene: string | undefined, shown: ShownCast | undefined, cut: boolean): void {
    const keep = new Set(figurePlan(scene, shown, this.deps.files).map(specKey));
    for (const e of this.entries) {
      e.from = e.alpha; // the shared fade restarts, so every entry starts from where it shows now
      if (e.to === 0 || keep.has(e.key)) continue;
      e.to = 0;
    }
    if (this.entries.some((e) => e.to === 0)) this.begin(cut); // restart the shared fade for all
    this.report();
  }

  /** Every figure of the plan has settled: join the new ones, send the others away. */
  private commit(
    scene: string | undefined,
    plan: FigureSpec[],
    staged: Map<string, { art: T; spec: FigureSpec }>,
    cut: boolean,
  ): void {
    const old = new Map(this.entries.map((e) => [e.key, e]));
    const kept: Entry<T>[] = [];
    for (const spec of plan) {
      const key = specKey(spec);
      const e = old.get(key);
      if (e) {
        old.delete(key);
        Object.assign(e, { from: e.alpha, to: 1 });
        kept.push(e);
        continue;
      }
      const s = staged.get(key);
      if (!s) continue;
      staged.delete(key);
      kept.push({ key, art: s.art, spec, alpha: 0, from: 0, to: 1 });
    }
    for (const s of staged.values()) this.deps.release(s.art);
    const leaving = [...old.values()];
    for (const e of leaving) Object.assign(e, { from: e.alpha, to: 0 });
    this.entries = [...leaving, ...kept];
    this.shownScene = scene;
    this.begin(cut);
    this.report();
  }

  /** Starts the fade to the targets, or cuts when motion is reduced or there is nothing to fade. */
  private begin(cut = false): void {
    if (this.covered) {
      // Nothing shows during a round; the leaving figures are gone, the others wait at alpha 0.
      const gone = this.entries.filter((e) => e.to === 0);
      this.entries = this.entries.filter((e) => e.to !== 0);
      for (const e of this.entries) Object.assign(e, { alpha: 0, from: 0, to: 1 });
      for (const g of gone) this.deps.release(g.art);
      return;
    }
    const moving = this.entries.some((e) => e.alpha !== e.to);
    if (moving && !cut && !this.deps.reducedMotion()) {
      this.fade = { elapsed: 0 };
      if (!this.clockOn) {
        this.clockOn = true;
        this.deps.clock.start(this.tick);
      }
      return;
    }
    if (!moving && this.entries.every((e) => e.to === 1)) {
      this.stopClock();
      return;
    }
    this.finish();
  }

  private readonly tick = (dtMs: number): void => {
    const fade = this.fade;
    if (!fade) return;
    fade.elapsed += dtMs;
    const p = Math.min(1, fade.elapsed / FIGURE_FADE_MS);
    if (p >= 1) {
      this.finish();
      return;
    }
    for (const e of this.entries) e.alpha = e.from + (e.to - e.from) * p;
    this.draw();
  };

  /** The fade is over (or cut): the leaving figures go, the others are at alpha 1. */
  private finish(): void {
    this.stopClock();
    const gone = this.entries.filter((e) => e.to === 0);
    this.entries = this.entries.filter((e) => e.to !== 0);
    for (const e of this.entries) Object.assign(e, { alpha: 1, from: 1 });
    this.draw();
    for (const g of gone) this.deps.release(g.art);
  }

  private draw(): void {
    this.deps.draw(this.entries.map((e) => ({ art: e.art, spec: e.spec, alpha: e.alpha })));
  }

  private stopClock(): void {
    this.fade = undefined;
    if (!this.clockOn) return;
    this.clockOn = false;
    this.deps.clock.stop();
  }
}
