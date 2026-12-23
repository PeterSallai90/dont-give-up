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
  /** Only on textures a test makes itself (#107): the figure layer destroys what it owns. */
  destroy?(): void;
}

/** A texture the test owns (not from Assets): destroy() marks it, as Pixi's Texture does. */
export function makeTexture(url: string, width: number, height: number): FakeTexture {
  const tex: FakeTexture = {
    url,
    width,
    height,
    source: {},
    destroyed: false,
    destroy() {
      tex.destroyed = true;
    },
  };
  return tex;
}

/** Every Assets.load call, in order. */
export const loadLog: string[] = [];
export const cache: Record<string, Promise<FakeTexture>> = {};
/** Every renderer.render({ container, target }) call: the filters the container had then. */
export const renderCalls: { filters: any[] }[] = [];
/** Every Assets.unload call, in order (#19 addendum 2: one release per file). */
export const unloadLog: string[] = [];
/** Every url the fake really decoded (a load that was not served from the cache), in order. */
export const decodeLog: string[] = [];
/** Every Assets.load call with the parser and the data it asked for (#93). */
export const loadCalls: { src: string; parser: unknown; data: any }[] = [];
/** Every parser handed to extensions.add, in order (#93: the two-part loader registers one). */
export const parsersAdded: any[] = [];
const PARSERS = parsersAdded;
/** Urls that contain one of these strings do not land until open() is called. */
export const control = {
  hold: new Set<string>(),
  /** Urls that contain one of these strings fail to load (a rejected promise, not cached). */
  fail: new Set<string>(),
  waiting: [] as { url: string; go: () => void }[],
  open(part: string): void {
    control.hold.delete(part);
    for (const w of control.waiting.filter((x) => x.url.includes(part))) w.go();
    control.waiting = control.waiting.filter((x) => !x.url.includes(part));
  },
};
export function resetPixi(): void {
  filtersCreated.length = 0;
  renderCalls.length = 0;
  loadLog.length = 0;
  loadCalls.length = 0;
  unloadLog.length = 0;
  decodeLog.length = 0;
  control.fail.clear();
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
  parent: Node | null = null;
  filters: any[] | null = null;
  blendMode = "normal";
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
    set(s: number, t = s) {
      this.x = s;
      this.y = t;
    },
  };
  /** As Pixi: the child goes to this index (the front of the child list is index 0). */
  addChildAt(c: any, index = 0) {
    c.removeFromParent?.();
    this.children.splice(index, 0, c);
    c.parent = this;
  }
  addChild(...cs: any[]) {
    for (const c of cs) {
      c.removeFromParent?.();
      this.children.push(c);
      c.parent = this;
    }
  }
  removeChild(...cs: any[]) {
    this.children = this.children.filter((x: any) => !cs.includes(x));
    for (const c of cs) if (c.parent === this) c.parent = null;
  }
  getChildIndex(c: any) {
    const i = this.children.indexOf(c);
    if (i < 0) throw new Error("The supplied Container must be a child of the caller");
    return i;
  }
  removeFromParent() {
    this.parent?.removeChild(this);
  }
  destroy() {
    this.destroyed = true;
  }
}
export class Container extends Node {}

/** A Graphics that draws nothing (the snow layer makes one texture with it, #100). */
export class Graphics extends Node {
  circle() {
    return this;
  }
  rect() {
    return this;
  }
  fill() {
    return this;
  }
  clear() {
    return this;
  }
}

/** Every AlphaFilter made, in order (#19 addendum 3). */
export const filtersCreated: AlphaFilter[] = [];
export class AlphaFilter {
  alpha: number;
  destroyed = false;
  constructor(public options: any = {}) {
    this.alpha = options.alpha ?? 1;
    filtersCreated.push(this);
  }
  destroy() {
    this.destroyed = true;
  }
}
export class Sprite extends Node {
  constructor(public texture: any) {
    super();
  }
}

export const Assets = {
  async load(a: any) {
    const url: string = a.src;
    loadLog.push(url);
    loadCalls.push({ src: url, parser: a.parser, data: a.data });
    if ([...control.fail].some((f) => url.includes(f))) {
      await new Promise((r) => setTimeout(r, 0));
      throw new Error("load failed: " + url);
    }
    cache[url] ??= new Promise<FakeTexture>((resolve) => {
      decodeLog.push(url);
      const tex: FakeTexture = { url, width: 2000, height: 1000, source: {}, destroyed: false };
      const go = () => resolve(tex);
      if ([...control.hold].some((h) => url.includes(h))) control.waiting.push({ url, go });
      else setTimeout(go, 0);
    });
    return await cache[url];
  },
  async unload(url: string) {
    unloadLog.push(url);
    const p = cache[url];
    if (!p) return;
    const t = await p;
    delete cache[url];
    t.destroyed = true;
  },
};
// #93: what a Pixi loader parser needs. The parser itself never runs in Node (no canvas, no image).
export const ExtensionType = { LoadParser: "load-parser" };
export const LoaderParserPriority = { Low: 0, Normal: 1, High: 2 };
export const extensions = {
  add(...parsers: any[]) {
    PARSERS.push(...parsers);
  },
};
export class ImageSource {
  destroyed = false;
  constructor(public options: any = {}) {}
  destroy() {
    this.destroyed = true;
  }
}
export function createTexture(source: any, _loader: any, url: string) {
  return {
    url,
    width: source.options?.resource?.width ?? 0,
    height: source.options?.resource?.height ?? 0,
    source,
    destroyed: false,
    destroy() {
      this.destroyed = true;
    },
  };
}
export const DOMAdapter = {
  get(): never {
    throw new Error("DOMAdapter is not available in the Node fake");
  },
};
export const Texture = { WHITE: { url: "white", width: 1, height: 1, destroyed: false } };
export const RenderTexture = {
  create() {
    return { destroy() {} };
  },
};

