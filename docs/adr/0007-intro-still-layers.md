# 0007 Intro still layers: foreground layer files over the scene backdrops

- Status: Accepted (pull request for #66)

## Context

#66 draws the five intro stills of the bible's "Intro storyboard"; #19 plays them (pan, fade,
shake, the cut to white) as the still-image fallback of the `# cutscene: intro_crash` tag. The BA
decisions on #66 make each still a transparent foreground layer on the 1600 x 1200 board of ADR
0006, composed over an existing backdrop (beats 1 to 4 over `wood_road`, beat 5 over
`cart_camp`), with the cart, the family and old John taken from the #65 and #74 files with a
transform only. #19 has no acceptance criteria yet and will read group ids and pivots from these
files; once five files and a player depend on them, renaming a group or changing the pivot rule
means touching every file and the player. ADR 0006 covers the scene files only, so the layer
contract is recorded here. No row of docs/decisions.md changes.

## Decision

1. A beat file is `src/assets/intro/beat_<n>.svg` (n 1 to 5), `viewBox="0 0 1600 1200"`, root
   id `beat_<n>`, transparent: no element covers 95 percent or more of the board in both width
   and height. Same bans as ADR 0006 point 5: no `<text>`, fonts, `<image>`, `<filter>`,
   `<mask>` or blend modes. No `display="none"`, `visibility` or hidden content: the whole-file
   render is the still.
2. The direct children of the root are named groups from one fixed set, the same meaning in every
   file: `snow`, `rock_sliver`, `wolves`, `harness`, `horse`, `cart`, `cart_front`,
   `carter`, `mira`, `lili`, `dani`, `stars`. No other top-level element, no combined
   `family` group. Paint order is free per beat. The set per beat is fixed in
   tools/art/README.md and checked.
3. Ids are unique per file. Inside `cart` and `cart_front` the cart.svg ids stay as they are
   (`cart_body`, `wheels`, `shafts`, `tarp`, `rope`, `lantern`, `trunk`, `tag`), each
   cart.svg child whole in exactly one of the two groups. Inside a figure every id is
   `<figure>_<part>` (`mira_head`, `carter_arm_left`, `horse_head`); the #20 part ids keep
   their `data-pivot` values. `wolves` holds `wolf_1` to `wolf_3` only. No `look_*` id.
4. `data-pivot="x y"` is written in the user space of the element's parent, the space its own
   `transform` is written in, so a top-level pivot is in board units. `cart` and `cart_front`
   carry the same transform and the same pivot; `horse_head` and `stars` carry a pivot.
5. Reused art is copied, never redrawn: a leaf element taken from cart.svg, cart_camp.svg,
   carter.svg or the `look_worn_*` content and face groups of mira.svg, lili.svg and dani.svg keeps
   its markup byte for byte (only its `id` may be prefixed); poses come from transforms on
   wrapping `<g>` elements. The one recolour is old John's muffler (#F77F00 and #B25B00 become
   `muffler_muted` #BF7340 and its shade). A new shape inside a figure sits in a
   `<g data-new="<what>">` wrapper, so the checks and the pull request list find it. The beat
   files are generated from those sources by a committed script in tools/art/, so a change in a
   source (for example #79 in cart_camp) is one re-run.
6. Layer and backdrop share one board and one "cover" fit (ADR 0006, scene-fit). The player moves,
   shakes and scales them together, never one alone in beats 2 to 4 (the wheel stands on the
   backdrop's rock), and pans only within the part of the board the current aspect crops away, so
   no board edge shows. Falling snow is not in the files; it is the player's.
7. Colour scopes (tools/art/palette.ts): props, horse, wolves, snow and rock in the bleak set; the
   family in the worn tones of the character table; old John in the #20 palette and character tones
   with the muted muffler; never #000000, #D62828 or #F77F00. The rust accent outside the cart
   paths only in `harness`.

## Consequences

- #66 changes no code under src/ and nothing imports src/assets/intro, so the build is unchanged.
  #19 adds the URLs the way src/render/scene-files.ts does (`import.meta.glob` with `?url`), so
  each beat is its own hashed file loaded on demand, never in the first chunk.
- #19 can load a beat as one texture through the scene loader, or isolate a top-level group with
  `isolateGroup` before rasterising for part motion (ADR 0006: Pixi drops group ids).
  tools/art/pixi-check.ts loads each file and each top-level group by the texture route.
- A beat layer is a full-board transparent texture; #19 owns the memory of holding a backdrop and
  a layer (and one of each fading out) and may crop a layer to its content box before rasterising.
- The geometry checks of #66 (boxes, foot points, overlaps, stroke coverage, markup equality) are
  pure TypeScript in tools/art and run in Vitest, so `npm run check` gates them in CI.

## Alternatives considered

- Five complete pictures with the backdrop baked in: twice the bytes per beat, no pan or shake
  without redrawing, and the backdrop would drift from #65 and #79.
- Separate character files per pose (mira_lying.svg and so on): new ids in the #20 and #74 files,
  rejected by the BA decision that the poses live inside the beat files.
- Keeping the #20 part ids unprefixed inside each figure: four `head` ids in one file break the
  unique-id check and make `isolateGroup` ambiguous.
