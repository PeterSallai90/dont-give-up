// Minimal SVG element tree for the art tests (no DOM, no canvas). Offsets index the source text.
export type El = {
  name: string;
  attrs: Record<string, string>;
  children: El[];
  start: number;
  openEnd: number;
  closeStart: number;
  end: number;
};

export function parseSvg(svg: string): El {
  const root: El = {
    name: "#root",
    attrs: {},
    children: [],
    start: 0,
    openEnd: 0,
    closeStart: svg.length,
    end: svg.length,
  };
  const stack: El[] = [root];
  const re = /<!--[\s\S]*?-->|<\/?([A-Za-z][\w:-]*)\b([^>]*)>/g;
  for (const m of svg.matchAll(re)) {
    const name = m[1];
    if (!name) continue;
    const tag = m[0];
    const start = m.index ?? 0;
    const end = start + tag.length;
    const top = stack[stack.length - 1] as El;
    if (tag.startsWith("</")) {
      const el = stack.pop() as El;
      el.closeStart = start;
      el.end = end;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of (m[2] ?? "").matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g))
      attrs[a[1] as string] = a[2] as string;
    const el: El = { name, attrs, children: [], start, openEnd: end, closeStart: end, end };
    top.children.push(el);
    if (!tag.endsWith("/>")) stack.push(el);
  }
  return root.children[0] as El;
}

export function walk(el: El, fn: (e: El) => void): void {
  fn(el);
  for (const c of el.children) walk(c, fn);
}

export function all(el: El): El[] {
  const out: El[] = [];
  walk(el, (e) => out.push(e));
  return out;
}

export function byId(el: El, id: string): El | undefined {
  return all(el).find((e) => e.attrs["id"] === id);
}

export function idsOf(el: El): string[] {
  return all(el).flatMap((e) => (e.attrs["id"] ? [e.attrs["id"]] : []));
}

export const inner = (svg: string, el: El): string => svg.slice(el.openEnd, el.closeStart);
