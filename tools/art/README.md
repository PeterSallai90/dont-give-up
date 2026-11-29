# Art tools

Helper scripts for the art issues (#20 and followers). They are not part of `npm run check` or the
build and add no dependency. Run from the repository root with Node 24 and tsx.

| Script        | Run                                                                                                | What it does                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| palette.ts    | `npx tsx tools/art/palette.ts [#RRGGBB...] [svg...]`                                               | Every palette and skin colour with its one darker shade; extra #RRGGBB arguments (hair brown, blush) get shades too; with files, flags hexes outside all.                                                                                                                                                                                                                 |
| gzip.ts       | `npx tsx tools/art/gzip.ts <svg...>`                                                               | Gzip level 9 size per file against the budget (60 KB character, 150 KB under `scenes/`).                                                                                                                                                                                                                                                                                  |
| groups.ts     | `npx tsx tools/art/groups.ts <svg...>`                                                             | Named groups, pivots, hidden groups; the #20 group contract by file name (mira, lili, dani, carter, dog; Patch has four legs, no accent); fails on missing groups, limbs without data-pivot, groups that must start hidden but do not, `<image`, duplicate ids.                                                                                                           |
| measure.ts    | `npx tsx tools/art/measure.ts mira.svg lili.svg dani.svg dog.svg ...`                              | Bounding-box height as % of the first file (ranges from #20; Patch: feet line of the whole figure to the top of his body group alone), pairwise silhouette difference (min 25 %).                                                                                                                                                                                         |
| preview.ts    | `npx tsx tools/art/preview.ts <issue> <step> --scene s.svg [--actor mira.svg] --chars a.svg b.svg` | PNGs in `previews/<issue>/<step>/` (git-ignored): scene 360x640 and 640x360 at 1x and 2x, four crops (9:16, 16:9, 9:20, 20:9) with the 540x720 core guide, character sheet and viewport previews on night and snow, silhouette sheet.                                                                                                                                     |
| pixi-check.ts | `npx tsx tools/art/pixi-check.ts <svg...>`                                                         | Pixi 8 load check: the whole file and every contract group alone (through isolateGroup), by the texture route and the GraphicsContext route; fails only on texture-route errors, reports GraphicsContext findings and whether it honours display="none".                                                                                                                  |
| places.ts     | `npx tsx tools/art/places.ts [name...]` / `--sign`                                                 | Generates the #65 places (src/assets/scenes: wood_road, cart_camp, wood_path, wood_clearing, cabin_loft, manor_gate, manor_gate.hu, default) and src/assets/props/cart.svg: pines, planks, the cart parts shared byte for byte with cart_camp, and the gate letters as paths. Edit the script and re-run; `--sign` prints the measured sign width, cap height and stroke. |

Notes

- --tint (with --scene) writes `tint-<w>x<h>@<s>x.png`: steady, low (#A8B8D8) and bright (#FFE8C0)
  side by side at 640x360 and 360x640, 1x and 2x, and prints the dark share per band (WCAG
  relative luminance below 0.10, whole board at 800x600). The tints are the #65 AC 7 preview
  fixture (PREVIEW_TINTS in lib.ts), not the game's values.

- --actor draws a character (same viewBox as the board) in the scene, in both viewports and all four crops.
- measure.ts and preview.ts start their own headless Edge with a temporary user-data-dir and a free
  debugging port, and stop only that process by PID. They never touch other browsers. Set
  `EDGE_PATH` if Edge is not in a standard place.
- Character files must share one viewBox so equal heights keep the real size ratios.
- Pure logic (shade, ratio, difference, group check) is in lib.ts and tested in
  tests/art-tools.test.ts.
