/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../vite.config";
import { appVersion } from "../tools/build-flags";
import { getLanguage, setLanguage, type Language } from "../src/i18n";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";
import { mountSettings } from "../src/ui/settings-panel";
import { mountStartScreen } from "../src/ui/start-screen";
import { versionLine } from "../src/ui/version-line";
import { all, byClass, FakeEl, one } from "./helpers/fake-dom";

// #130 criteria 8, 9, 12: the version line in the game. No real version is a literal here: the
// tests pass a value in, or read package.json.
const GIVEN = "7.8.9";
const BAD: unknown[] = [undefined, "", "1.2", "1.2.3-beta", "v1.2.3", null, 5];
const LABEL: Record<Language, string> = { en: "Version", hu: "Verzió" };
const KEY = "settings.version.label";
const packageVersion = (JSON.parse(readFileSync("package.json", "utf8")) as { version: string })
  .version;

describe("#130 AC 8: versionLine(value, t)", () => {
  const tr = (key: string): string => (key === KEY ? "Version" : "?" + key);

  it("returns the label, a space and the value", () => {
    expect(versionLine(GIVEN, tr as any)).toBe("Version " + GIVEN);
  });

  it("returns null for undefined, an empty string, 1.2 and other non-versions", () => {
    for (const v of BAD) expect(versionLine(v, tr as any), String(v)).toBeNull();
  });

  it("asks only for the one label key", () => {
    const asked: string[] = [];
    versionLine(GIVEN, ((k: string) => (asked.push(k), "L")) as any);
    expect(asked).toEqual([KEY]);
  });

  it("the label exists in en and hu: Version and Verzió", () => {
    expect((en as Record<string, string>)[KEY]).toBe("Version");
    expect((hu as Record<string, string>)[KEY]).toBe("Verzió");
  });
});

describe("#130 AC 8, 14: the number comes from package.json", () => {
  it("appVersion() is the version of package.json", () => {
    expect(appVersion()).toBe(packageVersion);
  });

  it("vite.config.ts defines __APP_VERSION__ with that version", () => {
    const make = config as unknown as (env: { command: string; mode: string }) => {
      define: Record<string, string>;
    };
    const cfg = make({ command: "build", mode: "production" });
    expect(cfg.define["__APP_VERSION__"]).toBe(JSON.stringify(packageVersion));
  });
});

function withLanguage(lang: Language, run: () => void): void {
  const before = getLanguage();
  setLanguage(lang);
  try {
    run();
  } finally {
    setLanguage(before);
  }
}

describe("#130 AC 12: the start screen line", () => {
  afterEach(() => vi.unstubAllGlobals());
  function mount(version?: unknown): FakeEl {
    vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
    const root = new FakeEl("div");
    (mountStartScreen as any)(root, async () => true, version);
    return one(root, "start-screen");
  }

  it.each(["en", "hu"] as const)(
    "%s: one paragraph, last, after the note, the same text",
    (lang) => {
      withLanguage(lang, () => {
        const screen = mount(GIVEN);
        const line = byClass(screen, "start-screen__version");
        expect(line).toHaveLength(1);
        const last = screen.children[screen.children.length - 1] as FakeEl;
        expect(last).toBe(line[0]);
        expect(last.tag).toBe("p");
        expect(screen.children[screen.children.length - 2]?.className).toBe("start-screen__note");
        expect(last.textContent).toBe(LABEL[lang] + " " + GIVEN);
      });
    },
  );

  it("it is plain text: no aria-hidden, no role, no live region, not focusable, no children", () => {
    const line = one(mount(GIVEN), "start-screen__version");
    for (const a of ["aria-hidden", "role", "aria-live", "tabindex"])
      expect(line.hasAttribute(a), a).toBe(false);
    expect(line.children).toEqual([]);
    expect(line.handlers.size).toBe(0);
  });

  it.each(BAD.map((v) => [String(v), v] as const))("%s: no version paragraph", (_n, v) => {
    const plain = mount();
    const screen = mount(v);
    expect(byClass(screen, "start-screen__version")).toEqual([]);
    expect(all(screen).map((e) => e.className)).toEqual(all(plain).map((e) => e.className));
    expect(all(screen).map((e) => e.textContent)).toEqual(all(plain).map((e) => e.textContent));
  });

  it("a valid value adds exactly one element and changes nothing else", () => {
    const plain = all(mount()).map((e) => e.className);
    const withLine = all(mount(GIVEN)).map((e) => e.className);
    expect(withLine.filter((c) => c !== "start-screen__version")).toEqual(plain);
    expect(withLine).toHaveLength(plain.length + 1);
  });
});

describe("#130 AC 8, 9, 12: the settings panel line", () => {
  class DomEl extends FakeEl {
    open = false;
    innerHTML = "";
    showModal(): void {
      this.open = true;
    }
    close(): void {
      this.open = false;
    }
    querySelector(): null {
      return null;
    }
  }
  afterEach(() => vi.unstubAllGlobals());

  function panel(version: unknown, over: Record<string, unknown> = {}): FakeEl {
    vi.stubGlobal("document", { createElement: (t: string) => new DomEl(t) });
    const menu = {
      available: true,
      view: "panel",
      mode: "easy",
      showNewGame: true,
      effects: true,
      effectsReduced: false,
      open: vi.fn(),
      close: vi.fn(),
      setMode: vi.fn(),
      setEffects: vi.fn(),
      askNewGame: vi.fn(),
      ...over,
    };
    const root = new DomEl("div");
    (mountSettings as any)(root, menu, undefined, version);
    return one(root, "settings-dialog");
  }
  /** The last element of the panel: the dialog holds one wrapper, whose last child is it. */
  const lastOfPanel = (dialog: FakeEl): FakeEl => {
    const wrap = dialog.children[0] as FakeEl;
    return wrap.children[wrap.children.length - 1] as FakeEl;
  };

  it.each(["en", "hu"] as const)(
    "%s: the last element, after New game, same text as the start screen",
    (lang) => {
      withLanguage(lang, () => {
        const dialog = panel(GIVEN);
        const last = lastOfPanel(dialog);
        expect(last.className).toBe("settings-dialog__version");
        expect(last.tag).toBe("p");
        expect(last.textContent).toBe(LABEL[lang] + " " + GIVEN);
        expect(byClass(dialog, "settings-dialog__version")).toHaveLength(1);
        const wrap = dialog.children[0] as FakeEl;
        expect(wrap.children[wrap.children.length - 2]?.tag).toBe("button");

        vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
        const root = new FakeEl("div");
        (mountStartScreen as any)(root, async () => true, GIVEN);
        expect(one(root, "start-screen__version").textContent).toBe(last.textContent);
      });
    },
  );

  it("it is the last element also when the panel has no New game button", () => {
    const last = lastOfPanel(panel(GIVEN, { showNewGame: false }));
    expect(last.className).toBe("settings-dialog__version");
  });

  it.each(BAD.map((v) => [String(v), v] as const))("%s: no version paragraph", (_n, v) => {
    const dialog = panel(v);
    expect(byClass(dialog, "settings-dialog__version")).toEqual([]);
    expect(lastOfPanel(dialog).className).not.toContain("version");
  });

  it("the new-game confirm view has no version line", () => {
    const dialog = panel(GIVEN, { view: "confirm" });
    expect(byClass(dialog, "settings-dialog__version")).toEqual([]);
  });
});
