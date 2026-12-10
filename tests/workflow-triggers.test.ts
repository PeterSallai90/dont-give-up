import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(__dirname, "..", ".github", "workflows");
const files = readdirSync(dir).filter((n) => n.endsWith(".yml"));
const code = (text: string): string =>
  text
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

describe("workflow triggers", () => {
  it("no workflow uses pull_request_target outside comments", () => {
    for (const name of files) {
      expect(code(readFileSync(join(dir, name), "utf8")), name).not.toContain(
        "pull_request_target",
      );
    }
  });

  it("notify-owner recognises the labeler call by its input, not by the event name", () => {
    const text = code(readFileSync(join(dir, "notify-owner.yml"), "utf8"));
    const cond = text.slice(text.indexOf("if: >-"), text.indexOf("runs-on:"));
    expect(cond).toContain("inputs.label != ''");
    expect(cond).not.toMatch(/event_name\s*!=/);
  });
});
