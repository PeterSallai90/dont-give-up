import type { Language, StringKey } from "../i18n";
import type { HopeBand } from "./hope-band";
import { lightForm, type LightForm } from "./world-light";
import { sameResults, type SceneResults } from "./scene-results";
import { DEFAULT_SCENE, sceneAltKey, sceneCandidates, sceneFadeMs } from "./scene-art";
import { variantOf, type SceneVariant } from "./scene-variant";

export interface SceneDisplayDeps<T> {
  files: ReadonlySet<string>;
  /** Without a variant: the file as authored. */
  load(file: string, variant?: SceneVariant): Promise<T>;
  /**
   * null shows the flat colour; the band is that of the world light over the picture (#76). The
   * form is passed only for an inside picture.
   */
  show(art: T | null, fadeMs: number, band?: HopeBand, form?: LightForm): void;
  release(art: T): void;
  onShown(altKey: StringKey): void;
  reducedMotion(): boolean;
}

/** Options of a want (#19): a longer or shorter fade, and a flat colour while the file is late. */
export interface WantOptions {
  readonly fadeMs?: number;
  /** A picture that is not ready is replaced by the flat colour at once; it fades in later. */
  readonly flatIfLate?: boolean;
  /** The hope band of the story (#76); missing: the file as authored and no light. */
  readonly band?: HopeBand | undefined;
  /** The minigame results the picture shows (#89); missing: none. */
  readonly results?: SceneResults | undefined;
}

/** A picture's name in here: the file, and its variant when it has one (#76). */
const keyOf = (file: string, variant: SceneVariant | undefined): string =>
  variant === undefined ? file : file + "#" + variant;

