# 0002 Save format, storage key and storage interface

- Status: Accepted (pull request for #16)
- Amended: sections 7 and 8 for the choice save and the post-pick save (pull request for #35)
- Amended: sections 1, 2, 5, 7 and 8 for the figures in the header (pull request for #108)

## Context

D24 says that leaving the app mid-minigame resumes at the trigger point. The story bible
("Minigame and choice contract", "Leaving during a minigame") places that point at the
`# minigame: <id>` tag, after the lead-in lines. The runner from #15 stops there and returns the
ink state JSON as `StoryStep.checkpoint`; `restore(checkpoint, pending)` puts a runner back into
the trigger-pending state. #16 turns that into a stored save, and #35 (autosave at every choice)
reuses the same format.

Constraints:

- CLAUDE.md: state the story reads lives in ink variables; TypeScript keeps no second copy.
- Tags are not part of the ink state (`currentTags` is transient), so the pending minigame id and
  the current `# scene:` id cannot be read back from a loaded ink state.
- `game_mode` (D21) is stored with the save and stays outside ink (bible, "Game modes").
- The develop site and every pull request preview share one origin
  (`petersallai90.github.io`), so they share one `localStorage`.
- Every story edit recompiles the ink; an ink state from another compile can load into the wrong
  place or throw later.
- Capacitor storage (Preferences) is asynchronous; `localStorage` is synchronous and can throw
  (quota, private mode, blocked storage).
- inkjs keeps a pending variable and visit-count patch while a look-ahead snapshot is open
  (`Story.StateSnapshot`, used by `ContinueSingleStep`); `StoryState.ToJson()` writes only the
  committed values, so a write made while the patch is open can be missing from the JSON (#16
  AC 17).

## Decision

### 1. One document per save

A save is one JSON document with a header and the ink state:

```json
{
  "header": {
    "version": 1,
    "storyBuildId": "3f9a0c1d2b4e5f60",
    "language": "en",
    "timestamp": "2026-11-27T15:00:00.000Z",
    "game_mode": "normal",
    "scene": "cabin",
    "figures": { "cast": ["mira", "lili", "dani"], "look": "worn" },
    "pending": "fire"
  },
  "ink": "<the ink state JSON, as the string StoryState.ToJson() returns>"
}
```

| Field          | Type and rule                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`      | Integer. The only supported value is `1`. Any other value is unsupported.                                                                                |
| `storyBuildId` | String. Build id of the compiled story of `language` (section 5).                                                                                        |
| `language`     | A supported language code (`en`, `hu`). The ink state belongs to that language's story.                                                                  |
| `timestamp`    | ISO 8601 UTC string of the write. Information only; no logic reads it in M1.                                                                             |
| `game_mode`    | `easy` or `normal`. The single store of the mode (section 3).                                                                                            |
| `scene`        | Optional string. The id of the last `# scene:` tag the game showed. Unknown ids are no error.                                                            |
| `figures`      | Optional object: `cast`, the entry ids of the last `# cast:` tag in effect, and `look`, one look name (section 2). Absent when nobody is in the picture. |
| `pending`      | Optional string, minigame id pattern `[a-z][a-z0-9_]*`. Present only on a trigger checkpoint.                                                            |
| `ink`          | String, the ink state JSON.                                                                                                                              |

Unknown extra header fields are ignored. There is no `chapter` field (it has no source in M1).
A missing required field or a wrong type makes the whole save invalid. `figures` is the one
exception (#108): unknown entry ids are skipped, and a value that is not readable (wrong type,
unknown look, no known entry left) counts as absent. A picture never costs the player a save.

### 2. Ink state is the only story state

Nothing in the header is read by ink or changes story text. `version`, `storyBuildId` and
`timestamp` describe the save. `language` names the story build the ink state belongs to.
`pending` and `scene` are UI position pointers: they say where the screen was, because tags are
not part of the ink state; the story never reads them. A future field that the story would read is
an ink variable instead, never a header field.

`figures` (#108) is a third pointer of this kind, and the one place where something derived from
story numbers is stored. It says who stood in the picture and in which look when the save was
written. It cannot be derived again after a load:

- the `# cast:` tag is gone, like every tag;
- the look was read from `warmth`, `hope` and `trust` at the tagged line and then held (ADR 0009
  points 1 to 3). At the save ink has often moved on, so the saved numbers can give another look,
  and the family would change on a reload.

The exception to "TypeScript keeps no second copy of story state" (CLAUDE.md) is limited by four
rules:

1. Names only: entry ids and a look name. No number, no variable name and no flag. `dog` is an entry
   id here, not a copy of the ink variable.
2. It is written from the held cast of the lines the player was given, by the same pure function
   that the story view uses (`heldForLines` in src/game/cast-look.ts), never from ink variables.
3. It is read once, at a load, as the cast that holds until the next tag. Nothing in it goes back to
   ink, and no story text, choice or band depends on it.
4. The next `cast` or `scene` tag replaces it, so a wrong or missing value costs one picture at
   most.

### 3. game_mode has one store

The header's `game_mode` is the only stored copy of the mode. The settings selector (#14) changes
it only through the save API, which rewrites the stored header. Before the first save exists the
pick is kept in memory and goes into the first save. A restarted round uses the mode in the header
at resume time.

### 4. Storage key

The key is `dontgiveup.save.1:<basePath>`, where `<basePath>` is the path of the folder that
serves the page: `new URL("./", location.href).pathname`, for example `/dont-give-up/` for
develop and `/dont-give-up/pr-preview/pr-16/` for a preview. Query strings (`?lang=`) are not
part of it. The `1` is the version of the key scheme and changes only if the key scheme changes;
the save format version lives in the header, so an older build still finds a newer save under the
same key and can leave it untouched (#16 AC 10). There is one slot per base path; no save slots.

### 5. Story build id

`storyBuildId` is the first 16 hex characters of the SHA-256 of the compiled story JSON of one
language, exactly as `tools/compile-story.ts` writes it. The compile step writes the ids into
`src/generated/` (gitignored), so the game computes no hash at runtime. A save whose id differs
from the running build's id for `header.language` is treated as no save. The id covers the compiled
story only: a change of the header, of the code or of the UI strings does not change it.

### 6. Storage interface

Storage is an asynchronous key-value interface (`get`, `set`, `remove`, each returning a
promise). The web adapter wraps `localStorage`; an in-memory implementation serves Node tests;
a Capacitor adapter comes later behind the same interface, through its own issue. Save logic never
touches `localStorage` directly and runs in Node without a browser.

### 7. Loading

A stored value is a valid save only if it parses, has every required field with the right type, has
`version` 1, a supported `language` and the running build's `storyBuildId` for that language, and
its ink state loads and runs (a probe on a throwaway runner). A trigger checkpoint (`pending` set)
is probed by restore, write a band, read the next stop. A save with `pending` absent is one of two
kinds, told apart by the ink state alone (no header field): a choice save (at least one current
choice and nothing left to continue) is probed by picking the first option and reading the next
stop; a post-pick save (no current choice and the story can continue) is probed by reading the next
stop, and a continue that throws counts as corrupted. A state that has neither shape (the end, or
choices while it can still continue) is no save. The check writes nothing. Anything else is "no
save": the start screen, silently, with no half-loaded runner. A save with a higher `version` is
also "no save", and the game does not overwrite it until the player starts a new game. No migration
exists for version 1; a version 2 brings its own migration rule.

On a valid save the game opens at the saved position in the saved language (a different `?lang=`
or browser language applies from a new game) with the saved `game_mode`, `scene` and `figures`. A
choice save opens at the same options, with no line replayed and nothing chosen (#35). A post-pick
save opens without the start screen at the state right after the pick: the first read replays the
reaction lines of that pick from their start, with their tags (so a tutorial hint in them can show
again, accepted by the owner), applies their state changes once (the saved state is from before
them) and writes the save of the next stop; the picked choice is never shown again (#35 AC 16 to
19). Accepted limit: any pending-less state that can continue loads as a post-pick save, even one
not taken right after a pick (only hand-edited storage produces one, for example a trigger
checkpoint with `pending` removed, which then plays on without its minigame).

The saved figures are the held cast of the restored game (#108): a choice save shows them at once,
with no fade; a trigger save shows them until the round covers them and again at the first line
after it; a post-pick save keeps them until the first reaction line with its own `cast` or `scene`
tag. A valid save without `figures` starts with nobody in the picture, until the next `cast` tag.
That is right for a stop with no cast (P0-1, where picture 5 shows, D44), and it is also what a save
gives that was written before #108 by a build with the same story: it still loads, with no error. A
save from before the `cast` tags has another `storyBuildId` and is no save (section 5). `version`
stays 1, because `figures` is optional and an older build ignores it.

### 8. Writing

- Saves are written at stops and right after picks: at a trigger, before the minigame view
  starts (`pending` set); at a choice (any stop with at least one option), before the options are
  shown (`pending` absent, #35); and after every pick, before any reaction line is read (the
  post-pick save: the ink state right after the pick, `pending` absent, the scene and the figures of
  that stop;
  the pick call resolves only after the write settled or the storage bound passed, #35 AC 15 and
  20). This holds after an accepted band too. Each write replaces the previous save. Nothing is
  written inside the reaction lines. A close after the post-pick write landed keeps the pick, which
  can never be taken back; a close before it landed returns to the same choice (#35 AC 14). While
  a pick is pending, a second pick is ignored, so one pick gives one write (#35 AC 21).
- When the story ends, the save is deleted and nothing is written after it; a failed delete is
  silent (#35 AC 12).
- The store operations of one game run one after another: a mode change (which reads and
  rewrites the stored save) and a save never interleave. A new game waits until the dropped
  game's operation in flight has settled before it clears the slot, so no late write of the old
  game survives the clear on asynchronous storage.
- The ink state is taken only through the story runner, the only code that talks to inkjs. The
  runner commits any open inkjs patch before `ToJson()`, so a value written through
  `completeMinigame` is never missing from a save.
- A write is one `set` of the whole document, never a remove followed by a set, so a kill during
  a write leaves the old save or the new one in full, never a half state (a storage adapter's
  `set` must be atomic; `localStorage.setItem` is).
- If `set` fails, the old save is removed, so a failed write leaves no save rather than a stale
  checkpoint that would replay a finished minigame. One exception: a failed post-pick write keeps
  the old save, which is the choice save of that stop, so a reload shows the same choice and never
  the start screen; the pick is then not kept (#35 AC 14). Storage errors never reach the player:
  no message, no prompt, play continues.
- The story never waits on storage longer than a fixed bound (a named constant in the save flow,
  at most 2 seconds, #35 AC 20). Past it the reaction, the next choice or the ending come without
  waiting; the stuck operation stays first in the queue and every later save is still queued
  behind it, each with the same bound. How a late write of a hanging adapter is ordered or timed
  out is for the Capacitor storage issue; the web storage is synchronous.

## Alternatives considered

- Re-derive the pending id by replaying the lead-in lines after a load: replays lines (#16 AC 3
  forbids it) and needs output suppression; rejected.
- `game_mode` or the scene as ink variables: the bible keeps the mode outside ink, and a settings
  change mid-round would write story state; the BAs chose the header for the scene so no authoring
  rule or lint is needed. Rejected.
- Format version in the storage key: an older build would never see a newer save and could not
  protect it (#16 AC 10). Rejected.
- Synchronous storage interface: fits `localStorage` only and would be reversed for Capacitor.
  Rejected.
- IndexedDB: more code for a document of a few kilobytes. Rejected for now.
- A header field that marks a post-pick save: a format change for something the ink state
  already tells; ruled out by the owner decision of 2026-11-28 (#35). Rejected.
- For the figures (#108): derive the look from the saved numbers (wrong when ink has moved on, see
  section 2); a table from ink position to cast in TypeScript (a second copy of the tags); the cast
  as an ink variable (picture state in the story, twice per tag and per language, and it changes
  every story build id); replay the lines before the stop (section 7 forbids it). Rejected.
- Hashing the story at runtime with `crypto.subtle`: costs boot time on every start. Rejected.
- Migrations or a story-stable save across story edits: nothing to migrate yet. Deferred.

## Consequences

- Every story change that ships invalidates saves in progress for that language: the player sees
  the start screen. This is accepted for M1. Before a public release a follow-up decision must say
  how saves survive a story update (an owner question then, because players lose progress).
- Previews and the develop site never read or overwrite each other's save.
- #35 reuses the format with `pending` absent for both the choice save and the post-pick save
  (one more small write per pick); #14 writes `game_mode` through the save API and
  owns the "new game" entry that clears the slot; #18 owns the scene ids and the default
  background.
- docs/architecture.md ("Story and state") still lists a `chapter` field; #23 updates it to this
  ADR.
