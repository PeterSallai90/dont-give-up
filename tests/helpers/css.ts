// A small CSS reader for the UI theme tests (#54): rules, var() resolution, colours, contrast.
import { readFileSync } from "node:fs";

export interface Rule {
  media: string | null;
  selectors: string[];
  entries: [string, string][];
}

function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === sep && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x) => x !== "");
}

function norm(sel: string): string {
  return sel.replace(/\s+/gu, " ").replace(/'/gu, '"').trim();
}

/** Expands a leading or trailing :is(a, b) into plain selectors (enough for our own rules). */
function expand(sel: string): string[] {
  const m = /^(.*?):is\(([^()]*(?:\([^()]*\)[^()]*)*)\)(.*)$/u.exec(norm(sel));
  if (!m) return [norm(sel)];
  return splitTop(m[2] as string, ",").flatMap((p) => expand((m[1] as string) + p + m[3]));
}

export function parseCss(src: string): Rule[] {
  const text = src.replace(/\/\*[\s\S]*?\*\//gu, "");
  const out: Rule[] = [];
  function walk(s: string, media: string | null): void {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf("{", i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      while (j < s.length && depth > 0) {
        if (s[j] === "{") depth++;
        if (s[j] === "}") depth--;
        j++;
      }
      const prelude = s.slice(i, open).trim();
      const body = s.slice(open + 1, j - 1);
      if (prelude.startsWith("@media")) walk(body, prelude.slice(6).trim());
      else if (!prelude.startsWith("@")) {
        const entries = splitTop(body, ";")
          .map((d): [string, string] | null => {
            const k = d.indexOf(":");
            return k < 0 ? null : [d.slice(0, k).trim(), d.slice(k + 1).trim()];
          })
          .filter((e): e is [string, string] => e !== null);
        out.push({
          media,
          selectors: splitTop(prelude, ",").flatMap(expand),
          entries,
        });
      }
      i = j;
    }
  }
  walk(text, null);
  return out;
}

export function loadCss(path: string): Rule[] {
  return parseCss(readFileSync(path, "utf8"));
}

/** The custom properties of :root (no media), resolved to plain text. */
export function rootVars(rules: Rule[]): Map<string, string> {
  const vars = new Map<string, string>();
  for (const r of rules)
    if (r.media === null && r.selectors.includes(":root"))
      for (const [k, v] of r.entries) if (k.startsWith("--")) vars.set(k, v);
  return vars;
}

export function resolve(value: string, vars: Map<string, string>, depth = 0): string {
  if (depth > 12) throw new Error("var() loop: " + value);
  return value.replace(
    /var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/gu,
    (_m, name: string, fb?: string) => {
      const v = vars.get(name) ?? fb;
      if (v === undefined) throw new Error("undefined custom property " + name);
      return resolve(v.trim(), vars, depth + 1);
    },
  );
}

/** All declarations of the rules (outside media) whose selector list has one of `sels`, in order. */
export function entriesFor(rules: Rule[], sels: string[]): [string, string][] {
  const want = sels.map(norm);
  return rules
    .filter((r) => r.media === null && r.selectors.some((s) => want.includes(s)))
    .flatMap((r) => r.entries);
}

export function lastOf(entries: [string, string][], names: string[]): string | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i] as [string, string];
    if (names.includes(e[0])) return e[1];
  }
  return undefined;
}

export function resolved(rules: Rule[], sels: string[], names: string[]): string | undefined {
  const entries = entriesFor(rules, sels);
  const raw = lastOf(entries, names);
  if (raw === undefined) return undefined;
  const vars = rootVars(rules);
  for (const [k, v] of entries) if (k.startsWith("--")) vars.set(k, v);
  return resolve(raw, vars);
}

export function px(value: string | undefined): number {
  if (value === undefined) return Number.NaN;
  const m = /(-?\d*\.?\d+)(px|rem)?/u.exec(value.trim());
  if (!m) return Number.NaN;
  return Number(m[1]) * (m[2] === "rem" ? 16 : 1);
}

export type Rgba = [number, number, number, number];

export function parseColour(value: string): Rgba {
  const v = value.trim();
  let m = /#([0-9a-f]{3}|[0-9a-f]{6})\b/iu.exec(v);
  if (m) {
    let h = m[1] as string;
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as Rgba;
  }
  m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+)(%?))?\s*\)/u.exec(v);
  if (m) {
    const a = m[4] === undefined ? 1 : m[5] === "%" ? Number(m[4]) / 100 : Number(m[4]);
    return [Number(m[1]), Number(m[2]), Number(m[3]), a];
  }
  throw new Error("not a plain colour: " + value);
}

export function over(top: Rgba, under: Rgba): Rgba {
  const a = top[3];
  return [0, 1, 2]
    .map((i) => (top[i] as number) * a + (under[i] as number) * (1 - a))
    .concat(1) as Rgba;
}

export function luminance(c: Rgba): number {
  const [r, g, b] = [0, 1, 2].map((i) => {
    const v = (c[i] as number) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgba, b: Rgba): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