/** One picture that is loaded ahead and kept until it is wanted, released or reset. */
interface Held<T> {
  readonly key: string;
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
  /** The band of the newest want. */
  private band: HopeBand | undefined;
  /** The minigame results of the newest want (#89). */
  private results: SceneResults | undefined;
  private wantedFile: string | undefined;
  /** The picture on screen; a want for it never reloads or releases it. */
  private shown:
    { key: string; file: string; id: string; art: T | null; band?: HopeBand } | undefined;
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
   *
   * A band change (#76 AC 30) or a result change (#89 AC 8, #166 AC 11) first lets go of the previous picture,
   * whatever its file, and the next return to it makes it again.
   */
  want(id: string | undefined, lang: Language, opts?: WantOptions): Promise<void> {
    const list = sceneCandidates(id, lang, this.deps.files);
    const first = list[0];
    const band = opts ? opts.band : this.band;
    const results = opts ? opts.results : this.results;
    const key = first ? keyOf(first.file, variantOf(first.file, band, results)) : "flat";
    const newResult = !sameResults(results, this.results);
    if (key === this.wanted && band === this.band && !newResult) {
      if (opts) this.opts = opts;
      return this.wait();
    }
    const changed = newResult || (this.band !== undefined && band !== this.band);
    this.flush();
    this.wanted = key;
    this.wantedFile = first?.file;
    this.band = band;
    this.results = results;
    this.opts = opts ?? {};
    if (changed) {
      this.drop(this.kept);
      this.kept = undefined;
      // The second user of the picture on screen goes too, if that picture is going out.
      if (key !== this.shown?.key) {
        this.drop(this.extra);
        this.extra = undefined;
      }
    }
    if (key === this.shown?.key) {
      // Back to what is on screen: drop the pending load, keep the picture.
      this.token++;
      this.relight(this.fade(false));
      return Promise.resolve();
    }
    this.settled = false;
    const ready = this.held?.key === key && this.held.art !== undefined;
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
    // A newer want for the same file (another band) is still this scene: wait for it too.
    const own = (): Promise<boolean> =>
      this.wait().then(() =>
        !this.settled && this.wantedFile === first.file ? own() : this.shown?.file === first.file,
      );
    return own();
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
  preload(id: string | undefined, lang: Language, band?: HopeBand): Promise<void> {
    const file = sceneCandidates(id, lang, this.deps.files)[0]?.file;
    if (file === undefined) return Promise.resolve();
    const variant = variantOf(file, band);
    const key = keyOf(file, variant);
    // Not when it is on screen, already held or already wanted (its load is running).
    if (key === this.shown?.key || key === this.wanted || this.held?.key === key)
      return Promise.resolve();
    this.releaseHeld();
    const held: Held<T> = {
      key,
      dropped: false,
      art: undefined,
      promise: this.load(file, variant),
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
    this.band = undefined;
    this.results = undefined;
    this.drop(this.kept);
    this.kept = undefined;
    const list = sceneCandidates(undefined, "en", this.deps.files);
    this.wanted = loadDefault ? (list[0]?.file ?? "flat") : undefined;
    this.wantedFile = loadDefault ? list[0]?.file : undefined;
    if (loadDefault && this.shown?.art != null && this.shown.key === this.wanted) {
      // The default is already on screen: keep it (clearing would unload the file we reload).
      this.deps.onShown(sceneAltKey(list[0]?.id ?? "flat"));
      return;
    }
    this.shown = { key: "flat", file: "flat", id: "flat", art: null };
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
    this.shown = { key: "flat", file: "flat", id: "flat", art: null };
    this.deps.show(null, 0);
  }

  private load(file: string, variant: SceneVariant | undefined): Promise<T> {
    return variant === undefined ? this.deps.load(file) : this.deps.load(file, variant);
  }

  /** The id is that of the picture really shown: it decides the form of the light. */
  private show(art: T | null, fadeMs: number, id: string): void {
    if (this.band === undefined) this.deps.show(art, fadeMs);
    else if (lightForm(id) === "inside") this.deps.show(art, fadeMs, this.band, "inside");
    else this.deps.show(art, fadeMs, this.band);
  }

  /** The same picture with another band: only the light moves. */
  private relight(fadeMs: number): void {
    const s = this.shown;
    if (!s?.art || s.band === this.band) return;
    this.show(s.art, fadeMs, s.id);
    this.note(s.key, s.file, s.id, s.art);
  }

  private note(key: string, file: string, id: string, art: T | null): void {
    const band = this.band === undefined ? {} : { band: this.band };
    this.shown = { key, file, id, art, ...band };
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

  /** The picture: the one held for it, taken over, or a new load. */
  private fetch(file: string, variant: SceneVariant | undefined): Promise<T> {
    const key = keyOf(file, variant);
    const h = this.held;
    if (h?.key === key) {
      this.held = undefined;
      return h.promise;
    }
    const k = this.kept;
    if (k?.key === key) {
      this.kept = undefined;
      return k.promise;
    }
    return this.load(file, variant);
  }

  /** A second user of a picture that is on screen: it is cached, so nothing is decoded. */
  private hold(file: string, variant: SceneVariant | undefined): Held<T> {
    const key = keyOf(file, variant);
    const held: Held<T> = {
      key,
      dropped: false,
      art: undefined,
      promise: this.load(file, variant),
    };
    held.promise.then(
      (art) => {
        if (held.dropped) this.deps.release(art);
        else held.art = art;
      },
      (e: unknown) => console.warn("scene picture failed to load again", key, e),
    );
    return held;
  }

  private drop(h: Held<T> | undefined): void {
    if (!h) return;
    h.dropped = true;
    if (h.art !== undefined) this.deps.release(h.art);
  }

  /** A new picture is on screen: the old one's second user becomes the kept one. */
  private rotate(file: string, variant: SceneVariant | undefined): void {
    const key = keyOf(file, variant);
    const before = this.extra;
    this.extra = undefined;
    if (!this.keep) {
      this.drop(before);
      return;
    }
    this.drop(this.kept);
    this.kept = before !== undefined && before.key !== key ? before : undefined;
    if (before !== undefined && before.key === key) this.drop(before);
    this.extra = this.hold(file, variant);
  }

  private fade(instant: boolean): number {
    if (instant || this.deps.reducedMotion()) return 0;
    return this.opts.fadeMs ?? sceneFadeMs(false);
  }

  private async run(list: { id: string; file: string }[], instant: boolean): Promise<void> {
    const mine = ++this.token;
    for (const c of list) {
      const variant = variantOf(c.file, this.band, this.results);
      let art: T;
      try {
        art = await this.fetch(c.file, variant);
      } catch (e) {
        if (mine !== this.token) return;
        console.warn("scene picture failed to load", c.file, e);
        continue;
      }
      const onScreen = this.shown?.art === art;
      if (mine !== this.token) {
        // Also when this picture is on screen: the load added a user of its own, and the layer
        // keeps the last user of what it shows.
        this.deps.release(art);
        return;
      }
      if (!onScreen) {
        this.show(art, this.fade(instant), c.id);
        this.note(keyOf(c.file, variant), c.file, c.id, art);
        this.rotate(c.file, variant);
      } else {
        // The fallback that is on screen already: give back the user this load added.
        this.relight(this.fade(instant));
        this.deps.release(art);
      }
      this.deps.onShown(sceneAltKey(c.id));
      this.flush();
      return;
    }
    if (mine !== this.token) return;
    this.show(null, this.fade(instant), "flat");
    this.note("flat", "flat", "flat", null);
    this.deps.onShown(sceneAltKey("flat"));
    this.flush();
  }
}
