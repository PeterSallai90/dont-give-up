import type { Language, StringKey } from "../i18n";
import { DEFAULT_SCENE, sceneAltKey, sceneCandidates, sceneFadeMs } from "./scene-art";

export interface SceneDisplayDeps<T> {
  files: ReadonlySet<string>;
  load(file: string): Promise<T>;
  /** null shows the flat colour. */
  show(art: T | null, fadeMs: number): void;
  release(art: T): void;
  onShown(altKey: StringKey): void;
  reducedMotion(): boolean;
}

/** Options of a want (#19): a longer or shorter fade, and a flat colour while the file is late. */
export interface WantOptions {
  readonly fadeMs?: number;
  /** A picture that is not ready is replaced by the flat colour at once; it fades in later. */
  readonly flatIfLate?: boolean;
}

/** One picture that is loaded ahead and kept until it is wanted, released or reset. */
interface Held<T> {
  readonly file: string;
  readonly promise: Promise<T>;
  art: T | undefined;
  /** Dropped while it loaded: it is released when it lands. */
  dropped: boolean;
}

/**
 * Decides which picture is on screen. Never blocks: the latest want wins, an older load that
 * finishes late is released unseen. A failed file falls back to the default, then to the flat
 * colour.
 */
export class SceneDisplay<T> {
  private token = 0;
  private wanted: string | undefined;
  /** The file and picture on screen; a want for it never reloads or releases it. */
  private shown: { key: string; art: T | null } | undefined;
  private opts: WantOptions = {};
  private held: Held<T> | undefined;
  /** keepPrevious: a second user of the picture on screen, and of the one before it (#107 AC 9). */
  private keep = false;
  private extra: Held<T> | undefined;
  private kept: Held<T> | undefined;
  private waiters: (() => void)[] = [];
  /** True when the current want is shown, failed or replaced. */
  private settled = true;

  constructor(private readonly deps: SceneDisplayDeps<T>) {}

  /**
   * Resolves when this want is shown, failed or replaced; never rejects. A want for the picture
   * already wanted keeps its load and takes the newer options, if it has any.
   */
  want(id: string | undefined, lang: Language, opts?: WantOptions): Promise<void> {
    const list = sceneCandidates(id, lang, this.deps.files);
    const key = list[0]?.file ?? "flat";
    if (key === this.wanted) {
      if (opts) this.opts = opts;
      return this.wait();
    }
    this.flush();
    this.wanted = key;
    this.opts = opts ?? {};
    if (key === this.shown?.key) {
      // Back to what is on screen: drop the pending load, keep the picture.
      this.token++;
      return Promise.resolve();
    }
    this.settled = false;
    const ready = this.held?.file === list[0]?.file && this.held?.art !== undefined;
    if (this.opts.flatIfLate && !ready) this.showFlat();
    const p = this.wait();
    void this.run(list, false);
    return p;
  }

  /**
   * Resolves, when this want is shown, failed or replaced, with whether the picture of the scene
   * itself is the one on screen (#107): the figures of a scene are true only over their own
   * picture, not over the default or the flat colour. Call it right after want. Never rejects.
   */
  showsOwn(id: string | undefined, lang: Language): Promise<boolean> {
    const first = sceneCandidates(id, lang, this.deps.files)[0];
    if (id === undefined || id === DEFAULT_SCENE || first?.id !== id) return Promise.resolve(false);
    return this.wait().then(() => this.shown?.key === first.file);
  }

  /**
   * On: the picture on screen and the one before it keep a second user, so a return to the
   * previous picture decodes nothing again (#107 AC 9). Off, and reset, let them go.
   */
  keepPrevious(on: boolean): void {
    if (on === this.keep) return;
    this.keep = on;
    if (on) return;
    this.drop(this.kept);
    this.kept = undefined;
  }

  /**
   * Loads a picture ahead and holds it (one at a time) until it is wanted, released or reset. A
   * want for it takes it over without a second load. Never rejects.
   */
  preload(id: string | undefined, lang: Language): Promise<void> {
    const file = sceneCandidates(id, lang, this.deps.files)[0]?.file;
    // Not when it is on screen, already held or already wanted (its load is running).
    if (
      file === undefined ||
      file === this.shown?.key ||
      file === this.wanted ||
      this.held?.file === file
    )
      return Promise.resolve();
    this.releaseHeld();
    const held: Held<T> = {
      file,
      dropped: false,
      art: undefined,
      promise: this.deps.load(file),
    };
    this.held = held;
    return held.promise.then(
      (art) => {
        if (held.dropped) this.deps.release(art);
        else held.art = art;
      },
      (e: unknown) => {
        console.warn("scene picture failed to preload", file, e);
        if (this.held === held) this.held = undefined;
      },
    );
  }

