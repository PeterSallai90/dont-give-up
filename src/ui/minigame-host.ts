import type { HandoffState, MinigameHandoff } from "../game/minigame-handoff";
import type { SessionAction } from "../minigames/session";
import { t } from "../i18n";
import { el } from "./dom";
import type { ResultGate } from "./result-gate";

export interface MinigameHostView {
  readonly element: HTMLElement;
  update(state: HandoffState, storyBusy: boolean): void;
  destroy(): void;
}

export interface MinigameHostFocus {
  focusGear(): void;
  focusStory(): void;
}

/**
 * The minigame host (ADR 0005): the box a module draws in and the Retry and Continue buttons after
 * it. Renders HandoffState and forwards input only. Text is set with textContent, never as HTML.
 */
export function mountMinigameHost(
  slot: HTMLElement,
  handoff: Pick<MinigameHandoff, "act">,
  focus: MinigameHostFocus,
  gate?: ResultGate,
): MinigameHostView {
  const host = el("div", "minigame-host");
  host.setAttribute("role", "group");
  host.setAttribute("aria-label", t("minigame.host.label"));
  host.tabIndex = -1;
  host.hidden = true;
  const actions = el("div", "minigame-actions");
  actions.setAttribute("role", "group");
  actions.hidden = true;
  slot.append(host, actions);

  // A held key must never press a button, also not one that appears under the focus later.
  for (const part of [host, actions]) {
    part.addEventListener("keydown", (e) => {
      if (e.repeat) e.preventDefault();
    });
  }

  let round = -1;
  let seq = -1;
  let shown: readonly SessionAction[] = [];
  let buttons: HTMLButtonElement[] = [];
  let marked = false;
  let resultShown = false;
  let last: { state: HandoffState; storyBusy: boolean } | undefined;
  gate?.reset();
  const unwatch = gate?.onChange(() => {
    if (last) update(last.state, last.storyBusy);
  });

  /** ui.css lays the round out on the stage only while the host shows (#121). */
  function markRound(on: boolean): void {
    if (on === marked) return;
    marked = on;
    if (on) slot.setAttribute("data-round", "");
    else slot.removeAttribute("data-round");
  }

  /** The gate counts from the result on; "held" after a failed save stays as it is. */
  function followGate(phase: HandoffState["phase"]): void {
    if (phase === "result" && !resultShown) {
      resultShown = true;
      gate?.show();
    } else if (phase !== "result" && phase !== "held") {
      resultShown = false;
      gate?.reset();
    }
  }

  function update(state: HandoffState, storyBusy: boolean): void {
    last = { state, storyBusy };
    followGate(state.phase);
    const active = document.activeElement;
    const mine = active !== null && (host.contains(active) || actions.contains(active));

    if (state.round !== round) {
      round = state.round;
      host.replaceChildren();
    }
    host.hidden = !state.hostVisible;
    markRound(state.hostVisible);

    if (shown.join() !== state.actions.join()) {
      shown = state.actions;
      actions.replaceChildren();
      buttons = state.actions.map((action) => {
        const b = el(
          "button",
          "ui-button minigame-actions__button",
          action === "retry" ? t("minigame.retry") : t("story.continue"),
        );
        b.type = "button";
        b.addEventListener("click", () => {
          if (gate && last?.state.phase === "result" && !gate.accepts()) return;
          handoff.act(action);
        });
        actions.append(b);
        return b;
      });
    }
    actions.hidden = buttons.length === 0;

    // Disabled flags first, then focus moves.
    const early = gate !== undefined && state.phase === "result" && !gate.armed;
    const off = state.busy || storyBusy || state.paused || early;
    for (const b of buttons) b.disabled = off;

    if (state.seq !== seq) {
      seq = state.seq;
      if (state.focus === "gear") focus.focusGear();
      else if (state.focus === "host") {
        if (state.hostVisible) host.focus({ preventScroll: true });
        else buttons[0]?.focus({ preventScroll: true });
      }
    }

    // A module may remove the button the player used: focus then fell to BODY before this update
    // (so "mine" is false). When a band shows and nobody holds focus, the host group takes it
    // (#68).
    const none = active === null || active === document.body;
    if (!mine && none && state.phase === "result" && state.hostVisible) {
      host.focus({ preventScroll: true });
    }

    // Never leave the focus on a removed, hidden or disabled part.
    if (mine) {
      const a = document.activeElement;
      const lost =
        a === null ||
        a === document.body ||
        !a.isConnected ||
        (a instanceof HTMLButtonElement && a.disabled) ||
        a.closest("[hidden]") !== null;
      if (lost) {
        if (state.hostVisible) host.focus({ preventScroll: true });
        else focus.focusStory();
      }
    }
  }

  return {
    element: host,
    update,
    destroy: () => {
      unwatch?.();
      gate?.reset();
      markRound(false);
      host.remove();
      actions.remove();
    },
  };
}