/** Every live sprite under the node with its texture. */
export function spritesOf(node: any): {
  url: string;
  destroyed: boolean;
  visible: boolean;
  /** The sprite's own alpha. */
  alpha: number;
  /** Scale and position in stage space (the parents' scale and position applied). */
  scale: number;
  x: number;
  y: number;
}[] {
  const out: ReturnType<typeof spritesOf> = [];
  const walk = (n: any, shown: boolean, k: number, ox: number, oy: number) => {
    for (const c of n.children) {
      if (c.destroyed) continue;
      const scale = k * c.scale.x;
      const x = ox + k * c.position.x;
      const y = oy + k * c.position.y;
      if (c instanceof Sprite) {
        const t = c.texture;
        out.push({
          url: t.url,
          destroyed: t.destroyed,
          visible: shown && c.visible,
          alpha: c.alpha,
          scale,
          x,
          y,
        });
      }
      walk(c, shown && c.visible, scale, x, y);
    }
  };
  walk(node, node.visible !== false, 1, 0, 0);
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
  const listeners = new Map<string, Set<(...a: any[]) => void>>();
  const fns = new Set<(...a: any[]) => void>();
  const app: any = {
    stage: new Container(),
    screen: { width: 1000, height: 600 },
    renderer: {
      resolution: 1,
      texture: {},
      /** Off-screen draws (the warm-up): the filters of the container are noted. */
      render(opts: any) {
        renderCalls.push({ filters: [...(opts?.container?.filters ?? [])] });
      },
      on(ev: string, f: (...a: any[]) => void) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)?.add(f);
      },
      off(ev: string, f: (...a: any[]) => void) {
        listeners.get(ev)?.delete(f);
      },
    },
    /** How many listeners of an event are registered on the renderer right now. */
    listenerCount: (ev: string) => listeners.get(ev)?.size ?? 0,
    /** A window resize: the screen changes, then the renderer's resize listeners run. */
    resize(w: number, h: number) {
      app.screen.width = w;
      app.screen.height = h;
      for (const f of [...(listeners.get("resize") ?? [])]) f(w, h);
    },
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

/** The nodes under the node that carry a filter now. */
export function filteredNodes(node: any): any[] {
  const out: any[] = [];
  const walk = (n: any) => {
    for (const c of n.children) {
      if (c.destroyed) continue;
      if (Array.isArray(c.filters) && c.filters.length > 0) out.push(c);
      walk(c);
    }
  };
  walk(node);
  return out;
}

/** The sprites under the node whose blend mode is not "normal". */
export function oddBlends(node: any): string[] {
  const out: string[] = [];
  const walk = (n: any) => {
    for (const c of n.children) {
      if (c.destroyed) continue;
      if (c instanceof Sprite && c.blendMode !== "normal")
        out.push(c.texture.url + ":" + c.blendMode);
      walk(c);
    }
  };
  walk(node);
  return out;
}

/**
 * The share of the background left behind a pixel that is opaque in every named picture (the same
 * art in both). In paint order a normal sprite multiplies the share by 1 - alpha; a container with
 * a filter counts once, as 1 - min(1, the sum of the alphas of its "add" sprites).
 */
export function seeThrough(root: any, named: RegExp[]): number {
  const match = (s: any): boolean => named.some((r) => r.test(s.texture.url));
  let share = 1;
  const walk = (n: any) => {
    for (const c of n.children) {
      if (c.destroyed || !c.visible) continue;
      if (c instanceof Sprite) {
        if (match(c)) share *= 1 - c.alpha;
      } else if (Array.isArray(c.filters) && c.filters.length > 0) {
        let sum = 0;
        const collect = (m: any) => {
          for (const k of m.children) {
            if (k.destroyed || !k.visible) continue;
            if (k instanceof Sprite) {
              if (!match(k)) continue;
              if (k.blendMode === "add") sum += k.alpha * (c.filters[0].alpha ?? 1);
              else share *= 1 - k.alpha;
            } else collect(k);
          }
        };
        collect(c);
        share *= 1 - Math.min(1, sum);
      } else walk(c);
    }
  };
  walk(root);
  return share;
}
