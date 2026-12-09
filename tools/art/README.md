# Art tools

Helper scripts for the art issues (#20 and followers). They are not part of `npm run check` or the
build and add no dependency. Run from the repository root with Node 24 and tsx.

| Script             | Run                                                                                                                                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| palette.ts         | `npx tsx tools/art/palette.ts [--scope base\|details\|palette\|characters] [--table] [#RRGGBB...] [svg...]`                              | The colour scopes (ADR 0006): `BLEAK_SET` (named entries, `BLEAK_ACCENT` the muted warm accent), `DETAIL_WARM` (old palette roles for #75 details) and `allowedHexes(scope)`, each colour with its one darker shade. Scope base (default) is the bleak set, details adds the warm subset, palette is the #20 palette and skin tones (old John, Patch), characters is the post-#74 character table `CHARACTER_SET` of Mira, Lili and Dani (`--table` prints it as Markdown for docs/art-style.md). Extra #RRGGBB arguments get shades too; with files, flags hexes outside the scope (exit 1). The CLI runs only when executed directly, so tests import the scopes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| gzip.ts            | `npx tsx tools/art/gzip.ts <svg...>`                                                                                                     | Gzip level 9 size per file against the budget (60 KB character, 150 KB under `scenes/` or `intro/`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| groups.ts          | `npx tsx tools/art/groups.ts <svg...>`                                                                                                   | Named groups, pivots, hidden groups; the #20 group contract by file name (mira, lili, dani, carter, dog; Patch has four legs, no accent); fails on missing groups, limbs without data-pivot, groups that must start hidden but do not, `<image`, duplicate ids.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| measure.ts         | `npx tsx tools/art/measure.ts mira.svg lili.svg dani.svg dog.svg ...`                                                                    | Bounding-box height as % of the first file (ranges from #20; Patch: feet line of the whole figure to the top of his body group alone), pairwise silhouette difference (min 25 %).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| preview.ts         | `npx tsx tools/art/preview.ts <issue> <step> --scene s.svg [--readout] [--actor mira.svg] --chars a.svg b.svg` / `--looks --chars a.svg` | PNGs in `previews/<issue>/<step>/` (git-ignored): scene 360x640 and 640x360 at 1x and 2x, the 360x640 view framed on night and snow, four crops (9:16, 16:9, 9:20, 20:9) with the 540x720 core guide, character sheet and viewport previews on night and snow, silhouette sheet. `--looks` (#74): instead of the sheets, each character in gaunt, worn and mended side by side at phone size (Mira 240 px) on night and snow at 1x and 2x, and a 360 px high strip; with two or more files also `looks-compare-<bg>.png` (a row per file at one scale, for a before and after).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| pixi-check.ts      | `npx tsx tools/art/pixi-check.ts [--look gaunt\|worn\|mended\|all] <svg...>`                                                             | Pixi 8 load check: the whole file and every contract group alone (through isolateGroup), by the texture route and the GraphicsContext route; fails only on texture-route errors, reports GraphicsContext findings and whether it honours display="none". `--look` (default all): a file with look variants is set to each chosen look first (applyLook), so every look is loaded whole and per group.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| scene-box.ts       | `npx tsx tools/art/scene-box.ts [--png out.png] [scene.svg]`                                                                             | #81 AC 5 measuring step (manual, not CI; the tester pastes the output into the pull request's test report), cabin.svg by default: the box of `wall_hole` alone (pixels at least half covered, so strokes count) and of each hidden `detail_patch_*` group shown alone (sag, drop and shade copy included) against the owner-approved box x 420 to 608, y 279 to 384 (issue #81, comment 7546538434); the opening `wall_hole_fill` at least 164 x 52 and the frame at least 8 on every side; for information only, how much of the opening's width the portrait crop x 523 to 1077 shows. `--png` writes the composed picture round the box (light included) for the open hole and each patch (`out-open.png`, `out-poor.png`, ...). Exit 1 when a number misses.                                                                                                                                                                                                                                                                                                                                                                          |
| patch-cover.ts     | `npx tsx tools/art/patch-cover.ts [scene.svg]`                                                                                           | #81 AC 6 cover measurement (manual, not CI; ADR 0006 point 7), cabin.svg by default: one mask render of an in-memory copy (the file is never written) with `wall_hole_fill` in the marker #FF00FF at opacity 1 and the `wall_hole_view_` elements and the `light` layer hidden, the whole board at 1600 x 1200; counts the marker pixels (within 16 in each of R, G and B) with no patch shown (N0) and with each `detail_patch_*` shown (N1) and prints the open share N1 / N0 against good 0, fair 0 (tolerance 10 percent), poor 25 to 40 percent. N0 of 0 is an error; exit 1 on a miss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| places.ts          | `npx tsx tools/art/places.ts [name...] [--uncut]` / `--sign`                                                                             | Generates the #65 places (src/assets/scenes: cabin, wood_road, cart_camp, wood_path, wood_clearing, cabin_loft, manor_gate, manor_gate.hu, default) and src/assets/props/cart.svg in the bleak set (wood_path was the palette proof, approved 2026-11-30): pines, dead trees, fog bands, long shadows, planks, the cart parts shared byte for byte with cart_camp, and the gate letters as paths. Colours come only from lib.ts and palette.ts (no hex in the script); every file gets the top-level `details` group, empty except in the cabin, which holds the three hidden `detail_patch_poor`, `detail_patch_fair` and `detail_patch_good` groups over `wall_hole`, the hole in the wall (#81, ADR 0006 point 7). Edit the script and re-run; `--sign` prints the measured sign width, cap height and stroke. cart_camp, wood_path and wood_clearing get the #79 cut on the generated markup (leaves measured fully hidden dropped by fingerprint, neighbouring paths with the same opaque fill merged, path data in whole units; the focal objects untouched); `--uncut` writes them without it, to measure the hidden leaves again. |
| looks.ts           | `npx tsx tools/art/looks.ts mira.svg [lili.svg dani.svg]`                                                                                | Character looks check (#74 AC 1 to 4, 17): gzip size against 60 KB, `checkLooks` problems, each look's height as % of worn (limit 1 %), and the pixel difference of each pair of looks at 360 px height over the union of the non-transparent pixels (minimum 3 %, channel tolerance 8, alpha 64). The limits are constants at the top of the script. Exit 1 on any limit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| character-looks.ts | `npx tsx tools/art/character-looks.ts mira [lili dani]`                                                                                  | Builds the gaunt and mended look variants of a family character from its worn variant (`LOOKS_BY_CHARACTER`: recolour by tone name, moves, dropped lines, exact replacements, added elements). The first run moves each listed part's content into `look_worn_<part>`. Edit the worn art in the SVG and the differences in the script, then re-run; an edit whose anchor is missing stops the script.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| intro.ts           | `npx tsx tools/art/intro.ts` / `--check`                                                                                                 | Generates the five #66 intro still layers (src/assets/intro/beat_1.svg to beat_5.svg, ADR 0007) from cart.svg, cart_camp.svg's cart group, carter.svg (muffler muted to `muffler_muted`) and the worn look of mira.svg, lili.svg and dani.svg, by transforms only; draws the horse, harness, wolves, snow, rock sliver and stars (palette.ts colours only); new figure shapes sit in `<g data-new="...">`. `--check` checks the files on disk and prints group boxes, wolf foot distances and overlaps, gzip sizes and the data-new list (exit 1 on any problem). Edit the script and re-run; a change in a source file is one re-run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| intro-rules.ts     | (library)                                                                                                                                | The #66 rules, pure: `INTRO_FILES`, `INTRO_GROUPS`, `BEAT_GROUPS`, `LIMITS`, `checkIntroDir` (AC 1) and `checkIntroBeat` (AC 1 to 4, 6, 7, 9, 11 to 13, 18, 19 arms); every problem names the file, the rule and the element, path or colour. Used by intro.ts and the Vitest checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| raster.ts          | (library)                                                                                                                                | Shared rendering helpers for looks.ts and preview.ts: figure bounding box, crop to a viewBox, RGBA pixels at a given height.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Notes

- --readout (with --scene) measures the base as drawn (no tint) at 800x600 (#65 AC 7): the core
  readability, the share of the 540x720 core (x 265 to 535, y 120 to 480) above WCAG relative
  luminance 0.35, marked pass at 15 % (a proposal the owner approves on the proof), and the dark
  share of the whole board (below 0.10, information only). It writes `readout-800x600.png`: the
  board and its luminance map side by side with the core guide.

- --actor draws a character (same viewBox as the board) in the scene, in both viewports and all four
  crops.
- measure.ts and preview.ts start their own headless Edge with a temporary user-data-dir and a free
  debugging port, and stop only that process by PID. They never touch other browsers. Set
  `EDGE_PATH` if Edge is not in a standard place.
- Character files must share one viewBox so equal heights keep the real size ratios.
- Geometry helpers in lib.ts (#66, pure, no canvas): `parseTransform`, `flattenPath`, `groupBox`
  (all transforms from the root, plus half the stroke width), `overlapShare`, `strokeCoverage` (the
  share of a box's grid cells on a group's drawn strokes), `drawnOverlapShare` (the share of one
  group's drawn fills and strokes, sampled at cell centres, that lies on another group's, across
  two files; box cull first), `drawnMask` (the same raster for a box) and `leafSignatures` (leaf
  markup, id removed, wrappers ignored: equal signatures mean the same drawing).
- Intro still layers (#66, ADR 0007): the direct children of each beat root are groups from one
  fixed set, one meaning in every file; paint order is free per beat.

  | id                     | what                                                                                | 1   | 2   | 3   | 4   | 5   |
  | ---------------------- | ----------------------------------------------------------------------------------- | --- | --- | --- | --- | --- |
  | `snow`                 | drifts, the beat 1 drift over the rock base, puffs, the one flake (no falling snow) | opt | opt | opt | opt | opt |
  | `rock_sliver`          | the grey sliver the wheel scrapes free                                              | -   | req | -   | -   | -   |
  | `wolves`               | `wolf_1` to `wolf_3` only                                                           | -   | -   | req | req | -   |
  | `reins`                | `rein_near` and `rein_far` only, horse's head to John's hands (bleak tones)         | req | req | -   | -   | -   |
  | `harness`              | the collar, the loose straps of beats 3 and 4; the one rust group outside the cart  | req | req | req | req | -   |
  | `horse`                | `horse_*` parts, `horse_head` with data-pivot                                       | req | req | req | req | -   |
  | `cart`                 | cart.svg children behind the riders (beats 3 and 4: cart_camp's whole cart group)   | req | req | req | req | -   |
  | `cart_front`           | cart.svg children painted over the riders, same transform and pivot                 | opt | opt | opt | opt | -   |
  | `carter`               | old John                                                                            | req | req | req | req | -   |
  | `mira`, `lili`, `dani` | one group each, never a `family` group; beats 3 to 5 in front of the cart (AC 20 c) | req | req | req | req | req |
  | `stars`                | round Mira's head, data-pivot at its centre                                         | -   | -   | -   | -   | req |

  Inside a figure every id is `<figure>_<part>` (`mira_head`, `carter_arm_left`); part ids keep
  their source data-pivot, written in the parent's user space. No `look_*` id, no display="none",
  no visibility. A cart.svg child carries an own transform (beats 1 and 2: shafts, lantern; beat 2
  also tarp, trunk, rope) only on a wrapper inside it, so the part keeps its id and paths.
  Round 6 of the style gate (owner answer to round 5, 2026-12-07; drawing only):
  - Sizes: the horse is drawn at `HORSE_S` (0.86) and every person at `FIG` (0.64) in every beat;
    the round 5 horse scales (1.06 in beat 3, 1.05 in beat 4) and John's 0.72 in beat 4 are gone.
  - Collar (beats 1 to 3): it lives in the neck's frame (`collarFrame`, centred on the neck's
    cross-section near its base, long axis crest to throat) and only its near half is drawn, as a
    closed band (`nearHalf`, a `<polygon>` in rust with a buckle-grey hame and a terret ring);
    the far half is hidden by the neck, so the ring reads as round the neck, not beside it. The near
    shaft ends at the hook on the hame (`COLLAR_HOOK`).
  - Beat 3: the horse at normal size stands tilted 14 degrees with the neck carried higher; the
    near shaft tip hooks on the upper part of the hame (`COLLAR_HOOK_B3`) so the far tip, fixed 22
    higher by cart_camp, passes above the crest instead of over the head; the box starts at x 1060
    or less (AC 9 a3). Beat 4: the gallop is a little longer so the box stays at least beat 3's.
  - Reins (beats 1 and 2, rounds 6 to 8): `rein_near` leaves the buckle-grey bit ring at the corner
    of the mouth (`BIT`, in the harness group), runs back along the jaw below the eye (`JAW`) and
    over the near side of the neck to John's right hand. `rein_far` runs from the far-side bit ring
    (`FAR_REIN`) along the far side of the horse to his left hand and is drawn only where it shows
    outside the horse and the harness (`visibleRuns`, one stroke of one or more pieces), because
    both reins stay in the one `reins` group painted after the horse. Beat 1: a short piece under
    the jaw (`FAR_JAW`) and the line from behind the horse's back. Beat 2: a single line, no jaw
    piece, that comes out from behind the upper neck just below the ears (`B2_FAR_DIP`,
    `B2_FAR_DROP`).
  - Beats 3 and 4: Mira lies face up with open, dazed eyes (`eyes_open`, `face_neutral`); the
    back-of-head shape (`data-new="back_of_head"`) is gone: it read as a stranger's head.
  - Beat 5: the five stars sit on a tight ring round Mira's head (`STAR_RING`, `STAR_ANGLES`).
    Round 5 of the style gate (owner answer to round 4, 2026-12-07; drawing only):
  - Shaft rig, beats 1 and 2: cart.svg's `shafts` part keeps its leaves and order, each shaft on its
    own wrapper (`shaftRig`): the near shaft keeps its start at the cart and ends on the collar at
    the horse's shoulder (a similarity transform), the far shaft starts 26 higher at the cart and
    joins the near one before the rump (least-squares affine), so the horse stands between them.
    The harness (`harnessRig`, beats 1 to 3) is the back band with its saddle pad and the tug loop
    round the near shaft (bleak leather tones) and the collar (rust) round the neck, with a hook at
    the shaft end. No harness shape reaches the luggage (AC 21 d): an open stroke has no end in the
    trunk or tag box, a closed shape has no drawn overlap with the trunk or tag.
  - Beat 3: the horse (scale 1.06, tilted 7.5 degrees with the shafts, legs turned back upright)
    stands on the far slope of the hump with the collar between cart_camp's two shaft tips; the far
    shaft lies above its back, the near shaft along its flank. Beat 4: horse scale 1.05 and a longer
    gallop (at least beat 3's box), 22 past R. John's arms are both full size: the right hand grips
    the mane across his chest, the left holds his cap on (that arm foreshortened along its length
    only, hand unscaled); he sits further back (seat at horse x 74).
  - Beat 5: Lili and Dani kneel on two legs each: `data-new="kneel_leg_left"` and
    `"kneel_leg_right"` are the source legs' three trouser strokes on a bent curve (thigh down to
    the knee on the snow, shin back along it), with the source boots turned toes down behind the
    knees (sole to the back); the far leg a little behind and higher.
    Round 4 of the style gate (owner answer of 2026-12-07 and its addition; drawing only, the
    rules below are unchanged except where the owner overrules them):
  - Beat 1: John sits higher on the box seat (`JOHN_SEAT`), with one new hose arm from each
    shoulder (`data-new="arm_hose_right"`, `"arm_hose_left"`, carter.svg's sleeve strokes) and
    carter.svg's hands moved to the new wrists, in front of his chest over the trunk lid. Beat 2:
    carter.svg's arms turned at the shoulder only, one up on each side of his head, painted behind
    it.
  - Reins (beats 1 and 2): `rein_near` leaves the bit ring on the visible cheek and crosses the near
    side of the neck to John's right hand; `rein_far` first showed behind the head at the poll
    (round 4; replaced in rounds 6 to 8, see above).
  - Beat 4: John sits astride; his far leg is hidden behind the horse (not drawn), his near leg
    hangs down the horse's side, one hand holds his cap and the other braces on the horse's back.
  - Beats 3 and 4: the family lies in front of the cart, painted over it (owner addition).
  - Round 9 rules (BA decision on #66, comment 7495269990, the owner's "2 OK"; replace the round 8
    0-percent rule): AC 20 (c) "in front of the cart, not under it". The cart is the beat's own in
    beats 3 and 4 and cart_camp's in beat 5; its groups are `cart_body`, `wheels`, `tarp`
    (hanging sheet included) and `trunk`. For each of `mira`, `lili`, `dani`: (i) beats 3 and 4
    only, the figure is painted after every cart group (message "paint"); (ii) its drawn shapes
    overlap the tarp's by 0 percent (`drawnOverlapShare`, 2-unit cells; message "tarp"; overlap
    with body, wheels and trunk is allowed); (iii) its foot point (box bottom) is at or below the
    wheels' lowest y minus 12 (message "foot"); (iv) its box touches or overlaps a cart group box
    (message "touch"). AC 9 (a): in beats 3 to 5 the family lies in x 462 to 1138 (box top above
    y 800); beats 1 and 2 keep the x 530 to 1070 core.
  - Beat 5: Lili and Dani kneel (one leg's trousers as the thigh down to the knee, the other leg
    as the shin lying behind, sole up; Dani's short trousers drawn longer by a scale), Lili in front
    of Mira, who still lies.
    Round 3 of the style gate (owner answer of 2026-12-07, BA decisions after it; checked by
    intro-rules.ts, supersedes the round 2 numbers below where they differ):
  - Reins (AC 21, AC 22, beats 1 and 2): the top-level `reins` group holds exactly `rein_near` and
    `rein_far`; each starts within 12 of the `horse_head` box (starts at least 8 apart) and ends
    within 6 of one of John's two hands (carter.svg's #C68B5E hand paths, turned at the shoulder
    only); no end in the trunk or tag box; bleak tones, never rust. Harness (AC 21 d, any shape): a
    line, polyline or open path has no end in the trunk or tag box; a rect, circle, ellipse, polygon
    or closed path has no drawn overlap with the trunk or tag.
  - Wolves (AC 6): beat 3 strip from x 1056, beat 4 from x 904 and each wolf at least 40 left of
    John; in beat 4 no overlap with horse or carter; in every beat no overlap with a family figure
    and at least 300 from wolf foot to family foot. Two wolves overlap by at most 50 percent of the
    smaller box.
  - Beat 4 (AC 7): R is the right edge of cart_body, wheels and cart_camp's `rock` path leaves; the
    horse starts between R and R + 25, overlaps none of cart_body, wheels, tarp, trunk and the rock,
    stays on the board with its hooves in y 640 to 880, and is at least beat 3's horse in width and
    height; John too is at least his beat 3 size and at least 50 percent over the horse; at most 25
    percent of the strap drawing lies inside the horse box.
  - Ground contact (AC 18, beats 3 to 5): G is the bottom of the `wheels` group. Every figure and
    every heap needs a flat contact shape (a heap or a figure sunk into a heap no longer counts,
    code-review finding) and its bottom edge within 12 of G, or resting on a bed or heap whose
    bottom is.
  - Beat 3 hands (AC 19): no hand of John within 4 of the cart_body outline.
  - Family (AC 20, beats 3 and 4): `mira`, `lili`, `dani` lie where they are in beat 5 (box centre
    within 24 in x, bottom within 12 in y), no closed-eye shapes and no injury shapes, and no
    overlap with John, the horse or the wolves (the round 3 sheet and paint-order rules are gone,
    see round 9 above).
    Round 2 of the style gate (owner answer of 2026-12-07; checked by intro-rules.ts):
  - Wolves (AC 6): each `wolf_n` is a group of two paths with the same outline, a wide-stroke
    outline under a flat fill (one outline round the union, no inner lines), built in intro.ts from
    simple parts (ellipses, tapered limbs, ruff tufts): beat 3 a sitting wolf staring at John and a
    howler, beat 4 two standing wolves setting off to the right. 100 to 144 units tall, strip x 1056
    to 1138, feet y 600; the far shaft (y about 578 to 600) hides their paws.
  - Beat 4 (AC 7): the horse box is at least 70 percent of beat 3's horse box in width and height
    (the runner passes beat_3.svg as `IntroSources.beat3`), inside x 880 to 1138 and y 640 to 860,
    head tip x 1070 to 1138; John is at least 150 tall, inside x 880 to 1070, top at y 560 or more,
    and overlaps the horse box; at most 25 percent of the drawn strap area (strokeCoverage, group
    box padded by 10) lies inside the horse box. Box limits allow 0.01 units of rounding slack.
  - Beat 3 arms (AC 19): John's arms are a new hose in `data-new="arm_hand_*"` (carter.svg's three
    arm strokes and tones, from carter.svg's shoulder point) with carter.svg's own hand paths moved
    to the new wrist by a transform. Arm shapes are allowed in beat 3 only.
  - Ground contact (AC 18, beat 5): every shape directly or deeper under the top-level `snow`
    group is a snow part, with its board box (transforms and half the stroke applied). A part at
    most 14 units tall is a flat contact shape (a snow bed or shadow); a taller one is a heap.
    `mira`, `lili`, `dani` (whole group boxes) and every heap need (a) a contact shape (for a heap:
    a flat one) at least 70 percent of their width, its centre x within 20 percent of their width of
    theirs, their bottom edge inside it and the shape reaching their lowest 15 percent, or (b) to
    sit with their centre x over a bigger, non-flat heap and their bottom edge at least 8 units
    below its top and not below its bottom. Snow on a hat or a shoulder is therefore kept flat (14
    units or less), so it is not a heap. Same measure as tests/helpers/intro.ts (contactGap,
    snowParts). Pan for #19: layer and backdrop share the board and one cover fit; move, shake and
    scale them together (one container), never one alone in beats 2 to 4 (the wheel stands on the
    backdrop's rock), and pan only inside the part of the board the current aspect crops away.

- Pure logic (shade, ratio, difference, group check, look rules, applyLook, pixelDifference) is in
  lib.ts and tested in tests/art-tools.test.ts and tests/art-looks-tools.test.ts.
- Character looks (#74): a look variant is `<g id="look_<look>_<part>">` (`<look>` gaunt, worn or
  mended; `<part>` the #20 group it sits in), a direct child of that part group; worn has no
  `display`, gaunt and mended have `display="none"`; no `data-pivot` or `transform` on a
  variant, no nested look group, no variants on the face groups, the same part set for all three
  looks. One exception: mended's soft smile, `<g id="look_mended_smile" display="none">` directly
  in `face_neutral` (no other smile or mouth look group). Full rules: docs/art-style.md "Character
  looks (#74)". `isolateGroup` drops
  `display="none"` only on the target and its ancestors, so hidden variants inside a part stay
  hidden when the part is checked alone.
