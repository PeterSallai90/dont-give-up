// The story box against the figures (#107 AC 8, D56): how high the box gets in each scene with a
// cast, on the six screens of the box rule, for every line of the story in EN and HU. It uses the
// real theme.css and ui.css and the nodes of mountStoryScreen (src/ui/story-screen.ts). Run it
// again when the story text or the box style changes; a lower number than in CAST_BOX_LIMITS (the
// row of that cast) or else BOX_LIMITS (both in src/game/figure-rules.ts) means the placements
// need a new look.
// Usage: npx tsx tools/art/story-box.ts [--json <file>]
// Manual tool, not part of npm run check. The story walk is the one the tests use.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { castsForLines, type Cast } from "../../src/game/cast-tag";
import {
  BOX_LIMITS,
  CAST_BOX_LIMITS,
  RULE_SCREENS,
  type RuleScreenId,
} from "../../src/game/figure-rules";
import { coverFit } from "../../src/game/scene-fit";
import { sceneOf } from "../../src/game/scene-tag";
import type { StoryStep } from "../../src/story/runner";
import { walkStory, WALK_LANGS, type Lang } from "../../tests/helpers/story-walk";
import { ArtBrowser } from "./browser";
import { parseCli } from "./scene-metrics";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** Room between the soles and the box, in screen px. */
const GAP = 8;

/** One screen the player can see: a line with Continue, or the last line with its options. */
export interface BoxScreen {
  scene: string;
  /** The cast entries without Patch, for example "mira lili_tag dani". */
  cast: string;
  lang: Lang;
  text: string;
  options?: string[];
}

/** Every different screen that shows over a family figure (Patch alone does not count). */
export function castScreens(): BoxScreen[] {
  type At = { scene: string | undefined; cast: Cast };
  const walk = walkStory();
  const found = new Map<string, BoxScreen>();
  const pass = (steps: Record<Lang, StoryStep>, from: At): At => {
    let end = from;
    for (const lang of WALK_LANGS) {
      const step = steps[lang];
      const held = castsForLines(step.lines, from.cast);
      let scene = from.scene;
      const shown: { text: string; scene: string | undefined; cast: Cast }[] = [];
      step.lines.forEach((l, i) => {
        scene = sceneOf(l.tags) ?? scene;
        if (l.text !== "") shown.push({ text: l.text, scene, cast: held.casts[i] ?? [] });
      });
      shown.forEach((l, i) => {
        const cast = l.cast.filter((c) => !c.startsWith("dog")).join(" ");
        if (l.scene === undefined || cast === "") return;
        const menu = i === shown.length - 1 && step.choices.length > 0;
        const screen: BoxScreen = {
          scene: l.scene,
          cast,
          lang,
          text: l.text,
          ...(menu ? { options: step.choices.map((c) => c.text) } : {}),
        };
        found.set(JSON.stringify(screen), screen);
      });
      end = { scene, cast: held.end };
    }
    return end;
  };
  // The same story state can be reached under another picture, so a state is (node, picture, cast).
  const first = walk.nodes[0];
  if (!first) throw new Error("the story walk is empty");
  const seen = new Set<string>();
  const queue: [number, At][] = [[0, pass(first.arrival, { scene: undefined, cast: [] })]];
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [node, at] = next;
    for (const e of walk.out[node] ?? []) {
      const to = pass(e.steps, at);
      const key = JSON.stringify([e.to, to]);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([e.to, to]);
    }
  }
  return [...found.values()];
}

export const BOX_CSS = ["theme.css", "ui.css"]
  .map((f) => readFileSync(ROOT + "src/ui/" + f, "utf8"))
  .join("\n");

const CONTINUE = Object.fromEntries(
  WALK_LANGS.map((l) => {
    const keys = JSON.parse(readFileSync(ROOT + "src/i18n/" + l + ".json", "utf8")) as object;
    return [l, (keys as Record<string, string>)["story.continue"] ?? ""];
  }),
);

/** The story screen as mountStoryScreen builds it, empty; FILL_BOX puts a screen into it. */
export const BOX_HTML =
  "<div id=ui-root><section class=story-screen><div class=story-screen__scene></div>" +
  "<div class=story-screen__box><p class=story-screen__line></p>" +
  "<button class='ui-button story-screen__continue'></button>" +
  "<div class=story-screen__choices></div></div>" +
  "<div class=story-screen__stage></div></section></div>";

