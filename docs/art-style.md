# Art style

Status: bleak direction (owner decisions of 2026-11-29, #65; decisions D6, D31 to D33). The owner
approved the bleak set, its rust accent and the 15 percent core-readability line on the proof
place `wood_path` (2026-11-30, #65). The character tones were approved at the #20 style proof;
the characters' bleak look follows in #74.

## Direction

The 1930s "rubber hose" cartoon line style: bendy limbs without elbows, round shapes, big
expressive eyes, white gloves are optional, bouncy motion.

The look follows `hope`. The world starts bleak and eerie, all hope lost: cold, washed-out,
foggy, dead trees, empty windows, long shadows and an uneasy feeling. As the player's choices and
minigame results raise `hope`, it grows friendlier: each place is one bleak drawing (the bleak
base), a few swappable details (#75) and the world light drawn by code on top (#76; ADR 0006).
Even the friendliest band is a pale winter, never sunny or saturated. The characters keep their
warm tones until #74.

Eerie is never horror content: no gore, no blood or injury, no eyes in the dark, no faces in the
trees, no figure that could read as a person or a wolf (12+, docs/vision.md).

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
  house, a stove or a hearth, so it cannot read as a lit window or a fire.
- Detail subset (`DETAIL_WARM`): warm light, fire, brick, friendly green and cold blue of the
  palette below, with their shades, are allowed only inside `details` (the swappable detail
  groups of #75), so a base stays bleak.
- Core readability (#65 AC 7, `tools/art/preview.ts --readout`): in the centred 540 x 720 core at
  least 15 percent of the pixels lie above WCAG relative luminance 0.35 (fog, snow, the light
  stripe), so a bleak base never turns into a flat dark blob. The owner approved the 15 percent
  line with the proof (2026-11-30). The dark share (below 0.10) is recorded, with no limit.

## Palette (characters and details)

The #20 palette: the characters (until #74), the detail subset above and the preview
backgrounds (night and snow).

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
every look they stay provisional until he has seen the full set.

| Role             | Hex     | Used by                       |
| ---------------- | ------- | ----------------------------- |
| Family skin      | #E8B98F | Mira, Lili, Dani              |
| Family hair      | #8E4B2C | Mira, Lili, Dani              |
| Family blush     | #E8877A | Mira, Lili, Dani (cheeks)     |
| Old John's skin  | #C68B5E | old John                      |
| Old John's blush | #C4604C | old John (cheeks, ruddy nose) |

- One darker shade per colour: every palette colour and character tone has at most one darker
  shade, made by `tools/art/palette.ts` (same hue, lower lightness), never picked by eye. Outlines
  use it.
- Eye whites and white stubble use snow #F4E9D8, pupils deep shadow #2E2347. #000000 is never used.
- Rim: any dark part of a character (a deep-shadow coat, cap, legs or boots) may have a thin, flat
  warm-light #FFD166 or snow #F4E9D8 rim on the outer silhouette, no thicker than the outline, so the
  silhouette reads on a dark background such as the night background (owner decisions 8 b and
  2026-11-29, #20).
- No light or snow-coloured coat on a person; the only light coat in the game is Miss Agnes's at the
  thaw. Patch's snow coat is fur, not clothing.

## Assets

- Vector first: SVG with named groups per body part (for animation). Colours: places and props
  only from the bleak set (the detail subset only inside `details`), characters only from the
  palette and the character tones. Raster exports when a performance test asks for it.
- Budgets: a character SVG under 60 KB, a background under 150 KB, both gzip-compressed sizes
  reported in the issue.
- Previews at phone size and 2x, on the night background and on the snow background.

## Motion

- Bouncy, squash-and-stretch motion with a lively rhythm.
- Respect `prefers-reduced-motion`: large motion becomes small motion or a fade.

## Typography

Readable first: body text at least 16 px on phones, with high contrast. A decorative display
font is allowed for titles only, with a licence row in docs/asset-licenses.md.
