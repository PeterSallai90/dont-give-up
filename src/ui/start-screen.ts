import { t } from "../i18n";
import type { GameMode } from "../game/mode";
import { el } from "./dom";
import { versionLine } from "./version-line";

const MODES: readonly GameMode[] = ["easy", "normal"];

/** The start screen: two equal mode cards, one tap starts the game. No default, no Start button. */
export function mountStartScreen(
  root: HTMLElement,
  onPick: (mode: GameMode) => Promise<boolean>,
  /** The build version; the line is left out when it is missing or not a version. */
  version?: string,
): { showArt(): void; destroy(): void } {
  const screen = el("main", "start-screen");
  screen.append(el("h1", "start-screen__title", t("app.title")));
  screen.append(el("h2", "start-screen__heading", t("mode.pick.title")));
  const cards = el("div", "mode-cards");
  const buttons: HTMLButtonElement[] = [];
  for (const mode of MODES) {
    const card = el("button", "mode-card");
    card.type = "button";
    card.append(
      el("span", "mode-card__name", t(mode === "easy" ? "mode.easy.name" : "mode.normal.name")),
      el("span", "mode-card__hint", t(mode === "easy" ? "mode.easy.hint" : "mode.normal.hint")),
    );
    card.addEventListener("click", () => {
      for (const b of buttons) b.disabled = true;
      void onPick(mode)
        .catch(() => false)
        .then((started) => {
          if (!started) for (const b of buttons) b.disabled = false;
        });
    });
    buttons.push(card);
    cards.append(card);
  }
  screen.append(cards, el("p", "start-screen__note", t("mode.pick.note")));
  const line = versionLine(version, t);
  if (line !== null) screen.append(el("p", "start-screen__version", line));
  root.append(screen);
  let gone = false;
  return {
    /** The picture joins later, on its own layer; the screen works without it (#54). */
    showArt: () => {
      if (!gone) screen.classList.add("start-screen--art");
    },
    destroy: () => {
      gone = true;
      screen.remove();
    },
  };
}
