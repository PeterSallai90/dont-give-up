import type { KeyValueStorage } from "../platform/storage";

/** The device preferences (#100, ADR 0008): display tastes, never story state, never in the save. */
export interface Preferences {
  /** Extra effects such as the falling snow of the intro. */
  effects: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = { effects: true };

/** A read that has not settled after this long counts as failed: defaults apply this session. */
export const PREFS_READ_CAP_MS = 1000;

export interface ParsedPreferences {
  prefs: Preferences;
  /** Fields this build does not know: ignored on read, written back unchanged. */
  extra: Record<string, unknown>;
}

/** Each field is read on its own: a missing or wrongly typed field gets its own default. */
export function parsePreferences(raw: string | null): ParsedPreferences {
  const prefs: Preferences = { ...DEFAULT_PREFERENCES };
  const extra: Record<string, unknown> = {};
  let data: unknown;
  try {
    data = raw === null || raw === "" ? undefined : JSON.parse(raw);
  } catch {
    data = undefined;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { prefs, extra };
  for (const [key, value] of Object.entries(data)) {
    if (key === "effects") {
      if (typeof value === "boolean") prefs.effects = value;
    } else extra[key] = value;
  }
  return { prefs, extra };
}

export interface PreferenceStoreDeps {
  storage: KeyValueStorage;
  key: string;
}

/**
 * The preference record (ADR 0008). It uses the raw storage, never the per-game StorageGate: a
 * preference outlives games. load() and the setters never reject; a failed read means defaults,
 * a failed write is silent and the value holds for the session.
 */
export class PreferenceStore {
  private prefs: Preferences = { ...DEFAULT_PREFERENCES };
  private extra: Record<string, unknown> = {};
  private writes: Promise<void> = Promise.resolve();

  constructor(private readonly deps: PreferenceStoreDeps) {}

  get effects(): boolean {
    return this.prefs.effects;
  }

  /** Reads the record once. A late answer after PREFS_READ_CAP_MS is dropped. */
  async load(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = (async (): Promise<{ raw: string | null } | undefined> => {
      try {
        return { raw: await this.deps.storage.get(this.deps.key) };
      } catch {
        return undefined;
      }
    })();
    const cap = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), PREFS_READ_CAP_MS);
    });
    const got = await Promise.race([read, cap]);
    clearTimeout(timer);
    if (!got) return;
    const parsed = parsePreferences(got.raw);
    this.prefs = parsed.prefs;
    this.extra = parsed.extra;
  }

  /** Memory first, then the whole record is written; writes run one at a time. */
  setEffects(on: boolean): Promise<void> {
    this.prefs.effects = on;
    this.writes = this.writes.then(async () => {
      try {
        const record = { ...this.extra, ...this.prefs };
        await this.deps.storage.set(this.deps.key, JSON.stringify(record));
      } catch {
        /* silent: the value holds for this session */
      }
    });
    return this.writes;
  }
}
