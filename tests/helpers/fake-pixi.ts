/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-function-return-type, @typescript-eslint/no-dynamic-delete */
/* Fake of the Pixi parts scene-layer uses; copies Pixi 8 load/unload caching. */
export const cache: Record<string, Promise<any>> = {};
let n = 0;
export class Container {
  children: any[] = [];
  addChildAt(c: any) {
    this.children.unshift(c);
  }
  addChild(c: any) {
    this.children.push(c);
  }
  removeChild(c: any) {
    this.children = this.children.filter((x: any) => x !== c);
  }
}
export class Sprite {
  alpha = 1;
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
