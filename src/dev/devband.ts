import type { MutableMinigameRegistry } from "../minigames/registry";
import type { MinigameModule } from "../minigames/types";
import { t } from "../i18n";
import { el } from "../ui/dom";
import type { Band } from "../story/bands";

const BANDS: readonly Band[] = ["poor", "fair", "good"];

/** A picker for the three bands, standing in for the real minigames (dev and preview builds only). */
const stub: MinigameModule = {
  play(_input, _mode, ready, host) {
    return new Promise((resolve) => {
      const box = el("div", "dev-band");
      box.dataset["devStub"] = "";
      box.setAttribute("data-dev-stub", "");
      const picked = el("p", "dev-band__picked");
      picked.setAttribute("aria-live", "polite");
      for (const band of BANDS) {
        const b = el("button", "ui-button", t(`dev.band.${band}`));
        b.type = "button";
        b.addEventListener("click", () => {
          for (const x of box.querySelectorAll("button")) x.remove();
          picked.textContent = t(`dev.band.${band}`);
          resolve({ band });
        });
        box.append(b);
      }
      box.append(picked);
      host.element.replaceChildren(box);
      host.signal.addEventListener("abort", () => box.remove());
      ready();
    });
  },
};

/** With "?devband=1" every minigame id gets the picker; otherwise nothing is registered. */
export function installDevBand(
  search: string,
  registry: Pick<MutableMinigameRegistry, "setFallback">,
): void {
  if (new URLSearchParams(search).get("devband") !== "1") return;
  registry.setFallback(stub);
}
