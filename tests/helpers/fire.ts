// The three fire groups of the cabin (#166). The old art rules open for exactly these groups, in the
// cabin only: everything else, the base stove group included, stays under them.
import { byId, parseSvg, type El } from "./svg-art";

export const FIRE_GROUPS = ["detail_fire_poor", "detail_fire_fair", "detail_fire_good"] as const;

/** The fire groups that are direct children of details. */
export function fireGroups(svg: string): El[] {
  const details = byId(parseSvg(svg), "details");
  return (details?.children ?? []).filter((c) =>
    (FIRE_GROUPS as readonly string[]).includes(c.attrs["id"] ?? ""),
  );
}

/** The cabin text with its fire groups cut out; any other file comes back as it is. */
export function withoutFire(file: string, svg: string): string {
  if (!/(^|\/)cabin(\.svg)?$/u.test(file)) return svg;
  return [...fireGroups(svg)]
    .sort((a, b) => b.start - a.start)
    .reduce((s, g) => s.slice(0, g.start) + s.slice(g.end), svg);
}
