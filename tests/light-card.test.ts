import { describe, expect, it } from "vitest";
import { TUTORIAL_IDS } from "../src/game/tutorial-hint";
import { FakeFlow, flush, step, viewRig } from "./helpers/story-view-rig";

// #76 AC 10: closing a tutorial card rebuilds the view state; the band of the step must stay.

class BandFlow extends FakeFlow {
  band = "low";
}

describe("AC 10: the band over a tutorial card", () => {
  it("closing the card keeps the band", async () => {
    const flow = new BandFlow();
    const tag = "tutorial: " + TUTORIAL_IDS[0];
    flow.script.push(step([{ text: "One.", tags: [tag] }, "Two."]));
    const r = viewRig({ flow });
    r.vm.attach(flow);
    await flush();
    expect(r.vm.state.card).toBeTruthy();
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.card).toBeUndefined();
    expect(r.vm.state.band).toBe("low");
  });
});