  /** Releases a picture that was loaded ahead and never wanted. */
  releaseHeld(): void {
    const h = this.held;
    this.held = undefined;
    if (!h) return;
    h.dropped = true;
    if (h.art !== undefined) this.deps.release(h.art);
  }

  /**
   * New game: the old picture is gone at once (flat colour), then the default loads. With
   * loadDefault false (the intro asks for its own backdrop) the default is not loaded; the next
   * want shows its picture.
   */
  reset(loadDefault = true): void {
    this.token++;
    this.releaseHeld();
    this.flush();
    this.opts = {};
    this.drop(this.kept);
    this.kept = undefined;
    const list = sceneCandidates(undefined, "en", this.deps.files);
    this.wanted = loadDefault ? (list[0]?.file ?? "flat") : undefined;
    if (loadDefault && this.shown?.art != null && this.shown.key === this.wanted) {
      // The default is already on screen: keep it (clearing would unload the file we reload).
      this.deps.onShown(sceneAltKey(list[0]?.id ?? "flat"));
      return;
    }
    this.shown = { key: "flat", art: null };
    this.deps.show(null, 0);
    // After the show: the layer ignores a release of the texture it still shows.
    this.drop(this.extra);
    this.extra = undefined;
    this.deps.onShown(sceneAltKey("flat"));
    if (!loadDefault) return;
    // Deferred one microtask so a want() in the same tick cancels the default load (token changes).
    const t = this.token;
    queueMicrotask(() => {
      if (t === this.token) void this.run(list, true);
    });
  }

  private showFlat(): void {
    this.shown = { key: "flat", art: null };
    this.deps.show(null, 0);
  }

  private wait(): Promise<void> {
    if (this.settled) return Promise.resolve();
    return new Promise<void>((resolve) => this.waiters.push(resolve));
  }

  private flush(): void {
    this.settled = true;
    const w = this.waiters;
    this.waiters = [];
    for (const resolve of w) resolve();
  }

  /** The file: the picture held for it, taken over, or a new load. */
  private fetch(file: string): Promise<T> {
    const h = this.held;
    if (h?.file === file) {
      this.held = undefined;
      return h.promise;
    }
    const k = this.kept;
    if (k?.file === file) {
      this.kept = undefined;
      return k.promise;
    }
    return this.deps.load(file);
  }

  /** A second user of a file that is on screen: the file is cached, so nothing is decoded. */
  private hold(file: string): Held<T> {
    const held: Held<T> = { file, dropped: false, art: undefined, promise: this.deps.load(file) };
    held.promise.then(
      (art) => {
        if (held.dropped) this.deps.release(art);
        else held.art = art;
      },
      (e: unknown) => console.warn("scene picture failed to load again", file, e),
    );
    return held;
  }

  private drop(h: Held<T> | undefined): void {
    if (!h) return;
    h.dropped = true;
    if (h.art !== undefined) this.deps.release(h.art);
  }

  /** A new picture is on screen: the old one's second user becomes the kept one. */
  private rotate(file: string): void {
    const before = this.extra;
    this.extra = undefined;
    if (!this.keep) {
      this.drop(before);
      return;
    }
    this.drop(this.kept);
    this.kept = before !== undefined && before.file !== file ? before : undefined;
    if (before !== undefined && before.file === file) this.drop(before);
    this.extra = this.hold(file);
  }

  private fade(instant: boolean): number {
    if (instant || this.deps.reducedMotion()) return 0;
    return this.opts.fadeMs ?? sceneFadeMs(false);
  }

  private async run(list: { id: string; file: string }[], instant: boolean): Promise<void> {
    const mine = ++this.token;
    for (const c of list) {
      let art: T;
      try {
        art = await this.fetch(c.file);
      } catch (e) {
        if (mine !== this.token) return;
        console.warn("scene picture failed to load", c.file, e);
        continue;
      }
      const onScreen = this.shown?.art === art;
      if (mine !== this.token) {
        if (!onScreen) this.deps.release(art);
        return;
      }
      if (!onScreen) {
        this.deps.show(art, this.fade(instant));
        this.shown = { key: c.file, art };
        this.rotate(c.file);
      }
      this.deps.onShown(sceneAltKey(c.id));
      this.flush();
      return;
    }
    if (mine !== this.token) return;
    this.deps.show(null, this.fade(instant));
    this.shown = { key: "flat", art: null };
    this.deps.onShown(sceneAltKey("flat"));
    this.flush();
  }
}
