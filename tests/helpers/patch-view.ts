// The parts of the patch round that are built after the approval of the art (#165 part B), loaded
// at run time, so the type check does not depend on them.
import { readFileSync } from "node:fs";
import type { Look } from "../../src/game/character-look";
import type { PatchRound } from "../../src/minigames/patch/round";
import type { Material } from "../../src/minigames/patch/values";
import { PATCH_MIRA, PATCH_SPOTS } from "../../src/minigames/patch/art-values";
import type { GameMode, MinigameModule } from "../../src/minigames/types";
import type { Band } from "../../src/story/bands";
import { byId, parseSvg, type El } from "./svg-art";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * x and y are offsets in board units from where the group is drawn in patch_wall.svg, so a group
 * drawn round 0 0 has the spot of PATCH_SPOTS as its x and y. scaleX -1 mirrors it about x 0.
 */
export interface LayerState {
  id: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  visible: boolean;
}

export interface PictureApi {
  patchPicture(round: PatchRound, motion: boolean): readonly LayerState[];
  finalPicture(band: Band, material: Material): readonly LayerState[];
}

export interface ArtApi {
  patchLayers(
    wall: string,
    mira: string,
    look: Look,
    material: Material,
  ): { id: string; text: string; box: Box }[];
}

export interface ArtLayer {
  id: string;
  box: Box;
  img: HTMLImageElement;
}

export interface PatchDeps {
  now(): number;
  clock: { start(tick: (dtMs: number) => void): void; stop(): void };
  loadArt(look: Look, material: Material, signal: AbortSignal): Promise<readonly ArtLayer[]>;
  reducedMotion(): boolean;
}

export interface ModuleApi {
  createPatchModule(deps: PatchDeps): MinigameModule;
  patchModule: MinigameModule;
}

const load = async <T>(path: string): Promise<T> => (await import(/* @vite-ignore */ path)) as T;
export const pictureApi = (): Promise<PictureApi> => load("../../src/minigames/patch/picture");
export const artApi = (): Promise<ArtApi> => load("../../src/minigames/patch/art");
export const moduleApi = (): Promise<ModuleApi> => load("../../src/minigames/patch/index");

export const WALL = readFileSync("src/assets/minigames/patch_wall.svg", "utf8");
export const MIRA = readFileSync("src/assets/characters/mira.svg", "utf8");

export const WALL_IDS = ["wall_left", "wall_right", "wall_top", "wall"];
export const NAIL_SPOTS = [0, 1, 2, 3, 4, 5];

/**
 * The layers of the view of one material, in paint order. Each nail that stays has its own layer
 * per spot (nail_clean_0 to nail_bent_5); struck_clean and struck_bent are the nail just struck,
 * painted over the hammer. Both use the drawing of nail_clean and nail_bent.
 */
export function paintOrder(material: Material): string[] {
  return [
    ...WALL_IDS,
    "strips",
    "gust",
    ...["flat", "half", "billow"].map((s) => material + "_" + s),
    ...["good", "fair", "poor"].map((b) => material + "_final_" + b),
    "spots",
    ...NAIL_SPOTS.map((i) => "nail_clean_" + i),
    ...NAIL_SPOTS.map((i) => "nail_bent_" + i),
    "mark_lit",
    "mark_flat",
    "hit_clean",
    "hit_bent",
    "hammer_up",
    "hammer_down",
    "struck_clean",
    "struck_bent",
    "mira",
  ];
}

/** The group of patch_wall.svg a layer is drawn from. */
export const groupOf = (id: string): string =>
  id.replace(/^(nail_(?:clean|bent))_\d$/u, "$1").replace(/^struck_/u, "nail_");

export function svgRoot(): El {
  const doc = parseSvg(WALL);
  return doc.name === "svg" ? doc : (doc.children.find((c) => c.name === "svg") as El);
}

export function dataBox(group: string): Box {
  const [x = NaN, y = NaN, w = NaN, h = NaN] = (
    (byId(svgRoot(), group) as El).attrs["data-box"] ?? ""
  )
    .split(" ")
    .map(Number);
  return { x, y, w, h };
}

export const boxOf = (id: string): Box => (id === "mira" ? PATCH_MIRA.box : dataBox(groupOf(id)));

export const spot = (i: number): { x: number; y: number } => PATCH_SPOTS[i] as never;

export type { GameMode };
