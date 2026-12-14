// Own headless Edge instance for the art tools: own temporary user-data-dir, own (free) debugging
// port, stopped by its own PID only. Never touches any other browser. No dependency: raw CDP over
// the WebSocket built into Node 24.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const CANDIDATES = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/microsoft-edge",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

export function findEdge(): string {
  const env = process.env["EDGE_PATH"];
  const found = env && existsSync(env) ? env : CANDIDATES.find((p) => existsSync(p));
  if (!found) throw new Error("Edge not found; set EDGE_PATH to msedge.exe");
  return found;
}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class ArtBrowser {
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private loadWaiters: (() => void)[] = [];
  private listeners = new Map<string, ((params: unknown) => void)[]>();

  private constructor(
    private readonly child: ChildProcess,
    private readonly ws: WebSocket,
    private readonly dir: string,
  ) {
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as {
        id?: number;
        method?: string;
        params?: unknown;
        result?: unknown;
        error?: { message: string };
      };
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p?.reject(new Error(msg.error.message));
        else p?.resolve(msg.result);
      } else if (msg.method === "Page.loadEventFired") {
        this.loadWaiters.splice(0).forEach((w) => w());
      }
      if (msg.method) this.listeners.get(msg.method)?.forEach((f) => f(msg.params));
    });
  }

  /**
   * `gpu`: GPU rasterisation as in the game (ANGLE D3D11 on Windows) for timing (scene-measure.ts);
   * the default is the CPU route (`--disable-gpu`) the picture tools use.
   */
  static async launch(opts: { gpu?: boolean } = {}): Promise<ArtBrowser> {
    const gpuFlags = opts.gpu
      ? process.platform === "win32"
        ? ["--use-angle=d3d11"]
        : []
      : ["--disable-gpu"];
    const dir = await mkdtemp(join(tmpdir(), "dgu-art-edge-"));
    const child = spawn(
      findEdge(),
      [
        "--headless=new",
        ...gpuFlags,
        "--no-first-run",
        "--no-default-browser-check",
        "--remote-debugging-port=0",
        `--user-data-dir=${dir}`,
        "about:blank",
      ],
      { stdio: "ignore" },
    );
    try {
      let port = "";
      for (let i = 0; i < 100 && !port; i++) {
        await new Promise((r) => setTimeout(r, 100));
        try {
          port = (
            (await readFile(join(dir, "DevToolsActivePort"), "utf8")).split("\n")[0] ?? ""
          ).trim();
        } catch {
          /* not there yet */
        }
      }
      if (!port) throw new Error("Edge did not report a debugging port");
      let wsUrl = "";
      for (let i = 0; i < 50 && !wsUrl; i++) {
        const list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
          type: string;
          webSocketDebuggerUrl: string;
        }[];
        wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? "";
        if (!wsUrl) await new Promise((r) => setTimeout(r, 100));
      }
      if (!wsUrl) throw new Error("no page target");
      const ws = new WebSocket(wsUrl);
      await new Promise<void>((res, rej) => {
        ws.addEventListener("open", () => res());
        ws.addEventListener("error", () => rej(new Error("websocket failed")));
      });
      const b = new ArtBrowser(child, ws, dir);
      await b.send("Page.enable");
      return b;
    } catch (e) {
      killTree(child);
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
      throw e;
    }
  }

  send(method: string, params: object = {}): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Loads an HTML string (via a temp file in our own profile dir) and waits for the load event. */
  async load(html: string, width: number, height: number, scale: number): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: false,
    });
    const file = join(this.dir, "page.html");
    await writeFile(file, html, "utf8");
    const loaded = new Promise<void>((r) => this.loadWaiters.push(r));
    await this.send("Page.navigate", { url: pathToFileURL(file).href });
    await loaded;
    await new Promise((r) => setTimeout(r, 50));
  }

  /**
   * Runs a script in every document before its own scripts, for example to seed localStorage
   * before the game reads it. The script string is page code, never player code.
   */
  async addScriptOnNewDocument(source: string): Promise<void> {
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source });
  }

  /** Calls `fn` with the params of every CDP event named `method` (for example a dialog). */
  on(method: string, fn: (params: unknown) => void): void {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), fn]);
  }

  /** Navigates to a URL and waits for the load event (at most `timeoutMs`). */
  async navigate(url: string, timeoutMs = 15000): Promise<void> {
    const loaded = new Promise<void>((r) => this.loadWaiters.push(r));
    await this.send("Page.navigate", { url });
    await Promise.race([loaded, new Promise((r) => setTimeout(r, timeoutMs))]);
  }

  async evaluate<T>(expression: string): Promise<T> {
    const r = (await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: T }; exceptionDetails?: { text: string } };
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }

  /** PNG of the viewport. */
  async screenshot(): Promise<Buffer> {
    const r = (await this.send("Page.captureScreenshot", { format: "png" })) as { data: string };
    return Buffer.from(r.data, "base64");
  }

  async close(): Promise<void> {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
    killTree(this.child);
    for (let i = 0; i < 10; i++) {
      try {
        await rm(this.dir, { recursive: true, force: true });
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }
}

/** Stops only the process we started (and its children), by PID. */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill();
  }
}

export { svgDataUri } from "./lib";
