import type { StoryViewState } from "../game/story-view";
import { t } from "../i18n";
import { el } from "./dom";

/**
 * The tutorial card (#17): a non-modal dialog of the story view with one button. Renders the
 * card of the state and forwards input only. Text is set with textContent. Keys are handled on the
 * card element; there is no listener on window or document.
 */
export function mountTutorialCard(
  parent: HTMLElement,
  onClose: (repeat: boolean) => void,
): { update(card: StoryViewState["card"]): void; focus(): void; destroy(): void } {
  const card = el("div", "tutorial-card");
  card.setAttribute("role", "dialog");
  const text = el("p", "tutorial-card__text");
  text.setAttribute("id", "tutorial-card-text");
  card.setAttribute("aria-describedby", "tutorial-card-text");
  const close = el("button", "ui-button tutorial-card__close");
  close.type = "button";
  card.append(text, close);
  card.hidden = true;
  parent.append(card);

  close.addEventListener("click", () => onClose(false));
  card.addEventListener("keydown", (e) => {
    // A held Enter must never press Got it.
    if (e.repeat) e.preventDefault();
    if (e.key === "Escape") onClose(e.repeat);
  });

  function set(node: HTMLElement, value: string): void {
    if (node.textContent !== value) node.textContent = value;
  }

  return {
    update(c) {
      card.hidden = c === undefined;
      card.setAttribute("aria-label", t("tutorial.card.label"));
      set(close, t("tutorial.card.close"));
      if (c) set(text, t(c.key));
    },
    focus: () => close.focus({ preventScroll: true }),
    destroy: () => card.remove(),
  };
}
