# 0005 Minigame host, pause hook and the preview-only dev stub

- Status: Accepted (pull request for #61); amended (pull requests for #21 and #165)

## Context

#61 hands a trigger step from the story view (ADR 0004, the `onTrigger` seam) to a minigame
session (#32). The requirement (BA decisions on #61 and #47 Q2) is:

- the view creates the host area, full width, outside the gear corner; the module draws only
  inside it; no host shows before the module calls `ready`, and none when no module is
  registered or a round fails (D26);
- the settings panel pauses a running round (`onPanelOpen` / `onPanelClose`, #14 AC 5); pausing a
  timed round is #21's;
- a New game or a resume abandons a running session: late results render and write nothing;
- a Poor / Fair / Good stub module behind `?devband=1` lets the owner play every trigger on the
  pull request preview, and it is compiled out of the bundle that the live site publishes.

The #32 contract had no container (`play(input, mode, ready)`), no pause and no way to abandon a
session. Every module of #21 will be written against this contract, so changing it later costs a
rewrite of each module.

## Decision

1. The host is a DOM element that the view (src/ui) creates. A module receives it per round as
   `MinigameHost { element: HTMLElement; signal: AbortSignal }`, the fourth, required parameter of
   `play(input, mode, ready, host)`. The module draws only inside `element` (DOM, or a canvas it
   creates inside it). `signal` aborts when the session leaves the round (retry, a failed round,
   abandon, or the story going on after the accept); the module then stops its timers, listeners
   and renderer. It does not abort when the band is shown, so the module's band text stays visible
   until the story goes on.
2. A module may implement one optional method, `setPaused(paused: boolean): void`. The session
   forwards the panel state to the module of the current round and starts a new round paused when
   the panel is open. No other module hooks are added.
3. The session gains `abandon()` (ends it for good: aborts the round signal, clears the timer,
   never calls `complete`), `setPaused(paused)`, and a read-only `ready` flag that is true after
   the current round's module called `ready`; `onChange` also fires when `ready` turns true. The
   D26 rules, the failure count and the one-time mode read (#49) do not change.
4. The dev stub lives in src/dev/ and is loaded only through a dynamic import behind the
   compile-time constant `__DEV_STUB__` (Vite `define`). The constant is true for `vite` (dev
   server), and for `vite build` only when the environment has `GITHUB_EVENT_NAME=pull_request`
   (the preview and CI builds of a pull request, set by GitHub Actions itself) or `DGU_DEV_STUB=1`
   (a local preview build). The develop publish (`push`, `workflow_dispatch`), a local
   `npm run build` and every later release build have it false, so the minifier drops the branch
   and no chunk of src/dev/ is emitted. A Vitest build-output test proves this for the release
   build.
5. `params` carries what the round needs from the story. The glue fills it: `look` is the look of
   the held cast. A module has no story runner and falls back to "worn". `trunk` (#165) is passed
   the same way, and left out when it cannot be read.
6. `setPaused` gets one value, combined by the glue from the settings panel, the hidden page and
   the lost window focus. After a pause the round goes on at the next press or after 5 s.
7. Retry and Continue accept input from 0.8 s after the result and only from a press that began
   after that.
8. The dev stub stays and overrides every id, also one with a real module.
9. The M1 rounds draw DOM image layers in the host, no canvas. A later module may still use one
   canvas.

## Alternatives considered

- Draw rounds into the shared Pixi stage instead of a DOM host: one WebGL context, but layout,
  focus, the accessible name and the 44 px buttons would be split across two layers, and the round
  would depend on Pixi having loaded (ADR 0003 loads it after the first screen). #21 can still put
  a Pixi canvas inside the host.
- An optional `host` parameter: existing test stubs would compile either way (a shorter parameter
  list is assignable), so optional buys nothing and leaves every module to handle a missing host.
- `import.meta.env.DEV`: only the dev server would have the stub, the owner could not play it on
  the preview.
- An explicit variable in preview.yml, or a separate `build:preview` script that preview.yml calls:
  clearer, but a CI workflow change, which needs its own issue and the owner. It stays the
  hardening path if the implicit `GITHUB_EVENT_NAME` rule ever proves fragile.

## Consequences

- docs/architecture.md, Minigame contract and Builds and previews, describe the host, the pause
  hook, `abandon` and the flag.
- Any future workflow that builds a release from a `pull_request` event would include the stub;
  such a workflow must set its own build or this rule must change first. The build-output test
  runs with `GITHUB_EVENT_NAME` and `DGU_DEV_STUB` removed and guards the rule, not the workflows.
- The three `dev.band.*` strings stay in en.json and hu.json (check:i18n unchanged) and ship as
  inert table entries; only the stub code is compiled out.
- #21: a module that renders with Pixi creates at most one extra WebGL context inside the host and
  destroys it when `signal` aborts; the 60 FPS budget on a mid-range phone counts both canvases.
