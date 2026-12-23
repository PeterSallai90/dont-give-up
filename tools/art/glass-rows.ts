// The shape of tools/art/glass-snapshot.json and the comparisons of tools/art/glass-contrast.ts
// (#150). Pure. The file holds no story text.

export type Kind = "line" | "menu";
export type Dog = "none" | "ours";

export interface Row {
  scene: string;
  cast: string;
  kind: Kind;
  /** The number of options; 0 for a line. */
  options: number;
  lang: "en" | "hu";
  window: string;
  /** none: the screens of the walk with Patch taken out; ours: the screens that have him. */
  dog: Dog;
  /** x, y, width, height of the story box, css px. */
  box: [number, number, number, number];
  /** How many screens of the story walk the row stands for. */
  screens: number;
  /** The covered share of each face. */
  cover: Record<string, number>;
  bg: 50 | 90;
}

/** The worst value of the screens of one scene, kind, window, language, dog, look and ratio. */
export interface Contrast {
  scene: string;
  kind: Kind;
  window: string;
  lang: "en" | "hu";
  dog: Dog;
  look: string;
  /** The world light (hope band) of the value; snapshots from before #76 have none. */
  light?: string;
  ratio: number;
  lowest: number;
  single: number;
}

/** The device pixel ratios of the gate (#150 AC 6), ascending; all are gated. */
export const GATE_RATIOS: readonly number[] = [2, 2.25, 2.5, 2.625, 2.75, 3, 3.5];

/** The sideways windows of a full run (AC 3); 568 x 320 is on the stacked layout. */
export const GATE_WINDOWS: readonly string[] = [
  "640x360",
  "667x375",
  "800x300",
  "800x360",
  "844x390",
  "844x340",
];

export interface Snapshot {
  head: {
    version: string;
    /** The commit the run that wrote the file measured. */
    commit: string;
    browser: string;
    probe: number;
    /** The windows and ratios that run measured. */
    windows: string[];
    ratios: number[];
    /** The world lights that run measured (#76). */
    lights?: string[];
    /** Rows and contrast values taken over from an earlier file; 0 after a full run. */
    kept: number;
  };
  rows: Row[];
  contrast: Contrast[];
}

export const isDog = (entry: string): boolean => entry === "dog" || entry === "dog_sleep";

export const withoutDog = (cast: string): string =>
  cast
    .split(" ")
    .filter((c) => !isDog(c))
    .join(" ");

/** Everything that names a row but the box. */
export const rowKey = (r: Omit<Row, "box" | "screens" | "cover" | "bg">): string =>
  [r.window, r.lang, r.scene, r.cast, r.kind, r.options, r.dog].join("|");

export const sameBox = (a: Row["box"], b: Row["box"], tolerance = 0.5): boolean =>
  a.every((v, i) => Math.abs(v - (b[i] as number)) <= tolerance);

/** Where the rows of this run differ from the committed rows (a box by more than 0.5 px). */
export function compareRows(now: readonly Row[], file: readonly Row[]): string[] {
  const out: string[] = [];
  for (const r of now) {
    const match = file.find((f) => rowKey(f) === rowKey(r) && sameBox(f.box, r.box));
    const at = rowKey(r) + " box " + r.box.join(",");
    if (!match)
      out.push((r.bg === 50 ? "the rule fires on a row not in the file: " : "new: ") + at);
    else if (match.bg !== r.bg) out.push(at + ": " + r.bg + " %, the file says " + match.bg + " %");
    else if (match.screens !== r.screens)
      out.push(at + ": " + r.screens + " screens, the file says " + match.screens);
  }
  for (const f of file)
    if (!now.some((r) => rowKey(r) === rowKey(f) && sameBox(f.box, r.box)))
      out.push("in the file only: " + rowKey(f) + " box " + f.box.join(","));
  return out;
}

/**
 * AC 3 (a) of #150 (BA decision on B1), without Patch: the screens that are 50 %; undefined for a
 * window it says nothing about (844 x 340).
 */
export function heldGlass(r: Row): boolean | undefined {
  const menu = (n: number): boolean => r.scene === "cabin" && r.kind === "menu" && r.options === n;
  switch (r.window) {
    case "640x360":
    case "667x375":
      return menu(5) && Math.abs(r.box[3] - 197) < 1.5;
    case "800x300":
      return (
        menu(5) ||
        menu(4) ||
        (r.scene === "cart_camp" && r.kind === "line" && r.cast.includes("family_huddle"))
      );
    case "800x360":
    case "844x390":
      return false;
    default:
      return undefined;
  }
}

/**
 * One message per see-through row, ratio, look and light that no contrast value of this run
 * covers: the same scene, kind, window, language, dog, look, light and ratio. Without lights the
 * light is not asked for.
 */
export function notMeasured(
  rows: readonly Row[],
  contrast: readonly Contrast[],
  ratios: readonly number[],
  looks: readonly string[],
  lights?: readonly string[],
): string[] {
  const name = (c: Omit<Contrast, "lowest" | "single">): string =>
    [
      c.scene,
      c.kind,
      c.window,
      c.lang,
      "dog " + c.dog,
      c.look,
      ...(lights ? ["light " + c.light] : []),
      "ratio " + c.ratio,
    ].join(" ");
  const measured = new Set(contrast.map(name));
  const out = new Set<string>();
  for (const r of rows.filter((x) => x.bg === 50))
    for (const ratio of ratios)
      for (const look of looks)
        for (const light of lights ?? [""]) {
          const key = name({ ...r, look, light, ratio });
          if (!measured.has(key)) out.add("see-through and not measured: " + key);
        }
  return [...out];
}

/** What the run is: only a run without --windows and --boxes-only is the gate. */
export function runLabel(run: {
  windows?: readonly string[] | undefined;
  boxesOnly: boolean;
  commit: string;
}): string {
  const kind =
    run.windows === undefined && !run.boxesOnly ? "full gate" : "diagnostic, not the gate";
  return kind + ", commit " + run.commit;
}

/** A run with a planted fault or with a draft picture must never become the snapshot. */
export const flagConflict = (flags: {
  write: boolean;
  fault: boolean;
  cabin?: boolean;
}): string | undefined => {
  if (flags.write && flags.fault) return "--fault cannot be used together with --write";
  if (flags.write && flags.cabin) return "--cabin cannot be used together with --write";
  return undefined;
};

/** The 2-frame check needs a see-through screen; only a "solid" override explains having none. */
export const resizeScreenMiss = (
  found: boolean,
  override: "solid" | "glass" | undefined,
): string | undefined =>
  found || override === "solid" ? undefined : "no screen for the 2-frame resize check";

/** One line per row: the file is a record, not a text to read by hand. */
export function snapshotJson(s: Snapshot): string {
  const lines = (list: readonly object[]): string =>
    list.map((x) => "  " + JSON.stringify(x)).join(",\n");
  return (
    '{\n "head": ' +
    JSON.stringify(s.head) +
    ',\n "rows": [\n' +
    lines(s.rows) +
    '\n ],\n "contrast": [\n' +
    lines(s.contrast) +
    "\n ]\n}\n"
  );
}
