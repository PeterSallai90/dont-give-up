# 0006 Scene art contract: bleak base, detail groups, world light in code

- Status: Accepted (pull request for #65)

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

## Decision

1. Every scene file in src/assets/scenes is a complete bleak base on the 1600 x 1200 board
   (fit "cover", focal content in the centred 540 x 720 core). Its direct children are the six
   layers `sky`, `ground`, `far`, `mid`, `near`, `light` in that paint order, with no
   transform on a layer, and one top-level group `details`.
2. `light` holds only the picture's own painted cold light and shade (fog bands, long shadows,
   snow sheen, the cabin_loft `stripe`). It never holds a lit window, a flame, a glow or a house
   light. The friendlier light at higher `hope` is code (#76, `HOPE_BANDS`), never baked in.
3. `details` carries no `display`, `visibility` or `opacity`. Each detail group is a direct
   child of `details`, named `detail_steady_<name>` or `detail_bright_<name>`, and carries
   `display="none"` itself, so a whole-file render is always the bleak base (#18 architect note,
   issue comment 7263793401). In #65 `details` is empty; #75 fills it.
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

## Consequences

- #18 loads a whole file as one texture and gets the bleak base without knowing about details;
  #76 shows details by toggling `display` per band before rasterising and adds the light.
- A new colour in a base is an art-style change for the owner; the palette check fails on it.
- Fog and softness are drawn with gradients and opacity, not filters, so rasterising stays cheap
  and Pixi's texture route renders the file as authored.
- Pixi 8 drops group ids on load: consumers that need a group use `isolateGroup` (tools/art/lib.ts)
  or toggle the SVG source before rasterising, never DOM copies of the file.

## Alternatives considered

- One lit picture per place plus a multiply tint (#20 decision 3b c, the first #65 delivery):
  rejected by the owner after the previews ("way too bright and happy").
- Three drawn light versions per place: three times the art and the size, out of scope (#65).
- No new colours, desaturation by code only (palette option a), or a palette picked without a proof
  (option c): not chosen by the owner.
