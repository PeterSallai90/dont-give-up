import { describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { deferred, flush } from "./helpers/story-view-rig";

// #76: every load adds one user in the layer, so an overtaken load gives its user back also when
// its picture is the one on screen; the layer keeps the last user of what it shows.

describe("an overtaken load of the picture on screen", () => {
  it("gives back the user that it added", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const art = { file: "default.svg" };
    const users = { count: 0 };
    const held = [deferred<typeof art>(), deferred<typeof art>()];
    let defaults = 0;
    const d = new SceneDisplay<typeof art>({
      files: new Set(["default.svg", "cabin.svg", "wood_road.svg"]),
      load: (file) => {
        if (file === "cabin.svg") return Promise.reject(new Error("broken"));
        if (file !== "default.svg") return (held[1] as (typeof held)[number]).promise;
        users.count++;
        return defaults++ ? (held[0] as (typeof held)[number]).promise : Promise.resolve(art);
      },
      show: () => undefined,
      release: (a) => {
        if (a === art) users.count--;
      },
      onShown: () => undefined,
      reducedMotion: () => false,
    });
    void d.want("default", "en");
    await flush();
    void d.want("cabin", "en"); // fails, so the default on screen is loaded once more
    await flush();
    expect(users.count).toBe(2);
    void d.want("wood_road", "en");
    held[0]?.resolve(art);
    await flush();
    expect(users.count).toBe(1);
    warn.mockRestore();
  });
});
