import type { IntroState } from "../game/intro-player";
import { t } from "../i18n";
import { el } from "./dom";

/** What the intro view reports to the session. */
export interface IntroActions {
  advance(repeat: boolean): void;
  togglePause(): void;
  skip(): void;
}

export interface IntroParts {
  /** The story screen section and the parts of its box that the intro takes over. */
  screen: HTMLElement;
  scene: HTMLElement;
  box: HTMLElement;
  line: HTMLElement;
  cont: HTMLElement;
  choices: HTMLElement;
  /** The #ui-root: the one key listener sits here, never on window or document (ADR 0004). */
  root: HTMLElement;
}

export interface IntroView {
  update(state: IntroState): void;
  /** The story has taken over: the pictures' parts and the key listener are gone. */
  handOver(): void;
  /** The screen is going away. */
  destroy(): void;
  /** Focus goes to Pause/Resume (Next without Pause); false once the intro view is over. */
  focusControl(): boolean;
}

/**
 * The intro on the story screen (#19): the same box and live line, Pause, Next and Skip buttons,
 * the tap layer and the alt text of the still. It renders IntroState and forwards input only.
 */
export function mountIntro(parts: IntroParts, actions: IntroActions): IntroView {
  const { screen, scene, box, line, cont, choices, root } = parts;

  screen.setAttribute("data-intro", "");
  screen.setAttribute("aria-label", t("intro.region.label"));
  screen.tabIndex = -1;
  scene.setAttribute("aria-hidden", "true");
  box.toggleAttribute("data-blank", false);
  line.hidden = false;
  cont.hidden = true;
  choices.hidden = true;

  const still = el("div", "intro-still");
  still.setAttribute("role", "img");
  still.hidden = true;
  const tap = el("div", "intro-tap");
  tap.append(still);
  // First in the DOM: the box (and the gear, which comes later) paint above it.
  screen.prepend(tap);

  const button = (name: string, label: string): HTMLButtonElement => {
    const b = el("button", "ui-button intro-controls__" + name, label);
    b.type = "button";
    return b;
  };
  const pause = button("pause", t("intro.pause"));
  const next = button("next", t("intro.next"));
  const skip = button("skip", t("intro.skip"));
  const controls = el("div", "intro-controls");
  box.append(controls);

  tap.addEventListener("click", () => {
    screen.focus({ preventScroll: true });
    actions.advance(false);
  });
  next.addEventListener("click", () => actions.advance(false));
  skip.addEventListener("click", () => actions.skip());
  pause.addEventListener("click", () => actions.togglePause());

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      if (!e.repeat) actions.skip();
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    // A focused button presses itself; it must not also move the intro on.
    if ((e.target as Element | null)?.tagName === "BUTTON") return;
    e.preventDefault();
    actions.advance(e.repeat === true);
  };
  root.addEventListener("keydown", onKey);

  let withPause: boolean | undefined;
  let focused = false;
  let over = false;

  function update(s: IntroState): void {
    if (over) return;
    if (withPause !== s.canPause) {
      withPause = s.canPause;
      controls.replaceChildren(...(s.canPause ? [pause, next, skip] : [next, skip]));
    }
    pause.textContent = s.paused ? t("intro.resume") : t("intro.pause");
    if (line.textContent !== s.line) line.textContent = s.line;
    line.toggleAttribute("data-out", !s.lineVisible);
    still.hidden = !s.stillShown;
    still.setAttribute("aria-label", t(`intro.beat.${s.beat}.alt`));
    if (!focused) {
      focused = true;
      (s.canPause ? pause : next).focus({ preventScroll: true });
    }
  }

  function end(): void {
    over = true;
    root.removeEventListener("keydown", onKey);
  }

  return {
    update,
    handOver() {
      if (over) return;
      end();
      tap.remove();
      controls.remove();
      line.removeAttribute("data-out");
      screen.removeAttribute("aria-label");
      screen.removeAttribute("tabindex");
      scene.removeAttribute("aria-hidden");
    },
    destroy: end,
    focusControl() {
      if (over) return false;
      (withPause === false ? next : pause).focus({ preventScroll: true });
      return true;
    },
  };
}
