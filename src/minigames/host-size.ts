/**
 * The size contract of the minigame host (#121), for the layout tests of the minigame modules.
 * HOST_GUARANTEE: at these windows (css px, default text size, no safe-area inset) the host is at
 * least this big, with room for the result row already set aside. HOST_FLOOR: the host is never
 * lower than this on any window; below it the stage scrolls. A round still reads the real size.
 */
export const HOST_GUARANTEE: readonly {
  readonly window: { readonly w: number; readonly h: number };
  readonly host: { readonly w: number; readonly h: number };
}[] = [
  { window: { w: 568, h: 320 }, host: { w: 530, h: 130 } },
  { window: { w: 640, h: 360 }, host: { w: 600, h: 170 } },
  { window: { w: 800, h: 360 }, host: { w: 600, h: 170 } },
  { window: { w: 844, h: 390 }, host: { w: 600, h: 200 } },
  { window: { w: 360, h: 640 }, host: { w: 340, h: 430 } },
  { window: { w: 390, h: 844 }, host: { w: 360, h: 600 } },
  { window: { w: 1280, h: 720 }, host: { w: 900, h: 500 } },
];

export const HOST_FLOOR = 130;
