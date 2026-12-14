# 0008 Device preferences: one record beside the save

- Status: Accepted (pull request for #100)

## Context

#100 adds the first player preference, "Extra effects" (On / Off, default On), which turns the
falling snow of the intro on and off and gates any later similar effect. The BA decisions on #100
make it a device preference: never an ink variable (CLAUDE.md: ink holds only state the story
reads), never inside the save, kept through "New game" and save deletion, one record under one key
so a later preference joins it, unknown fields ignored, a bad field falling back on its own, and a
read that has settled before the intro starts. ADR 0002 defines one key per base path for the save
only. Once players hold a value under a key, renaming the key or changing the record shape needs a
migration, so the contract is recorded here. No row of docs/decisions.md changes.

## Decision

1. Key: `dontgiveup.prefs.1:<basePath>`, with `<basePath>` as in ADR 0002 section 4
   (`new URL("./", location.href).pathname`). develop and every pull request preview share one
   origin, so a preview must not change the value a player sees on develop. The `1` is the version
   of the key scheme. The function lives in src/platform/prefs-key.ts, beside save-key.ts.
2. Value: a JSON object, one field per preference. Version 1 has one field, `effects`
   (boolean, default `true`). There is no version field: each field is read on its own.
3. Reading (src/game/preferences.ts, pure, tested in Node): a missing key, a value that does not
   parse, a value that is not a plain object, or a read that rejects gives every default. A field
   that is missing or has the wrong type gives that field's default; the other fields keep their
   stored value. Unknown fields are ignored. The read runs once, when the app starts, beside the
   save boot; it is never repeated during a session. A read that has not settled after
   `PREFS_READ_CAP_MS` (1000 ms) counts as failed: defaults apply for the session and the late
   answer is dropped.
4. Writing: every change writes the whole record. Unknown fields from the last successful read are
   written back unchanged, so an older build never wipes a newer build's preference. Writes run one
   at a time, the last change wins. A failed write is silent: the in-memory value applies for the
   session and nothing is shown.
5. Storage: the same `KeyValueStorage` adapter as the save (ADR 0002 section 6), so the Capacitor
   adapter covers it later. Preferences never go through the per-game `StorageGate`
   (src/game/storage-gate.ts): that gate is revoked on "New game", and a preference outlives games.
   `SaveStore.clear()` removes only the save key.
6. The game reads preferences from the store, never from ink, and never writes them into the save
   header or the ink state. A preference never changes story text, choices, variables or minigame
   results.
7. A new preference is a new field with its own default and its own per-field fallback, added
   through its own issue; it needs no new key and no ADR unless it changes points 1 to 5.

## Consequences

- An old save needs no change (#51): the save format and its key are untouched.
- Clearing site data resets the preferences with the save; that is the browser's rule, not ours.
- A preference set in one preview is not seen by another preview or by develop; testers set it per
  preview.
- The measuring tools (tools/art) seed the record before load to measure with a preference Off; no
  test hook exists in player code.

## Alternatives considered

- One key per preference: simpler for one value, but every later preference adds a key, and #100
  asks for one record.
- A key without the base path: one value for develop and every preview on the shared origin, so a
  tester switching effects Off in a preview would change develop for the owner.
- Storing the switch in the save header or an ink variable: deleted on "New game", and ink would hold
  state the story never reads.
