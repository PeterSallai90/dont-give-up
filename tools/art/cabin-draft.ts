// A draft of the cabin picture in the tools (#166): the stills (light-preview.ts, light-owner.ts)
// and the contrast tool (glass-contrast.ts) show hidden detail groups, or a whole draft file, in the
// cabin of their own temporary build. The files of the game are never written.
import { readdirSync } from "node:fs";
import { join } from "node:path";

/** The lit stove, one hidden group per band of the fire game (#166). */
export const FIRES = ["detail_fire_poor", "detail_fire_fair", "detail_fire_good"];

/** The cabin picture of a built page; its name has the hash of the build. */
export function cabinAsset(dist: string): string {
  const cabin = readdirSync(join(dist, "assets")).find((f) => /^cabin-[\w-]+\.svg$/.test(f));
  if (!cabin) throw new Error("no cabin picture in the build");
  return join(dist, "assets", cabin);
}

/** The SVG text with these hidden detail groups shown. */
export function showGroups(svg: string, ids: readonly string[]): string {
  return ids.reduce((text, id) => {
    const tag = new RegExp('<g\\b[^>]*\\bid="' + id + '"[^>]*>').exec(text)?.[0];
    if (!tag) throw new Error("no " + id + " in the cabin");
    return text.replace(tag, () => tag.replace(/\s+display="none"/, ""));
  }, svg);
}
