# 0006 Scene art contract: bleak base, detail groups, world light in code

- Status: Accepted (pull request for #65); amended (pull request for #81)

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

Amendment of 2026-12-08 (#81, owner revision of the same day): the cabin picture shows a real hole
in the roof before the patch minigame, and after it a patch that looks as good or as bad as the
result (`mg_patch` "poor", "fair" or "good"). That is a third family of details, chosen by an ink
variable other than `hope`. It uses the same contract, so this ADR is amended (points 3 and 7, the
consequences and the alternatives) instead of a new ADR. #81 draws the hole and the patches, #89
shows the patch on screen, #75 and #76 keep the hope details.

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
   bleak base (#18 architect note, issue comment 7263793401); in the cabin that base shows the open
   roof hole (`roof_hole`, #81). Two families, told apart by their prefix:
   - hope details, `detail_steady_<name>` and `detail_bright_<name>`, shown by the `hope` band
     (#75 fills them, #76 shows them);
   - patch details, `detail_patch_<band>` with `<band>` one of `poor`, `fair`, `good`, shown
     by `mg_patch` (#81 draws them, #89 shows them; point 7).

   No other child of `details` is allowed. In #65 `details` is empty.

4. Colours come from tools/art/palette.ts in two scopes. Outside `details`: only the bleak set
   (named entries, one marked as the muted warm accent) and the one darker shade of each, made by
   the tool. Inside `details` also the warm detail subset of the old palette roles and their
   shades. Never #000000. The Vitest scene check reads these scopes from palette.ts, so
   docs/art-style.md and the check cannot drift apart. The character files keep their palette
   until #74.
5. A drawn name follows the language: `<id>.<lang>.svg` is byte-identical to `<id>.svg` outside
   its `sign` group, and #18 picks it when it exists. Letters are paths; no SVG `<text>`, fonts,
   `<image>`, `<filter>`, `<mask>` or blend modes in any scene or prop file.
6. `default` is complete with an empty `details` and no light on top.
7. Patch details (amendment for #81):
   - Where the story has a patch minigame on something drawn in a place, the base draws the
     damage itself, outside `details` and in the bleak set only (point 4), and `details` holds
     exactly one `detail_patch_<band>` group for each of `poor`, `fair` and `good`. Today
     only `cabin` has them: the damage is `roof_hole` in `far` (not `light`, point 2).
   - The display shows at most one patch group: the one whose band equals the ink variable
     `mg_patch`, read through src/story/runner.ts (TypeScript keeps no copy). `""` or any other
     value shows none, so the open damage stays. The choice does not depend on `hope`: the patch
     group shows at every band, and the hope toggling of #76 touches only the `detail_steady_`
     and `detail_bright_` prefixes; it never hides or shows a `detail_patch_` group.
   - Paint order: `details` paints after `light`, so the painted shade of the base (in the
     cabin the `ceiling_dark_fill` of `light`) falls on the damage but not on a patch. Intended:
     a patch reads as part of the dull, shaded room, never as lit. So each patch group carries
     the shade itself, as its last child a copy of its outline filled with the same shade
     gradient (`url(#ceiling_dark_fill)` in the cabin; the gradient is in board units, so the
     opacity matches the position), and keeps to bleak and muted tones. The world light of #76
     goes on top of everything, base and patch alike. Cover measurements and the owner's
     sign-off are made on the composed render (base, `light` and the one shown patch), never
     on a group alone.
   - Colours: a patch group uses the `details` scope of point 4; the damage in the base uses
     the bleak set only.
   - Place: the damage, every patch, its sag and its drip lie inside the 20:9 landscape crop
     (y 240 to 960 on the board), because the owner puts landscape before portrait (2026-12-08);
     the issue names the exact box (cabin: x 430 to 1170, y 245 to 350).

## Consequences

- #18 loads a whole file as one texture and gets the bleak base (in the cabin with the open
  hole) without knowing about details; #76 shows the hope details by toggling `display` per band
  before rasterising and adds the light; #89 toggles the patch detail by `mg_patch` the same way,
  so a change of `mg_patch` while the cabin is shown re-rasterises the scene.
- A patch result never lacks a picture: `mg_patch` values other than the three bands show the
  open damage. #21 (the patch minigame) waits for #89, so no build shows a played patch without
  its picture.
- `mg_patch` is also written by later repairs at the manor. The cabin is shown only in phase 0,
  so its patch picture is always the lodge result; a later return to the lodge needs its own
  input (story bible, `mg_patch` row).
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
  point 5): four files identical outside the roof, multiplied by the world-light bands, and a
  change to #18; not chosen (#81, BA decision 7533321470).
- A new ADR for the patch family: not chosen, because it uses the same contract (#81 AC 13).
- No new colours, desaturation by code only (palette option a), or a palette picked without a proof
  (option c): not chosen by the owner.
