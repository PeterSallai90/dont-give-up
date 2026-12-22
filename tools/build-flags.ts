import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The version of package.json for the build constant __APP_VERSION__ (display only, #130). */
export function appVersion(): string {
  const file = fileURLToPath(new URL("../package.json", import.meta.url));
  const v = (JSON.parse(readFileSync(file, "utf8")) as { version?: unknown }).version;
  return typeof v === "string" ? v : "";
}

/**
 * Whether the dev stub (src/dev, ?devband=1) is compiled in. Only the dev server and pull request
 * (preview) builds have it; a release build never does. See docs/adr/0005-minigame-host.md.
 */
export function devStubEnabled(
  command: "build" | "serve",
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return (
    command === "serve" ||
    env["GITHUB_EVENT_NAME"] === "pull_request" ||
    env["DGU_DEV_STUB"] === "1"
  );
}
