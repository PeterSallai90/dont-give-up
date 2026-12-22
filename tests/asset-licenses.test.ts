import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const rows = readFileSync(join(root, "docs/asset-licenses.md"), "utf8")
  .split("\n")
  .filter((l) => l.startsWith("|"))
  .map((l) =>
    l
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim()),
  );

const files = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(root, p)).isDirectory() ? files(p) : [p];
  });

describe("asset licence log (CLAUDE.md, lasting rule)", () => {
  it("every file under src/assets has a row whose first cell is its path", () => {
    const first = new Set(rows.map((r) => r[0]));
    expect(files("src/assets").filter((p) => !first.has(p))).toEqual([]);
  });
  it("every asset row points to a file that exists", () => {
    const all = new Set(files("src/assets"));
    const stale = rows
      .map((r) => r[0] as string)
      .filter((p) => p.startsWith("src/assets/") && !all.has(p));
    expect(stale).toEqual([]);
  });
});

describe("#65 AC 10: ten rows for the M1 places", () => {
  const paths = [
    "src/assets/scenes/wood_road.svg",
    "src/assets/scenes/cart_camp.svg",
    "src/assets/scenes/wood_path.svg",
    "src/assets/scenes/wood_clearing.svg",
    "src/assets/scenes/cabin_loft.svg",
    "src/assets/scenes/manor_gate.svg",
    "src/assets/scenes/manor_gate.hu.svg",
    "src/assets/scenes/default.svg",
    "src/assets/props/cart.svg",
  ];
  it("src/assets/scenes/cabin.svg is logged and names #65 (redrawn bleak)", () => {
    const row = rows.find((r) => r[0] === "src/assets/scenes/cabin.svg");
    expect(row).toBeTruthy();
    expect(row?.[4]).toContain("#65");
  });
  it.each(paths)("%s is logged as in-house, project-owned, #65", (p) => {
    const row = rows.find((r) => r[0] === p);
    expect(row, p).toBeTruthy();
    expect(row?.[1]).toBe("made in-house");
    expect(row?.[2]).toBe("AI team (technical-artist)");
    expect(row?.[3]).toBe("project-owned");
    expect(row?.[4]).toContain("#65");
  });
});

describe("#75: the seven rows of the edited pictures name the detail groups", () => {
  const names = [
    "cabin",
    "cart_camp",
    "wood_path",
    "wood_clearing",
    "cabin_loft",
    "manor_gate",
    "manor_gate.hu",
  ];
  it.each(names)("%s.svg has #75 (detail groups) in its notes", (name) => {
    const row = rows.find((r) => r[0] === `src/assets/scenes/${name}.svg`);
    expect(row, name).toBeTruthy();
    expect(row?.[4]).toContain("#75 (detail groups)");
  });
});

describe("#66 AC 5: five rows for the intro stills", () => {
  const paths = [1, 2, 3, 4, 5].map((n) => `src/assets/intro/beat_${n}.svg`);
  it.each(paths)("%s is logged as in-house, project-owned, #66, original drawing", (p) => {
    const row = rows.find((r) => r[0] === p);
    expect(row, p).toBeTruthy();
    expect(row?.[1]).toBe("made in-house");
    expect(row?.[2]).toBe("AI team (technical-artist)");
    expect(row?.[3]).toBe("project-owned");
    expect(row?.[4]).toContain("#66");
    expect(row?.[4]).toContain("original drawing");
  });
  it("no row names a beat file that is not in the five", () => {
    const stale = rows
      .map((r) => r[0] as string)
      .filter((p) => p.startsWith("src/assets/intro/") && !paths.includes(p));
    expect(stale).toEqual([]);
  });
});
