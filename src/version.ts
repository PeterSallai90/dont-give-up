/** The version number of the game: MAJOR.MINOR.PATCH, as in package.json (#130). Display only. */
export const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function isVersion(value: unknown): value is string {
  return typeof value === "string" && VERSION_PATTERN.test(value);
}

function parts(value: string): [number, number, number] {
  if (!isVersion(value))
    throw new Error(`Not a version (MAJOR.MINOR.PATCH): ${JSON.stringify(value)}`);
  const [a = 0, b = 0, c = 0] = value.split(".").map(Number);
  return [a, b, c];
}

/** Compares the three parts as numbers (0.0.10 is higher than 0.0.9). Throws on a non-version. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}