/** Page code: (screen) => the box top and height in CSS px, after the screen's text is in it. */
export const FILL_BOX = `((s) => {
  const at = (c) => document.querySelector(".story-screen__" + c);
  at("line").textContent = s.text;
  at("continue").textContent = ${JSON.stringify(CONTINUE)}[s.lang];
  at("continue").hidden = !!s.options;
  at("choices").hidden = !s.options;
  at("choices").replaceChildren(...(s.options ?? []).map((o) => {
    const b = document.createElement("button");
    b.className = "ui-button story-choice";
    b.textContent = o;
    return b;
  }));
  const r = at("box").getBoundingClientRect();
  return { top: r.top, height: r.height };
})`;

export interface BoxTop {
  top: number;
  height: number;
}

/** The box of each screen at one viewport, in the order of the list. */
export async function measureBoxes(
  browser: ArtBrowser,
  screens: readonly BoxScreen[],
  view: { w: number; h: number },
): Promise<BoxTop[]> {
  const page = "<!doctype html><meta charset=utf-8><style>" + BOX_CSS + "</style>" + BOX_HTML;
  await browser.load(page, view.w, view.h, view.w < 1000 ? 2 : 1);
  return browser.evaluate<BoxTop[]>(JSON.stringify(screens) + ".map(" + FILL_BOX + ")");
}

/** The lowest board y a sole may have to stay GAP px above a box with this top. */
export function boardLimit(top: number, view: { w: number; h: number }): number {
  const f = coverFit(view.w, view.h);
  return Math.floor((top - GAP - f.y) / f.scale);
}

/** The screen with the highest box per scene, or per group of your own; menus only if asked. */
export function highest(
  screens: readonly BoxScreen[],
  boxes: readonly BoxTop[],
  menus = false,
  group: (s: BoxScreen) => string = (s) => s.scene,
): Map<string, { screen: BoxScreen; box: BoxTop }> {
  const best = new Map<string, { screen: BoxScreen; box: BoxTop }>();
  screens.forEach((screen, i) => {
    const box = boxes[i];
    if (!box || (screen.options !== undefined) !== menus) return;
    const key = group(screen);
    if (box.height > (best.get(key)?.box.height ?? 0)) best.set(key, { screen, box });
  });
  return best;
}

async function main(argv: readonly string[]): Promise<number> {
  const { opts } = parseCli(argv);
  const screens = castScreens();
  console.log(screens.length + " screens over a family cast, EN and HU");
  const rows: object[] = [];
  const behind: string[] = [];
  const group = (s: BoxScreen): string => s.scene + " | " + s.cast;
  console.log(
    "| screen | scene | cast | highest box on a line (px) | sole limit (board y) | " +
      "limit in the rules | highest option menu (px) |\n" +
      "| --- | --- | --- | --- | --- | --- | --- |",
  );
  const browser = await ArtBrowser.launch();
  try {
    for (const id of Object.keys(RULE_SCREENS) as RuleScreenId[]) {
      const view = RULE_SCREENS[id];
      const boxes = await measureBoxes(browser, screens, view);
      const menus = highest(screens, boxes, true, group);
      for (const [key, { box, screen }] of highest(screens, boxes, false, group)) {
        const scene = screen.scene;
        const limit = boardLimit(box.top, view);
        const rule = (CAST_BOX_LIMITS[scene]?.[screen.cast] ?? BOX_LIMITS[scene])?.[id];
        // Wider than the box on purpose: the ground comes before the box there (D57).
        const note =
          rule === undefined
            ? "no limits"
            : limit === rule
              ? "same"
              : limit > rule
                ? "free"
                : "behind";
        if (note === "behind") behind.push(id + " " + key.replace(" | ", ": "));
        const menu = menus.get(key);
        const cells = [id, key, Math.round(box.height), limit, `${rule ?? "-"} (${note})`];
        console.log("| " + [...cells, menu ? Math.round(menu.box.height) : "-"].join(" | ") + " |");
        rows.push({ id, scene, box, limit, rule, line: screen, menu: menu?.box });
      }
    }
  } finally {
    await browser.close();
  }
  console.log(
    "\nThe rule lets the soles go behind the highest box here (D57 wants it for cart_camp and " +
      "wood_clearing only):\n" +
      (behind.join("\n") || "nowhere"),
  );
  if (opts["json"]) writeFileSync(opts["json"], JSON.stringify(rows, null, 2));
  return 0;
}

// Runs only when executed directly, so other tools can import this file without side effects.
const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e);
      process.exit(2);
    },
  );
}
