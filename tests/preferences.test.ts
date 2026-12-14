import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveStore } from "../src/game/save-store";
import { mod } from "./helpers/intro-api";
import { StubStorage } from "./helpers/storage-stubs";

// Issue #100 AC 2 (and AC 7 for the read at intro start): the device preference record.
// Plan, section 1A: parsePreferences(raw), PreferenceStore({ storage, key }) with load() that never
// rejects, effects, setEffects(on) that never rejects; DEFAULT_PREFERENCES, PREFS_READ_CAP_MS.
interface Store {
  load(): Promise<void>;
  readonly effects: boolean;
  setEffects(on: boolean): Promise<void>;
}
interface Api {
  DEFAULT_PREFERENCES: { effects: boolean };
  PREFS_READ_CAP_MS: number;
  parsePreferences(raw: string | null): {
    prefs: { effects: boolean };
    extra: Record<string, unknown>;
  };
  PreferenceStore: new (deps: { storage: StubStorage; key: string }) => Store;
}
const load = (): Promise<Api> =>
  mod<Api>("src/game/preferences.ts", [
    "DEFAULT_PREFERENCES",
    "PREFS_READ_CAP_MS",
    "parsePreferences",
    "PreferenceStore",
  ]);
const KEY = "dontgiveup.prefs.1:/dont-give-up/";

async function make(raw?: string): Promise<{ api: Api; storage: StubStorage; store: Store }> {
  const api = await load();
  const storage = new StubStorage();
  if (raw !== undefined) await storage.inner.set(KEY, raw);
  storage.calls.length = 0;
  return { api, storage, store: new api.PreferenceStore({ storage, key: KEY }) };
}
const record = async (s: StubStorage): Promise<Record<string, unknown>> =>
  JSON.parse((await s.inner.get(KEY)) ?? "null") as Record<string, unknown>;

describe("AC 2: the default and parsing", () => {
  it("the default is On", async () => {
    const { DEFAULT_PREFERENCES } = await load();
    expect(DEFAULT_PREFERENCES).toEqual({ effects: true });
  });

  it("nothing stored: the default, no extra fields", async () => {
    const { parsePreferences } = await load();
    expect(parsePreferences(null)).toEqual({ prefs: { effects: true }, extra: {} });
  });

  it.each([
    ['{"effects":true}', true],
    ['{"effects":false}', false],
  ])("a valid record %s is read", async (raw, want) => {
    const { parsePreferences } = await load();
    expect(parsePreferences(raw).prefs.effects).toBe(want);
  });

  it.each(["", "not json", "{", "[]", "null", "42", '"yes"', "true", "{}"])(
    "unreadable or empty record %j means the default",
    async (raw) => {
      const { parsePreferences } = await load();
      expect(parsePreferences(raw).prefs).toEqual({ effects: true });
    },
  );

  it.each(['{"effects":"no"}', '{"effects":0}', '{"effects":null}', '{"effects":[false]}'])(
    "a field of the wrong type (%s) falls back for that field only",
    async (raw) => {
      const { parsePreferences } = await load();
      expect(parsePreferences(raw).prefs.effects).toBe(true);
    },
  );

  it("unknown fields are kept apart, ignored on read, and survive a bad known field", async () => {
    const { parsePreferences } = await load();
    const a = parsePreferences('{"effects":false,"later":{"a":1},"n":2}');
    expect(a.prefs).toEqual({ effects: false });
    expect(a.extra).toEqual({ later: { a: 1 }, n: 2 });
    const b = parsePreferences('{"effects":"bad","later":3}');
    expect(b.prefs.effects).toBe(true);
    expect(b.extra).toEqual({ later: 3 });
  });
});

