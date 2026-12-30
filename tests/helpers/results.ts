// The API of #89 as the tests use it (technical plan, section 3). The modules are loaded by path:
// a missing module or export fails the test that needs it, typecheck stays green.
import type { Band } from "../../src/story/bands";
import type { HopeBand } from "./light";
import { mod } from "./intro-api";

export interface SceneResults {
  readonly patch?: Band;
  readonly fire?: Band;
}

export const resultsModule = (): Promise<{
  sceneResults(read: (name: string) => unknown): SceneResults | undefined;
}> => mod("src/game/scene-results.ts", ["sceneResults"]);

export const patchVariantModule = (): Promise<{
  variantOf(file: string, band: HopeBand | undefined, results?: SceneResults): string | undefined;
  sceneVariant(svg: string, variant: string): string;
}> => mod("src/game/scene-variant.ts", ["variantOf", "sceneVariant"]);

/** The variant a file is loaded in with a patch; fails while the code has no patch variant. */
export async function patched(file: string, band: HopeBand, patch: Band): Promise<string> {
  const { variantOf } = await patchVariantModule();
  const v = variantOf(file, band, { patch });
  if (v === undefined || !v.includes(patch))
    throw new Error(`variantOf(${file}, ${band}, ${patch}) has no patch variant: ${String(v)}`);
  return v;
}

/** The results a state, a flow or a want carries. */
export const resultsOf = (x: unknown): SceneResults | undefined =>
  (x as { results?: SceneResults }).results;
