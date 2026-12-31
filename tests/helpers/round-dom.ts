// The fake DOM of fake-dom.ts with the few extra parts the round parts (#21) touch.
import { vi } from "vitest";
import { FakeEl, focus } from "./fake-dom";

export class RoundEl extends FakeEl {
  clientWidth = 600;
  clientHeight = 170;
  offsetWidth = 600;
  offsetHeight = 170;
  readonly style: Record<string, unknown> = {
    setProperty(k: string, v: string): void {
      (this as Record<string, unknown>)[k] = v;
    },
  };
  contains(o: unknown): boolean {
    return o === this || this.children.some((c) => (c as RoundEl).contains(o));
  }
  get isConnected(): boolean {
    return true;
  }
  closest(): null {
    return null;
  }
  setPointerCapture(): void {}
  releasePointerCapture(): void {}
  hasPointerCapture(): boolean {
    return false;
  }
  getBoundingClientRect(): { width: number; height: number; x: number; y: number } {
    return { width: this.clientWidth, height: this.clientHeight, x: 0, y: 0 };
  }
}

export function stubDom(): { body: RoundEl; window: RoundEl; document: RoundEl } {
  const body = new RoundEl("body");
  const window = new RoundEl("window");
  const document = new RoundEl("document");
  focus.el = body;
  Object.assign(document, {
    body,
    hidden: false,
    createElement: (t: string) => new RoundEl(t),
  });
  Object.defineProperty(document, "activeElement", { get: () => focus.el });
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("HTMLButtonElement", RoundEl);
  return { body, window, document };
}
