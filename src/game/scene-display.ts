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

  constructor(private readonly deps: SceneDisplayDeps<T>) {}

  want(id: string | undefined, lang: Language): void {
    const list = sceneCandidates(id, lang, this.deps.files);
    const key = list[0]?.file ?? "flat";
    if (key === this.wanted) return;
    this.wanted = key;
    void this.run(list, false);
  }

  /** New game: the default at once, the old picture is gone. */
  reset(): void {
    const list = sceneCandidates(undefined, "en", this.deps.files);
    this.wanted = list[0]?.file ?? "flat";
    void this.run(list, true);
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
      if (mine !== this.token) {
        this.deps.release(art);
        return;
      }
      this.deps.show(art, instant ? 0 : sceneFadeMs(this.deps.reducedMotion()));
      this.deps.onShown(sceneAltKey(c.id));
      return;
    }
    if (mine !== this.token) return;
    this.deps.show(null, instant ? 0 : sceneFadeMs(this.deps.reducedMotion()));
    this.deps.onShown(sceneAltKey("flat"));
  }
}
