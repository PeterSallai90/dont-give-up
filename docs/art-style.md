# Art style

Status: first draft (2026-11-24). The owner confirms or changes the look after the first visual
prototype; until then these rules are the brief.

## Direction

A colourful take on 1930s "rubber hose" cartoons: bendy limbs without elbows, round shapes,
big expressive eyes, white gloves are optional, bouncy motion. Unlike the black-and-white
originals, the palette is warm and rich. Mood: winter cold outside, warm light inside; hope grows
as the manor is rebuilt, and the colours grow warmer with it.

Original characters only. Never copy, trace or closely imitate existing cartoon characters,
studios' signature designs or other games.

## Shapes and lines

- Bold, clean outlines (2 to 4 px at 1x phone size), slightly darker than the fill, not pure black.
- Simple flat fills with at most one shade tone per colour; no gradients on characters.
  Backgrounds may use soft gradients for light and sky.
- Readable silhouettes: every character and interactive prop is recognisable as a solid shape.
- Interactive objects have a slightly thicker outline than decoration.

## Palette (starting point)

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

- Vector first: SVG with named groups per body part (for animation), colours only from the
  palette and the character tones above. Raster exports when a performance test asks for it.
- Budgets: a character SVG under 60 KB, a background under 150 KB, both gzip-compressed sizes
  reported in the issue.
- Previews at phone size and 2x, on the night background and on the snow background.

## Motion

- Bouncy, squash-and-stretch motion with a lively rhythm.
- Respect `prefers-reduced-motion`: large motion becomes small motion or a fade.

## Typography

Readable first: body text at least 16 px on phones, with high contrast. A decorative display
font is allowed for titles only, with a licence row in docs/asset-licenses.md.
