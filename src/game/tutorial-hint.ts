import type { StringKey } from "../i18n";

/** The tutorial ids a story line can name with `# tutorial: <id>` (the four lodge lines, D24). */
export const TUTORIAL_IDS = ["slot_costs", "band_result", "night_cost", "leave_cost"] as const;
export type TutorialId = (typeof TUTORIAL_IDS)[number];

/** The UI string of each hint. The text is never taken from ink. */
export const HINT_KEYS: Record<TutorialId, StringKey> = {
  slot_costs: "tutorial.hint.slot_costs",
  band_result: "tutorial.hint.band_result",
  night_cost: "tutorial.hint.night_cost",
  leave_cost: "tutorial.hint.leave_cost",
};

const TAG = /^tutorial\s*:(.*)$/u;

function isId(id: string): id is TutorialId {
  return (TUTORIAL_IDS as readonly string[]).includes(id);
}

/**
 * The hint key of the first "tutorial: <id>" tag, or undefined. Only the first such tag counts. An
 * unknown or empty id warns once (naming the tag) and gives undefined. No tag: no warning.
 */
export function hintKey(
  tags: readonly string[],
  warn: (msg: string) => void = (m) => console.warn(m),
): StringKey | undefined {
  for (const raw of tags) {
    const tag = raw.trim();
    const m = TAG.exec(tag);
    if (!m) continue;
    const id = (m[1] ?? "").trim();
    if (isId(id)) return HINT_KEYS[id];
    warn(`unknown tutorial tag: "${tag}"`);
    return undefined;
  }
  return undefined;
}
