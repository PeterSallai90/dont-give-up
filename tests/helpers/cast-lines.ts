// Shared facts of the cast tag (#106): the form of a tag in the source and as delivered, and the
// 33 lines that carry one (the Narrative table of the issue, in file order). One source for the
// story tests, so the rows are written once.

/** The conditional Patch entry, as written in the ink source (one space before the brace). */
export const P = ' {dog == "ours": dog}';
/** The sleeping Patch entry, on the two supper lines only. */
export const S = ' {dog == "ours": dog_sleep}';

const KEYED = "(scene|minigame|tutorial|cutscene|pov): [a-z_]+";
/** Every tag form the source may hold: the old keys, and cast with at most one trailing logic. */
export const SOURCE_TAG = new RegExp(
  `^(${KEYED}|cast: [a-z_]+( [a-z_]+)*( \\{dog == "ours": dog(_sleep)?\\})?)$`,
);
/** Every tag form a story step delivers (the logic is evaluated, so no braces are left). */
export const DELIVERED_TAG = new RegExp(`^(${KEYED}|cast: [a-z_]+( [a-z_]+)*)$`);

export interface CastLine {
  /** knot, or knot.stitch, as in the ink source. */
  where: string;
  /** The first characters of the English text (the Hungarian line is the same row by position). */
  start: string;
  /** All tags of the line, in source order. */
  tags: string[];
}

export const CAST_LINES: CastLine[] = [
  { where: "cart.stay", start: "Mira pulls the tarp over the", tags: ["cast: mira lili dani"] },
  { where: "cart.stay", start: "A luggage tag hangs from the", tags: ["cast: mira lili_tag dani"] },
  { where: "cart.stay", start: "Nobody knows what it means. ", tags: ["cast: mira lili dani"] },
  { where: "cart.stay", start: "By lantern light she tells a", tags: ["cast: family_huddle"] },
  {
    where: "cart.stay",
    start: "In the morning they follow a",
    tags: ["scene: wood_path", "cast: family_walk"],
  },
  { where: "cart.explore", start: "Mira takes Dani's hand.", tags: ["cast: mira lili dani"] },
  {
    where: "cart.explore",
    start: "They follow a narrow footpat",
    tags: ["scene: wood_path", "cast: family_walk"],
  },
  {
    where: "lodge",
    start: "Inside there is dust, a cold",
    tags: ["scene: cabin", "cast: mira lili dani"],
  },
  {
    where: "slot.trunk_walk",
    start: "They walk back along the foo",
    tags: ["scene: cart_camp", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.trunk_walk",
    start: "A luggage tag hangs from the",
    tags: [`cast: mira lili_tag dani${P}`],
  },
  {
    where: "slot.trunk_walk",
    start: "Nobody knows what it means. ",
    tags: [`cast: mira lili dani${P}`],
  },
  {
    where: "slot.trunk_walk",
    start: "They are back at the lodge b",
    tags: ["scene: cabin", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.forage",
    start: "Mira takes a basket out into",
    tags: ["scene: wood_clearing", "cast: mira_basket"],
  },
  {
    where: "slot.forage",
    start: "She comes home with a full b",
    tags: ["scene: cabin", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.loft",
    start: "Lili climbs the ladder to th",
    tags: ["scene: cabin_loft", "pov: lili", "cast: lili"],
  },
  { where: "slot.loft", start: "The last entry is years old:", tags: ["cast: lili_reading"] },
  {
    where: "slot.loft",
    start: "Lili climbs down with the bo",
    tags: ["scene: cabin", "pov: mira", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.rest_play",
    start: "They build a snowman by the ",
    tags: ["scene: wood_path", "cast: mira lili dani"],
  },
  {
    where: "slot.rest_play",
    start: "They slide down the slope be",
    tags: ["scene: wood_path", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.rest_play",
    start: "Dani invents a game called S",
    tags: ["scene: wood_path", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.rest_play",
    start: "They lie in the snow and mak",
    tags: ["scene: wood_path", `cast: mira lili dani${P}`],
  },
  {
    where: "slot.rest_play",
    start: "They come in pink-cheeked, a",
    tags: ["scene: cabin", "pov: mira", `cast: mira lili dani${P}`],
  },
  {
    where: "dog_chance.share",
    start: "Dani: \"He's got a patch, lik",
    tags: ["cast: mira lili dani dog"],
  },
  { where: "night", start: "Supper is thin barley from t", tags: [`cast: family_huddle${S}`] },
  { where: "night", start: "They share supper on the ben", tags: [`cast: family_huddle${S}`] },
  { where: "morning", start: "Morning comes softly to the ", tags: [`cast: mira lili dani${P}`] },
  { where: "morning", start: "A crow calls from the roof. ", tags: [`cast: mira lili dani${P}`] },
  { where: "morning", start: "The sky is low and grey. Sno", tags: [`cast: mira lili dani${P}`] },
  {
    where: "leave.forced",
    start: 'Mira: "A lodge is no place f',
    tags: [`cast: mira lili dani${P}`],
  },
  {
    where: "leave.kindling",
    start: "Mira pulls the lodge door sh",
    tags: ["scene: wood_path", `cast: mira lili dani${P}`],
  },
  {
    where: "gate",
    start: "The path down the valley is ",
    tags: ["scene: wood_path", `cast: mira lili dani${P}`],
  },
  {
    where: "gate",
    start: "It is dusk when the path cli",
    tags: ["scene: manor_gate", "cast: family_walk"],
  },
  { where: "gate", start: "Patch runs ahead and sits by", tags: ["cast: family_walk dog"] },
];
