import type { Language, StringKey } from "../i18n";
import { sceneAltKey, sceneCandidates, sceneFadeMs } from "./scene-art";

export interface SceneDisplayDeps<T> {
  files: ReadonlySet<string>;
  load(file: string): Promise<T>;
  /** null shows the flat colour. */
  show(art: T | null, fadeMs: number): void;
  release(art: T): void;
  onShown(altKey: StringKey): void;
  reducedMotion(): boolean;
}

/**
 * Decides which picture is on screen. Never blocks: the latest want wins, an older load that
 * finishes late is released unseen. A failed file falls back to the default, then to the flat colour.
 */
export class SceneDisplay<T> {
  private token = 0;
  private wanted: string | undefined;
  /** The file and picture on screen; a want for it never reloads or releases it. */
  private shown: { key: string; art: T | null } | undefined;

  constructor(private readonly deps: SceneDisplayDeps<T>) {}

  want(id: string | undefined, lang: Language): void {
    const list = sceneCandidates(id, lang, this.deps.files);
    const key = list[0]?.file ?? "flat";
    if (key === this.wanted) return;
    this.wanted = key;
    if (key === this.shown?.key) {
      // Back to what is on screen: drop the pending load, keep the picture.
      this.token++;
      return;
    }
    void this.run(list, false);
  }

  /** New game: the old picture is gone at once (flat colour), then the default loads. */
  reset(): void {
    this.token++;
    const list = sceneCandidates(undefined, "en", this.deps.files);
    this.wanted = list[0]?.file ?? "flat";
    if (this.shown?.art != null && this.shown.key === this.wanted) {
      // The default is already on screen: keep it (clearing would unload the file we reload at once).
      this.deps.onShown(sceneAltKey(list[0]?.id ?? "flat"));
      return;
    }
    this.shown = { key: "flat", art: null };
    this.deps.show(null, 0);
    this.deps.onShown(sceneAltKey("flat"));
    // Deferred one microtask so a want() in the same tick cancels the default load (token changes).
    const t = this.token;
    queueMicrotask(() => {
      if (t === this.token) void this.run(list, true);
    });
  }

  private async run(list: { id: string; file: string }[], instant: boolean): Promise<void> {
    const mine = ++this.token;
    for (const c of list) {
      let art: T;
      try {
        art = await this.deps.load(c.file);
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
        this.deps.show(art, instant ? 0 : sceneFadeMs(this.deps.reducedMotion()));
        this.shown = { key: c.file, art };
      }
      this.deps.onShown(sceneAltKey(c.id));
      return;
    }
    if (mine !== this.token) return;
    this.deps.show(null, instant ? 0 : sceneFadeMs(this.deps.reducedMotion()));
    this.shown = { key: "flat", art: null };
    this.deps.onShown(sceneAltKey("flat"));
  }
}
