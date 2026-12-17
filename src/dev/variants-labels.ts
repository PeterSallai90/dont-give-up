import { t, type StringKey } from "../i18n";

// The page's own labels (#132, BA decision 4): inert dev.variants.* entries in both languages, as
// dev.band.* is for the dev stub. Written out here so that the key check can find every one.
const KEYS = {
  title: "dev.variants.title",
  turn: "dev.variants.turn",
  tall: "dev.variants.tall",
  bundle: "dev.variants.bundle",
  own: "dev.variants.own",
  scene: "dev.variants.scene",
  more: "dev.variants.more",
  close: "dev.variants.close",
  hide: "dev.variants.hide",
  show: "dev.variants.show",
  hint: "dev.variants.hint",
  code: "dev.variants.code",
  copy: "dev.variants.copy",
  copied: "dev.variants.copied",
  bundles: "dev.variants.bundles",
  "bundle.a": "dev.variants.bundle.a",
  "bundle.b": "dev.variants.bundle.b",
  "bundle.c": "dev.variants.bundle.c",
  "bundle.d": "dev.variants.bundle.d",
  "bundle.e": "dev.variants.bundle.e",
  recommended: "dev.variants.recommended",
  switches: "dev.variants.switches",
  "switch.box": "dev.variants.switch.box",
  "box.today": "dev.variants.box.today",
  "box.low": "dev.variants.box.low",
  "switch.button": "dev.variants.switch.button",
  "button.below": "dev.variants.button.below",
  "button.beside": "dev.variants.button.beside",
  "switch.bg": "dev.variants.switch.bg",
  "switch.choices": "dev.variants.switch.choices",
  "choices.stacked": "dev.variants.choices.stacked",
  "choices.side": "dev.variants.choices.side",
  "switch.faces": "dev.variants.switch.faces",
  "faces.same": "dev.variants.faces.same",
  "faces.glass": "dev.variants.faces.glass",
  "mix.faces.glass": "dev.variants.mix.faces.glass",
  "glass.note": "dev.variants.glass.note",
  "glass.here": "dev.variants.glass.here",
  "glass.hand": "dev.variants.glass.hand",
  "glass.solid": "dev.variants.glass.solid",
  "glass.off": "dev.variants.glass.off",
  "glass.clear": "dev.variants.glass.clear",
  "aim.glass": "dev.variants.aim.glass",
  "aim.edge": "dev.variants.aim.edge",
  hard: "dev.variants.hard",
  lang: "dev.variants.lang",
  size: "dev.variants.size",
  now: "dev.variants.now",
  all: "dev.variants.all",
  ok: "dev.variants.ok",
  notok: "dev.variants.notok",
  "box.height": "dev.variants.box.height",
  "aim.median": "dev.variants.aim.median",
  "aim.longest": "dev.variants.aim.longest",
  "aim.faces": "dev.variants.aim.faces",
  "aim.menu2": "dev.variants.aim.menu2",
  "aim.menu5": "dev.variants.aim.menu5",
  "aim.text": "dev.variants.aim.text",
  "aim.targets": "dev.variants.aim.targets",
  "aim.hu": "dev.variants.aim.hu",
  "aim.contrast": "dev.variants.aim.contrast",
  "aim.frame": "dev.variants.aim.frame",
  "aim.hole": "dev.variants.aim.hole",
  "aim.book": "dev.variants.aim.book",
  "of.height": "dev.variants.of.height",
  "of.area": "dev.variants.of.area",
  "limit.most": "dev.variants.limit.most",
  "limit.least": "dev.variants.limit.least",
  covered: "dev.variants.covered",
  measuring: "dev.variants.measuring",
  mix: "dev.variants.mix",
  "mix.box.today": "dev.variants.mix.box.today",
  "mix.box.low": "dev.variants.mix.box.low",
  "mix.button.below": "dev.variants.mix.button.below",
  "mix.button.beside": "dev.variants.mix.button.beside",
  "mix.choices.stacked": "dev.variants.mix.choices.stacked",
  "mix.choices.side": "dev.variants.mix.choices.side",
  "somenot.one": "dev.variants.somenot.one",
  marked: "dev.variants.marked",
  recommendation: "dev.variants.recommendation",
  fullscreen: "dev.variants.fullscreen",
  nofaces: "dev.variants.nofaces",
  "face.mira": "dev.variants.face.mira",
  "face.lili": "dev.variants.face.lili",
  "face.dani": "dev.variants.face.dani",
  "scene.arrival": "dev.variants.scene.arrival",
  "scene.longest_cabin": "dev.variants.scene.longest_cabin",
  "scene.menu2": "dev.variants.scene.menu2",
  "scene.menu5": "dev.variants.scene.menu5",
  "scene.loft": "dev.variants.scene.loft",
  "scene.gate": "dev.variants.scene.gate",
  "scene.cart": "dev.variants.scene.cart",
  "scene.huddle_night": "dev.variants.scene.huddle_night",
  "scene.huddle_cart": "dev.variants.scene.huddle_cart",
  "scene.clearing": "dev.variants.scene.clearing",
  "scene.footpath": "dev.variants.scene.footpath",
  "scene.hu_longest_line": "dev.variants.scene.hu_longest_line",
  allok: "dev.variants.allok",
  somenot: "dev.variants.somenot",
} as const satisfies Record<string, StringKey>;

export type LabelName = keyof typeof KEYS;

/** The label of the page in the current language; an unknown name is a bug the type catches. */
export function label(name: LabelName, n?: string): string {
  const text = t(KEYS[name]);
  return n === undefined ? text : text.replace("{n}", n);
}

/** The name of an own mix in words, for the strip and the code ("low box, ..."). */
export function mixName(v: {
  box: "today" | "low";
  button: "below" | "beside";
  bg: number;
  choices: "stacked" | "side";
  faces?: "same" | "glass";
}): string {
  return [
    label(`mix.box.${v.box}`),
    label(`mix.button.${v.button}`),
    v.bg + " %",
    label(`mix.choices.${v.choices}`),
    ...(v.faces === "glass" ? [label("mix.faces.glass")] : []),
  ].join(", ");
}
