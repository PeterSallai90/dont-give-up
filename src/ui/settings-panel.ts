import gearSvg from "../assets/ui/settings.svg?raw";
import { t } from "../i18n";
import type { GameMode } from "../game/mode";
import type { SettingsMenu, MenuView } from "../game/settings-menu";
import { el } from "./dom";
import { optionRow, type OptionRow } from "./option-row";
import { versionLine } from "./version-line";

const MODES: readonly GameMode[] = ["easy", "normal"];

/** The settings button and its dialog. State lives in SettingsMenu; this only renders it. */
export function mountSettings(
  root: HTMLElement,
  menu: SettingsMenu,
  /** Called when the panel closes: true when the caller has put the focus somewhere better. */
  returnFocus?: () => boolean,
  /** The build version; the line is left out when it is missing or not a version. */
  version?: string,
): { update(): void; destroy(): void; focusGear(): void } {
  const gear = el("button", "settings-button");
  gear.type = "button";
  gear.setAttribute("aria-label", t("settings.open"));
  gear.innerHTML = gearSvg;
  gear.addEventListener("click", () => menu.open());
  // A held key must not press the gear that appears under the focus.
  gear.addEventListener("keydown", (e) => {
    if (e.repeat) e.preventDefault();
  });

  const dialog = el("dialog", "settings-dialog");
  dialog.setAttribute("aria-modal", "true");
  // A round listening on window must not see keys typed in the panel.
  for (const type of ["keydown", "keyup", "keypress"]) {
    dialog.addEventListener(type, (e) => e.stopPropagation());
  }
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    menu.close();
  });
  dialog.addEventListener("close", () => menu.close());
  root.append(gear, dialog);

  let rendered: MenuView = "closed";
  let modeRow: OptionRow<GameMode> | undefined;
  let effectsRow: OptionRow<"on" | "off"> | undefined;

  function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
    const b = el("button", className, label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function heading(text: string): HTMLElement {
    const h = el("h2", "settings-dialog__title", text);
    h.tabIndex = -1;
    return h;
  }

  function buildPanel(): HTMLElement {
    const frag = el("div");
    const header = el("div", "settings-dialog__header");
    const title = heading(t("settings.title"));
    title.id = "settings-title";
    header.append(
      title,
      button(t("settings.close"), "ui-button settings-dialog__close", () => menu.close()),
    );
    const section = el("div", "settings-dialog__section");
    modeRow = optionRow<GameMode>({
      id: "settings-mode",
      title: t("settings.mode.title"),
      options: MODES.map((value) => ({
        value,
        label: t(value === "easy" ? "mode.easy.name" : "mode.normal.name"),
      })),
      note: t("mode.change.note"),
      onPick: (mode) => menu.setMode(mode),
    });
    section.append(modeRow.element);
    effectsRow = undefined;
    if (menu.effects !== undefined) {
      effectsRow = optionRow<"on" | "off">({
        id: "settings-effects",
        title: t("settings.effects.title"),
        options: [
          { value: "on", label: t("settings.effects.on") },
          { value: "off", label: t("settings.effects.off") },
        ],
        note: t("settings.effects.note"),
        note2: menu.effectsReduced ? t("settings.effects.reduced") : undefined,
        onPick: (value) => menu.setEffects(value === "on"),
      });
      section.append(effectsRow.element);
    }
    frag.append(header, section);
    if (menu.showNewGame) {
      frag.append(button(t("settings.newgame.button"), "ui-button", () => menu.askNewGame()));
    }
    const line = versionLine(version, t);
    if (line !== null) frag.append(el("p", "settings-dialog__version", line));
    return frag;
  }

  function buildConfirm(): HTMLElement {
    const frag = el("div");
    const title = heading(t("settings.newgame.confirm.title"));
    title.id = "settings-title";
    const pair = el("div", "button-pair");
    pair.append(
      button(t("settings.newgame.confirm.yes"), "ui-button", () => void menu.confirmNewGame()),
      button(t("settings.newgame.confirm.no"), "ui-button", () => menu.keepPlaying()),
    );
    frag.append(title, el("p", "settings-dialog__body", t("settings.newgame.confirm.body")), pair);
    return frag;
  }

  function update(): void {
    gear.hidden = !menu.available;
    const view = menu.view;
    if (view === "closed") {
      if (dialog.open) dialog.close();
      if (rendered !== "closed") {
        rendered = "closed";
        dialog.replaceChildren();
        if (menu.available && !returnFocus?.()) gear.focus();
      }
      return;
    }
    if (view !== rendered) {
      rendered = view;
      dialog.replaceChildren(view === "panel" ? buildPanel() : buildConfirm());
      dialog.setAttribute("aria-labelledby", "settings-title");
      if (!dialog.open) dialog.showModal();
      dialog.querySelector<HTMLElement>("#settings-title")?.focus();
    }
    if (view === "panel" && menu.mode !== undefined) modeRow?.setPressed(menu.mode);
    if (view === "panel" && menu.effects !== undefined) {
      effectsRow?.setPressed(menu.effects ? "on" : "off");
    }
  }

  update();
  return {
    update,
    focusGear: () => gear.focus({ preventScroll: true }),
    destroy: () => {
      if (dialog.open) dialog.close();
      gear.remove();
      dialog.remove();
    },
  };
}
