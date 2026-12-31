# Architecture

The living technical description. ADRs in docs/adr record the decisions behind it.

## Layers

```
story/<lang>/*.ink        Story content (narrative-designer). Same structure in every language.
src/story/                Story runner: the only code that talks to inkjs.
src/game/                 Game flow: boot, saves, mode source, menu state; reads tags from the
                          story. Plain TypeScript, tested in Node.
src/minigames/            One folder per minigame: logic module + view; session.ts, types.ts
                          sit directly here.
src/render/                Pixi views of the story world (the scene picture); they render state from
                          src/game, no logic. Only this folder and src/minigames import pixi.js.
src/ui/                   DOM views for menus and dialogs over the Pixi canvas (ADR 0003); they
                          render state from src/game and forward input, no game logic.
src/i18n/                 UI strings per language (en.json, hu.json) and t().
src/platform/  (planned)  Saves, haptics, store and other platform services (web / Capacitor).
tools/                    Build and check scripts (story compile, story check, i18n check).
tests/                    Vitest tests.
```

## Story and state

- The story is compiled from ink to JSON at build time (`npm run story`, output in
  src/generated/, gitignored).
- All state the story reads lives in ink variables. Saving the game saves the ink state JSON plus a
  small game-side header (version, language, timestamp, game_mode, scene, the figures of the stop,
  and the pending minigame id; ADR 0002). The figures are names only (entry ids and a look name,
  #108), written from the held cast of the lines shown and read once at a load. The game saves at
  every trigger, at every choice stop and right after every pick, and deletes the save when the
  story ends (ADR 0002 section 8). The save logic is src/game/save-flow.ts; it writes only
  through src/game/save-store.ts.
- The game reacts to the line tag `# tutorial: <id>` too: it opens a hint card (see UI layer).
- The game reacts to ink tags (`# scene: ...`, `# minigame: ...`); every tag is listed in
  docs/narrative/story-bible.md.
- The line tag `# cast: <entry> ...` says who is in the picture. src/game/cast-tag.ts
  (`CAST_FIGURES`, `castOf`, `castsForLines`) resolves it: a cast holds until the next cast tag, and
  a scene tag without one clears it. It is pure logic; the figures (see below) draw it.
  tools/story-cast-check.ts, called from the story check, enforces the form and the same tags in
  every language.

## Device preferences

Player preferences that are not story state (the first is "Extra effects", #100) are one JSON
record under its own key beside the save, read once at start and written whole on every change
(ADR 0008): src/platform/prefs-key.ts for the key, src/game/preferences.ts for the store. They are
never ink variables, never in the save, and survive "New game" and save deletion.

## Character looks

A character shows one of three looks (gaunt, worn, mended). src/game/character-look.ts is a pure
function module with no pixi or inkjs: `LOOKS`, `LOOK_THRESHOLDS` (the single source: score up to 7
is gaunt, 14 or more is mended, otherwise worn) and `characterLook(warmth, hope, trust)`. The score
is warmth + hope + trust, each rounded and clamped to 0 to 10; an invalid value falls back to
`LOOK_START`. A minigame round does not read the variables: it shows the look of the held cast, as
the figures of the scene do, which the glue passes in `params` (ADR 0005).
`lookGroupVisibility(ids, look)` returns the `look_<look>_<part>` group ids to show and to hide (ids
that are not look groups are in neither list). That includes `look_mended_smile`, which is shown in
mended only.

tools/look-reach.ts (`checkLookReach`, called from tools/story-check.ts) guards the reach: from the
exhaustive playthrough's round starts it prints the score range and look per round and language,
requires round 1 to be worn on every path, and fails when gaunt or mended is unreachable.
Retune `LOOK_THRESHOLDS` when it fails. tools/art uses the game's `Look`, `LOOKS` and
`lookGroupVisibility`.

The GraphicsContext route does not honour `display="none"` on look groups, so whoever draws a
character that way hides groups itself using `lookGroupVisibility`. The rounds draw images of the SVG
text, with the hidden looks dropped.

## Minigame contract

A minigame receives a typed input (from a tag and variables) and resolves a typed result with at
least a score band (`poor | fair | good`). The game writes the result into ink variables and
continues the story. A minigame can always be finished; it never blocks progress.

A minigame module implements `play(input, mode, ready, host)` and resolves a `MinigameResult`
(M1: the band). It calls `ready()` once when it can accept play. `host` is a DOM element the view
created plus a signal that aborts when the session leaves the round; the module draws only inside
the element. An optional `setPaused(paused)` pauses the round (ADR 0005): the glue combines the
settings panel, the hidden page and the lost window focus (src/platform/visibility.ts) into that one
value. `input.params.look` is the look of the held cast. `input.params.trunk` is the story's
`trunk` at the trigger, left out when it cannot be read; every round gets it, and only the patch
round reads it. Retry and Continue take input from 0.8 s
after the result and only from a press that began after that (src/ui/result-gate.ts). A session
(src/minigames/session.ts) runs the rounds: Normal offers continue, Easy offers retry and continue;
there is no skip. The session reads the mode once, at the start of its first round, and keeps it for
every retry and restart; a mode change applies from the next session (D21). A mode read that throws
or is not a valid mode is a
failed round. A round that
cannot run (no module, a throw, no ready within 10 s, an invalid band) is restarted once; after two
failed rounds in a row the session writes the last band shown in this session, or fair when none
was shown (D26), with no message. The session calls one completion sink; the game writes the band
to ink through the story runner. `abandon()` ends a session on New game or a resume without
calling the sink. src/game/minigame-handoff.ts is the `onTrigger` handler: it runs the session,
the host and the Retry and Continue buttons (#61).

A module that is loaded only when its round starts is registered through `lazyModule`
(src/minigames/lazy.ts). The dev picker of `?devband=1` overrides every id.

Shared parts of a timed round (src/minigames/round/): `round-clock.ts` (fixed steps of 1/60 s, the
start and the pause), `press-input.ts` (pointer, keys and clicks as one press at a time),
`round-frame.ts` with `round.css` (text row, picture, action button, result), `layout.ts`,
`layers.ts` (cuts a drawing into layers), `board-view.ts` (places the DOM image layers, no canvas,
and changes only their transform, opacity and visibility; each image carries `data-layer`),
`round-module.ts` (the body of a module: load, mount, `ready()`, frame loop, pause, abort, result)
and `random.ts`. A round is a pure logic module, a view and a description for `createRoundModule`
on these parts.

The patch round (src/minigames/patch/, its own chunk, registered in main.ts): `values.ts` (the
numbers, and `materialOf`: the sack only when `trunk` is false) and `round.ts` are the rules;
`picture.ts` says which group shows when and where, pure and tested in Node; `art.ts` cuts the
groups of src/assets/minigames/patch_wall.svg and Mira in her look and decodes them when a round
starts; `view.ts` says where each group stands on the board and adds Mira to every picture;
`index.ts` describes the round for `round-module.ts`. `art-values.ts` holds the numbers shared
with the drawing. `round-check.ts --id patch` (tools/art/) checks the real round.

The fire round (src/minigames/fire/, its own chunk, registered in main.ts): `values.ts`, `blow.ts`,
`flame.ts` and `round.ts` are the rules; `picture.ts` says which group shows when and where, pure and
tested in Node; `art.ts` cuts the groups of src/assets/minigames/fire_stove.svg and Mira in her look
and decodes them when a round starts; `view.ts` says where each group stands on the board;
`index.ts` describes the round for `round-module.ts`. `art-values.ts` holds the
numbers shared with the drawing. tools/art/round-check.ts checks the real round in headless Edge.

Host size (#121), what a module can rely on:

- At the windows of `HOST_GUARANTEE` (src/minigames/host-size.ts; default text size, no safe-area
  inset) the host is at least that big, and on no window is it lower than `HOST_FLOOR` (130 px).
  Other windows, insets or larger text can give less than the table, so a round reads the real
  size and never hard-codes a window.
- The size does not change between playing, result, Try again and Continue: the result row is
  outside the host and already set aside.
- The host is hidden until `ready()`, so its size is valid only after `ready()` has returned.
  Follow later changes with a `ResizeObserver` on `host.element`; a resize never restarts a round.
- The content never sizes the host. `host.element` is `position: relative`, so a canvas can be
  `position: absolute; inset: 0`. Content higher than the host runs over the result row; fitting
  is the module's job.
- At the floor the stage may scroll, so a module sets `touch-action: none` on its play area only.
- The sizes hold for a trigger line of 1 row on sideways phones and 2 rows at 360 px; one more row
  takes 22 to 24 px from the host.
- The sizes were measured with the Windows system font; a phone font can wrap the trigger line
  differently. Measured by the tester: at 568 x 320 with 20 px root text or simulated notch insets
  the host is at its 130 px floor and the stage scrolls 6 to 7 px.

## UI layer

Menus and dialogs (start screen, settings, confirmations) are DOM elements in `#ui-root` over the
Pixi canvas (ADR 0003). Their state and actions live in src/game and are tested in Node; the views
in src/ui only render and forward input. A modal panel blocks input to the canvas and tells the
game through `onPanelOpen` / `onPanelClose`. Pixi is loaded after the first screen is shown. Option
rows (title, button group, note) are built with src/ui/option-row.ts; #100 and #48 reuse it.

The story view (lines, Continue, choice options, the end text) is DOM in `#ui-root` too
(ADR 0004). Its state and actions are src/game/story-view.ts, the first caller of the save flow's
`next`, `choose` and `accept`; a trigger step goes to its `onTrigger` seam, where the minigame
host plugs in. The view leaves the Pixi canvas visible around its text box.

On a phone held sideways (#139, D61) the box is low, Continue stands beside the text and the
options stand side by side. The width and height limits are one constant, `SIDEWAYS` in
src/game/box-layout.ts, with the grid rule (`choiceGrid`, `choiceLayout`); the CSS is one block
in src/ui/theme.css inside that query and the safe-area rules are in src/ui/ui.css. Who decides the
columns: src/ui/choice-layout.ts (`layoutChoices`) sets `data-cols` on the choice group and removes
it when a label needs more than 2 lines; src/ui/story-screen.ts calls it in `update()` and from one
`ResizeObserver` (after layout, before paint), and sets `data-end` and `data-wait` on the box.
The face rows and the cover calculation (src/game/face-cover.ts) and the aims
(src/game/box-aims.ts) have one source for the tools and tests; tools/art/story-box.ts measures
the real story screen with them.

The box is see-through where it covers a face (#150, D61, D65). The one rule is
src/game/box-glass.ts (`wantsGlass`, `GLASS_FROM`, `GLASS_OVERRIDES`; pure, read by the game, the
tools and the tests). src/ui/story-screen.ts, given the figure files by src/main.ts, sets
`data-glass` on the box in the same call that settles the columns (in `update()` and in the
`ResizeObserver`), from the box rectangle and the planned cast; the colours, the letter edge, the
fade and the solid fallbacks are css only. The contrast gate is tools/art/glass-contrast.ts with
glass-page.ts (the real screen over the real picture), letter-contrast.ts (the definition) and
glass-rows.ts; its committed result is tools/art/glass-snapshot.json, which the tests read.

The tutorial card is a non-modal DOM dialog of the story view. Its state lives in
src/game/story-view.ts, the tag-to-text mapping in src/game/tutorial-hint.ts and the view in
src/ui/tutorial-card.ts.

The scene picture (#18) is a Pixi layer behind the DOM text. src/game/scene-tag.ts gives the scene
of each shown line, src/game/scene-art.ts the files to try (`<id>.<lang>.svg`, then `<id>.svg`,
then `default.svg`, then the flat colour #1b1430), src/game/scene-display.ts the controller (the
latest wanted scene wins, a late load is dropped, a failed file falls back, nothing blocks Continue)
and src/render/scene-layer.ts the sprites and the 400 ms cross-fade (instant with reduced motion).
The pictures are separate files loaded one at a time on first show (src/render/scene-files.ts,
`?url`).
The DOM label is `.story-screen__scene` (`role="img"`, no live region).

A big scene picture loads in two parts (#93, D64): one file and one fetch, but two decodes in two
browser tasks, so no single task is long. The list is `TWO_PART_FILES` in src/game/svg-parts.ts
(today only `wood_path.svg`), a fixed row per file (the id the second part starts at and the
plain groups around it), proved by a test and found with tools/art/svg-cut.ts. `splitSvg` (pure)
gives two valid SVG texts with the same definitions and `data-part="1/2"` or `"2/2"` on the root.
src/render/svg-parts-loader.ts is a Pixi loader parser, `svgParts`, that Pixi never picks on its
own; `SceneLayer.load` asks for it by name for a listed file, every other file keeps `loadSvg`.
Order: fetch, decode part 1, `setTimeout` 0 (a real task end), decode part 2, then the canvas is
made and both parts are drawn into it in the second task (drawn in separate tasks the texture
differs at the overlapping edges). No canvas exists before both parts are decoded, so a half
picture is never shown; a failed part fails the whole picture into today's fallback (default, then
the flat colour), without a retry, and the failure is not cached.

The figures (#107, docs/adr/0009-cast-figures.md) stand over their own scene picture. The runner
reads `warmth`, `hope` and `trust` with every line (`lineVars`, `StoryLine.vars`);
src/game/cast-look.ts turns them into the look at a tagged line and holds cast and look from step to
step (a tag that keeps a family entry in the same scene keeps the look, so Patch never changes it).
The story view puts the held cast in `StoryViewState.figures`; `storyBackdrop` hands it to
`PixiView.want(id, lang, figures, band)`. Pure parts: figure-plan.ts (files, stand-ins, paint
order from figure-placement.ts) and figure-display.ts (loads one figure per task, one 300 ms fade
for a group on the frame clock, covers for rounds with round-cover.ts, waits for
`SceneDisplay.showsOwn`). Pixi parts: src/render/figure-raster.ts (look applied, hidden looks
dropped, cropped to the figure box, decoded as an SVG image into one texture per figure) and
figure-layer.ts (one container at stage
index 1; it destroys the textures it was given). On a scene change the old figures start to fade
out as soon as the new picture shows, not when the new figures have loaded.
`SceneDisplay.keepPrevious` keeps the last story picture through a second user of its file, so a
return to it decodes nothing again.

The world light and the hope details (#76). `hopeBand` (src/game/hope-band.ts, `HOPE_BANDS`)
turns the ink variable `hope` into low, steady or bright. `SaveFlow.band` reads it through the
runner; the story view reads it once per step (and on attach) into `StoryViewState.band`, which
goes with every picture request (`PixiView.want`, `intro`). Nothing about it is saved.

Minigame results in the picture (#89, #166) go the same way. `sceneResults` (scene-results.ts)
turns `mg_patch` and `mg_fire` into `{ patch, fire }`, leaving out "" and unknown values, and gives
nothing when neither is left. `SaveFlow.results` reads them through the runner,
`StoryViewState.results` is read where the band is read, and it goes with the story's picture
requests (not the intro's). `introFlow` forwards it. `sameResults` tells `SceneDisplay` that a
result changed.

- Light: the values are in src/game/world-light-values.ts; `lightSheet` (world-light.ts) folds the
  flat layers into one colour and alpha, so src/render/light-layer.ts draws one white sprite, with
  nothing of its own on the GPU. There are two forms: `WORLD_LIGHTS` outside and `INSIDE_LIGHTS`
  for the scene ids in `INSIDE_SCENES` (cabin, cabin_loft), where low is steady with less light (a
  black fifth layer). The picture really shown decides the form (`lightForm`; `SceneDisplay` passes
  it to the layer). The scene layer owns the light as the stage child after the scene container
  (order: scene, figures, light, intro) and fades it with the picture; in the intro's 4 to 5 fade a
  second sheet with the old light lies under still 4.
- Details: `sceneVariant` (scene-variant.ts) shows the hidden groups of the band in the file text;
  `HOPE_DETAIL_FILES` names the pictures that have them, `RESULT_DETAIL_FILES` those that show a
  minigame result. A variant is cached as `url#steady`, `url#bright` or `url#<band>` followed by
  `+patch_<result>`, `+fire_<result>` or both; it loads through `svgParts` (which cuts the fragment
  off before the fetch) and has the pixel size of the first load of its file.
- Memory: a band or result change first releases the previous picture, so there are at most 2 scene
  textures at rest and during a fade, and 3 while a picture is being made.
- Tools: tools/art/game-picture.ts wires the same render code for light-preview.ts and the
  contrast gate, so no tool draws a light of its own.

A reload keeps the family (#108). `SaveFlow.held` is the held cast of the stop (cast-look.ts
`heldForLines`, the same function the story view uses); it is saved in the header as `figures`.
After a load the story view starts from it, and main.ts calls `PixiView.restored()` first, so the
next picture and its figures are cuts (`fadeMs: 0`, `FigureDisplay.want(..., cut)`).

The hand-over from picture 5 (#108): `OpeningStill` owns picture 5 and tells `onGone` once, when it
is gone for good (leave, destroy, a late or missing Pixi). main.ts holds the figures
(`PixiView.holdFigures`, `FigureDisplay.hold`) while the still is open or shown and releases them in
`onGone`; a held display loads but does not show, and the release joins the group with the normal
fade. A new game ends the hold (`reset`).

The picture label (#108): `FigureDisplay` reports the figures that stay or join (`onShown`). Pure
src/game/cast-alt.ts turns the exact set of files into one sentence key (`scene.cast.*`) or none;
`setCastAlt` appends it to the place in the one `.story-screen__scene` label. While picture 5 is
shown, its own alt text is read instead.

The intro (#19) plays on the first step of a fresh game, in the browser only. src/game/intro-flow.ts
wraps the story flow: the real first `next()` runs (and autosaves) first, then the intro plays and
the story view gets the step from line 5 on (src/game/cutscene-tag.ts, the tag `# cutscene:
intro_crash`). A resumed game never plays it. All rules are one Node-tested state machine,
src/game/intro-player.ts (beats, reading time, transitions, input guard, Pause, interruptions,
Skip), fed `tick(dtMs)` and `now()`; src/game/intro-session.ts wires it to the stills loader
(intro-stills.ts, one load at a time, the next beat ahead), the backdrops and a
requestAnimationFrame clock (src/ui/frame-clock.ts, not the Pixi ticker, which scene fades stop).
The pictures are a plain output: `IntroFrame` objects that src/render/intro-stage.ts draws as a
still container above the backdrop and a white on top, with one board view (intro-motion.ts) for
both. The Pixi side is put together in src/game/pixi-view.ts (Pixi injected), which main.ts and the
wiring tests share. The buttons and the
line are DOM in the story box (src/ui/intro-view.ts); the line node is the story's own, so the
hand-over to line 5 does not move or announce twice. A failing picture never stops the intro.

Picture 5 (the family) stays over the cart camp until the first choice (P0-1) is answered (D44).
At its end the session hands picture 5 and the Pixi side (`IntroPictures`, so also the stage) to
src/game/opening-still.ts, one object per game, which fades it out when src/game/intro-flow.ts
sees the answer (`next()` after the pick) and then releases it and ends the pictures. A resumed
game never plays the intro, but at P0-1 it shows picture 5 through the same object
(`isOpeningChoice` in cutscene-tag.ts reads the saved scene `cart_camp` and the choices). There
is one owner and one load per file; every call on the pictures goes through the guard in
src/game/picture-guard.ts, so a failing picture never stops the story. The story screen
(`setOpening`) shows one alt text and keeps the low intro box until the picture has left.

What is the same in two pictures stays solid in the cross-fades (src/render/intro-stage.ts). 3 to
4: both stills are mixed in their own layer (one `AlphaFilter`, blend mode "add") and that layer is
drawn over the backdrop. 4 to 5: still 4 goes between the two backdrops at full strength (a guest
container that `SceneLayer.under` puts under the picture that fades in), so the cart dissolves
into the same cart. Reduced motion has no transition frames and stays a cut.

Falling snow (#100) is the first extra effect: decoration only, no input, no story information.
It plays only when "Extra effects" is On (ADR 0008) and motion is allowed (reduced motion always
wins, read when the intro starts). The flake model is pure (src/game/snow.ts, numbers in
src/game/snow-values.ts, owner technical-artist); the session steps it on the intro's one clock
(src/ui/frame-clock.ts), so Pause and a hidden tab stop it. src/render/snow-layer.ts draws it in
screen space (not under the board view, so no pan, zoom or shake) between the scene layer and the
stills, under the white. A settings change applies when the panel closes; Off removes every flake
and sprite at once. A later similar effect uses the same switch.

## Languages

UI strings: dotted keys (`area.subject.detail`) in src/i18n/<lang>.json; `npm run check:i18n`
requires every key in every language. Story: one ink tree per language with identical structure;
`npm run check:story` enforces it. Language comes from `?lang=`, then the browser, then English.

## Performance budgets

- 60 FPS on a mid-range phone.
- First screen interactive within 3 seconds on 4G.
- Initial download as small as possible; each pull request reports the bundle size change.

## Builds and previews

- CI runs lint, typecheck, i18n, story check, tests and the build on every pull request.
- Every pull request from this repository gets a playable preview at
  https://petersallai90.github.io/dont-give-up/pr-preview/pr-<N>/ ; develop is published at
  https://petersallai90.github.io/dont-give-up/ .
- Vite builds with `base: "./"` so the same build works on Pages, in previews and in Capacitor.
- Dev-only code (src/dev/, for example the `?devband=1` stub) is loaded behind the compile-time
  constant `__DEV_STUB__`: true on the dev server and in builds of a `pull_request` event (the
  preview) or with `DGU_DEV_STUB=1`, false in the develop publish and every release build, where
  it is compiled out (ADR 0005).
- `__APP_VERSION__` (vite.config.ts, `appVersion()` in tools/build-flags.ts) is the version of
  package.json, for display only: the start screen and the settings panel (`versionLine`). It is not
  the story build id, not in the save and not in any story decision.
