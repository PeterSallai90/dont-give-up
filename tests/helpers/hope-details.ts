// The hope details of #75: the direct children of `details` with these two id prefixes. The
// detail_patch_ groups of #81 are a third family and are never touched here.
import { byId, parseSvg, type El } from "./svg-art";

export const HOPE_PREFIX = /^detail_(steady|bright)_/;

export function hopeGroups(svg: string): El[] {
  const details = byId(parseSvg(svg), "details");
  return (details?.children ?? []).filter((c) => HOPE_PREFIX.test(c.attrs["id"] ?? ""));
}

/** The text of the picture with the hope detail groups cut out: everything else stays as it is. */
export function withoutHope(svg: string): string {
  return [...hopeGroups(svg)]
    .sort((a, b) => b.start - a.start)
    .reduce((s, g) => s.slice(0, g.start) + s.slice(g.end), svg);
}
