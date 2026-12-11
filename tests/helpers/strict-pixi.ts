/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable @typescript-eslint/no-dynamic-delete */
// A stricter fake of the Pixi parts the scene layer and the intro stage use (#19 review round 2).
// It copies what the installed Pixi 8.23 does and the older fake leaves out:
// - Assets.load of a url that is cached returns the cached promise, also while an unload of that
//   url is running (Loader.unload awaits the cached promise, then deletes it and destroys the
//   texture): a load made in that window gets a texture that is about to be destroyed.
// - A render with a destroyed texture on a visible sprite throws, as the real renderer does
//   ("Cannot read properties of null (reading 'alphaMode')").
// - A load takes a macrotask, and a url can be held until the test opens it.

export interface FakeTexture {
  url: string;
  width: number;
  height: number;
  source: object;
  destroyed: boolean;
}

/** Every Assets.load call, in order. */
export const loadLog: string[] = [];
export const cache: Record<string, Promise<FakeTexture>> = {};
/** Urls that contain one of these strings do not land until open() is called. */
export const control = {
  hold: new Set<string>(),
  waiting: [] as { url: string; go: () => void }[],
  open(part: string): void {
    control.hold.delete(part);
    for (const w of control.waiting.filter((x) => x.url.includes(part))) w.go();
    control.waiting = control.waiting.filter((x) => !x.url.includes(part));
  },
};
export function resetPixi(): void {
  loadLog.length = 0;
  for (const k of Object.keys(cache)) delete cache[k];
  control.hold.clear();
  control.waiting = [];
}

class Node {
  children: any[] = [];
  visible = true;
  alpha = 1;
  tint = 0;
  width = 0;
  height = 0;
  destroyed = false;
  position = {
    x: 0,
    y: 0,
    set(x: number, y: number) {
      this.x = x;
      this.y = y;
    },
  };
  scale = {
    x: 1,
    y: 1,
    set(s: number) {
      this.x = s;
      this.y = s;
    },
  };
  addChildAt(c: any) {
    this.children.unshift(c);
  }
  addChild(...cs: any[]) {
    this.children.push(...cs);
  }
  removeChild(...cs: any[]) {
    this.children = this.children.filter((x: any) => !cs.includes(x));
  }
  destroy() {
    this.destroyed = true;
  }
}
export class Container extends Node {}
export class Sprite extends Node {
  constructor(public texture: any) {
    super();
  }
}

export const Assets = {
  async load(a: any) {
    const url: string = a.src;
    loadLog.push(url);
    cache[url] ??= new Promise<FakeTexture>((resolve) => {
      const tex: FakeTexture = { url, width: 2000, height: 1000, source: {}, destroyed: false };
      const go = () => resolve(tex);
      if ([...control.hold].some((h) => url.includes(h))) control.waiting.push({ url, go });
      else setTimeout(go, 0);
    });
    return await cache[url];
  },
  async unload(url: string) {
    const p = cache[url];
    if (!p) return;
    const t = await p;
    delete cache[url];
    t.destroyed = true;
  },
};
export const Texture = { WHITE: { url: "white", width: 1, height: 1, destroyed: false } };
export const RenderTexture = {
  create() {
    return { destroy() {} };
  },
};

/** Every live sprite under the node with its texture. */
export function spritesOf(node: any): { url: string; destroyed: boolean; visible: boolean }[] {
  const out: { url: string; destroyed: boolean; visible: boolean }[] = [];
  const walk = (n: any, shown: boolean) => {
    for (const c of n.children) {
      if (c.destroyed) continue;
      if (c instanceof Sprite) {
        const t = c.texture;
        out.push({ url: t.url, destroyed: t.destroyed, visible: shown && c.visible });
      }
      walk(c, shown && c.visible);
    }
  };
  walk(node, node.visible !== false);
  return out;
}

/** What the real renderer does with a visible sprite whose texture was destroyed. */
function render(node: any): void {
  for (const s of spritesOf(node)) {
    if (s.visible && s.destroyed) {
      throw new TypeError("Cannot read properties of null (reading 'alphaMode')");
    }
  }
}

/** A fake Application: a stage, a screen, a renderer that can resize, a ticker the test drives. */
export function makeApp() {
  const fns = new Set<(...a: any[]) => void>();
  const app: any = {
    stage: new Container(),
    screen: { width: 1000, height: 600 },
    renderer: { resolution: 1, texture: {}, on() {}, off() {} },
    renderErrors: [] as unknown[],
    ticker: {
      started: false,
      deltaMS: 16,
      add: (f: () => void) => fns.add(f),
      remove: (f: () => void) => fns.delete(f),
      start() {
        this.started = true;
      },
      stop() {
        this.started = false;
      },
    },
    render() {
      try {
        render(app.stage);
      } catch (e) {
        app.renderErrors.push(e);
        throw e;
      }
    },
    /** One ticker frame of dt ms: the fade functions run, then the frame is drawn. */
    frame(dt: number) {
      if (!app.ticker.started) return;
      app.ticker.deltaMS = dt;
      for (const f of [...fns]) f();
      if (app.ticker.started) app.render();
    },
  };
  return app;
}
