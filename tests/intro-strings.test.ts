import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// Issue #19 AC 10 and the "Strings (final)" table of the Narrative section: the exact texts.
// Read from the JSON files so the test compiles before the keys exist.

const tables = { en, hu } as unknown as Record<"en" | "hu", Record<string, string>>;

const UI = {
  "intro.region.label": [
    "The opening of the story, in five pictures",
    "A történet kezdete, öt képben",
  ],
  "intro.pause": ["Pause", "Szünet"],
  "intro.resume": ["Resume", "Folytatás"],
  "intro.next": ["Next", "Tovább"],
  "intro.skip": ["Skip", "Kihagyás"],
} as const;

const ALT: Record<number, [string, string]> = {
  1: [
    "An old carter holds the reins of a horse cart. Behind him, under the tarp, a mother has an arm around each child: a girl in a green scarf and a small boy in a yellow hat, grinning. A hump of snow lies by the front wheel.",
    "Idős kocsis fogja egy lovas szekér gyeplőjét. Mögötte, a ponyva alatt egy anya öleli magához két gyerekét: egy zöld sálas kislányt és egy sárga sapkás, vigyorgó kisfiút. Az első kerék mellett hóbucka.",
  ],
  2: [
    "The front wheel rides up the hump, where dark stone shows under the snow, and the cart tilts steeply. The carter flings up both arms, everyone's mouth is a round O, and the boy's yellow hat flies off.",
    "Az első kerék felfut a hóbuckára, a hó alól sötét kő bukkan elő, és a szekér meredeken megdől. A kocsis égnek emeli mindkét karját, mindenkinek kerekre nyílik a szája, a kisfiú sárga sapkája pedig elrepül.",
  ],
  3: [
    "The cart stands tilted. Beside it the mother and both children lie in the snow, eyes open, dazed. The carter stands stiff, arms at his sides. At the far tree line are two small, dark wolves, one with its nose to the sky.",
    "A szekér ferdén áll. Mellette a hóban fekszik az anya és a két gyerek: a szemük nyitva, kábán néznek. A kocsis mereven áll, a karja a teste mellett. Távol, a fák szélén két apró, sötét farkas látszik, az egyik felszegi a fejét.",
  ],
  4: [
    "The carter gallops off to the right on the horse, one arm over his head, looking back. Behind him two dark wolves stand at the far tree line, front paws raised. Loose harness straps lie by the cart, and the mother and both children are still in the snow beside it, eyes open.",
    "A kocsis lóháton vágtat jobbra, egyik karját a feje fölé kapva hátranéz. Mögötte, a távoli fák szélén két sötét farkas áll, felemelt mellső manccsal. A szekér mellett leoldott hámszíjak hevernek, az anya és a két gyerek még mindig ott fekszik a hóban, nyitott szemmel.",
  ],
  5: [
    "The mother lies in the snow, wide-eyed, with yellow cartoon stars around her head. The girl and the boy kneel close beside her, awake. The cart's shafts are empty; the carter and the wolves are gone.",
    "Az anya tágra nyílt szemmel fekszik a hóban, a feje körül sárga rajzfilmcsillagok. A kislány és a kisfiú szorosan mellette térdel, ébren. A szekér rúdjai között nincs ló, a kocsis és a farkasok is eltűntek.",
  ],
};

describe("AC 10: the intro strings, en and hu", () => {
  for (const [i, lang] of (["en", "hu"] as const).entries()) {
    for (const [key, texts] of Object.entries(UI)) {
      it(`${lang}: ${key}`, () => {
        expect(tables[lang][key]).toBe(texts[i]);
      });
    }
    for (const n of [1, 2, 3, 4, 5]) {
      it(`${lang}: intro.beat.${n}.alt`, () => {
        expect(tables[lang][`intro.beat.${n}.alt`]).toBe((ALT[n] as [string, string])[i]);
      });
    }
  }
});
