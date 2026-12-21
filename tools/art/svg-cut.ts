// Where a scene picture can be cut for the two-part load (#93, used by #120 too): the element count
// and the list of safe cuts with their share. Pure text work, not shipped with the game.
import { chainAt, scanTags, splitSvg } from "../../src/game/svg-parts";

/** Every start tag except the root and the <defs> with its content. */
export function countElements(svg: string): number {
  let depth = 0;
  let n = 0;
  for (const [i, t] of scanTags(svg).entries()) {
    if (i === 0) continue;
    if (t.name === "defs") {
      if (!t.self) depth += t.close ? -1 : 1;
      continue;
    }
    if (depth === 0 && !t.close) n++;
  }
  return n;
}

/** A safe cut: part 2 starts at before, the groups of inside are closed and opened again. */
export type CutPlace = { before: string; inside: string[]; share: number };

/**
 * Every element with an id where the file can be cut safely (only plain groups around it), with
 * the share (0 to 1) of the elements that stay in part 1. The first and last elements are no cut.
 */
export function cutPlaces(svg: string): CutPlace[] {
  const total = countElements(svg);
  const out: CutPlace[] = [];
  for (const id of new Set(scanTags(svg).flatMap((t) => (t.id === undefined ? [] : [t.id])))) {
    const found = chainAt(svg, id);
    if (!found || found.chain.some((c) => c === "")) continue;
    const parts = splitSvg(svg, { before: id, inside: found.chain });
    if (parts.length !== 2) continue;
    const one = countElements(parts[0] ?? "");
    if (one > 0 && one < total) out.push({ before: id, inside: found.chain, share: one / total });
  }
  return out;
}
