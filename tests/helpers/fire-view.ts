// The parts of the fire round that are built after the approval of the art (#21 part B), loaded at
// run time, so the type check does not depend on them.
import { readFileSync } from "node:fs";
import type { MinigameModule, GameMode } from "../../src/minigames/types";
import type { Band } from "../../src/story/bands";
import type { Look } from "../../src/game/character-look";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * x and y are offsets in board units from where the group is drawn in fire_stove.svg; scaleX and
 * scaleY are about that place, for a flame about its foot (FIRE_FLAME_Y.at0).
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
  firePicture(round: unknown, motion: boolean): readonly LayerState[];
  finalPicture(band: Band): readonly LayerState[];
}

export interface ArtApi {
  fireLayers(stove: string, mira: string, look: Look): { id: string; text: string; box: Box }[];
}

export interface ArtLayer {
  id: string;
  box: Box;
  img: HTMLImageElement;
}

export interface FireDeps {
  now(): number;
  clock: { start(tick: (dtMs: number) => void): void; stop(): void };
  seed(): number;
  loadArt(look: Look, signal: AbortSignal): Promise<readonly ArtLayer[]>;
  reducedMotion(): boolean;
}

export interface ModuleApi {
  createFireModule(deps: FireDeps): MinigameModule;
  fireModule: MinigameModule;
}

const load = async <T>(path: string): Promise<T> => (await import(/* @vite-ignore */ path)) as T;
export const pictureApi = (): Promise<PictureApi> => load("../../src/minigames/fire/picture");
export const artApi = (): Promise<ArtApi> => load("../../src/minigames/fire/art");
export const moduleApi = (): Promise<ModuleApi> => load("../../src/minigames/fire/index");

export const STOVE = readFileSync("src/assets/minigames/fire_stove.svg", "utf8");
export const MIRA = readFileSync("src/assets/characters/mira.svg", "utf8");

/** The layers of the whole view in the order they are painted; Mira stands before her soot. */
export const PAINT_ORDER = [
  "wall_left",
  "wall_right",
  "stove",
  "flame_low",
  "flame_right",
  "flame_high",
  "wood_dry",
  "wood_fair",
  "wood_good",
  "mark_low",
  "mark_high",
  "smoke_1",
  "smoke_2",
  "smoke_3",
  "final_poor",
  "final_fair",
  "final_good",
  "mira",
  "soot_face",
  "draught",
  "breath_blow",
  "breath_catch",
] as const;

export type { GameMode };
