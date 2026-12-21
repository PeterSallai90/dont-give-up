// A big scene picture can be loaded in two parts, each decoded in its own browser task (#93, D36
// per part). The split is pure text work: no Pixi, no DOM. The cut is a fixed row of the list,
// chosen in development with tools/art/svg-cut.ts and proved by a test, so the game does not
// search for it at run time.

export interface SvgCut {
  /** Part 2 starts at the element with this id. */
  readonly before: string;
  /**
   * Ids of the groups around the cut, outermost first: closed at the end of part 1 and opened
   * again at the start of part 2. Each must be a plain group with no attribute except its id.
   */
  readonly inside: readonly string[];
}

/** The pictures that load in two parts. A file not on this list loads as one, as before. */
export const TWO_PART_FILES: ReadonlyMap<string, SvgCut> = new Map([
  ["wood_path.svg", { before: "pines_left", inside: ["mid"] }],
]);

/** One tag of an SVG text, with where it sits in the text. */
export interface SvgTag {
  readonly name: string;
  readonly close: boolean;
  readonly self: boolean;
  /** The text between the name and the end of the tag. */
  readonly attrs: string;
  readonly id: string | undefined;
  readonly start: number;
  readonly end: number;
}

const TAG = /<!--[\s\S]*?-->|<(\/?)([A-Za-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gu;

/** Every tag of the text in order (comments are skipped). */
export function scanTags(svg: string): SvgTag[] {
  const out: SvgTag[] = [];
  for (const m of svg.matchAll(TAG)) {
    if (m[2] === undefined) continue;
    const attrs = m[3] ?? "";
    out.push({
      name: m[2],
      close: m[1] === "/",
      self: m[4] === "/",
      attrs,
      id: /\sid="([^"]*)"/u.exec(attrs)?.[1],
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

// This rule is stricter than AC 10 on purpose: AC 10 asks only for plain groups around the cut, but
// wood_path's `far` group holds an opacity group, and the tests refuse a cut inside it. So a group
// that holds a composited group anywhere below it is never cut, even when it is plain itself.
const COMPOSED = /\s(?:opacity|filter|mask|clip-path|mix-blend-mode|style)=/u;

/** True for a group whose only attribute is id: nothing about it changes how children draw. */
const isPlainGroup = (t: SvgTag): boolean => t.name === "g" && /^\s+id="[^"]*"\s*$/u.test(t.attrs);

/** Where the picture starts: the end of the root's <defs> (or root tag), and the tags after it. */
function body(tags: readonly SvgTag[]): { root: SvgTag; headEnd: number; rest: SvgTag[] } | null {
  const root = tags[0];
  if (!root || root.name !== "svg" || root.close || root.self) return null;
  let depth = 0;
  let headEnd = root.end;
  let at = 1;
  for (; at < tags.length; at++) {
    const t = tags[at];
    if (!t) break;
    if (t.name !== "defs") {
      if (depth === 0) break;
      continue;
    }
    if (t.self) {
      if (depth === 0) headEnd = t.end;
    } else if (!t.close) depth++;
    else {
      depth--;
      if (depth === 0) headEnd = t.end;
    }
    if (depth === 0) {
      at++;
      break;
    }
  }
  return { root, headEnd, rest: tags.slice(at) };
}

/**
 * The groups around the first element with this id, outermost first, or null when there is none
 * or the cut is not safe (a group on the way that is not a plain group with an id).
 */
export function chainAt(svg: string, before: string): { chain: string[]; at: number } | null {
  const b = body(scanTags(svg));
  if (!b) return null;
  const stack: SvgTag[] = [];
  // Groups that hold, anywhere below them, a group that is composited as one (opacity, filter,
  // mask, clip, blend): a cut inside them is refused, however far from that group it lies.
  const composed = new Set<number>();
  let found: { chain: SvgTag[]; at: number } | undefined;
  for (const t of b.rest) {
    if (t.close) {
      stack.pop();
      continue;
    }
    if (t.name === "g" && COMPOSED.test(t.attrs)) for (const s of stack) composed.add(s.start);
    if (t.id === before && found === undefined) found = { chain: [...stack], at: t.start };
    if (!t.self) stack.push(t);
  }
  if (!found) return null;
  if (!found.chain.every((s) => isPlainGroup(s) && !composed.has(s.start))) return null;
  return { chain: found.chain.map((s) => s.id ?? ""), at: found.at };
}

const marked = (head: string, root: SvgTag, n: number): string =>
  head.slice(0, root.end - 1) + ' data-part="' + n + '/2"' + head.slice(root.end - 1);

/**
 * Two valid SVG texts, or [svg] when the cut is not found or is not safe. Both parts have the
 * root tag (with data-part="1/2" or "2/2") and every definition before the picture; part 1 closes
 * the groups of the cut and part 2 opens them again, so every element is in exactly one part.
 */
export function splitSvg(svg: string, cut: SvgCut): string[] {
  const b = body(scanTags(svg));
  const found = chainAt(svg, cut.before);
  if (!b || !found) return [svg];
  if (found.chain.length !== cut.inside.length) return [svg];
  if (!found.chain.every((id, i) => id !== "" && id === cut.inside[i])) return [svg];
  const head = svg.slice(0, b.headEnd);
  const one =
    marked(head, b.root, 1) +
    svg.slice(b.headEnd, found.at) +
    "</g>".repeat(cut.inside.length) +
    "</svg>\n";
  const two =
    marked(head, b.root, 2) +
    "\n" +
    cut.inside.map((id) => '<g id="' + id + '">').join("") +
    svg.slice(found.at);
  return [one, two];
}
