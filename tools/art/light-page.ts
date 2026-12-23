// The preview page of the world light (#76 AC 20), built with Vite into a temp folder by
// light-preview.ts and never part of the game build: the game's own picture, light, figures, intro
// stage and story screen (game-picture.ts), at the band that the game would give a `hope`. No
// story text lives here.
import type { Language } from "../../src/i18n";
import type { Look } from "../../src/game/character-look";
import { hopeBand, type HopeBand } from "../../src/game/hope-band";
import { showIntro, showPicture, showStory, type GlassScreen } from "./game-picture";

const lightPage = {
  /** The screen with its story box at the band of this hope; returns the band. */
  async show(screen: GlassScreen, hope: number, look: Look): Promise<HopeBand> {
    const band = hopeBand(hope);
    showStory(screen, look);
    await showPicture(screen, look, band);
    return band;
  },
  /** One intro picture over its lit backdrop, without the text of the intro. */
  async intro(lang: Language, beat: 1 | 2 | 3 | 4 | 5, hope: number): Promise<HopeBand> {
    const band = hopeBand(hope);
    await showIntro(lang, beat, band);
    return band;
  },
};

export type LightPage = typeof lightPage;

(window as unknown as { lightPage: LightPage }).lightPage = lightPage;
