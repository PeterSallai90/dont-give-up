import { choiceGrid, choiceLayout } from "../game/box-layout";

/** How many lines the text of a button takes (the tops of the line boxes of its text). */
export function linesOf(button: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(button);
  const tops = new Set<number>();
  for (const r of range.getClientRects()) if (r.width > 0) tops.add(Math.round(r.top));
  return Math.max(tops.size, 1);
}

/**
 * Sets the menu to the side-by-side layout, counts the lines of every label there, and keeps it
 * only if every label has at most two (one label of three lines stacks the whole menu). The one
 * attribute data-cols carries the columns; without it the menu is stacked (src/ui/theme.css
 * has the rules, only inside the sideways-phone query). Synchronous, so no frame shows the state
 * in between.
 */
export function layoutChoices(group: HTMLElement): "side" | "stacked" {
  const buttons = [...group.querySelectorAll<HTMLElement>("button")];
  if (buttons.length === 0) {
    group.removeAttribute("data-cols");
    return "stacked";
  }
  group.setAttribute("data-cols", String(choiceGrid(buttons.length).columns));
  const layout = choiceLayout(buttons.map(linesOf));
  if (layout.mode === "side") return "side";
  group.removeAttribute("data-cols");
  return "stacked";
}
