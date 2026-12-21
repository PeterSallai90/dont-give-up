/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable @typescript-eslint/no-dynamic-delete */
/* Fake of the Pixi parts scene-layer uses; copies Pixi 8 load/unload caching. */
export const cache: Record<string, Promise<any>> = {};
let n = 0;

/** Every AlphaFilter made, in order (#19 addendum 3: one filter per intro stage). */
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

/** What Pixi's Container and Sprite share: a parent, a child order, filters and a blend mode. */
class Node {
  children: any[] = [];
  parent: Node | null = null;
  destroyed = false;
  filters: any[] | null = null;
  blendMode = "normal";
  alpha = 1;
  visible = true;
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
export class Sprite extends Node {
  tint = 0;
  width = 0;
  height = 0;
  constructor(public texture: any) {
    super();
  }
}
// Mirrors Pixi 8 Assets/Loader: unload awaits the cached promise before deleting it; load reuses
// the cached promise.
export const Assets = {
  async load(a: any) {
    const url = a.src;
    if (!cache[url]) cache[url] = Promise.resolve({ url, id: ++n, width: 100, destroyed: false });
    return await cache[url];
  },
  async unload(url: string) {
    const p = cache[url];
    if (p) {
      const t = await p;
      delete cache[url];
      t.destroyed = true;
    }
  },
};
export const Texture = { WHITE: {} };
// #93: what a Pixi loader parser needs; the parser itself never runs in Node.
export const ExtensionType = { LoadParser: "load-parser" };
export const LoaderParserPriority = { Low: 0, Normal: 1, High: 2 };
export const extensions = { add: (...parsers: any[]): void => void parsers.length };
export class ImageSource {
  destroyed = false;
  constructor(public options: any = {}) {}
  destroy() {
    this.destroyed = true;
  }
}
export function createTexture(source: any, _loader: any, url: string) {
  return { url, width: 0, height: 0, source, destroyed: false };
}
export const DOMAdapter = {
  get(): never {
    throw new Error("DOMAdapter is not available in the Node fake");
  },
};
/**
 * A Graphics that draws nothing: every drawing call returns itself (the snow layer makes one
 * texture with it, #100).
 */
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
export const RenderTexture = {
  create() {
    return { destroy() {} };
  },
};
