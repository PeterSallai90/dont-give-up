/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable @typescript-eslint/no-dynamic-delete */
/* Fake of the Pixi parts scene-layer uses; copies Pixi 8 load/unload caching. */
export const cache: Record<string, Promise<any>> = {};
let n = 0;
export class Container {
  children: any[] = [];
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
export class Sprite {
  alpha = 1;
  visible = true;
  tint = 0;
  width = 0;
  height = 0;
  scale = { set() {} };
  position = { set() {} };
  destroyed = false;
  constructor(public texture: any) {}
  destroy() {
    this.destroyed = true;
  }
}
// Mirrors Pixi 8 Assets/Loader: unload awaits the cached promise before deleting it; load reuses the cached promise.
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
export const RenderTexture = {
  create() {
    return { destroy() {} };
  },
};
