/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-this-alias */
// A fake DOM for the story screen (copied from tests/intro-view.test.ts, #19).
export class FakeEl {
  className = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  inert = false;
  dataset: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | undefined;
  attrs = new Map<string, string>();
  handlers = new Map<string, ((e: any) => void)[]>();
  writes = 0;
  private text = "";
  constructor(readonly tag: string) {}
  get tagName(): string {
    return this.tag.toUpperCase();
  }
  get textContent(): string {
    return this.text;
  }
  set textContent(v: string) {
    this.text = v;
    this.writes++;
  }
  get classList(): any {
    const self = this;
    return {
      add: (c: string) => (self.className = (self.className + " " + c).trim()),
      remove: (c: string) =>
        (self.className = self.className
          .split(/\s+/u)
          .filter((x) => x !== c)
          .join(" ")),
      contains: (c: string) => self.className.split(/\s+/u).includes(c),
      toggle: (c: string, on?: boolean) => {
        const has = self.className.split(/\s+/u).includes(c);
        if (on ?? !has) {
          if (!has) self.className = (self.className + " " + c).trim();
        } else
          self.className = self.className
            .split(/\s+/u)
            .filter((x) => x !== c)
            .join(" ");
      },
    };
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  toggleAttribute(k: string, on?: boolean): void {
    if (on ?? !this.attrs.has(k)) this.attrs.set(k, "");
    else this.attrs.delete(k);
  }
  append(...c: FakeEl[]): void {
    for (const x of c) {
      x.remove();
      x.parent = this;
      this.children.push(x);
    }
  }
  prepend(...c: FakeEl[]): void {
    this.append(...c);
  }
  replaceChildren(...c: FakeEl[]): void {
    this.children = [];
    this.append(...c);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this);
    this.parent = undefined;
  }
  focus(): void {
    focus.el = this;
  }
  addEventListener(t: string, f: (e: any) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
  removeEventListener(t: string, f: (e: any) => void): void {
    this.handlers.set(
      t,
      (this.handlers.get(t) ?? []).filter((x) => x !== f),
    );
  }
  /** Dispatches a bubbling event from this node; returns whether it was cancelled. */
  fire(type: string, init: Record<string, unknown> = {}): { defaultPrevented: boolean } {
    const e = {
      ...init,
      type,
      target: this,
      defaultPrevented: false,
      preventDefault(): void {
        this.defaultPrevented = true;
      },
      stopPropagation(): void {
        (this as any).stopped = true;
      },
    } as any;
    for (let n: FakeEl | undefined = this; n && !e.stopped; n = n.parent)
      for (const f of n.handlers.get(type) ?? []) f(e);
    return e;
  }
}
export const focus: { el: FakeEl | undefined } = { el: undefined };

export const all = (n: FakeEl): FakeEl[] => [n, ...n.children.flatMap(all)];
export const byClass = (n: FakeEl, c: string): FakeEl[] =>
  all(n).filter((x) => x.className.split(/\s+/u).includes(c));
export const one = (n: FakeEl, c: string): FakeEl => {
  const f = byClass(n, c)[0];
  if (!f) throw new Error("no element with class " + c);
  return f;
};
