// Shared by the pose scripts of #103 (#109 to #113): rebuilds the gaunt and mended look variants of
// one pose file from its worn variants, with buildLooks of character-looks.ts. Rules:
// docs/art-style.md "Poses (#103)".
//
// buildLooks works on one element per line, a pose file is stored with lines of at most 100
// characters. So the tags are joined first and wrapped again after the build; both steps change
// white space inside a tag only, and a second run gives the same file.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLooks, type CharacterLooks } from "../character-looks";

const MAX_LINE = 100;

/** The looks of a pose; `worn(start)` is the whole worn path that starts with `start`. */
export type PoseLooks = (worn: (start: string) => string) => CharacterLooks;

/** Joins every tag that runs over more than one line (comments stay as they are). */
export function joinTags(svg: string): string {
  return svg.replace(/<!--[\s\S]*?-->|<[^>]*>/g, (t) =>
    t.startsWith("<!--") ? t : t.replace(/\s*\n\s*/g, " "),
  );
}

/** Breaks the tags that are longer than one line at a space, indented under the tag. */
export function wrapTags(svg: string): string {
  return svg
    .split("\n")
    .flatMap((line) => {
      if (line.length <= MAX_LINE || !/^ *<[a-z]/.test(line)) return [line];
      const indent = (/^ */.exec(line)?.[0] ?? "") + "  ";
      const out: string[] = [];
      let rest = line;
      while (rest.length > MAX_LINE) {
        const at = rest.lastIndexOf(" ", MAX_LINE);
        if (at <= indent.length) throw new Error(`no place to break: ${rest.slice(0, 60)}`);
        out.push(rest.slice(0, at));
        rest = indent + rest.slice(at + 1);
      }
      return [...out, rest];
    })
    .join("\n");
}

/** The pose file with its gaunt and mended variants built again from worn. */
export function buildPose(svg: string, looks: PoseLooks): string {
  const joined = joinTags(svg);
  const worn = (start: string): string => {
    const all = [...joined.matchAll(/ d="([^"]*)"/g)].map((m) => m[1] as string);
    const hit = all.find((d) => d.startsWith(start));
    if (!hit) throw new Error(`worn path not found: ${start}`);
    return hit;
  };
  return wrapTags(buildLooks(joined, looks(worn)));
}

/** Runs the build on src/assets/characters/<id>.svg when `script` is the file started by tsx. */
export function runPose(script: string, id: string, looks: PoseLooks): void {
  const entry = process.argv[1];
  if (!entry || resolve(entry).toLowerCase() !== fileURLToPath(script).toLowerCase()) return;
  const path = `src/assets/characters/${id}.svg`;
  const before = readFileSync(path, "utf8");
  const after = buildPose(before, looks);
  writeFileSync(path, after, "utf8");
  console.log(`${path}: ${before === after ? "unchanged" : "written"} (${after.length} bytes)`);
}