describe("AC 2: the store reads once, never rejects, and the default holds on any failure", () => {
  afterEach(() => vi.useRealTimers());

  it("nothing stored: On, and load touches only the preference key", async () => {
    const { store, storage } = await make();
    await store.load();
    expect(store.effects).toBe(true);
    expect(storage.calls).toEqual([`get:${KEY}`]);
  });

  it("a stored Off is read", async () => {
    const { store } = await make('{"effects":false}');
    await store.load();
    expect(store.effects).toBe(false);
  });

  it("garbage in storage: the default, no throw", async () => {
    const { store } = await make("}{ garbage");
    await expect(store.load()).resolves.toBeUndefined();
    expect(store.effects).toBe(true);
  });

  it("a rejecting read: the default, load resolves", async () => {
    const { store, storage } = await make('{"effects":false}');
    storage.failOn.add("get");
    await expect(store.load()).resolves.toBeUndefined();
    expect(store.effects).toBe(true);
  });

  it("a late read (inside the cap) is waited for and used", async () => {
    vi.useFakeTimers();
    const { api, store, storage } = await make('{"effects":false}');
    storage.holdOn.add("get");
    let settled = false;
    void store.load().then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(api.PREFS_READ_CAP_MS / 2);
    expect(settled).toBe(false);
    storage.release();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    expect(store.effects).toBe(false);
  });

  it("no answer within the cap: load settles with the default, and a later answer is dropped", async () => {
    vi.useFakeTimers();
    const { api, store, storage } = await make('{"effects":false}');
    storage.holdOn.add("get");
    let settled = false;
    void store.load().then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(api.PREFS_READ_CAP_MS + 1);
    expect(settled).toBe(true);
    expect(store.effects).toBe(true);
    storage.release();
    await vi.advanceTimersByTimeAsync(10);
    expect(store.effects).toBe(true);
  });

  it("the cap is short enough not to hold the intro back (at most 1 s)", async () => {
    const { PREFS_READ_CAP_MS } = await load();
    expect(PREFS_READ_CAP_MS).toBeGreaterThan(0);
    expect(PREFS_READ_CAP_MS).toBeLessThanOrEqual(1000);
  });
});

describe("AC 2: writing the preference", () => {
  it("memory first: the new value is there before the write settles, then the record is written", async () => {
    const { store, storage } = await make();
    await store.load();
    storage.holdOn.add("set");
    const done = store.setEffects(false);
    expect(store.effects).toBe(false);
    storage.holdOn.delete("set");
    storage.release();
    await done;
    expect(await record(storage)).toEqual({ effects: false });
  });

  it("unknown fields are written back unchanged", async () => {
    const { store, storage } = await make('{"effects":true,"later":{"a":1}}');
    await store.load();
    await store.setEffects(false);
    expect(await record(storage)).toEqual({ effects: false, later: { a: 1 } });
  });

  it("unwritable storage: the value holds for the session, nothing throws or rejects", async () => {
    const { store, storage } = await make();
    await store.load();
    storage.failOn.add("set");
    await expect(store.setEffects(false)).resolves.toBeUndefined();
    expect(store.effects).toBe(false);
    await expect(store.setEffects(true)).resolves.toBeUndefined();
    expect(store.effects).toBe(true);
  });

  it("writes run one at a time and the last one wins", async () => {
    const { store, storage } = await make();
    await store.load();
    storage.calls.length = 0;
    storage.holdOn.add("set");
    const a = store.setEffects(false);
    const b = store.setEffects(true);
    await vi.waitFor(() =>
      expect(storage.calls.filter((c) => c.startsWith("set:"))).toHaveLength(1),
    );
    storage.release();
    await vi.waitFor(() =>
      expect(storage.calls.filter((c) => c.startsWith("set:"))).toHaveLength(2),
    );
    storage.holdOn.delete("set");
    storage.release();
    await Promise.all([a, b]);
    expect(store.effects).toBe(true);
    expect(await record(storage)).toEqual({ effects: true });
  });

  it("the preference survives New game and save deletion: clearing the save removes only the save key", async () => {
    const { store, storage } = await make();
    await store.load();
    await store.setEffects(false);
    const save = new SaveStore({
      storage,
      key: "dontgiveup.save.1:/dont-give-up/",
      buildIds: { en: "x", hu: "y" },
    });
    await save.clear();
    expect(await record(storage)).toEqual({ effects: false });
    const again = new (await load()).PreferenceStore({ storage, key: KEY });
    await again.load();
    expect(again.effects).toBe(false);
  });

  it("the record is never in the save and never in ink: the save key is not touched by a write", async () => {
    const { store, storage } = await make();
    await store.load();
    storage.calls.length = 0;
    await store.setEffects(false);
    expect(storage.calls.every((c) => c.endsWith(KEY))).toBe(true);
    expect(storage.calls.some((c) => c.startsWith("remove:"))).toBe(false);
  });
});
