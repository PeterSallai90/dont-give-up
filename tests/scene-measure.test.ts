// #90: the --fail option of tools/art/scene-measure.ts (pure parts, no browser).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync as readSource } from "node:fs";
import { MEASURE_DEFAULTS, serve } from "../tools/art/scene-measure";

const FILES = {
  "/index.html": "<html>index</html>",
  "/assets/wood_road-Ab12Cd.svg": "<svg>road</svg>",
  "/assets/default-Zz99.svg": "<svg>default</svg>",
  "/assets/wood_path-Qq77.svg": "<svg>path</svg>",
  "/assets/index-H4sh.js": "console.log(1)",
};

describe("serve with a fail list (#90)", () => {
  let dir = "";
  const servers: Server[] = [];
  const get = async (s: Server, path: string): Promise<{ status: number; body: string }> => {
    const port = (s.address() as AddressInfo).port;
    const r = await fetch("http://127.0.0.1:" + port + path);
    return { status: r.status, body: await r.text() };
  };

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "serve-fail-"));
    mkdirSync(join(dir, "assets"));
    for (const [p, body] of Object.entries(FILES)) writeFileSync(join(dir, p.slice(1)), body);
  });
  afterAll(() => {
    for (const s of servers) s.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("answers 404 with an empty body for a failed scene file", async () => {
    const s = await serve(dir, ["wood_path"]);
    servers.push(s);
    expect(await get(s, "/assets/wood_path-Qq77.svg")).toEqual({ status: 404, body: "" });
  });

  it("serves the other files normally while one scene fails", async () => {
    const s = await serve(dir, ["wood_path"]);
    servers.push(s);
    expect(await get(s, "/assets/wood_road-Ab12Cd.svg")).toEqual({
      status: 200,
      body: FILES["/assets/wood_road-Ab12Cd.svg"],
    });
    expect(await get(s, "/assets/default-Zz99.svg")).toMatchObject({ status: 200 });
    expect(await get(s, "/assets/index-H4sh.js")).toMatchObject({ status: 200 });
    expect(await get(s, "/")).toEqual({ status: 200, body: FILES["/index.html"] });
  });

  it("fails every scene on the list", async () => {
    const s = await serve(dir, ["wood_path", "default"]);
    servers.push(s);
    expect((await get(s, "/assets/wood_path-Qq77.svg")).status).toBe(404);
    expect((await get(s, "/assets/default-Zz99.svg")).status).toBe(404);
    expect((await get(s, "/assets/wood_road-Ab12Cd.svg")).status).toBe(200);
  });

  it("serves everything without a fail list", async () => {
    for (const s of [await serve(dir), await serve(dir, [])]) {
      servers.push(s);
      for (const p of Object.keys(FILES).filter((f) => f !== "/index.html")) {
        expect((await get(s, p)).status).toBe(200);
      }
    }
  });
});

describe("MEASURE_DEFAULTS (#90)", () => {
  it("keeps the existing defaults unchanged", () => {
    expect(MEASURE_DEFAULTS).toMatchObject({
      base: "origin/develop",
      next: "worktree",
      scenes: ["cart_camp", "wood_path", "wood_clearing"],
      runs: 5,
      throttle: 4,
      view: "360x640@2",
      lang: "hu",
      stepMs: 700,
      maxSteps: 200,
      maxLoad: 15,
    });
  });

  it("has an empty fail list by default", () => {
    expect(MEASURE_DEFAULTS.fail).toEqual([]);
  });
});

// #21: a walk without the picker would now sit in a real 25 s fire round.
describe("#21: every walk of scene-measure.ts plays the rounds through the picker", () => {
  it("every game url it builds has devband=1", () => {
    const statements = readSource("tools/art/scene-measure.ts", "utf8")
      .split(";")
      .filter((s) => s.includes("?lang="));
    expect(statements.length).toBeGreaterThan(0);
    // The picker is not left to a set or a mode: without it a walk plays a real round.
    expect(statements.filter((s) => !s.includes("devband=1") || /devBand\s*\?/u.test(s))).toEqual(
      [],
    );
  });
});
