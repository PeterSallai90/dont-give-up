# 0009 Cast figures: the look is read with the line, figures are a layer over their own backdrop

- Status: Accepted (pull request for #107); amended (pull request for #76)

## Context

#107 draws Mira, Lili and Dani in the scene pictures of Phase 0. The `# cast:` tag (#106) says who
is in the picture. The look (gaunt, worn, mended) comes from `warmth`, `hope` and `trust` as they
were when ink reached the tagged line (BA decision on #103). The runner reads a whole step, up to
the next choice, at once, so when a line is shown the variables can already hold later values. A
step carried only text and tags.

Six later issues (#108 to #113), #104 and #114 build on this contract, and it touches the rule that
TypeScript keeps no second copy of story state (CLAUDE.md, ADR 0002 section 2), so it is recorded
here. ADR 0002 itself does not change: nothing new is saved in #107. #108 amends it when the save
header gets the held cast.

## Decision

1. **The runner reports values with the line.** `new StoryRunner(json, { lineVars })` takes a list
   of ink variable names. Each `StoryLine` then has `vars`, the values of those variables right
   after ink produced the line and before it went on. Without `lineVars` a line is text and tags
   only. The runner knows nothing about casts, looks or which names matter.
2. **Only the look is derived from it.** src/game/cast-look.ts names the three variables and turns
   them into a look with `characterLook`. The numbers go no further: the story view, the figure
   layer and later the save get ids and look names. The values belong to a line of one step; they
   are never written back and never read as the current state, so ink stays the only story state.
3. **One look per cast, held.** The look is read again only on a line with a `cast` tag on which no
   family member keeps the same entry in the same scene. Otherwise the family keeps the look it has.
   So a tag that only adds or removes Patch never changes the family, and a look changes only with a
   new pose or a new place.
4. **Figures belong to their own backdrop.** A figure shows only while the picture of its scene is
   on screen. Over the fallback picture or the flat colour no figure shows, because a placement is
   only true for its own place. Text and choices never wait for either.
5. **A missing picture falls back by character.** A pose without a file, without a placement in this
   scene or with a failed load shows the standing figures of its characters (`CAST_FIGURES`). A dog
   entry has no stand-in and is skipped.
6. **Figures have their own raster route and clock.** The SVG text is changed (look groups, crop to
   the figure) before it is decoded, and each figure becomes one texture, one figure per task. The
   figure layer owns these textures and destroys them when the figure has left; Pixi `Assets` is not
   used, because it keys by file and one file has three looks. Fades run on the frame clock of
   src/ui/frame-clock.ts, not on the Pixi ticker, which the scene layer stops at the end of a fade.
7. **Layer order.** Scene picture with its details, then the figures, then the world light of #76,
   then the intro pictures. The DOM text is above the canvas. Amendment for #76: in the intro
   transition from picture 4 to picture 5, picture 4 lies between the two scene pictures. Only for
   that fade the light of the old scene picture lies right under picture 4, and the light on top
   comes in with the new scene picture, so no intro picture is lit at the start of its fade.
8. **Placement is fixed data** on the 1600 x 1200 board, one row per scene and entry. It never reads
   the story box or the screen size.

## Consequences

- #108 stores the held cast and look as names next to `scene` and gives them back as the carry. That
  is a saved copy of something derived, so it needs the ADR 0002 amendment.
- #76 puts its light above the figure container; #21 uses the same look rule for the rounds.
- A new pose needs a file, its box and one placement row, and no new logic.
- Tests that need the look at a line pass `lineVars`; all other runner tests stay as they are.

## Alternatives considered

- Read the variables when the line is shown: wrong on many lines (1,238 of 24,940 tagged lines in
  the replay of all story edges have another look at the end of the step).
- Let the runner stop at every `cast` line: more steps, more saves, and a save in the middle of
  reaction lines, which ADR 0002 section 8 rules out.
- Write the look into a tag or variable from ink: the thresholds would live in two languages and in
  TypeScript, and the story text would change for a picture.
- Let the runner return the look itself: src/story would depend on a picture rule in src/game.
- Draw the figures with Pixi's `GraphicsContext`: it ignores `display="none"` (#21), so every look
  would show at once.
