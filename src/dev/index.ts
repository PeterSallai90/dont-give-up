import type { MutableMinigameRegistry } from "../minigames/registry";
import { installDevBand } from "./devband";

/** The one entry main.ts imports, and only when the dev stub is compiled in. */
export function installDevTools(
  search: string,
  registry: Pick<MutableMinigameRegistry, "setFallback">,
): void {
  installDevBand(search, registry);
}
