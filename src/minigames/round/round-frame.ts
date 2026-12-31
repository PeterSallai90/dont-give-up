// The parts every round has in the host (#21): the text row, the picture and the action button.
import { el } from "../../ui/dom";
import type { MinigameHost } from "../types";
import { roundSide } from "./layout";
import "./round.css";

export interface RoundFrame {
  readonly picture: HTMLElement;
  readonly button: HTMLButtonElement;
  setPressed(on: boolean): void;
  /** The result takes the place of the hint, the button goes, the focus moves to the host. */
  showResult(text: string): void;
  /** Reports the picture size now and at every change, until the round is aborted. */
  onSize(cb: (w: number, h: number) => void): void;
}

export function mountRoundFrame(
  host: MinigameHost,
  text: { hint: string; action: string },
): RoundFrame {
  const root = el("div", "round");
  const rows = el("div", "round__text");
  const hint = el("p", "round__hint", text.hint);
  const result = el("p", "round__result");
  result.setAttribute("aria-live", "polite");
  const picture = el("div", "round__picture");
  const button = el("button", "ui-button round__button", text.action);
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  rows.append(hint, result);
  root.append(rows, picture, button);
  host.element.append(root);

  const observers: ResizeObserver[] = [];
  function observe(target: HTMLElement, cb: () => void): void {
    const observer = new ResizeObserver(cb);
    observer.observe(target);
    observers.push(observer);
  }
  const side = (): void => {
    const size = { w: host.element.clientWidth, h: host.element.clientHeight };
    root.setAttribute("data-side", roundSide(size));
  };
  side();
  observe(host.element, side);
  host.signal.addEventListener("abort", () => {
    for (const observer of observers.splice(0)) observer.disconnect();
    root.remove();
  });

  return {
    picture,
    button,
    setPressed: (on) => button.setAttribute("aria-pressed", String(on)),
    showResult(value) {
      hint.style.visibility = "hidden";
      hint.setAttribute("aria-hidden", "true");
      button.hidden = true;
      result.textContent = value;
      host.element.focus({ preventScroll: true });
    },
    onSize(cb) {
      const report = (): void => cb(picture.clientWidth, picture.clientHeight);
      report();
      observe(picture, report);
    },
  };
}
