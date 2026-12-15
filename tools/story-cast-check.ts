import { CAST_FIGURES, isCastId } from "../src/game/cast-tag";
import { splitTags, stripComments, type InkFile } from "./ink-source";

// Story check of the cast tag (#106): the form of every `# cast: ...` tag, and the same tags in
// the same places in every language. The ids come from CAST_FIGURES.

const ENTRY = "[a-z_]+";
const FORM = new RegExp(
  `^cast: (${ENTRY}(?: ${ENTRY})*)(?: \\{dog == "ours": (dog|dog_sleep)\\})?$`,
);
// Any tag whose key is "cast" (with or without the colon) goes through the form check.
const KEY = /^cast(?![A-Za-z0-9_])/i;
const INLINE = /(?<!\\)#\s*cast(?![A-Za-z0-9_])/gi;
const GATHER = /^(?:-(?!>)\s*(?:\([^)]*\)\s*)?)+/;
// A choice, also after one or more gather dashes ("- * Take it.", "- - + Take it.").
const CHOICE = /^(?:-(?!>)\s*(?:\([^)]*\)\s*)?)*[*+]/;

/** Figures of the entries, for the case "dog is none" (base) or "dog is ours" (base + extra). */
function figuresOf(entries: string[]): string[] {
  return entries.flatMap((id) => (isCastId(id) ? [...CAST_FIGURES[id]] : []));
}

/** Problems of one cast tag value (the tag text without the leading "#"), without a prefix. */
function tagProblems(tag: string): string[] {
  const m = FORM.exec(tag);
  if (!m) {
    return [
      `cast tag "# ${tag}" has the wrong form (cast: id id ..., lower case, one space, at most ` +
        `one trailing {dog == "ours": dog} or {dog == "ours": dog_sleep})`,
    ];
  }
  const base = (m[1] as string).split(" ");
  const problems: string[] = [];
  for (const id of base) if (!isCastId(id)) problems.push(`cast tag has an unknown entry "${id}"`);
  if (problems.length > 0) return problems;
  for (const [label, entries] of [
    ["", base],
    [' when dog is "ours"', m[2] ? [...base, m[2]] : base],
  ] as const) {
    const seen = new Set<string>();
    for (const figure of figuresOf(entries)) {
      if (seen.has(figure)) {
        problems.push(`cast tag shows "${figure}" twice${label}`);
        break;
      }
      seen.add(figure);
    }
  }
  return [...new Set(problems)];
}

export function checkCastTags(lang: string, files: InkFile[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    stripComments(file.text)
      .split(/\r?\n/)
      .forEach((raw, index) => {
        const found = raw.match(INLINE)?.length ?? 0;
        if (found === 0) return;
        const at = `[${lang}] ${file.path}:${index + 1}:`;
        const { content, tags } = splitTags(raw);
        const casts = tags.filter((t) => KEY.test(t));
        if (casts.length < found) {
          problems.push(
            `${at} a cast tag inside braces is not read; put it at the end of the line`,
          );
        }
        if (casts.length === 0) return;
        if (casts.length > 1) problems.push(`${at} more than one cast tag on a line`);
        if (!KEY.test(tags[tags.length - 1] as string))
          problems.push(`${at} the cast tag must be the last tag of the line`);
        if (content.trim().replace(GATHER, "").replace(/<>/g, "").trim() === "")
          problems.push(`${at} a cast tag needs a line with text`);
        if (CHOICE.test(raw.trim())) problems.push(`${at} a cast tag on a choice`);
        if (tags.some((t) => /^minigame\s*:/.test(t)))
          problems.push(`${at} a cast tag on a line with a minigame tag`);
        for (const tag of casts) {
          for (const p of tagProblems(tag)) problems.push(`${at} ${p}`);
        }
      });
  }
  return problems;
}

interface CastUse {
  index: number;
  value: string;
  at: string;
}

interface Place {
  lines: number;
  casts: CastUse[];
}

const IDENT = "[A-Za-z_][A-Za-z0-9_]*";

/** Per knot or stitch: the number of lines that are not blank or comment, and the cast tags. */
function placesOf(files: InkFile[]): Map<string, Place> {
  const map = new Map<string, Place>();
  let knot = "";
  let stitch = "";
  for (const file of files) {
    stripComments(file.text)
      .split(/\r?\n/)
      .forEach((raw, index) => {
        const line = raw.trim();
        if (line === "") return;
        let m: RegExpMatchArray | null;
        if ((m = line.match(new RegExp(`^=={1,}\\s*(?:function\\s+)?(${IDENT})`)))) {
          knot = m[1] as string;
          stitch = "";
        } else if ((m = line.match(new RegExp(`^=\\s*(?:function\\s+)?(${IDENT})`)))) {
          stitch = m[1] as string;
        }
        const key = stitch ? `${knot}.${stitch}` : knot;
        const place = map.get(key) ?? { lines: 0, casts: [] };
        map.set(key, place);
        place.lines++;
        const cast = splitTags(raw).tags.filter((t) => KEY.test(t));
        for (const value of cast)
          place.casts.push({ index: place.lines, value, at: `${file.path}:${index + 1}` });
      });
  }
  return map;
}

/**
 * The cast tags of every knot or stitch that has one must be the same in both languages, counted
 * by the number of the line inside the knot (raw line numbers differ between languages).
 */
export function checkCastParity(
  reference: { lang: string; files: InkFile[] },
  other: { lang: string; files: InkFile[] },
): string[] {
  const a = placesOf(reference.files);
  const b = placesOf(other.files);
  const problems: string[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(key) ?? { lines: 0, casts: [] };
    const y = b.get(key) ?? { lines: 0, casts: [] };
    if (x.casts.length === 0 && y.casts.length === 0) continue;
    const where = key === "" ? "the top of the file" : key;
    const first = (p: Place): string => p.casts[0]?.at ?? "no cast tag";
    const head = `[${other.lang}] ${first(y)} (${reference.lang} ${first(x)}): `;
    if (x.lines !== y.lines) {
      problems.push(
        `${head}${where} has ${x.lines} lines in ${reference.lang} and ${y.lines} in ` +
          `${other.lang}; a knot with cast tags needs the same lines in every language`,
      );
      continue;
    }
    const n = Math.max(x.casts.length, y.casts.length);
    for (let i = 0; i < n; i++) {
      const p = x.casts[i];
      const q = y.casts[i];
      if (p && q && p.index === q.index && p.value === q.value) continue;
      problems.push(
        `[${other.lang}] ${q?.at ?? "-"} (${reference.lang} ${p?.at ?? "-"}): cast tag in ` +
          `${where} differs: ${reference.lang} has [# ${p?.value ?? "none"}], ${other.lang} has ` +
          `[# ${q?.value ?? "none"}]`,
      );
      break;
    }
  }
  return problems;
}
