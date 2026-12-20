import { compareVersions, isVersion } from "../src/version";

/** Reads "version" of a package.json text: the value, or a problem text. */
function versionOf(text: string, name: string): { value?: string; problem?: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { problem: `${name} is not valid JSON.` };
  }
  const value = (json as { version?: unknown } | null)?.version;
  if (!isVersion(value)) {
    return {
      problem: `${name}: "version" is ${JSON.stringify(value)}; it must be MAJOR.MINOR.PATCH, for example 0.0.1.`,
    };
  }
  return { value };
}

/** Problems with the version in package.json and in both version fields of package-lock.json. */
export function versionProblems(packageJson: string, lockJson: string): string[] {
  const problems: string[] = [];
  const pkg = versionOf(packageJson, "package.json");
  if (pkg.problem) problems.push(pkg.problem);
  let lock: { version?: unknown; packages?: Record<string, { version?: unknown } | undefined> };
  try {
    lock = JSON.parse(lockJson) as typeof lock;
  } catch {
    problems.push("package-lock.json is not valid JSON.");
    return problems;
  }
  const fields: [string, unknown][] = [
    ["version", lock.version],
    ['packages[""].version', lock.packages?.[""]?.version],
  ];
  for (const [field, value] of fields) {
    if (pkg.value !== undefined && value !== pkg.value) {
      problems.push(
        `package-lock.json: ${field} is ${JSON.stringify(value)} but package.json says ${pkg.value}. Run npm version <version> --no-git-tag-version so both change together.`,
      );
    } else if (pkg.value === undefined && !isVersion(value)) {
      problems.push(
        `package-lock.json: ${field} is ${JSON.stringify(value)}, not MAJOR.MINOR.PATCH.`,
      );
    }
  }
  return problems;
}

/**
 * The head must be strictly higher than the base. Never throws and never passes silently:
 * an unreadable ref, broken JSON or a value that is not a version is a failure that names the ref.
 */
export function checkRaised(
  show: (ref: string) => string,
  head: string,
  base: string,
): { ok: boolean; message: string } {
  const read = (ref: string): { value?: string; message?: string } => {
    let text: string;
    try {
      text = show(ref);
    } catch (e) {
      const why = e instanceof Error ? e.message.split("\n")[0] : String(e);
      return {
        message: `Cannot read package.json at ${ref} (${why}). Run git fetch origin develop (no --depth) and commit the raise first.`,
      };
    }
    const r = versionOf(text, `package.json at ${ref}`);
    return r.value !== undefined ? { value: r.value } : { message: r.problem ?? "" };
  };
  const h = read(head);
  if (h.value === undefined) return { ok: false, message: h.message ?? "" };
  const b = read(base);
  if (b.value === undefined) return { ok: false, message: b.message ?? "" };
  if (compareVersions(h.value, b.value) > 0) {
    return { ok: true, message: `Version raised: ${h.value} is higher than ${b.value} (${base}).` };
  }
  return {
    ok: false,
    message:
      `Version not raised: this pull request has ${h.value} (${head}), ${base} has ${b.value}. ` +
      "Merge origin/develop, run npm version patch --no-git-tag-version, commit package.json and " +
      "package-lock.json (docs/dev-setup.md, Versions).",
  };
}
