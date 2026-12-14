import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// No XML parser is a devDependency, so this is a small well-formedness check:
// comments (no "--" inside), balanced and properly nested tags, quoted attributes.

function svgFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? svgFiles(join(dir, e.name))
      : e.name.endsWith(".svg")
        ? [join(dir, e.name).replace(/\\/gu, "/")]
        : [],
  );
}

export function xmlProblems(src: string): string[] {
  const problems: string[] = [];
  let rest = src;
  const comment = /<!--([\s\S]*?)-->/gu;
  for (const m of src.matchAll(comment)) {
    const body = m[1] ?? "";
    if (body.includes("--") || body.endsWith("-")) {
      problems.push('"--" inside a comment: <!--' + body.slice(0, 40).trim() + "...");
    }
  }
  rest = rest.replace(comment, "");
  if (rest.includes("<!--")) problems.push("unterminated comment");
  rest = rest.replace(/<\?[\s\S]*?\?>/gu, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/gu, "");
  rest = rest.replace(/<!DOCTYPE[^>]*>/giu, "");
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gu;
  for (const m of rest.matchAll(tag)) {
    const [, close, name = "", attrs = "", self] = m;
    if (close) {
      if (stack.pop() !== name) problems.push("mismatched closing tag </" + name + ">");
    } else {
      const bare = attrs.replace(/"[^"]*"|'[^']*'/gu, "Q");
      if (/=\s*[^\sQ]/u.test(bare)) problems.push("unquoted attribute in <" + name + ">");
      if (!self) stack.push(name);
    }
  }
  if (stack.length > 0) problems.push("unclosed tag <" + (stack.at(-1) ?? "") + ">");
  return problems;
}

const FILES = [...svgFiles("src/assets"), ...svgFiles("public/assets")];

describe("committed SVG files are well-formed XML", () => {
  it("finds SVG files to check", () => {
    expect(FILES.length).toBeGreaterThan(0);
  });

  it.each(FILES)("%s has no XML problems and no -- inside comments", (path) => {
    expect(xmlProblems(readFileSync(path, "utf8"))).toEqual([]);
  });
});
