import { el } from "./dom";

export interface OptionRowSpec<V extends string> {
  /** Unique id prefix, for example "settings-mode". */
  id: string;
  /** Already translated by the caller. */
  title: string;
  options: readonly { value: V; label: string }[];
  note: string;
  note2?: string | undefined;
  onPick(value: V): void;
}

export interface OptionRow<V extends string> {
  element: HTMLElement;
  /** Exactly one option is pressed afterwards. */
  setPressed(value: V): void;
}

/** A settings row: a title, a group of two or more toggle buttons and a note (#54, #100, #48). */
export function optionRow<V extends string>(spec: OptionRowSpec<V>): OptionRow<V> {
  if (spec.options.length < 2) throw new Error("An option row needs at least two options.");
  const root = el("div", "option-row");
  const title = el("h3", "settings-dialog__subtitle option-row__title", spec.title);
  title.setAttribute("id", `${spec.id}-title`);
  const titleId = `${spec.id}-title`;
  const noteIds = [`${spec.id}-note`];
  if (spec.note2 !== undefined) noteIds.push(`${spec.id}-note2`);
  const group = el("div", "option-row__group");
  group.setAttribute("role", "group");
  group.setAttribute("aria-labelledby", titleId);
  group.setAttribute("aria-describedby", noteIds.join(" "));
  const buttons = spec.options.map(({ value, label }) => {
    const b = el("button", "option-row__option", label);
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => spec.onPick(value));
    group.append(b);
    return { value, button: b };
  });
  root.append(title, group);
  [spec.note, spec.note2].forEach((text, i) => {
    if (text === undefined) return;
    const p = el("p", "settings-dialog__note option-row__note", text);
    p.setAttribute("id", noteIds[i] ?? "");
    root.append(p);
  });
  return {
    element: root,
    setPressed(value) {
      for (const b of buttons) b.button.setAttribute("aria-pressed", String(b.value === value));
    },
  };
}
