import { afterEach, describe, expect, it, vi } from "vitest";
import type { TriggerContext } from "../src/game/story-view";
import { flush, step, trigger, viewRig, type ViewRig } from "./helpers/story-view-rig";

afterEach(() => vi.restoreAllMocks());

function capture(): {
  r: ViewRig;
  ctxs: TriggerContext[];
  ctx: () => TriggerContext;
} {
  const ctxs: TriggerContext[] = [];
  const r = viewRig({ onTrigger: (c) => ctxs.push(c) });
  const ctx = (): TriggerContext => {
    const c = ctxs[ctxs.length - 1];
    if (!c) throw new Error("no trigger");
    return c;
  };
  return { r, ctxs, ctx };
}
async function toTrigger(r: ViewRig, lead = ["Lead."]): Promise<void> {
  r.flow.script.push(trigger(lead));
  r.vm.attach(r.flow);
  await flush();
  if (lead.length > 0) await r.go();
}

describe("#61 AC 5: ctx.submit", () => {
  it("calls flow.accept with the band, is busy while pending, resolves true when the next step shows", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    let result: boolean | undefined;
    void ctx()
      .submit("good")
      .then((v) => (result = v));
    await flush();
    expect(r.flow.calls).toContain("accept:good");
    expect(r.vm.state.busy).toBe(true);
    expect(result).toBeUndefined();
    await r.flow.answer("accept", step(["After."]));
    expect(result).toBe(true);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "After." });
    expect(r.vm.state.busy).toBe(false);
  });
  it("is ignored while pending and after success", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    const first = ctx().submit("fair");
    const second = ctx().submit("fair");
    await flush();
    expect(await second).toBe(false);
    await r.flow.answer("accept", step(["After."]));
    expect(await first).toBe(true);
    expect(await ctx().submit("fair")).toBe(false);
    expect(r.flow.count("accept")).toBe(1);
  });
  it("accept keeps its #47 meaning: once, silent fair path unchanged", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    ctx().accept("fair");
    ctx().accept("good");
    await flush();
    expect(r.flow.count("accept")).toBe(1);
  });
});

describe("#61 AC 11: a failing submit", () => {
  it("logs the error, stays on the trigger screen (not the lead-in line), resolves false", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    r.flow.script.push(new Error("save failed"));
    const ok = await ctx().submit("poor");
    expect(ok).toBe(false);
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.busy).toBe(false);
  });
  it("a further submit with the same band is allowed and can succeed", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    r.flow.script.push(new Error("x"), step(["After."]));
    expect(await ctx().submit("poor")).toBe(false);
    expect(await ctx().submit("poor")).toBe(true);
    expect(r.flow.calls.filter((c) => c === "accept:poor")).toHaveLength(2);
  });
  it("a submit with another band after a failure is ignored", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    r.flow.script.push(new Error("x"));
    await ctx().submit("poor");
    expect(await ctx().submit("good")).toBe(false);
    expect(r.flow.calls).not.toContain("accept:good");
  });
});

describe("#61: submit after abort", () => {
  it("is ignored after detach, and a late accept result renders nothing", async () => {
    const { r, ctx } = capture();
    await toTrigger(r);
    const p = ctx().submit("good");
    await flush();
    r.vm.detach();
    const seen = r.states.length;
    await r.flow.answer("accept", step(["Late."]));
    expect(await p).toBe(false);
    expect(r.states.length).toBe(seen);
    expect(r.vm.state.screen.kind).toBe("blank");
    expect(await ctx().submit("good")).toBe(false);
  });
});

describe("#61 AC 2: trigger focus stays on the gear", () => {
  it("the trigger screen asks for focus on the gear, not on the last lead-in line", async () => {
    const { r } = capture();
    await toTrigger(r);
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.focus).toBe("gear");
  });
});

describe("#61 AC 5: a step with both minigame and options", () => {
  it("runs the minigame, ignores the options and warns once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { r, ctxs } = capture();
    r.flow.script.push(
      step(["Lead."], { minigame: "fire", checkpoint: "{}", choices: [{ index: 0, text: "A" }] }),
    );
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(ctxs).toHaveLength(1);
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(warn).toHaveBeenCalledTimes(1);
  });
  it("also on a reload (attach with such a step)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { r, ctxs } = capture();
    r.vm.attach(
      r.flow,
      step([], { minigame: "fire", checkpoint: "{}", choices: [{ index: 0, text: "A" }] }),
    );
    await flush();
    expect(ctxs).toHaveLength(1);
    expect(ctxs[0]?.resumed).toBe(true);
    expect(warn).toHaveBeenCalled();
  });
});
