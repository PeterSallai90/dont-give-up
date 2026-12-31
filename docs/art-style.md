# Art style

Status: bleak direction (owner decisions of 2026-11-29, #65; decisions D6, D31 to D33). The owner
approved the bleak set, its rust accent and the 15 percent core-readability line on the proof
place `wood_path` (2026-11-30, #65). The character tones were approved at the #20 style proof.
#74 adds the three character looks (gaunt, worn, mended) and the character table below; Mira's
three looks are at the owner's style gate (#74 AC 15), Lili and Dani follow the approved table.

## Direction

The 1930s "rubber hose" cartoon line style: bendy limbs without elbows, round shapes, big
expressive eyes, white gloves are optional, bouncy motion.

The world light follows `hope`; the character looks of Mira, Lili and Dani follow `warmth` +
`hope` + `trust` (#74). The world starts bleak and eerie, all hope lost: cold, washed-out,
foggy, dead trees, empty windows, long shadows and an uneasy feeling. As the player's choices and
minigame results raise `hope`, it grows friendlier: each place is one bleak drawing (the bleak
base), a few swappable details (#75) and the world light drawn by code on top (#76; ADR 0006).
Even the friendliest band is a pale winter, never sunny or saturated. The family is drawn in three
character looks (see Character looks): worn as they start, gaunt one step worse, mended one step
better; even mended is a winter family, never cheerful or glowing.

Eerie is never horror content: no gore, no blood or injury, no eyes in the dark, no faces in the
trees, no figure that could read as a person or a wolf (12+, docs/vision.md).

Exception (owner decision of 2026-12-05 on #66): the intro stills, beats 3 and 4 only, may show a
pack of two or three wolf silhouettes: flat, no eyes or teeth, 100 to 144 units tall in both beats
(owner answer of 2026-12-07: recognisable wolves with pointed ears, a long snout and a ruff, never
cat-like; staring is shown by the turn of the head), feet at the far tree line (y 600 to 700), at
least 300 units from the cart measured foot to foot; nowhere else (checked by
tools/art/intro-rules.ts).

Original characters only. Never copy, trace or closely imitate existing cartoon characters,
studios' signature designs or other games.

## Shapes and lines

- Bold, clean outlines (2 to 4 px at 1x phone size), slightly darker than the fill, not pure black.
- Simple flat fills with at most one shade tone per colour; no gradients on characters.
  Backgrounds may use soft gradients and translucent shapes for light, sky and fog; no SVG
  filters, masks or blend modes.
- Readable silhouettes: every character and interactive prop is recognisable as a solid shape.
- Interactive objects have a slightly thicker outline than decoration.

## Bleak set (places)

The colours of every place and prop outside its `details` group (owner decision b, 2026-11-29: a
bleak set approved on a proof place before the other places are drawn). Source of truth:
`BLEAK_SET` and `BLEAK_ACCENT` in tools/art/palette.ts; the scene check reads them, so this
table and the check cannot drift apart. The shade is the one darker shade made by
`tools/art/palette.ts`. Fog, ash and frost are entries in their own right, never a lightened
colour.

| Name           | Hex     | Shade   | Role                                                              |
| -------------- | ------- | ------- | ----------------------------------------------------------------- |
| night_slate    | #1D222B | #15181F | darkest: empty window glass, the deepest shade (never pure black) |
| deep_slate     | #2E3642 | #212730 | deep shade: gaps, hinges, the dark under eaves                    |
| shadow_blue    | #435065 | #303A49 | long shadows on the snow, upper sky, cold shade                   |
| storm_grey     | #66717F | #49515B | trees far off in the fog, stone, iron                             |
| mist_blue      | #8D99A7 | #616E7D | far hills, sky, the trodden path                                  |
| fog            | #B8C1CA | #7A8B9C | fog bands, sky near the horizon, pale boards                      |
| ash            | #D6DBDF | #919FA9 | snow (cold and washed-out); its shade outlines snow               |
| frost          | #ECEFF1 | #9FAEB8 | snow highlights, icicles, the pale light behind the trees         |
| pine_shade     | #2D3A38 | #202A28 | pines, almost black-green                                         |
| lichen         | #6C786F | #4E5650 | grey-green moss, lichen and juniper in the base                   |
| dead_wood      | #56524E | #3E3B38 | dead trees, bare boughs, old beams, dry grass                     |
| weathered_wood | #8A857F | #64605B | grey weathered logs and planks                                    |
| rust           | #9A4B3C | #6F362B | the one muted warm accent (`BLEAK_ACCENT`), see below             |

- The accent `rust` is the only warm colour in a base: at most one small anchor per place (the
  faded paint of the lodge door, the rose hips), never a light. It never sits in a lantern, a
  house, a stove or a hearth, so it cannot read as a lit window or a fire. A painted fire is allowed
  only in the hidden fire groups of the cabin (Lit stove below) and in the fire groups of a minigame
  close view (Minigame close views below), never in a base.
- Detail subset (`DETAIL_WARM`): warm light, fire, brick, friendly green and cold blue of the
  palette below, with their shades, are allowed only inside `details` (the swappable hope details
  of #75 and the fire of #166) and in the fire groups of a minigame close view, so a base stays
  bleak.
- Core readability (#65 AC 7, `tools/art/preview.ts --readout`): in the centred 540 x 720 core at
  least 15 percent of the pixels lie above WCAG relative luminance 0.35 (fog, snow, the light
  stripe), so a bleak base never turns into a flat dark blob. The owner approved the 15 percent
  line with the proof (2026-11-30). The dark share (below 0.10) is recorded, with no limit.
- The lodge door and standing Mira have the same proportion in `cabin` and `wood_path` (D60): the
  door frame is 1.21 times as high as Mira, and the door has the same shape, straps, handle and
  paint from both sides. Who changes one picture changes the other (tests/lodge-door.test.ts).

## World light (#76)

The light of a hope band is one flat, static sheet over the place and the figures (ADR 0009), drawn
by the game (src/render/light-layer.ts) and never painted into a picture. The values and colours are
constants in src/game/world-light-values.ts; a change of the look is a change of constants only. The
picture on screen decides the form: `cabin` and `cabin_loft` are inside (`INSIDE_SCENES`), every
other picture is outside, also `default`. The owner approved the three outside lights (D68) and low
and steady inside (D69), and inside bright on 2026-12-23
([comment](https://github.com/PeterSallai90/dont-give-up/issues/76#issuecomment-7971144261)).

| Band (`hope`)        | Fog  | Saturation | Darkness | Warmth | Dim | Contrast left | Reads as                        |
| -------------------- | ---- | ---------- | -------- | ------ | --- | ------------- | ------------------------------- |
| low outside (0 to 2) | 0.14 | 0.80       | 0.22     | 0      | 0   | 54 %          | cold, washed-out, gloomy day    |
| low inside (0 to 2)  | 0.08 | 0.90       | 0.10     | 0.01   | 0.2 | 59 %          | the steady room with less light |
| steady (3 to 5)      | 0.08 | 0.90       | 0.10     | 0.01   | 0   | 74 %          | clearer, still cold             |
| bright (6 to 10)     | 0.02 | 1          | 0.02     | 0.06   | 0   | 90 %          | pale winter day, neutral snow   |

- Inside low (owner's pick, D69) is inside steady plus `dim`, a black layer of opacity 0.2: every
  pixel is steady times 0.80. A room gets no fog or grey of its own at low, and its colour does not
  change between low and steady, only the brightness. Low is stored as steady plus `dim`, never as
  its own colour, so a new steady value cannot bring a colour jump back. A new inside place is added
  to `INSIDE_SCENES`.
- Order of the layers: a neutral grey veil (1 - saturation), night slate (darkness), a cold fog
  tone, a warm tone, black (dim). Each takes contrast away: "contrast left" is the product of
  (1 - opacity). The outlines need it, so a gloomier low outside trades fog or grey for darkness
  instead of adding to it.
- Caps: fog, darkness and dim 0 to 1; saturation at most 1 (the drawn picture, never boosted);
  warmth at most `WARMTH_MAX` 0.12. Outside, fog and darkness fall and saturation and warmth rise
  from low to bright (tests/world-light.test.ts).
- Low is daylight or dusk, never pitch night: faces, the story box and the focal content stay
  readable. Steady keeps snow bluer than neutral, so the lift at the cart does not read as a
  brighter hour (story bible). Bright adds no sun, blue sky, shadow or lit window; the pale sun and
  the patch of blue come only from the #75 details.
- The open hole in the cabin wall and its three patches read at every band (#76 AC 33). If a light
  washes them out, change the light, never the drawing.
- Tools: `light-preview.ts` (every place, size and patch) and `light-owner.ts` (the owner's compact
  sheets, and per place and band the core above luminance 0.35, the dark share and the mean
  luminance, for the record without a pass line). Run both after a change of a value.

## Lit stove (#166)

The cabin stove shows the result of the fire minigame (D72, D79). ADR 0006 point 8 holds the ids,
the paint order and the colours; the numbers come from `DOOR` in tools/art/places.ts.

- One round door in all four states: middle at board x 622, y 644, opening radius 46, storm grey
  ring 8 wide, hinges on the left. It is shut when cold and swung open to the left when lit. A
  change of the door is a change of `DOOR`, so the four can never differ.
- The states differ by shape and size, never by colour, glow or smoke alone (D77). In every fire the
  ring still reads as a round door:

| State | Group               | Fire                                                            |
| ----- | ------------------- | --------------------------------------------------------------- |
| cold  | none (`stove_door`) | none, the shut plate with its handle                            |
| poor  | `detail_fire_poor`  | three dull embers on ash, a cloud of smoke, soot round the door |
| fair  | `detail_fire_fair`  | one small flame on a log, most of the opening stays dark        |
| good  | `detail_fire_good`  | flames that fill the opening and lick out over its upper edge   |

- Flame and embers, strokes included, stay in the fire box, board x 576 to 660, y 540 to 700, clear
  of every figure. A whole fire group stays in x 546 to 714, y 420 to 735, and the stove ends at
  y 735 or higher up, so nothing of it lies behind the box of a story line.
- The glow is painted in the group and stays round the stove. It lights no face and no figure, and
  code adds no light for it. The fire is not shaded; the open door is (shade copy, as the patches).
- Tools: `light-owner.ts --only stoves` (the four states at the three bands, day and night, and the
  good fire beside each patch).

## Minigame close views (#21, #165)

A minigame shows its object close, in one drawing under src/assets/minigames/. The first is
`fire_stove.svg`: the stove of #166 with its round door open. The owner approved it (D81). It is
made by tools/art/fire-stove.ts; the numbers it shares with the game are in
src/minigames/fire/art-values.ts. The second is `patch_wall.svg` (Patch round below). The rules
for groups, the safe box, shape and budget hold for both; the numbers and tables here are those of
the fire round.

- **One group, one picture.** Every group is a direct child of the root with its own
  `data-box="x y w h"` and its own defs. The game cuts it out, so everything painted, a glow too,
  lies inside the box or beyond the foot of the board. The groups stand in the order they are
  painted.
- **Safe box.** Board 1200 x 800. The game keeps the safe box (x 490 to 1200, y 400 to 800) in the
  picture at every size, in the middle from side to side: the opening, the marks, the flame, the
  signs and Mira's whole face lie in it. A picture shows more above it or more beside it, never
  both. So `stove` goes up, and `wall_left` and `wall_right` go sideways and are no higher than
  the safe box; neighbours overlap by 20 units, so no seam shows.
- **Colours.** The bleak set. The detail subset is allowed only in the fire groups: `flame_low`,
  `flame_right`, `flame_high`, `wood_fair`, `wood_good`, `final_poor`, `final_fair` and
  `final_good`. No world light, no time of day, and the fire lights no face.
- **States differ by shape** (D77), so they read in grey and at half size:

| What          | Groups                                   | How they differ                                                                                               |
| ------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| flame         | `flame_low`, `flame_right`, `flame_high` | a flat crown, one pointed flame, a wide flare with loose sparks; the tip is the strength                      |
| wood          | `wood_dry`, `wood_fair`, `wood_good`     | pale rings; one log with a glowing star and a tongue of fire; all three                                       |
| marks         | `mark_low`, `mark_high`                  | round knobs; points that look down                                                                            |
| signs         | `draught`, `breath_blow`, `breath_catch` | long lines with a curl and flakes; round puffs from her mouth to the fire; two big drops at her head          |
| end           | `final_poor`, `final_fair`, `final_good` | embers, a cloud of smoke and soot; one small flame on a log; flames that fill the door and lick over its edge |
| too much fire | `smoke_1`, `smoke_2`, `smoke_3`          | separate fat puffs that grow to the left                                                                      |

- **Mira** is mira.svg, unchanged, in the look of the story, cut only by the foot of the board. The
  soot (`soot_face`) is drawn in her coordinates: three smudges of different size, eyes and mouth
  free, and a little smoke from her hair.
- Budget: 15 KB gzip for the drawing; under 50 ms per picture at 4x CPU throttle (D36).

### Patch round (#165)

`patch_wall.svg` is the hole in the cabin wall seen close, with the material Mira nails over it. The
owner approved it as drawn in round 1 of the stills, with Mira left of the patch, on 2026-12-31
([comment](https://github.com/PeterSallai90/dont-give-up/issues/165#issuecomment-8253013433)). It is
made by tools/art/patch-wall.ts; the numbers it shares with the game are in
src/minigames/patch/art-values.ts.

- **Safe box** x 112 to 1088, y 400 to 800: the hole, the material in every state, the six spots, the
  hammer and Mira's whole face lie in it. `wall_left` and `wall_right` go on sideways, `wall` and
  `wall_top` upwards. The empty wall above the patch on an upright phone is approved.
- **Colours.** The bleak set only, no detail subset and no fresh green. The rust end of the hammer
  handle is the one accent.
- **States differ by shape** (D77):

| What         | Groups                                                      | How they differ                                                                                                                                                                      |
| ------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| material     | `tarp_` and `sack_` with `flat`, `half`, `billow`           | a flat sheet that covers the hole; the lower edge lifted, a slit of daylight; a full sail with a dark underside, the hole wide open                                                  |
| tarp or sack | `tarp_*`, `sack_*`                                          | the same blue-grey cloth; the sack has a stitched seam, and dark needles, dull twigs and pale moss stick out at its edges; no print, no letters                                      |
| marks        | `spots`, `mark_lit`, `mark_flat`                            | six chalk crosses; four corners round the next one; a closed ring with a dot while the material lies flat                                                                            |
| nails        | `nail_clean`, `nail_bent`                                   | a round head; a hook that sticks out                                                                                                                                                 |
| hits         | `hit_clean`, `hit_bent`                                     | eight short rays; a jagged star                                                                                                                                                      |
| end          | `tarp_final_` and `sack_final_` with `good`, `fair`, `poor` | the cabin patch of #89 (D77), 3.5 times as large: a straight frame with one diagonal brace; a belly under four crooked boards; torn cloth on two boards, a daylight gap and one drip |

- **Drawn once, used at every spot.** The nails, marks, hits and the hammer (`hammer_up`,
  `hammer_down`) are drawn round the point 0 0 and moved to a spot of `PATCH_SPOTS`. The spots lie on
  the part of the cloth that stays at the wall in every state. The hammer comes from the middle of
  the patch, so it is mirrored for the last three spots.
- **Paint order** is the order of the groups in the file. Only the nail that is just struck is painted
  over the hammer. Mira (mira.svg, unchanged) stands before everything and covers no material and no
  spot.
- **`gust`** (wind lines and flakes, painted behind the cloth) belongs to the billow only. It is a
  group of its own so that reduced motion can leave it out: the shape of the cloth and the marks say
  everything without it.
- **`strips`**, the upper ends of the board strips at the lower edge, shows during the round, not in the
  end pictures, where the boards are nailed up.

## Palette (characters and details)

The #20 palette: old John and Patch (carter.svg and dog.svg are unchanged by #74), the detail
subset above and the preview backgrounds (night and snow). Mira, Lili and Dani use the character
table of Character looks (#74).

| Role             | Hex                                               |
| ---------------- | ------------------------------------------------- |
| Night background | #1B1430                                           |
| Deep shadow      | #2E2347                                           |
| Snow / paper     | #F4E9D8                                           |
| Warm light       | #FFD166                                           |
| Fire             | #F77F00                                           |
| Brick / danger   | #D62828                                           |
| Friendly green   | #5FAD56                                           |
| Cold blue        | #4D9DE0                                           |
| Skin tones       | chosen per character, recorded in the story bible |

## Character tones

Skin, hair and blush are chosen per character and recorded in the story bible
(docs/narrative/story-bible.md). The owner approved these at the #20 style proof (2026-11-29); like
every look they stay provisional until he has seen the full set. Since #74 the family's skin and
blush are per look (worn, gaunt, mended): see "Character looks (#74)" below, which replaces the two
family rows here for Mira, Lili and Dani.

| Role             | Hex     | Used by                       |
| ---------------- | ------- | ----------------------------- |
| Family skin      | #E8B98F | #20 tone; per look since #74  |
| Family hair      | #8E4B2C | Mira, Lili, Dani              |
| Family blush     | #E8877A | #20 tone; per look since #74  |
| Old John's skin  | #C68B5E | old John                      |
| Old John's blush | #C4604C | old John (cheeks, ruddy nose) |

- One darker shade per colour: every palette colour and character tone has at most one darker
  shade, made by `tools/art/palette.ts` (same hue, lower lightness), never picked by eye. Outlines
  use it.
- Eye whites and white stubble use snow #F4E9D8, pupils deep shadow #2E2347. #000000 is never used.
- Rim: any dark part of a character (a deep-shadow coat, cap, legs or boots) may have a thin, flat
  warm-light #FFD166 or snow #F4E9D8 rim on the outer silhouette, no thicker than the outline, so
  the silhouette reads on a dark background such as the night background (owner decisions 8 b
  and 2026-11-29, #20).
- No light or snow-coloured coat on a person; the only light coat in the game is Miss Agnes's at the
  thaw. Patch's snow coat is fur, not clothing.

## Assets

- Vector first: SVG with named groups per body part (for animation). Colours: places and props
  only from the bleak set (the detail subset only inside `details`); Mira, Lili and Dani only from
  the character table of Character looks (#74); old John and Patch from the palette and the
  character tones. Raster exports when a performance test asks for it.
- Budgets: a character SVG under 60 KB, a background under 150 KB, both gzip-compressed sizes
  reported in the issue.
- Previews at phone size and 2x, on the night background and on the snow background.
- Intro stills (#66, ADR 0007): src/assets/intro/beat_1.svg to beat_5.svg are transparent
  foreground layers on the scene board, drawn over wood_road (beats 1 to 4) and cart_camp (beat 5),
  generated by tools/art/intro.ts from the cart, carter.svg and the worn look of the family
  (transforms only; old John's muffler muted to `muffler_muted`); horse, wolves, snow and props in
  the bleak set; 150 KB gzip per beat.

## Motion

- Bouncy, squash-and-stretch motion with a lively rhythm.
- Respect `prefers-reduced-motion`: large motion becomes small motion or a fade.

## UI (#54)

The DOM layer (start screen, story box, choices, settings panel, tutorial card, intro controls,
minigame host) in the bleak set. The owner approved the direction at the #54 gate (2026-12-14,
Q1 a): pale snow boards with a bold dark outline and hand-drawn corners on dark slate panels, and a
snowy pine wood behind the start screen. Source of truth: the `--pal-*` and `--ui-*` tokens in
src/ui/theme.css; tests/ui-theme.test.ts checks the rules below on the token values.

| Token             | Bleak entry                    | Used for                                              |
| ----------------- | ------------------------------ | ----------------------------------------------------- |
| `--ui-bg`         | night_slate #1D222B            | page, canvas and `theme-color`; the pressed option    |
| `--ui-surface`    | deep_slate #2E3642             | story box, settings panel, tutorial card, gear knob   |
| `--ui-text`       | frost #ECEFF1                  | text on dark; the tutorial card's Got it board        |
| `--ui-control`    | ash #D6DBDF                    | the snow board every control is made of               |
| `--ui-ink`        | night_slate #1D222B            | text and outline on a control                         |
| `--ui-accent`     | ash #D6DBDF                    | the gear and its rim, the tip card's frame and band   |
| `--ui-frame`      | mist_blue #8D99A7              | frame of the story box and the panel, scrollbar thumb |
| `--ui-lip`        | night_slate shade #15181F      | the 2 px lip under controls and panels                |
| `--ui-tip`        | lichen #6C786F                 | the tutorial card's own lip and Got it outline        |
| `--ui-focus`      | cold blue #4D9DE0 (focus only) | the focus ring (owner 2026-11-28)                     |
| `--ui-focus-edge` | night_slate #1D222B            | the dark ring next to the blue one                    |
| `--ui-scrim`      | night_slate at 80 %            | dims the story under the tutorial card and the panel  |
| `--ui-plate`      | night_slate at 88 %            | the plates under text on the start picture            |

- Colours: only bleak entries and their one shade; cold blue only in the focus ring; no warm
  accent (rust) in the UI; never #000000. No hex outside `:root` in theme.css.
- Contrast: text at least 4.5:1 on its own background (card, button, pressed option, panel, story
  box, tutorial card); the gear at least 3:1 on its knob and on `--ui-bg`.
- Plates: text on a picture always sits on a plate of at least 85 percent alpha, never on the
  picture and never with a drop shadow. The title, the heading and the note each get their own
  plate (owner 2026-12-14, Q3 a). The text reaches 4.5:1 over the plate composited on the lightest
  colour of the picture; `npx tsx tools/art/ui-measure.ts` samples it at 360 x 640, 640 x 360 and
  1280 x 720.
- Focus ring: two-tone, a blue ring with a night-slate edge next to it, so one of the two reaches
  3:1 against every control, panel, plate and picture colour around it.
- Edges: the hand-drawn look is plain CSS (uneven `border-radius`, a solid border, a lip of at
  most 2 px). A gradient, mask or image is never the only edge, so forced colours keep every border
  (`ButtonText`), the focus ring (`Highlight`), the pressed mark and the gear.
- Pressed state is never colour alone: the pressed option turns dark, gets a thicker border and a
  filled ring mark drawn in CSS.
- Targets: every control at least 44 x 44 px.
- Motion: a press moves a control down at most 2 px (onto its lip); transitions at most 160 ms
  (`--ui-quick`), no bounce curve on controls, nothing loops. The two exceptions are the gear's
  eighth turn on hover or focus (320 ms; eight teeth, so it lands on the same shape; owner
  2026-12-14, Q2 a) and the story box's fade between 90 % and 50 % on a sideways phone (200 ms,
  #150 AC 8). Reduced motion removes every transition, press shift and turn.
- Art files (tools/art/ui-art.ts writes both): src/assets/ui/settings.svg is one path in
  `currentColor`, at most 2 KB gzip; src/assets/ui/start-backdrop.svg is a CSS background only (no
  `<img>`) on the `.start-screen--art::before` layer, requested only after Pixi has loaded and
  faded in on `opacity` (`--ui-quick`, none under reduced motion), bleak set without the accent,
  no colour in the luminance band where neither half of the focus ring reaches 3:1, target 8 KB
  gzip, cap 20 KB gzip, decode plus draw under 50 ms in every
  run at 360 x 640 @2 under 4x CPU throttle (D36; `tools/art/ui-measure.ts`). Any other UI SVG at
  most 8 KB gzip.
- Story box metrics stay as #103 and tests/scene-fit.test.ts measure them (16 px text, line height
  1.5, padding 18 / 16, border 4, gap 16, Continue at least 44 px) in the upright layout.
- Story box on a phone held sideways (#139, D61): landscape, at most 480 px high and at least
  640 px wide (`SIDEWAYS` in src/game/box-layout.ts; one constant, the media query in
  src/ui/theme.css is bound to it by a test). The box is low (padding 6 / 12, border 3, line height
  1.35), Continue stands in its own column beside the text, and the choices stand side by side in
  equal cells 12 px apart (2 in 2 columns, 3 in 3, 4 as 2 x 2, 5 as 3 + 2 with the last row
  left-aligned and an empty cell). Every button stays at least 44 x 44 px, the text 16 px. The end
  line uses the full width; a trigger with a text keeps the Continue column, invisible, so the box
  does not change while a minigame runs.
- See-through story box on a sideways phone (#150, D61, D65): the box is 90 % of `--ui-surface`,
  and 50 % where it covers at least 20 % of one face (brow to chin) of Mira, Lili, Dani or Patch
  (`GLASS_FROM` and the face rows: src/game/box-glass.ts, src/game/face-cover.ts; a new pose adds
  its face row in the same pull request). The story letters have a night slate edge at both, 34
  layers of plain `text-shadow` (D66): 32 hard shadows that fill a 2 px disc (the 20 whole-pixel
  offsets, then (+-1.5px, +-1.5px), (+-2px, +-0.5px) and (+-0.5px, +-2px), so sharp tips have no
  gaps) and two `0 0 4px` layers. A 200 ms fade, none with
  reduced motion; forced colours and reduced transparency give the solid box without the edge. No
  backdrop-filter. A per-scene override (`GLASS_OVERRIDES`, "solid" or "glass" only, key: scene id
  plus line or menu) wins over the rule.
- Glass contrast gate, measured next to the letters on each see-through screen's real picture, at
  the seven device pixel ratios 2, 2.25, 2.5, 2.625, 2.75, 3 and 3.5: the lowest value is 5.5 or
  better (compared unrounded, so 5.49 fails), never under 4.5. A letter is glyph coverage of 40 %
  or more (grey-scale white on black); rim pixels of 2 to 40 % are anti-aliasing and count as
  neither; background is every pixel the letter does not touch, up to 1.5 css px from the outline
  (one stroke); the value is linear light averaged over a 1 css px circle against the letter
  colour; the lowest value over all letters counts, the lowest single device pixel is information
  (#132, addendum 2; WCAG 2.2 G18). Pure white behind the box is not the gate for glass. A scene
  that fails is set to "solid"; the definition, the thresholds, the 50 % and the edge are not
  changed to make it pass. Buttons keep their opaque fill; their text, frame and focus ring stay at
  3 : 1.
- The gate is `npx tsx tools/art/glass-contrast.ts` (by hand, not in CI; the last recorded run is
  tools/art/glass-snapshot.json). From #76 it measures every screen at the three bands, each with
  its world light and hope details, and the lowest value of all three counts. A band that fails is
  fixed by the light constants, or the scene is set to "solid"; a band that cannot be shown is an
  error, not a skip. Any change of the pixels behind the box re-runs it before
  merge: the world lights and detail groups (#76), the hope details (#75), a new pose, scene, style
  or story text. The patch picture (#89) lies above every box, so `--boxes-only` is enough while it
  reports no patch group behind the box. The stove (#166) lies behind the menus, so a change of
  `stove` or of a fire group needs the full run.
- Stacked fallback: a window under 640 px wide (a phone such as 568 x 320, and 200 % zoom or text
  size, which turns 640 x 360 into 320 x 180) keeps today's stacked box. Where the layout is
  side by side and one label needs more than 2 lines in its cell, the whole menu stacks; this is
  decided in code (src/ui/story-screen.ts, `layoutChoices`) in the same call as the change that
  needs it, never after paint. Text, buttons and frame stay inside the safe area
  (`env(safe-area-inset-*)`, at least 8 px); the gear corner stays free.
- Why 640 and not 560: the first run of tools/art/story-box.ts (develop 0.0.7 with the low box,
  EN and HU) at 568 x 320 gave a menu of 5 at 61.6 % of the height (aim 60 %, D61); the box itself
  was fine (median 20.8 %, longest 25.1 %, menu of 2 at 116 px). 640 x 360 is the narrowest
  tested window that meets every hard aim (menu of 5 at 54.8 %), so no width in between gets the
  layout untested. Phones narrower than 640 px held sideways keep the stacked box.

## Typography

Readable first: body text at least 16 px on phones, with high contrast. A decorative display
font is allowed for titles only, with a licence row in docs/asset-licenses.md. A caption that only
names the build (the version line) may be 12 px (0.75 rem), never smaller.

# Character looks (#74)

Mira, Lili and Dani are each drawn in three looks; one is shown, picked by `warmth` + `hope` +
`trust` when ink reaches the line that sets the picture (`characterLook`, `LOOK_THRESHOLDS`; never
live, never during a round). Old John and Patch have no looks. Source of truth for the tones:
`CHARACTER_SET` in tools/art/palette.ts (`npx tsx tools/art/palette.ts --table` prints this table);
a test keeps the two equal, and `allowedHexes("characters")` and `checkLooks` (tools/art/lib.ts)
check the files against it. Every tone has exactly one darker shade, made by `darkerShade()`.
"Looks" names the only looks a per-look tone may appear in; "all" tones are the same in every look.

| Name           | Hex     | Shade   | Looks                       | Role                                                                      |
| -------------- | ------- | ------- | --------------------------- | ------------------------------------------------------------------------- |
| deep_shadow    | #2E2347 | #211933 | all                         | coats, legs, boots, pupils, mouth lines; its shade outlines them          |
| snow           | #F4E9D8 | #D8B074 | all                         | eye whites, eye glints, buttons                                           |
| warm_light     | #FFD166 | #FFB302 | all                         | the thin rim on dark parts; Dani's hat (its shade outlines the hat)       |
| cold_blue      | #4D9DE0 | #2073B9 | all                         | skirts, trousers and patches                                              |
| friendly_green | #5FAD56 | #447E3D | all                         | Lili's mittens and accent                                                 |
| hair           | #8E4B2C | #663620 | all                         | family hair; its shade draws brows, hair lines and patch edges            |
| skin_worn      | #E1C2A8 | #C58956 | worn                        | skin, worn look: pale and a little grey                                   |
| skin_gaunt     | #D9CCBF | #AE9377 | gaunt                       | skin, gaunt look: paler and greyer still                                  |
| skin_mended    | #F0B98F | #E37E30 | mended                      | skin, mended look: clearly warmer                                         |
| blush_worn     | #D7A49D | #B95F53 | worn                        | cheeks, worn look: faint                                                  |
| blush_gaunt    | #CFB4B0 | #A6756D | gaunt                       | cheeks, gaunt look: barely there                                          |
| blush_mended   | #EE9382 | #E24527 | mended                      | cheeks, mended look: soft rosy                                            |
| scarf_full     | #D62828 | #9A1D1D | mended                      | Mira's scarf, mended look only (the bible brick-red)                      |
| scarf_muted    | #B3504D | #813937 | worn, gaunt                 | Mira's scarf, worn and gaunt: a faded red, not the bleak rust             |
| muffler_muted  | #BF7340 | #8A532E | none (old John, #66 stills) | old John's muffler in the #66 intro stills only (not in the family files) |

- **worn**: the base look, shown as authored, how the family starts: pale, a little grey skin and
  faint cheeks, a faint shadow under the eyes, one loose strand of hair, a small darned patch on the
  coat, the muted scarf, no smile. Reworked at the first Mira gate (owner answer of 2026-12-06 on
  #74): worn is a step below the #20 drawing, so the step up to mended reads clearly.
- **gaunt**: one step worse: paler and greyer skin, cheeks barely there, a strong shadow under the
  eyes, three loose strands of hair, shoulders lower, the coat held close, sleeves and coat hanging
  a little looser, a second darned patch, the scarf hanging longer, no smile. Never a thinner face
  or body (owner decision of 2026-12-05 on #74): the only trace of "thinner" is in the clothes.
  Tired and pale, never ill.
- **mended**: one step better, clearly: rested, clearly warmer skin and soft rosy cheeks (natural,
  never clownish: owner answer of 2026-12-07, 4b), a soft smile in the neutral face, no shadow
  under the eyes, the hair tidy, square shoulders, tidy clothes (no patch to see, the coat
  buttoned), and for Mira the full brick-red scarf. Never fuller, never cheerful or glowing.
- Lili and Dani (drawn after Mira was approved on 2026-12-07, owner round 3 answer on #74) follow
  the same rules and the same table, adapted to each child, gentler than Mira's because they are
  children:
  - **Lili**: worn has the faint eye shadow, one loose strand at the temple and a small darned
    patch (cold blue shade, brown stitches) on her blue coat. Gaunt: the stronger but smaller eye
    shadow, three strands, a second patch, shoulders lower, the coat a little looser and lower at
    the hem, the waist seam sagging, looser sleeves and the green scarf hanging longer. Mended: no
    eye shadow, tidy hair, square shoulders, the coat buttoned (no patch to see), the scarf wound
    neatly with its end tucked short, and the braids tied with small bows of her own green instead
    of the plain hair bands. Her green mittens are shared and the same in every look.
  - **Dani**: worn has the faint eye shadow, one loose strand under the hat and a small darned
    patch on his too-big coat. Gaunt: the stronger but smaller eye shadow, a second strand, a second
    patch, shoulders lower, the coat a little looser, wider sleeves and his hands pulled into them
    against the cold (no fingertips showing). Mended: no eye shadow, tidy hair, square shoulders,
    the coat buttoned (no patch to see), the too-big sleeves rolled up into neat cuffs with his
    small hands out. His #FFD166 hat is shared and the same in every look (it is also the top of
    his height, so it never moves).
  - Their neutral faces have a level mouth (Dani's #20 neutral mouth was a small smile); the mended
    smile is `look_mended_smile` as for Mira. Dani's `face_happy` lost its tongue: it was drawn in
    the old #20 blush, and the shared face groups may hold no per-look tone, so the open grin is
    deep shadow only.
- The smile (owner answer of 2026-12-07 on #74, 1b): mended alone gets a soft smile in the neutral
  face; gaunt and worn keep the level mouth of `face_neutral`. The smile is the one look group
  that is not a part variant: `<g id="look_mended_smile" display="none">`, a direct child of
  `face_neutral`, no `data-pivot`, no `transform`, no nested look group, palette rules as for
  any mended variant. Its first stroke is mended skin over the level mouth, so the level mouth
  never shows beside the smile. `applyLook` shows it in mended only. Ids such as
  `look_gaunt_smile`, `look_worn_smile` or `look_*_mouth*` are not allowed (`checkLooks`).
  `face_happy` is shown only when a picture asks for it.
- Hair, eyes, clothes, Lili's green and Dani's #FFD166 hat are the same tones in every look; the
  looks differ in clothes by shape only, and patches use tones of the table.
- Accents (owner decision Q4 b): #D62828 and its shade #9A1D1D only in Mira's scarf in the mended
  look; worn and gaunt use `scarf_muted`. Old John's `muffler_muted` is drawn only in the #66
  intro stills and never in the family files; carter.svg keeps #F77F00. Both muted tones are their
  own hexes, different from the bleak `rust` (`BLEAK_ACCENT`) and every bleak-set hex, so the
  "one rust anchor per place" count never sees them.
- Id scheme: a look variant is `<g id="look_<look>_<part>">` (`<look>` gaunt, worn or mended,
  `<part>` the exact id of the #20 group it sits in), a direct child of that part group. Every
  part that holds a per-look tone (skin, blush, Mira's scarf) has variants; the set of parts is
  the same for the three looks. Worn variants carry no `display`; gaunt and mended carry
  `display="none"`. No variant has a `data-pivot` or a `transform` (the pivot stays on the part)
  or contains another look group. A part may keep shared content beside its variants; a nested
  #20 id (Lili's `accent_arm_left` and `accent_arm_right`) stays shared, outside every variant.
- The face groups (`eyes_open`, `eyes_closed`, `face_neutral`, `face_happy`, `face_worried`)
  get no variants (the mended smile above is the one exception): the face outline, eye and mouth
  positions and the head pivot are the same in every look, and tired eyes are a shadow drawn
  inside the head variants, under the eye groups.
- Posture changes stay inside the body, arm and leg variants with the pivots unchanged; the top of
  the head and the feet line do not move, so each look's height is within 1 percent of worn
  (tools/art/looks.ts).
- The gaunt and mended variants are built from the worn variant by tools/art/character-looks.ts:
  edit the worn art in the SVG and the per-look differences in the script, then re-run.
- 12+ checklist for every look (#74 AC 6): no visible ribs or bones, no hollow skull face, no
  bruises, wounds or tears, no dirt that could read as blood, no child who looks ill or in danger;
  the children's gaunt look is tired and pale, not starved; Dani's phase 4 fever is not shown or
  pre-empted by any look.

# Poses (#103)

A pose picture is one still figure or group in its own file, src/assets/characters/<id>.svg, with
the id of the story's `cast` tag (`family_huddle`, #109, is the first). It is shown in place of the
standing figures and is never animated. Everything above holds; these rules are added:

- Sheet: `viewBox="0 0 1600 1200"`, the scale of `mira.svg`, ground line at y 800 (an outline may
  reach 806), the middle of the figure at x 800. Nothing that belongs to one place or time of day:
  no light, no seat, no ground shadow. No readable letters, `defs`, gradient, filter or mask.
- The first comment of the file starts with the file name and a colon, because the measuring tool
  reads it, and it names the issue. `checkLooks` reads a bare issue number of three digits as a
  short colour, so write `#109-family-huddle` and not the number alone.
- Groups: each part is a direct child of the svg. In a group picture the part has the name of the
  person in front (`mira_head`, `lili_body`); a single pose keeps the ids of the standing file. A
  part that does not show is not drawn and has no group. No `data-pivot`.
- Looks: the id scheme of Character looks, `look_worn_mira_head`, `look_gaunt_mira_head`,
  `look_mended_mira_head`. A shared thing, like the blanket, has look variants too. What is the same
  in every look (Lili's braids, the folds) is drawn once, beside or outside the variants: the hidden
  looks cost load time. Hair that lies between the face and the cheeks splits the head into two
  part groups, `mira_head` and `mira_face`. Heads are taken from the standing files, so they stay
  the same people; a move or tilt is a `transform` on the part group, never on a look group.
- A pose never changes its face. An open face has only `eyes_open` and `face_neutral` (with
  `look_mended_smile`); a figure from behind has no face group; a sleeping one only `eyes_closed`.
  There is no `face_happy` or `face_worried` in a pose file. Eyes hidden by hair, a hat or a coat
  are not drawn, and the header comment says so.
- The gaunt and mended variants are built by tools/art/poses/<id>.ts from the worn art.
