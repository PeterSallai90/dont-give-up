import { wantsGlass } from "../game/box-glass";
import type { CastId } from "../game/cast-tag";
import { figurePlan } from "../game/figure-plan";
import type { StoryViewModel, StoryViewState } from "../game/story-view";
import { t } from "../i18n";
import { layoutChoices } from "./choice-layout";
import { el } from "./dom";
import type { IntroState } from "../game/intro-player";
import type { OpeningState } from "../game/opening-still";
import { mountIntro, type IntroActions, type IntroView } from "./intro-view";
import { mountTutorialCard } from "./tutorial-card";

/**
 * The story view (ADR 0004): one line in a text box, a Continue button, the options under the last
 * line. Renders StoryViewState and forwards input only. Text is set with textContent, never as
 * HTML. Keys act through the native buttons; there is no global key handler.
 */
export function mountStoryScreen(
  root: HTMLElement,
  vm: Pick<StoryViewModel, "continue" | "pick" | "closeCard">,
  focusGear?: () => void,
  /** The figure files of the build; without them the box is never marked see-through. */
  figureFiles?: ReadonlySet<CastId>,
): {
  update(state: StoryViewState): void;
  destroy(): void;
  /** Where the minigame host goes: above the text box. */
  stage: HTMLElement;
  focusBox(): void;
  /** The text alternative of the picture (a non-live label; the line keeps its own live region). */
  setSceneAlt(text: string): void;
  /** The sentence about who is in the picture, read after the place; undefined for none (#108). */
  setCastAlt(text: string | undefined): void;
  /**
   * Picture 5 stays over the cart camp until P0-1 is answered (D44). While it is shown, the one
   * scene node carries its alt text; the low intro box stays until the state is off.
   */
  setOpening(state: OpeningState): void;
  /**
   * The intro (#19): takes over the box until the story's first line arrives. A blank state is
   * ignored meanwhile; the first other state hands the box over to the story.
   */
  beginIntro(actions: IntroActions): {
    update(state: IntroState): void;
    /** Focus to the intro's Pause/Resume (Next without Pause); false when the intro is over. */
    focusControl(): boolean;
  };
} {
  const screen = el("section", "story-screen");
  const scene = el("div", "story-screen__scene");
  scene.setAttribute("role", "img");
  scene.setAttribute("aria-label", t("scene.default.alt"));
  const stage = el("div", "story-screen__stage");
  const box = el("div", "story-screen__box");
  box.tabIndex = -1;
  const line = el("p", "story-screen__line");
  line.setAttribute("aria-live", "polite");
  line.tabIndex = -1;
  const cont = el("button", "ui-button story-screen__continue", t("story.continue"));
  cont.type = "button";
  const choices = el("div", "story-screen__choices");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", t("story.choices.label"));
  box.append(line, cont, choices);
  // Last in the DOM, first on screen (CSS order): no button of the box is focusable during a round.
  screen.append(scene, box, stage);
  const card = mountTutorialCard(screen, (repeat) => vm.closeCard(repeat));
  root.prepend(screen);

  cont.addEventListener("click", () => vm.continue());
  // A held Enter must never press a button, also not one that appears under the focus later.
  box.addEventListener("keydown", (e) => {
    if (e.repeat) e.preventDefault();
  });

  let options: unknown;
  let buttons: HTMLButtonElement[] = [];
  let seq = -1;
  let intro: IntroView | undefined;
  /**
   * Without an opening still (it never reported, e.g. the intro failed) the intro's layout stays
   * until the screen after the hand-over; with one it stays until the state is off.
   */
  let layoutSeq: number | undefined;
  let opening: OpeningState | undefined;
  let sceneAlt = t("scene.default.alt");
  let castAlt: string | undefined;
  /** The state on screen, for the see-through decision after a resize. */
  let current: StoryViewState | undefined;

  /**
   * The columns of the menu, decided in the same call as the change that needs it, so no frame
   * shows the side-by-side layout and then the stacked one (#139 AC 4, 8). The rules are in
   * theme.css and apply only on a sideways phone; elsewhere the attribute has no effect.
   */
  function settleLayout(): void {
    if (choices.hidden) choices.removeAttribute("data-cols");
    else if (typeof document.createRange === "function") layoutChoices(choices);
    settleGlass();
  }

  /**
   * data-glass on the box where it covers a face of the planned cast (#150). It reads the box
   * after the columns are settled, in the same call, so the state is there before paint.
   */
  function settleGlass(): void {
    if (!figureFiles) return;
    box.toggleAttribute("data-glass", seeThrough(figureFiles));
  }

  function seeThrough(files: ReadonlySet<CastId>): boolean {
    if (!current || screen.hasAttribute("data-intro")) return false;
    const s = current.screen;
    // A trigger with a text keeps the box of the line, so it does not flip as a minigame starts.
    const kind =
      s.kind === "choice"
        ? "menu"
        : s.kind === "line" || (s.kind === "trigger" && (s.text ?? "") !== "")
          ? "line"
          : undefined;
    if (!kind || current.scene === undefined) return false;
    const r = box.getBoundingClientRect();
    return wantsGlass({
      scene: current.scene,
      figures: figurePlan(current.scene, current.figures, files),
      kind,
      view: { w: window.innerWidth, h: window.innerHeight },
      box: { x: r.x, y: r.y, w: r.width, h: r.height },
    });
  }

  // A resize, rotation, zoom, browser bar or font load changes the size of the screen or the line;
  // the observer runs after layout and before paint of that frame. No timer, no resize listener.
  const watcher =
    typeof ResizeObserver === "function" ? new ResizeObserver(() => settleLayout()) : undefined;
  watcher?.observe(screen);
  watcher?.observe(line);

  function applyAlt(): void {
    const place = castAlt === undefined ? sceneAlt : sceneAlt + " " + castAlt;
    scene.setAttribute("aria-label", opening === "shown" ? t("intro.beat.5.alt") : place);
  }

  function update(state: StoryViewState): void {
    const s = state.screen;
    if (intro) {
      if (s.kind === "blank") return;
      intro.handOver();
      intro = undefined;
      if (opening === undefined) layoutSeq = state.seq;
      else if (opening === "off") screen.removeAttribute("data-intro");
    } else if (layoutSeq !== undefined && state.seq !== layoutSeq) {
      layoutSeq = undefined;
      screen.removeAttribute("data-intro");
    }
    current = state;
    if (state.scene === undefined) screen.removeAttribute("data-scene");
    else screen.dataset["scene"] = state.scene;
    // Stays in the DOM (the live region must exist before the first line); blank only hides it.
    // A trigger with no line (a resumed round) has nothing to show either (#121).
    const empty = s.kind === "blank" || (s.kind === "trigger" && !s.text);
    box.toggleAttribute("data-blank", empty);
    box.toggleAttribute("data-choice", s.kind === "choice");
    // The end line has no Continue, so its text takes the whole width; a trigger with a text keeps
    // the Continue column (invisible) so the box does not change while a minigame runs (#139).
    box.toggleAttribute("data-end", s.kind === "end");
    box.toggleAttribute("data-wait", s.kind === "trigger" && (s.text ?? "") !== "");

    const text = s.kind === "end" ? t("story.end") : s.kind === "blank" ? "" : (s.text ?? "");
    if (line.textContent !== text) line.textContent = text;
    line.hidden = text === "";
    cont.hidden = s.kind !== "line";
    choices.hidden = s.kind !== "choice";

    if (s.kind === "choice") {
      if (options !== s.options) {
        options = s.options;
        choices.replaceChildren();
        buttons = s.options.map((o) => {
          const b = el("button", "ui-button story-choice", o.text);
          b.type = "button";
          b.addEventListener("click", () => vm.pick(o.index));
          choices.append(b);
          return b;
        });
      }
    } else if (options !== undefined) {
      options = undefined;
      buttons = [];
      choices.replaceChildren();
    }

    settleLayout();

    // Enable first: a button that is still disabled from a busy state cannot take focus.
    box.inert = state.card !== undefined;
    card.update(state.card);
    cont.disabled = state.busy;
    for (const b of buttons) b.disabled = state.busy;
    if (state.seq !== seq) {
      seq = state.seq;
      if (state.focus === "card") {
        card.focus();
      } else if (s.kind !== "blank") {
        if (state.focus === "gear" && focusGear) {
          focusGear();
          return;
        }
        const target =
          state.focus === "continue"
            ? cont
            : state.focus === "first-option"
              ? (buttons[0] ?? box)
              : line.hidden
                ? box
                : line;
        target.focus({ preventScroll: true });
      }
    }
  }

  return {
    update,
    stage,
    setSceneAlt: (text) => {
      sceneAlt = text;
      applyAlt();
    },
    setCastAlt: (text) => {
      castAlt = text;
      applyAlt();
    },
    setOpening: (state) => {
      opening = state;
      applyAlt();
      layoutSeq = undefined;
      // The intro's own layout belongs to the intro while it is mounted.
      if (intro) return;
      if (state === "off") {
        screen.removeAttribute("data-intro");
        settleLayout();
      } else {
        screen.setAttribute("data-intro", "");
        settleGlass();
      }
    },
    focusBox: () => box.focus({ preventScroll: true }),
    beginIntro(actions) {
      intro?.destroy();
      layoutSeq = undefined;
      const view = mountIntro({ screen, scene, box, line, cont, choices, root }, actions);
      intro = view;
      return { update: (state) => view.update(state), focusControl: () => view.focusControl() };
    },
    destroy: () => {
      watcher?.disconnect();
      intro?.destroy();
      intro = undefined;
      card.destroy();
      screen.remove();
    },
  };
}
