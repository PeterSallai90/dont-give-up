import { choiceGrid, choiceLayout } from "./variants-model";

/** How many lines the text of a button takes (the tops of the line boxes of its text). */
function linesOf(button: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(button);
  const tops = new Set<number>();
  for (const r of range.getClientRects()) if (r.width > 0) tops.add(Math.round(r.top));
  return Math.max(tops.size, 1);
}

/**
 * Sets the menu to the side-by-side layout, counts the lines of every label there, and keeps it
 * only if every label has at most two (one label of three lines stacks the whole menu). The CSS
 * of variants.css reads data-layout and --choice-cols. One function for the page and the tool; the
 * build issue moves it into src/ui/story-screen.ts.
 */
export function layoutChoices(group: HTMLElement): "side" | "stacked" {
  const buttons = [...group.querySelectorAll<HTMLElement>("button")];
  const stack = (): "stacked" => {
    group.removeAttribute("data-layout");
    group.style.removeProperty("--choice-cols");
    return "stacked";
  };
  if (buttons.length === 0) return stack();
  group.setAttribute("data-layout", "side");
  group.style.setProperty("--choice-cols", String(choiceGrid(buttons.length).columns));
  const layout = choiceLayout(buttons.map(linesOf));
  return layout.mode === "side" ? "side" : stack();
}
