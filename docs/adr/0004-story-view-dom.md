# 0004 Story text and choices in the DOM layer

- Status: Accepted (pull request for #47)

## Context

ADR 0003 put menus and dialogs into the DOM layer (`#ui-root`) over the Pixi canvas and left
open whether the story text and the choice options (#47) are DOM or Pixi (its item 2). #47 needs:

- one line at a time with a Continue button, the choices under the last line (owner decision A on
  #47), nothing on a timer;
- plain text that wraps and fits at 360 px in Hungarian (the longest option is 68 characters),
  body text at least 16 px, a page that scrolls on a short landscape screen;
- controls of at least 44 x 44 px for touch, mouse and keyboard, with a visible focus ring, focus
  moved per moment (next line, options, after a pick, the end), Enter and Space only on the focused
  button;
- new lines announced to screen readers (`aria-live="polite"`) and an accessible name for the
  choice group;
- the gear and the settings panel over every story screen, and input to the story blocked while
  the panel is open (ADR 0003 item 4);
- no new dependency and the smallest initial download.

These are the same needs that decided ADR 0003 for menus.

## Decision

1. Story lines, the Continue button, the choice options and the end text are DOM elements in
   `#ui-root`, built with the standard DOM API (no framework, no new dependency), as in ADR 0003.
   Text is set with `textContent` only, never parsed as HTML.
2. Their state and actions live in one Node-tested view-model in src/game (`story-view.ts`); the
   view in src/ui only renders that state and forwards clicks. Views are not unit-tested
   (ADR 0003 item 3).
3. Pixi keeps the scene behind the text (#18), characters and the minigame rounds (#21). The story
   view leaves the canvas visible around its text box: the view root takes no pointer events, only
   the text box does.
4. A trigger step is handed to one seam, `onTrigger` on the view-model. The minigame host and
   round views (#61, #21) plug in there; the story view itself never draws a round.

## Alternatives considered

- Pixi text (`Text` / `HTMLText`) with the Pixi accessibility layer: one rendering technology
  for the game screen, and text could later sit inside the scene. Rejected: wrapping, font scaling,
  focus order, live announcements and the 44 px targets would be hand-written; the story view
  would wait for the renderer download, which ADR 0003 moved out of the first chunk.
- A scrolling page of all lines of a stop (option B on #47): rejected by the owner (decision A).

## Consequences

- docs/architecture.md, UI layer: the story view is DOM in `#ui-root`; its logic is
  src/game/story-view.ts.
- The look of the text box and the options is CSS (theme.css, technical-artist) and is reworked
  with the rest of the UI later (#54).
- Text inside the scene (speech bubbles, signs drawn into art) would be Pixi and needs its own
  issue; it does not reopen this decision for the story lines.
- Capacitor uses the same DOM in its web view.
