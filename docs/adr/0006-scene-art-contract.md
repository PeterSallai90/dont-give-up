# 0006 Scene art contract: bleak base, detail groups, world light in code

- Status: Accepted (pull request for #65); amended (pull requests for #81, #76 and #166)

## Context

The owner decided on 2026-11-29 (#65, "Owner decision:") that the M1 places start bleak and eerie
and grow friendlier as `hope` rises, through a "Mix": one bleak drawing per place, a few
swappable details, and a light drawn by code on top. This replaces the first #65 delivery (one lit
picture per place and a multiply tint, owner decision 3b c of #20) and changes row D6 of
docs/decisions.md ("colourful take on 1930s rubber-hose"). The owner also chose a bleak palette
set, approved on a proof place before the other files are drawn (option b).

Four issues read the same files: #65 draws the bases, #75 fills the detail groups, #18 shows a
scene (and the per-language gate file), #76 adds the world light and shows the details per band.
Once ten files and three issues depend on the group names and the palette scopes, changing them
means touching every file and every consumer, so the contract is recorded here.

Amendment of 2026-12-08 and 2026-12-09 (#81, owner revisions of those days): the cabin picture
shows a real hole in the wall of the lodge before the patch minigame, and after it a patch that
looks as good or as bad as the result (`mg_patch` "poor", "fair" or "good"). A hole in the roof
was planned first; the owner rejected the roof placements on 2026-12-09 as not realistic and moved
the hole into the wall. The patch is a third family of details, chosen by an ink variable other
than `hope`. It uses the same contract, so this ADR is amended (points 3 and 7, the consequences
and the alternatives) instead of a new ADR. #81 draws the hole and the patches, #89 shows the
patch on screen, #75 and #76 keep the hope details.

Amendment of 2026-12-23 and 2026-12-24 (#166, owner decisions D72 and D79): after the fire minigame
the cabin picture shows the fire as the result left it (`mg_fire` "poor", "fair" or "good"). The
owner chose the stove with a round door and asked for one and the same door in all four states, so
the cold stove of the base is redrawn too. The fire is one more family of details, chosen by its
own ink variable, so the contract is amended again (points 3 and 8, the consequences and the
alternatives).

## Decision

1. Every scene file in src/assets/scenes is a complete bleak base on the 1600 x 1200 board
   (fit "cover", focal content in the centred 540 x 720 core). Its direct children are the six
   layers `sky`, `ground`, `far`, `mid`, `near`, `light` in that paint order, with no
   transform on a layer, and one top-level group `details`.
2. `light` holds only the picture's own painted cold light and shade (fog bands, long shadows,
   snow sheen, the cabin_loft `stripe`). It never holds a lit window, a flame, a glow or a house
   light. The friendlier light at higher `hope` is code (#76, `HOPE_BANDS`), never baked in.
3. `details` carries no `display`, `visibility` or `opacity`. Each detail group is a direct
   child of `details` and carries `display="none"` itself, so a whole-file render is always the
   bleak base (#18 architect note, issue comment 7263793401); in the cabin it is the base with the
   open hole in the wall (`wall_hole`, #81) and the cold stove with its door shut (#166). Three
   families, told apart by their prefix:
   - hope details, `detail_steady_<name>` and `detail_bright_<name>`, shown by the `hope` band
     (#75 fills them, #76 shows them);
   - patch details, `detail_patch_<band>` with `<band>` one of `poor`, `fair`, `good`, shown
     by `mg_patch` (#81 draws them, #89 shows them; point 7);
   - fire details, `detail_fire_<band>` with `<band>` one of `poor`, `fair`, `good`, shown by
     `mg_fire` (#166 draws and shows them; point 8).

   No other child of `details` is allowed. In #65 `details` is empty; #75 fills the hope details,
   #81 the patch details, #166 the fire details.

4. Colours come from tools/art/palette.ts in two scopes. Outside `details`: only the bleak set
   (named entries, one marked as the muted warm accent) and the one darker shade of each, made by
   the tool. Inside `details` also the warm detail subset of the old palette roles and their
   shades. Never #000000. The Vitest scene check reads these scopes from palette.ts, so
   docs/art-style.md and the check cannot drift apart. The character files keep their palette
   until #74.
5. A drawn name follows the language: `<id>.<lang>.svg` is byte-identical to `<id>.svg` outside
   its `sign` group, and #18 picks it when it exists. Letters are paths; no SVG `<text>`, fonts,
   `<image>`, `<filter>`, `<mask>` or blend modes in any scene or prop file.
6. `default` is complete with an empty `details`. Amendment for #76: the world light lies over it as
   over every other picture (first version: no light on top), so a missing picture does not jump out
   of the band. The flat colour has no light. The light has two forms, outside and inside, and the
   picture really shown decides: `cabin` and `cabin_loft` are inside, every other picture is
   outside, also `default` and an unknown place. Only low differs: outside it has its own fog and
   grey, inside it is the steady light with less light (steady times 0.80), without fog of its own
   and without a change of colour to steady. A new inside place is added to the one list in
   src/game/world-light-values.ts.
7. Patch details (amendment for #81):
   - Where the story has a patch minigame on something drawn in a place, the base draws the
     damage itself, outside `details` and in the bleak set only (point 4), and `details` holds
     exactly one `detail_patch_<band>` group for each of `poor`, `fair` and `good`. Today
     only `cabin` has them: the damage is `wall_hole`, a hole in the lodge wall, in `far` (the
     wall layer; not `light`, point 2). The id `roof_hole` is kept for the manor hall roof of
     phase 2 (the proposed `# target` tag) and is forbidden as an art id in `cabin` and
     `cabin_loft`, as are `roof_cue`, `roof_cue_gap` and `roof_cue_frost` of the first #81
     delivery.
   - The display shows at most one patch group: the one whose band equals the ink variable
     `mg_patch`, read through src/story/runner.ts (TypeScript keeps no copy). `""` or any other
     value shows none, so the open damage stays. The choice does not depend on `hope`: the patch
     group shows at every band, and the hope toggling of #76 touches only the `detail_steady_`
     and `detail_bright_` prefixes; it never hides or shows a `detail_patch_` group.
   - Paint order (#81 AC 13(b)): `details` stays the last child and paints after `light`. In the
     cabin, `light` holds `ceiling_dark_fill`, a gradient in board units from y 0 to 724
     (opacity 0.9 at the top, 0.3 at y 290, 0 at the floor line), which darkens the open hole and
     the wall round it by about 30 percent (0.38 at y 252, 0.28 at y 320). A patch painted after
     it would stay undarkened and read brighter than the wall, as if lit. Intended: a patch reads
     as part of the dull, shaded wall, never as lit. So each patch group carries the shade itself:
     its last child is a copy of its outline (the sag and the drop included) filled with the same
     gradient, `url(#ceiling_dark_fill)`. The gradient is in board units, so the shade matches
     the wall at any height, also at a place the owner approves in the placement rough. The patch
     itself is drawn in the bleak and muted tones of the boards, not darkened by hand. The world
     light of #76 goes on top of everything, base and patch alike. The owner's sign-off is made on
     the composed render (the base with `light` and the one shown patch), never on a group alone.
   - Cover measurement (#81 AC 6): one mask render, so the shade never changes what is counted.
     The fill of the opening is one element, `wall_hole_fill`, inside `wall_hole`; anything
     else drawn inside the opening (the optional pale ground band and dark trunk edge) has an id
     that starts with `wall_hole_view_`. tools/art/patch-cover.ts (manual, not CI) works on a
     temporary copy of cabin.svg, never on the file itself: it fills `wall_hole_fill` with the
     marker #FF00FF at opacity 1, hides the `wall_hole_view_` elements and the `light` layer,
     renders the whole board at 1600 x 1200 and counts the pixels within 16 of the marker in each
     of R, G and B. N0 is the count with no patch group shown, N1 the count with one patch group
     shown (its `display` toggled in the copy, as #89 does); the open share is N1 / N0. N0 of 0
     is an error. The marker is outside the palette only because it lives in the temporary copy.
   - Colours: a patch group uses the `details` scope of point 4; the damage in the base uses
     the bleak set only.
   - Place: the damage, every patch, its sag and its drip lie inside the 20:9 landscape crop
     (y 240 to 960 on the board), because the owner puts landscape before portrait (2026-12-08).
     In the cabin the hole is in the free wall left of the stove pipe. The starting box of #81
     AC 5: `wall_hole` (an opening of at least 164 x 52 and a frame of at least 8 px a side) at
     x 426 to 606, y 252 to 320, and the patch envelope x 420 to 608, y 245 to 350. The box of the
     owner-approved placement rough replaces these numbers: the technical-artist writes it on the
     issue, and the tests and tools/art/scene-box.ts use it.
8. Fire details (amendment for #166):
   - Only `cabin` has them. The base draws the cold stove (`stove`, in `mid`, bleak set only, no
     flame, glow or smoke) with its round door shut. `details` holds exactly one
     `detail_fire_<band>` group for each of `poor`, `fair` and `good`, and each draws the same
     door open, with its fire.
   - The display shows at most one fire group: the one whose band equals the ink variable
     `mg_fire`, read through src/story/runner.ts (TypeScript keeps no copy). `""` or any other
     value shows none, so the stove stays cold. The choice does not depend on `hope` or on the
     patch, and the toggling of one family never hides or shows a group of another.
   - One door in all four states (D79). The ring is a named `<circle>` without a fill and without
     a transform on it or its parents: `stove_door_ring` in the base, `fire_<band>_door_ring` in
     each fire group. Centre, radius, stroke and stroke width are the same in all four, and all
     come from one constant in tools/art/places.ts.
   - Parts of the door. In the base, `stove_door` (in `stove`) holds the hinges,
     `stove_door_plate`, the ring and `stove_door_handle`. The plate and the handle lie inside
     the outer edge of the ring, so nothing of the shut door shows beside the open one; the hinges
     show in every state. In a fire group, `fire_<band>_opening` covers the plate and the handle
     completely, and `fire_<band>_door_leaf`, the open door seen from its edge, is the same shape
     in all three.
   - Paint order in a fire group: opening, ring, leaf, shade copy, then the fire (in any order
     glow, logs or ash, `fire_<band>_embers`, `fire_<band>_flame`, `fire_<band>_flame_heart`),
     and last, only in `poor`, the smoke. The soot on the stove and the glow of `good` may lie
     behind the door; the soot over the door (`poor`) lies anywhere after the shade copy.
   - Shade: as in point 7, the group paints after `light`, so the opening, the ring and the leaf
     carry a copy of their outline filled with `url(#ceiling_dark_fill)`. Flame, embers and glow
     carry none, because they are the light. The glow is painted in the group and stays round the
     stove; it never lights a figure, and code adds no light for it.
   - Colours: a fire group uses the `details` scope of point 4, the cold stove the bleak set.
   - The three results differ in shape and size, never in colour alone (D77): poor is dull embers
     on ash, with smoke out of the door and soot; fair is one small flame on a log; good is flames
     that fill the opening and lick out over its upper edge.
   - Place: flame and embers, strokes included, lie inside the fire box x 576 to 660,
     y 540 to 700, clear of every figure. A whole fire group lies inside x 546 to 714,
     y 420 to 735, and `stove` ends at y 735 or higher up, because the highest story line box
     starts at y 747.

## Consequences

- #18 loads a whole file as one texture and gets the bleak base (in the cabin with the open
  hole in the wall) without knowing about details; #76 shows the hope details by toggling
  `display` per band before rasterising and adds the light; #89 toggles the patch detail by
  `mg_patch` the same way, so a change of `mg_patch` while the cabin is shown re-rasterises the
  scene. #166 toggles the fire detail by `mg_fire` the same way; when the fire result also changes
  the hope band, the picture is made again once for both.
- A patch result never lacks a picture: `mg_patch` values other than the three bands show the
  open damage. #21 (the patch minigame) waits for #89, so no build shows a played patch without
  its picture.
- `mg_patch` is also written by later repairs at the manor. The cabin is shown only in phase 0,
  so its patch picture is always the lodge result; a later return to the lodge needs its own
  input (story bible, `mg_patch` row). The same holds for `mg_fire`, which the fires at the manor
  write again.
- An `mg_fire` value other than the three bands shows the cold stove, so a result never lacks a
  picture.
- The round door is drawn in four places (the base and three groups). A change of its place or size
  is a change of the one constant, and the tests compare the four rings.
- A new colour in a base is an art-style change for the owner; the palette check fails on it.
- Fog and softness are drawn with gradients and opacity, not filters, so rasterising stays cheap
  and Pixi's texture route renders the file as authored.
- Pixi 8 drops group ids on load: consumers that need a group use `isolateGroup` (tools/art/lib.ts)
  or toggle the SVG source before rasterising, never DOM copies of the file.

## Alternatives considered

- One lit picture per place plus a multiply tint (#20 decision 3b c, the first #65 delivery):
  rejected by the owner after the previews ("way too bright and happy").
- Three drawn light versions per place: three times the art and the size, out of scope (#65).
- One scene file per patch state (`cabin.patch_good.svg` and so on, like the language files of
  point 5): four files identical outside the hole, multiplied by the world-light bands, and a
  change to #18; not chosen (#81, BA decision 7533321470).
- A hole in the roof or ceiling of the lodge (`roof_hole`, three placement roughs): rejected by
  the owner on 2026-12-09 as not realistic; the hole is in the wall.
- For the paint order of a patch: tones drawn one step darker by hand (they match the gradient
  at one height only, while the shade runs from about 0.39 to 0.26 over the patch envelope);
  `details` painted before `light` (changes point 1 for every scene and the hope details of
  #75); a patch left brighter than the wall. Not chosen (#81 AC 13(b)).
- A new ADR for the patch family: not chosen, because it uses the same contract (#81 AC 13). The
  same holds for the fire family (#166).
- For the lit stove (#166): an open hearth (direction A) and a stove with two openings
  (direction B), not chosen by the owner; the small rectangular door kept on the cold stove,
  rejected by the owner because no lit stove had the same door (D79).
- One shared ring element for the cold and the lit stove: simpler, but the open door is painted in
  `details`, above the base, and has to cover the shut plate, so it needs its own ring.
- No new colours, desaturation by code only (palette option a), or a palette picked without a proof
  (option c): not chosen by the owner.
